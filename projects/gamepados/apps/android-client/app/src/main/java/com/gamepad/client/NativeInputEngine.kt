package com.gamepad.client

import android.annotation.SuppressLint
import android.os.SystemClock
import android.view.Choreographer
import android.view.MotionEvent
import android.view.View
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * PHASE 3 — native touch input path.
 *
 * Measured 2026-07-20 (GPM harness): touch→JS dispatch is ~6.8 ms avg / 15 ms p95
 * — 78% of the one-way input path and ~2.7× the entire network round-trip. This
 * engine takes input off the WebView entirely: an invisible full-screen overlay
 * View (since 2026-12-23 a window with a thread of its own, TouchWindow.kt, with
 * that View as its stand-in) sits ABOVE the WebView, hit-tests touches against the pad geometry the JS
 * side publishes (design-space coords + the SVG's screen matrix), keeps
 * button/stick/trigger state natively, merges the gyro from the fused sensor
 * (MainActivity.fusedRollDeg/PitchDeg — same math as App.tsx's packet builder),
 * builds the 20-byte payload and injects it straight into the C++ TX thread.
 * JS never runs on the input path; it only receives coalesced pressed-state
 * once per frame for visuals (window.__nvis).
 *
 * The wire format, injectNativePayload JNI and the C++ engine are UNTOUCHED —
 * this layer replaces only the JS packet builder, byte-for-byte:
 *   • hair-trigger rescale  min(1, fill/0.85) → 0..255
 *   • stick radial deadzone 8% of 60 design units, rescaled to the rim
 *   • gyro applied AFTER the stick deadzone (racing → LS-X [/LS-Y with
 *     throttle], 3d → RS-X/RS-Y, same signs as App.tsx ~line 1030)
 *   • axis byte = round(128 + norm*127)
 *   • timestamp/authToken are 0 — the C++ TX thread overwrites both every send.
 *
 * Touch routing: the overlay declines (returns false for) any gesture whose
 * first touch misses every widget or starts inside a JS-published exclusion
 * rect (HUD buttons), so those go to the WebView natively. Extra pointers that
 * land while the overlay already owns a gesture are force-merged onto it by
 * ViewGroup dispatch — if such a pointer misses all widgets it is replayed into
 * the page as a synthetic tap on release, so HUD taps still work mid-play.
 *
 * Everything is behind the JS feature flag (localStorage gp_native_input,
 * window.__setNativeInput) — with the overlay inactive the app behaves exactly
 * as before this change.
 */
class NativeInputEngine(private val activity: MainActivity) {

    // ── Widget kinds (flattened by the JS exporter — see buildNativeGeometry) ──
    private companion object {
        const val K_BTN = 0; const val K_DPAD = 1; const val K_STICK = 2
        const val K_TRIG = 3; const val K_MODE = 4
        const val K_PAD = 5                  // touchpad: a finger slid on it pushes the RIGHT stick (TouchpadMath)
        const val STICK_MAX_R = StickMath.MAX_R          // useStick(60): knob travel in design units
        const val STICK_DEADZONE = StickMath.DEADZONE    // processStick: 3% of 60 (one definition: StickMath)
        const val TRIG_THRESHOLD = 0.85f     // hair-trigger: (100-15)/100
        // Turbo: 42 ms down, 42 ms up ≈ 12 presses a second (owner: one fixed speed). Both are longer than
        // the 30 ms minimum press (C++) and the server's 20 ms hold, so no pulse is merged or stretched.
        const val TURBO_HALF_MS = 42L
        // Older than this (ms) a gyro sample no longer steers (the sensor runs at ~200 Hz = 5 ms).
        const val GYRO_STALE_MS = 250f
        /** Finger moves are sent at most this often (~250 a second), so a fast touch panel can't flood the Wi-Fi. */
        const val MOVE_MIN_GAP_NS = 4_000_000L
        /** A "speed" touchpad needs samples at least this far apart (TouchpadMath.MIN_DT, in ms). */
        const val PAD_MIN_GAP_MS = 4L
        /** The touch window waits this long after the pad opens: the opening curtain takes about half a second. */
        const val WINDOW_DELAY_MS = 700L
    }

    private class Widget(
        val kind: Int,
        val x: Float, val y: Float, val r: Float, val w: Float, val h: Float,
        val rect: Boolean,                   // btn only: rect vs circle hit shape
        val bits: Int,                       // btn: pre-resolved button bits (macro = several)
        val bitsUp: Int, val bitsDown: Int, val bitsLeft: Int, val bitsRight: Int,
        val vis: String,                     // visual key fed back to JS (uid / "LT"/"RT")
        val visUp: String, val visDown: String, val visLeft: String, val visRight: String,
        val which: Char,                     // stick: 'L' / 'R' / 'H'(ybrid)
        val sideLeft: Boolean,               // trig: LT vs RT
        val digital: Boolean,                // trig: tap = instant 100%, no feathering
        val std: Boolean,                    // trig: vis belongs to the standard held set
        val mode: Char,                      // mode selector: 'L' / 'R'
        val hap: String,                     // press-haptic tier ("" = off)
        val round: Boolean = false,          // touchpad only: a circle / ellipse instead of a rectangle
        val turbo: Boolean = false,          // btn/trig (2.2.0): while held, presses itself ~12x a second
        val padMath: TouchpadMath? = null    // touchpad only: the movement rules + this pad's live state
    ) {
        var padFull = false                  // touchpad only: stick is at its stop (one edge tick per arrival)
    }

    private class Binding(val widget: Widget, val from: View) {   // from = the touch layer the finger came in through
        var dirUp = false; var dirDown = false; var dirLeft = false; var dirRight = false
        var atRim = false                    // stick edge-tick re-arm
        var padMoveT = 0L                    // when this finger last fed its touchpad (event time, ms)
        // Hybrid sticks resolve L/R at PRESS time so a mid-hold mode switch can
        // never strand the previous side deflected.
        var stickLeft = true
        var inert = false                    // duplicate finger on a stick/dpad — JS ignores it too
        // Stick origin captured at PRESS, in design units. With stickFollow on this is
        // the touch-down point (clamped toward the widget centre); with it off it is the
        // widget centre, i.e. the original fixed-origin behaviour, bit-for-bit.
        var ox = 0f; var oy = 0f
        // forward-tap candidates (merged pointer that hit nothing):
        var fwdCssX = 0f; var fwdCssY = 0f; var fwdDownMs = 0L; var fwdMoved = false
    }

    private val lock = Any()

    // Geometry (guarded by lock)
    private var widgets: Array<Widget> = emptyArray()
    private var exclusions: FloatArray = FloatArray(0)   // css-px rects, packed x,y,w,h
    private var dpr = 1f
    // design→CSS matrix inverse (from svg.getScreenCTM): design = Minv · css
    private var ia = 1f; private var ib = 0f; private var ic = 0f
    private var id = 1f; private var ie = 0f; private var iff = 0f
    private var haveMatrix = false

    // Input state (guarded by lock)
    @Volatile private var active = false
    private val bindings = HashMap<Int, Binding>()       // pointerId → binding
    private var buttonsMask = 0
    private var ltFill = 0f; private var rtFill = 0f
    private var lsX = 0f; private var lsY = 0f           // design units, ±60
    private var rsX = 0f; private var rsY = 0f
    private var stickMode = 'L'
    // Stick feel. Pushed from JS through setGeometry rather than read from prefs here,
    // so the native engine and the JS packet builder cannot drift apart — that drift is
    // what caused 26d5368. Defaults chosen so an old JS bundle that sends neither key
    // keeps working: curveExp 1.0 is the exact previous linear map; stickFollow true is
    // the deliberate behaviour change (the fixed origin reported deflection the user
    // never made — see pressLocked).
    private var stickFollow = true
    private var curveExp = 1f
    private var rightGain = 1f               // right-stick sensitivity (StickMath); 1 = unchanged
    private var antiDz = 0f                  // anti-dead-zone, both sticks (StickMath, 2.2.0); 0 = off
    // ── Never steer from an old sample (2026-12-12) ──
    // The C++ engine re-sends the last payload as its keep-alive, so any gyro value baked into it is HELD on
    // the PC until something rebuilds the payload. If the sensor stops (app paused, phone locked, a sensor
    // that goes quiet), nothing did — the wheel stayed locked to one side. Now: gyro counts only
    // while the newest sample is fresh, pause drops them at once, and a watchdog rebuilds the payload when
    // samples stop arriving.
    @Volatile private var hostPaused = false
    private var lastBuildHadGyro = false
    private var gyroWatchdogScheduled = false
    // Wheel mode: steering is tracked as continuous travel from the first sample (see buildAndInjectLocked),
    // never as "fused roll minus a stored zero". The fused roll's turn counter restarts on every launch and
    // landscape flip, so a zero saved in an earlier session could sit a whole turn away = instant full lock.
    private var wheelNx = 0f
    private var wheelLastDelta = Float.NaN

    // Gyro config (pushed from JS; zero captured natively on calibrate)
    @Volatile private var gyroOn = false
    @Volatile private var gyroMode3d = false
    @Volatile private var gyroSensDeg = 45f
    @Volatile private var gyroDzDeg = 0f
    @Volatile private var gyroThrottle = false
    @Volatile private var gyroHaptic = false
    @Volatile private var hapticsEnabled = true
    @Volatile private var gyroZeroX = 0f
    @Volatile private var gyroZeroY = 0f
    private var gyroWasMax = false

    // Reused payload buffer — only ever written under `lock`.
    private val payload = ByteArray(20)

    // ── Immediate finger moves (2026-12-22) ──
    // Android normally holds finger moves until the next screen refresh (~8 ms at 120 Hz). While a pad finger
    // is down we ask for them at once (requestUnbufferedDispatch) and cap the sending rate ourselves. A move
    // inside the gap is never dropped: its position is already stored, and moveFlush sends it when the gap ends.
    private var lastMoveNs = 0L          // when a packet last carried a new finger position
    private var moveFlushPending = false
    private val moveFlush = Runnable {
        synchronized(lock) {
            if (moveFlushPending && active) buildAndInjectLocked()
            moveFlushPending = false
        }
    }
    // Measuring only, both off unless switched on over adb (setprop log.tag.<tag> DEBUG), read at each first touch:
    // GPMMove logs how old a move is when handled; GPBuffered goes back to Android's normal delivery to compare.
    private var moveStats = false
    private val moveAges = ArrayList<Float>(2048)
    private var moveEvents = 0
    private var moveLogMs = 0L

    // ── GPM: native touch→handle latency (the segment JS GPM can no longer see) ──
    private val gpmSamples = ArrayList<Float>(512)
    private var gpmLastLog = 0L

    // ── Visual feedback → JS, coalesced to one evaluateJavascript per frame ──
    private val visScheduled = java.util.concurrent.atomic.AtomicBoolean(false)
    private val visHeldCustom = LinkedHashSet<String>()
    private val visHeldStd = LinkedHashSet<String>()
    private val visCallback = Choreographer.FrameCallback {
        visScheduled.set(false)
        pushVisuals()
    }
    // pushVisuals scratch + last-pushed state. Only ever touched from visCallback
    // (the Choreographer frame callback, UI thread), so these need no lock of their
    // own — `lock` is now taken ONLY for the snapshot copy, never for the JSON build.
    private val curHeldCustom = LinkedHashSet<String>()
    private val curHeldStd = LinkedHashSet<String>()
    private val lastHeldCustom = LinkedHashSet<String>()
    private val lastHeldStd = LinkedHashSet<String>()
    // NaN so the very first frame always compares unequal and pushes.
    private var lastLt = Float.NaN; private var lastRt = Float.NaN
    private var lastLx = Float.NaN; private var lastLy = Float.NaN
    private var lastRx = Float.NaN; private var lastRy = Float.NaN
    private var lastMode = ' '
    // Touchpad finger animation: [fingerX, fingerY, stickX, stickY] per ACTIVE pad (8 at most).
    // Preallocated and compared in place, like the rest of pushVisuals — no allocation per frame.
    private val padIds = arrayOfNulls<String>(8)
    private val padVals = FloatArray(32)
    private var padN = 0
    private val lastPadIds = arrayOfNulls<String>(8)
    private val lastPadVals = FloatArray(32)
    private var lastPadN = 0

    // ── The pad's own thread (2026-12-23) ──
    // Touches, Turbo presses, the touchpad's easing and delayed finger moves all run here, so none of them waits while
    // the main thread draws the page. The window that brings the touches here is in TouchWindow.kt.
    private val touchThread = android.os.HandlerThread("touch", android.os.Process.THREAD_PRIORITY_URGENT_DISPLAY).apply { start() }
    private val touchHandler = android.os.Handler(touchThread.looper)
    private val touchWindow = TouchWindow(activity, touchHandler, ::handleTouch)
    private var touchWindowAllowed = true      // the page can switch it off (app-config from the server)

    private val ui = android.os.Handler(android.os.Looper.getMainLooper())
    private val showTouchWindow = Runnable {
        // Measuring only: "setprop log.tag.GPTouchMain DEBUG" keeps touches on the main thread, to compare.
        if (active && !hostPaused && touchWindowAllowed &&
            !android.util.Log.isLoggable("GPTouchMain", android.util.Log.DEBUG)) touchWindow.show()
    }

    /** UI thread. The window comes up a moment after the pad: while the pad opens, its animation needs the phone (putting the
     *  window up right then cost the opening about one frame), and the page switches the pad on, off and on again.
     *  Until the window is there, touches reach `overlay` on the main thread, as they always did. */
    private fun openTouchWindow() { ui.removeCallbacks(showTouchWindow); ui.postDelayed(showTouchWindow, WINDOW_DELAY_MS) }
    private fun closeTouchWindow() { ui.removeCallbacks(showTouchWindow); touchWindow.hide() }

    /** UI thread. The activity is going away: the window first, then its thread. */
    fun destroy() { touchWindow.removeNow(); touchThread.quitSafely() }

    /** Invisible full-screen touch layer in the app's own window, above the WebView in gameContainer. Used whenever the
     *  touch window is not there. */
    val overlay: View = @SuppressLint("ViewConstructor") object : View(activity) {
        init {
            setWillNotDraw(true)
            visibility = View.GONE
        }
        override fun performClick(): Boolean { super.performClick(); return true }
        override fun onTouchEvent(ev: MotionEvent): Boolean = handleTouch(this, ev)
    }

    // ═══════════════════════════ Bridge entry points ═══════════════════════════

    /** What the last setGeometry was built from (matrix + widgets + stick feel). */
    private var lastGeometrySig: String? = null

    /** Parse + store the pad geometry JS published.
     *
     *  Clears in-flight touches ONLY when the pad itself changed (widgets, screen matrix or stick
     *  feel). A re-send of the same pad — e.g. because an exclusion rect moved — just swaps the
     *  exclusions and keeps every held finger. Until 2026-10-01 every call cleared: the 1.4.6 time
     *  chip re-sent the geometry once a minute, and a held LT (an F1 accelerator) dropped each time. */
    fun setGeometry(json: String) {
        val o = JSONObject(json)
        touchWindowAllowed = o.optBoolean("touchWindow", true)   // also for a pad that did not change
        val sig = buildString {
            append(o.optJSONArray("matrix")?.toString()); append('|')
            append(o.optJSONArray("widgets")?.toString()); append('|')
            append(o.optString("stickMode")); append('|')
            append(o.optBoolean("stickFollow", true)); append('|')
            append(o.optDouble("curveExp", 1.0)); append('|')
            append(o.optDouble("rightGain", 1.0)); append('|')
            append(o.optDouble("antiDz", 0.0))
        }
        if (sig == lastGeometrySig && haveMatrix) {
            val exArr = o.optJSONArray("exclusions") ?: JSONArray()
            val ex = FloatArray(exArr.length() * 4)
            for (i in 0 until exArr.length()) {
                val r = exArr.getJSONObject(i)
                ex[i * 4] = r.getDouble("x").toFloat(); ex[i * 4 + 1] = r.getDouble("y").toFloat()
                ex[i * 4 + 2] = r.getDouble("w").toFloat(); ex[i * 4 + 3] = r.getDouble("h").toFloat()
            }
            synchronized(lock) {
                exclusions = ex
                dpr = o.optDouble("dpr", dpr.toDouble()).toFloat().coerceAtLeast(0.1f)
                hapticsEnabled = o.optBoolean("hapticsEnabled", hapticsEnabled)
            }
            return
        }
        val m = o.getJSONArray("matrix")
        val a = m.getDouble(0).toFloat(); val b = m.getDouble(1).toFloat()
        val c = m.getDouble(2).toFloat(); val d = m.getDouble(3).toFloat()
        val e = m.getDouble(4).toFloat(); val f = m.getDouble(5).toFloat()
        val det = a * d - b * c
        val exArr = o.optJSONArray("exclusions") ?: JSONArray()
        val ex = FloatArray(exArr.length() * 4)
        for (i in 0 until exArr.length()) {
            val r = exArr.getJSONObject(i)
            ex[i * 4] = r.getDouble("x").toFloat(); ex[i * 4 + 1] = r.getDouble("y").toFloat()
            ex[i * 4 + 2] = r.getDouble("w").toFloat(); ex[i * 4 + 3] = r.getDouble("h").toFloat()
        }
        val wArr = o.getJSONArray("widgets")
        val ws = ArrayList<Widget>(wArr.length())
        for (i in 0 until wArr.length()) {
            val w = wArr.getJSONObject(i)
            val kind = when (w.getString("k")) {
                "dpad" -> K_DPAD; "stick" -> K_STICK; "trig" -> K_TRIG; "mode" -> K_MODE; "pad" -> K_PAD; else -> K_BTN
            }
            val bitsObj = if (kind == K_DPAD) w.getJSONObject("bits") else null
            val visObj = if (kind == K_DPAD) w.getJSONObject("vis") else null
            ws.add(Widget(
                kind = kind,
                x = w.getDouble("x").toFloat(), y = w.getDouble("y").toFloat(),
                r = w.optDouble("r", 0.0).toFloat(),
                w = w.optDouble("w", 0.0).toFloat(), h = w.optDouble("h", 0.0).toFloat(),
                rect = w.optString("shape") == "rect",
                bits = w.optInt("bits", 0),
                bitsUp = bitsObj?.optInt("up") ?: 0, bitsDown = bitsObj?.optInt("down") ?: 0,
                bitsLeft = bitsObj?.optInt("left") ?: 0, bitsRight = bitsObj?.optInt("right") ?: 0,
                vis = w.optString("vis", ""),
                visUp = visObj?.optString("up") ?: "", visDown = visObj?.optString("down") ?: "",
                visLeft = visObj?.optString("left") ?: "", visRight = visObj?.optString("right") ?: "",
                which = (w.optString("which", "L").firstOrNull() ?: 'L'),
                sideLeft = w.optString("side") == "L",
                digital = w.optBoolean("digital", false),
                std = w.optBoolean("std", false),
                mode = (w.optString("mode", "L").firstOrNull() ?: 'L'),
                hap = w.optString("hap", ""),
                round = kind == K_PAD && w.optBoolean("round", false),
                turbo = (kind == K_BTN || kind == K_TRIG) && w.optBoolean("turbo", false),
                padMath = if (kind == K_PAD) TouchpadMath(
                    w.optString("feel", ""), w.optString("release", ""), w.optDouble("sens", 1.0)) else null
            ))
        }
        synchronized(lock) {
            widgets = ws.toTypedArray()
            exclusions = ex
            dpr = o.optDouble("dpr", 1.0).toFloat().coerceAtLeast(0.1f)
            if (det != 0f) {
                ia = d / det; ib = -b / det; ic = -c / det; id = a / det
                ie = (c * f - d * e) / det; iff = (b * e - a * f) / det
                haveMatrix = true
            } else haveMatrix = false
            stickMode = (o.optString("stickMode", stickMode.toString()).firstOrNull() ?: 'L')
            stickFollow = o.optBoolean("stickFollow", stickFollow)
            // Clamped: below 1 would amplify near-centre movement (twitchier than
            // linear, never what anyone wants here); above 3 is unusable.
            curveExp = o.optDouble("curveExp", curveExp.toDouble()).toFloat().coerceIn(1f, 3f)
            rightGain = StickMath.clampGain(o.optDouble("rightGain", rightGain.toDouble()).toFloat())
            antiDz = StickMath.clampAntiDz(o.optDouble("antiDz", antiDz.toDouble()).toFloat())
            hapticsEnabled = o.optBoolean("hapticsEnabled", hapticsEnabled)
            clearAllInputLocked()
        }
        lastGeometrySig = sig   // only once the new pad is fully in place
        touchWindow.align()
        scheduleVisuals()
    }

    /** Hand touch ownership to (or take it back from) the overlay. UI thread only. */
    fun setActive(on: Boolean) {
        synchronized(lock) {
            if (active == on) return
            active = on
            clearAllInputLocked()
            buildAndInjectLocked()   // neutral frame so nothing can stay held across the switch
        }
        overlay.visibility = if (on) View.VISIBLE else View.GONE
        if (on) openTouchWindow() else closeTouchWindow()
        if (on) android.util.Log.i("GPM", "native input path ACTIVE (widgets=${widgets.size})")
        else android.util.Log.i("GPM", "native input path inactive")
        scheduleVisuals()
    }

    /** Gyro settings from JS (pushed on every change; cheap). */
    fun setGyroConfig(json: String) {
        try {
            val o = JSONObject(json)
            gyroOn = o.optBoolean("on", false)
            gyroMode3d = o.optString("mode") == "3d"
            gyroSensDeg = max(1.0, o.optDouble("sens", 45.0)).toFloat()
            // Keep the fusion filters' speed term proportional to this range. Without it
            // wheel mode (900deg lock-to-lock vs the 45deg default) drove the adaptive
            // cutoff to ~453Hz against a 200Hz sample rate, turning the One Euro filter
            // into a pass-through — which is what made multi-turn steering feel notchy.
            activity.setGyroFullLock(gyroSensDeg.toDouble())
            gyroDzDeg = max(0.0, o.optDouble("dz", 0.0)).toFloat()
            // Restored CALIBRATE zero (App.tsx readGyroZero). Without this the native
            // zero stayed at 0,0 = "phone perfectly flat" on every launch, so opening
            // the controller at any natural holding angle deflected the stick before
            // the user touched anything. Guarded on has(): an older JS bundle that
            // doesn't send these must leave the current zero alone rather than
            // silently re-zeroing to flat.
            if (o.has("zx")) { gyroZeroX = o.optDouble("zx", 0.0).toFloat(); wheelLastDelta = Float.NaN }
            if (o.has("zy")) gyroZeroY = o.optDouble("zy", 0.0).toFloat()
            gyroThrottle = o.optBoolean("throttle", false)
            gyroHaptic = o.optBoolean("haptic", false)
            hapticsEnabled = o.optBoolean("hapticsEnabled", true)
            // Automatic gyro idle detection (#2). The flag lives on the Activity
            // because the detector runs there (onSensorChanged, where the raw
            // up-vector is available); default ON to match the JS default.
            activity.gyroIdleDetectEnabled = o.optBoolean("idleDetect", true)
        } catch (e: Exception) { android.util.Log.e("NIN", "gyro config parse failed", e) }
        // Re-send at once: switching gyro off (or changing its range or zero) must reach the PC now, not at the
        // next touch — the keep-alive would otherwise keep holding the old tilt.
        synchronized(lock) { if (active) buildAndInjectLocked() }
    }

    /** Zero the tilt at the current hold — native twin of useGyro's calibrate(). */
    fun calibrate(): String = synchronized(lock) {
        val sample = activity.gyroCalibrationSnapshot()
        gyroZeroX = sample.first
        gyroZeroY = sample.second
        wheelLastDelta = Float.NaN
        JSONObject().put("x", gyroZeroX.toDouble()).put("y", gyroZeroY.toDouble()).toString()
    }

    /**
     * ~200 Hz up-call from MainActivity.onSensorChanged (sensor thread). While the
     * native path owns input and gyro is on, every fused sample rebuilds + injects
     * the payload — gyro cadence is decoupled from both the WebView AND the display
     * refresh. The C++ memcmp suppresses sends when the quantized bytes are equal.
     */
    fun onGyroSample() {
        if (!active || !gyroOn) return
        synchronized(lock) {
            if (!active) return
            buildAndInjectLocked()
        }
    }

    private fun gyroFresh(): Boolean = !hostPaused && activity.gyroSampleAgeMs() < GYRO_STALE_MS

    /** App paused (shade, pop-up, lock screen): let go of every touch, drop gyro, send neutral. */
    fun onHostPaused() {
        hostPaused = true
        touchWindow.removeNow()   // first, so no finger can press anything after the release below
        synchronized(lock) {
            releaseAllLocked()
            // A released touchpad eases home on frame callbacks, which stop while paused: centre it now.
            for (w in widgets) { w.padMath?.reset(); w.padFull = false }
            wheelLastDelta = Float.NaN
            if (active) buildAndInjectLocked()
        }
        scheduleVisuals()
    }

    fun onHostResumed() {
        hostPaused = false
        if (active) openTouchWindow()
    }

    /** Rebuild once samples have gone stale, so a gyro value is never left inside the keep-alive. */
    private fun ensureGyroWatchdog() {
        if (gyroWatchdogScheduled) return
        gyroWatchdogScheduled = true
        touchHandler.postDelayed({
            synchronized(lock) {
                gyroWatchdogScheduled = false
                if (!active || !lastBuildHadGyro) return@synchronized
                if (gyroFresh()) ensureGyroWatchdog() else buildAndInjectLocked()
            }
        }, GYRO_STALE_MS.toLong() + 50L)
    }

    // ═══════════════════════════ Touch handling ═══════════════════════════

    private var immediateMoves = false

    /** Ask Android not to hold this gesture's moves for the next screen refresh. On the thread the touch came in on. */
    private fun requestImmediateMoves(from: View, ev: MotionEvent) {
        if (ev.actionMasked == MotionEvent.ACTION_POINTER_DOWN) return
        immediateMoves = true
        if (!android.util.Log.isLoggable("GPBuffered", android.util.Log.DEBUG)) from.requestUnbufferedDispatch(ev)
    }

    /** Send the new finger position now, or when MOVE_MIN_GAP_NS has passed since the last one went out. Gyro samples and
     *  button presses do not count (2026-12-23): with the gyro on they pushed every stick move back by up to 4 ms. */
    private fun sendMoveLocked() {
        val wait = MOVE_MIN_GAP_NS - (System.nanoTime() - lastMoveNs)
        if (wait <= 0) buildAndInjectLocked(moved = true)
        else if (!moveFlushPending) {
            moveFlushPending = true
            touchHandler.postDelayed(moveFlush, (wait + 999_999L) / 1_000_000L)
        }
    }

    /** A touch, from the touch window (touch thread) or from `overlay` (main thread). `active`, the pad's shape and every
     *  finger are read again under the lock: the main thread may close or swap the pad at any moment. */
    private fun handleTouch(from: View, ev: MotionEvent): Boolean {
        if (!active) return false
        if (ev.actionMasked == MotionEvent.ACTION_DOWN) immediateMoves = false
        when (ev.actionMasked) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> {
                val idx = ev.actionIndex
                val pid = ev.getPointerId(idx)
                val primary = ev.actionMasked == MotionEvent.ACTION_DOWN
                if (primary) moveStats = android.util.Log.isLoggable("GPMMove", android.util.Log.DEBUG)
                // GPM: hardware/OS event time → this handler (the native replacement
                // for JS GPM's touch→dispatch segment).
                if (moveStats) gpmSample((SystemClock.uptimeMillis() - ev.eventTime).toFloat())
                synchronized(lock) {
                    if (!active) return false
                    val cssX = ev.getX(idx) / dpr; val cssY = ev.getY(idx) / dpr
                    // HUD exclusion rects (css px): decline the primary gesture so the
                    // WebView receives it natively.
                    if (primary && inExclusion(cssX, cssY)) return false
                    val hit = if (haveMatrix) hitTest(designX(cssX, cssY), designY(cssX, cssY)) else null
                    if (hit == null) {
                        if (primary) return false        // whole gesture → WebView
                        // Merged pointer we can't decline: remember it and replay as a
                        // synthetic tap on release so HUD taps work mid-play.
                        val b = Binding(FWD_WIDGET, from)
                        b.fwdCssX = cssX; b.fwdCssY = cssY; b.fwdDownMs = SystemClock.uptimeMillis()
                        bindings[pid] = b
                        return true
                    }
                    val b = Binding(hit, from)
                    // useStick/DpadBase own ONE pointer (pid guard) — a second finger
                    // on the same stick/d-pad is ignored, never a second driver.
                    if ((hit.kind == K_STICK || hit.kind == K_DPAD || hit.kind == K_PAD) &&
                        bindings.values.any { it.widget === hit && !it.inert }) {
                        b.inert = true
                        bindings[pid] = b
                    } else {
                        bindings[pid] = b
                        pressLocked(b, designX(cssX, cssY), designY(cssX, cssY), ev.eventTime)
                        buildAndInjectLocked()
                    }
                }
                // Lasts until the last finger lifts. Android ignores the request on a second finger's touch
                // (ACTION_POINTER_DOWN), so ACTION_MOVE asks again below.
                requestImmediateMoves(from, ev)
                scheduleVisuals()
                return true
            }
            MotionEvent.ACTION_MOVE -> {
                if (!immediateMoves) requestImmediateMoves(from, ev)
                if (moveStats) moveSample(ev)
                var changed = false
                synchronized(lock) {
                    for (i in 0 until ev.pointerCount) {
                        val b = bindings[ev.getPointerId(i)] ?: continue
                        val cssX = ev.getX(i) / dpr; val cssY = ev.getY(i) / dpr
                        if (b.widget === FWD_WIDGET) {
                            if (hypot((cssX - b.fwdCssX).toDouble(), (cssY - b.fwdCssY).toDouble()) > 24) b.fwdMoved = true
                            continue
                        }
                        if (b.inert) continue
                        if (b.widget.kind == K_PAD && b.widget.padMath?.feel == "speed") {
                            // Too soon to measure a speed: skip it, the next sample covers the same distance.
                            if (ev.eventTime - b.padMoveT < PAD_MIN_GAP_MS) continue
                            b.padMoveT = ev.eventTime
                        }
                        if (moveLocked(b, designX(cssX, cssY), designY(cssX, cssY), ev.eventTime)) changed = true
                    }
                    if (changed) sendMoveLocked()
                }
                if (changed) scheduleVisuals()
                return true
            }
            MotionEvent.ACTION_POINTER_UP, MotionEvent.ACTION_UP -> {
                val pid = ev.getPointerId(ev.actionIndex)
                var fwd: Binding? = null
                synchronized(lock) {
                    if (!active) return true         // closed a moment ago: everything was let go then
                    val b = bindings.remove(pid)
                    if (b != null) {
                        if (b.widget === FWD_WIDGET) fwd = b
                        else if (!b.inert) releaseLocked(b, cancelled = false)
                    }
                    if (ev.actionMasked == MotionEvent.ACTION_UP) releaseAllLocked(from)   // last finger up: nothing may stay held
                    buildAndInjectLocked()
                }
                fwd?.let { forwardTap(it) }
                scheduleVisuals()
                return true
            }
            MotionEvent.ACTION_CANCEL -> {
                synchronized(lock) {
                    if (!active) return true
                    releaseAllLocked(from)
                    buildAndInjectLocked()
                }
                scheduleVisuals()
                return true
            }
        }
        return true
    }

    private fun inExclusion(cssX: Float, cssY: Float): Boolean {
        val ex = exclusions
        var i = 0
        while (i < ex.size) {
            if (cssX >= ex[i] && cssX <= ex[i] + ex[i + 2] && cssY >= ex[i + 1] && cssY <= ex[i + 1] + ex[i + 3]) return true
            i += 4
        }
        return false
    }

    private fun designX(cssX: Float, cssY: Float) = ia * cssX + ic * cssY + ie
    private fun designY(cssX: Float, cssY: Float) = ib * cssX + id * cssY + iff

    /** Topmost widget containing the design-space point (render order = z order). */
    private fun hitTest(px: Float, py: Float): Widget? {
        val ws = widgets
        for (i in ws.indices.reversed()) {
            val w = ws[i]
            val inside = when (w.kind) {
                K_BTN -> if (w.rect) (px >= w.x - w.w / 2 && px <= w.x + w.w / 2 && py >= w.y - w.h / 2 && py <= w.y + w.h / 2)
                         else hypot((px - w.x).toDouble(), (py - w.y).toDouble()) <= w.r
                K_TRIG -> (px >= w.x - w.w / 2 && px <= w.x + w.w / 2 && py >= w.y - w.h / 2 && py <= w.y + w.h / 2)
                K_PAD -> TouchpadMath.contains(w.round, w.x, w.y, w.w, w.h, px, py)   // rectangle or circle
                else -> hypot((px - w.x).toDouble(), (py - w.y).toDouble()) <= w.r   // dpad/stick/mode = circle
            }
            if (inside) return w
        }
        return null
    }

    // ── Press / move / release semantics — mirrors Widgets.tsx exactly ──

    private fun pressLocked(b: Binding, px: Float, py: Float, t: Long = SystemClock.uptimeMillis()) {
        val w = b.widget
        when (w.kind) {
            K_PAD -> {
                // Landing never deflects the stick (TouchpadMath.down); the finger only starts to
                // push once it slides. One soft tick on landing, like any other widget.
                w.padMath?.down(px.toDouble(), py.toDouble(), t)
                if (w.vis.isNotEmpty()) visHeldCustom.add(w.vis)
                haptic(w.hap)
                ensurePadTicker()
            }
            K_BTN -> {
                if (w.vis.isNotEmpty()) visHeldCustom.add(w.vis)
                haptic(w.hap)
            }
            K_DPAD -> {
                applyDpadLocked(b, px, py)   // fires the per-direction haptic itself
            }
            K_STICK -> {
                // useStick.onDown: pos stays neutral until the first move (the down
                // alone must not deflect the stick).
                b.stickLeft = if (w.which == 'H') stickMode == 'L' else w.which == 'L'
                // Anchor the stick to where the thumb actually landed. With the origin
                // pinned to the widget centre, the first move event reported a real
                // deflection the user never made: landing 20 design units off centre
                // gives (20 - 4.8) / 55.2 ~= 27%, and even ~1.2mm gives ~9%. In a
                // driving game that reads as the car twitching the instant you touch
                // the stick.
                // Clamp: half the knob travel (30 units, ~3.7mm), and never more than
                // the widget's own radius. That comfortably covers a real thumb-landing
                // offset while keeping the knob rendered near its base ring. NOTE it is
                // deliberately NOT (w.r - STICK_MAX_R): the default lstick has r=56
                // against STICK_MAX_R=60, so that formula collapses to 0 and silently
                // disables this on the most-used stick. MUST match Widgets.tsx.
                if (stickFollow) {
                    val maxOff = min(w.r, STICK_MAX_R * 0.5f)
                    val odx = px - w.x; val ody = py - w.y
                    val od = hypot(odx.toDouble(), ody.toDouble()).toFloat()
                    if (od > maxOff && od > 0f) {
                        b.ox = w.x + odx / od * maxOff; b.oy = w.y + ody / od * maxOff
                    } else {
                        b.ox = px; b.oy = py
                    }
                } else {
                    b.ox = w.x; b.oy = w.y
                }
                if (w.vis.isNotEmpty()) visHeldCustom.add(w.vis)
                haptic(w.hap)
            }
            K_TRIG -> {
                val fill = if (w.digital) 1f else max(0.06f, trigFillAt(w, py))
                if (w.sideLeft) ltFill = fill else rtFill = fill
                if (w.vis.isNotEmpty()) { if (w.std) visHeldStd.add(w.vis) else visHeldCustom.add(w.vis) }
                haptic(w.hap)
            }
            K_MODE -> {
                stickMode = w.mode
                haptic(w.hap)
            }
        }
        rebuildMaskLocked()
    }

    private fun moveLocked(b: Binding, px: Float, py: Float, t: Long = SystemClock.uptimeMillis()): Boolean {
        val w = b.widget
        when (w.kind) {
            K_PAD -> {
                val m = w.padMath ?: return false
                val changed = m.move(px.toDouble(), py.toDouble(), t)
                if (changed) padEdgeHaptic(w, m)
                return changed
            }
            K_DPAD -> return applyDpadLocked(b, px, py)
            K_STICK -> {
                // Origin captured at press: the widget centre when stickFollow is off,
                // the (clamped) touch-down point when it is on. Was w.x/w.y outright.
                val dx = px - b.ox; val dy = py - b.oy
                val dist = hypot(dx.toDouble(), dy.toDouble()).toFloat()
                val r = min(dist, STICK_MAX_R)
                val nx = if (dist > 0f) dx / dist * r else 0f
                val ny = if (dist > 0f) dy / dist * r else 0f
                // Subtle rim tick, once per full deflection (useStick.onMove).
                val onRim = dist >= STICK_MAX_R - 0.5f
                if (onRim && !b.atRim) haptic("tick")
                b.atRim = onRim
                if (b.stickLeft) { lsX = nx; lsY = ny } else { rsX = nx; rsY = ny }
                return true
            }
            K_TRIG -> {
                if (w.digital) return false
                val fill = trigFillAt(w, py)
                if (w.sideLeft) { if (fill != ltFill) { ltFill = fill; return true } }
                else { if (fill != rtFill) { rtFill = fill; return true } }
                return false
            }
        }
        return false
    }

    /** Android took the touches away (a call, a system swipe, the app paused): let go of every finger, or only of those
     *  that came in through one touch layer. Each finger leaves the list BEFORE its release, because the button bits are
     *  rebuilt from the list: the other way round left a held button pressed on the PC (fixed 2026-12-23). */
    private fun releaseAllLocked(from: View? = null) {
        val all = bindings.values.iterator()
        while (all.hasNext()) {
            val b = all.next()
            if (from != null && b.from !== from) continue
            all.remove()
            if (b.widget !== FWD_WIDGET && !b.inert) releaseLocked(b, cancelled = true)
        }
    }

    private fun releaseLocked(b: Binding, cancelled: Boolean) {
        val w = b.widget
        when (w.kind) {
            K_PAD -> {
                // A cancelled gesture must not glide: the touch was taken away, not lifted.
                if (cancelled) w.padMath?.reset() else w.padMath?.up(SystemClock.uptimeMillis())
                w.padFull = false
                if (w.vis.isNotEmpty()) visHeldCustom.remove(w.vis)
                ensurePadTicker()               // a "glide" release still has to ease home
            }
            K_BTN -> { if (w.vis.isNotEmpty()) visHeldCustom.remove(w.vis) }
            K_DPAD -> {
                b.dirUp = false; b.dirDown = false; b.dirLeft = false; b.dirRight = false
                visHeldCustom.remove(w.visUp); visHeldCustom.remove(w.visDown)
                visHeldCustom.remove(w.visLeft); visHeldCustom.remove(w.visRight)
            }
            K_STICK -> {
                if (b.stickLeft) { lsX = 0f; lsY = 0f } else { rsX = 0f; rsY = 0f }
                b.atRim = false
                if (w.vis.isNotEmpty()) visHeldCustom.remove(w.vis)
            }
            K_TRIG -> {
                if (w.sideLeft) ltFill = 0f else rtFill = 0f
                if (w.vis.isNotEmpty()) { if (w.std) visHeldStd.remove(w.vis) else visHeldCustom.remove(w.vis) }
            }
        }
        rebuildMaskLocked()
        // Two-stage press+release feel (Widgets.tsx releaseHaptic) — pointerup only,
        // never on cancel; mode selectors don't give a release tick in JS either.
        // A touchpad is swiped again and again: one soft tick on landing is enough, a release click on
        // every lift would double the buzzing (the page path omits it too: see the Touchpad in App.tsx).
        if (!cancelled && w.kind != K_MODE && w.kind != K_PAD) haptic("buttonRelease")
    }

    /** Strict 4-way d-pad: single nearest cardinal, inner 28% deadzone (DpadBase.dirsAt). */
    private fun applyDpadLocked(b: Binding, px: Float, py: Float): Boolean {
        val w = b.widget
        val dx = px - w.x; val dy = py - w.y
        var u = false; var d = false; var l = false; var r = false
        if (hypot(dx.toDouble(), dy.toDouble()) >= w.r * 0.28f) {
            val a = Math.toDegrees(Math.atan2(dy.toDouble(), dx.toDouble()))
            when {
                a >= -45 && a < 45 -> r = true
                a >= 45 && a < 135 -> d = true
                a >= 135 || a < -135 -> l = true
                else -> u = true
            }
        }
        if (u == b.dirUp && d == b.dirDown && l == b.dirLeft && r == b.dirRight) return false
        // dn() edge per NEW direction — this is where the JS wrapper fires its haptic.
        if ((u && !b.dirUp) || (d && !b.dirDown) || (l && !b.dirLeft) || (r && !b.dirRight)) haptic(w.hap)
        b.dirUp = u; b.dirDown = d; b.dirLeft = l; b.dirRight = r
        if (u) visHeldCustom.add(w.visUp) else visHeldCustom.remove(w.visUp)
        if (d) visHeldCustom.add(w.visDown) else visHeldCustom.remove(w.visDown)
        if (l) visHeldCustom.add(w.visLeft) else visHeldCustom.remove(w.visLeft)
        if (r) visHeldCustom.add(w.visRight) else visHeldCustom.remove(w.visRight)
        rebuildMaskLocked()
        return true
    }

    private fun trigFillAt(w: Widget, py: Float): Float {
        val top = w.y - w.h / 2
        return ((top + w.h - py) / w.h).coerceIn(0f, 1f)
    }

    /** Mask = union over live bindings (same semantics as JS rebuilding from held sets). */
    private fun rebuildMaskLocked() {
        var m = 0
        for (b in bindings.values) {
            val w = b.widget
            when (w.kind) {
                K_BTN -> m = m or w.bits
                K_DPAD -> {
                    if (b.dirUp) m = m or w.bitsUp
                    if (b.dirDown) m = m or w.bitsDown
                    if (b.dirLeft) m = m or w.bitsLeft
                    if (b.dirRight) m = m or w.bitsRight
                }
            }
        }
        buttonsMask = m
    }

    // ── Turbo ticker (2.2.0) ──
    // A held finger sends no touch events, so while any Turbo widget is held this re-builds the packet at
    // each half-period edge. The first press goes out at once (phase 0 = down); nothing runs when idle.
    private var turboStartMs = 0L
    private var turboTickScheduled = false
    private val turboTick = Runnable {
        synchronized(lock) {
            turboTickScheduled = false
            if (active && turboStartMs != 0L) buildAndInjectLocked()
        }
    }

    /** Called with the lock held, from buildAndInjectLocked: arm the next half-period edge. */
    private fun ensureTurboTicker() {
        if (turboTickScheduled) return
        turboTickScheduled = true
        val into = (SystemClock.uptimeMillis() - turboStartMs) % TURBO_HALF_MS
        touchHandler.postDelayed(turboTick, TURBO_HALF_MS - into + 1)
    }

    // ── Touchpad ticker ──
    // A finger that stops moving sends no more touch events, but the "speed" feel must still bring
    // the stick back to centre, and a "glide" release must still ease home. So while any pad is
    // active a frame callback ticks it (vsync-aligned, nothing runs once every pad is idle).
    private var padTickScheduled = false
    private val padTickCallback = Choreographer.FrameCallback {
        padTickScheduled = false
        var anyActive = false
        var changed = false
        synchronized(lock) {
            if (active) {
                val now = SystemClock.uptimeMillis()
                for (w in widgets) {
                    val m = w.padMath ?: continue
                    if (!m.active) continue
                    if (m.tick(now)) { changed = true; padEdgeHaptic(w, m) }
                    if (m.active) anyActive = true
                }
                if (changed) buildAndInjectLocked()
            }
        }
        if (changed) scheduleVisuals()
        if (anyActive) ensurePadTicker()
    }

    /** Start the ticker if it is not already running. Safe from any thread. */
    private fun ensurePadTicker() {
        touchHandler.post {                       // the frame clock belongs to the thread that asks for it
            if (!padTickScheduled) {
                padTickScheduled = true
                Choreographer.getInstance().postFrameCallback(padTickCallback)
            }
        }
    }

    /** One soft tick each time a pad's push arrives at the stick's stop (re-armed once it eases off). */
    private fun padEdgeHaptic(w: Widget, m: TouchpadMath) {
        val mag = hypot(m.x, m.y) / TouchpadMath.STICK_R
        if (mag >= 0.98 && !w.padFull) { w.padFull = true; haptic("tick") }
        else if (mag < 0.9) w.padFull = false
    }

    private fun clearAllInputLocked() {
        bindings.clear()
        for (w in widgets) { w.padMath?.reset(); w.padFull = false }
        buttonsMask = 0
        ltFill = 0f; rtFill = 0f
        lsX = 0f; lsY = 0f; rsX = 0f; rsY = 0f
        visHeldCustom.clear(); visHeldStd.clear()
        gyroWasMax = false
    }

    // ═══════════════════════════ Payload build ═══════════════════════════

    private fun buildAndInjectLocked(moved: Boolean = false) {
        if (moved || moveFlushPending) lastMoveNs = System.nanoTime()
        moveFlushPending = false             // this packet already carries the newest finger position
        val p = payload
        // [0..7] timestamp + [16..19] authToken: the C++ TX thread stamps both on
        // every send — leave zeroed.
        p.fill(0)
        // Turbo (2.2.0): a held Turbo button/trigger is let go for every other TURBO_HALF_MS, so the game
        // sees ~12 presses a second. A bit also held by a normal (non-Turbo) widget stays down.
        var turboBits = 0; var normalBits = 0; var turboL = false; var turboR = false
        for (b in bindings.values) {
            val w = b.widget
            if (w.kind == K_BTN) { if (w.turbo) turboBits = turboBits or w.bits else normalBits = normalBits or w.bits }
            else if (w.kind == K_TRIG && w.turbo) { if (w.sideLeft) turboL = true else turboR = true }
        }
        val anyTurbo = turboBits != 0 || turboL || turboR
        val nowMs = SystemClock.uptimeMillis()
        if (anyTurbo) { if (turboStartMs == 0L) turboStartMs = nowMs; ensureTurboTicker() } else turboStartMs = 0L
        val turboUp = anyTurbo && ((nowMs - turboStartMs) / TURBO_HALF_MS) % 2L == 1L
        val mask = if (turboUp) buttonsMask and (turboBits and normalBits.inv()).inv() else buttonsMask
        p[8] = (mask and 0xFF).toByte()
        p[9] = ((mask shr 8) and 0xFF).toByte()
        p[10] = if (turboUp && turboL) 0 else trigByte(ltFill)
        p[11] = if (turboUp && turboR) 0 else trigByte(rtFill)

        // Stick radial deadzone (App.tsx processStick), normalized -1..1.
        var lsXn: Float; var lsYn: Float; var rsXn: Float; var rsYn: Float
        run {
            val (x, y) = radialDeadzone(lsX, lsY); lsXn = x; lsYn = y
        }
        run {
            // Touchpads push the right stick too: summed with the real stick, then held inside its
            // circle (mirror of the page's packet builder in App.tsx).
            var rx = rsX; var ry = rsY
            var padOn = false
            for (w in widgets) {
                val m = w.padMath ?: continue
                if (m.x != 0.0 || m.y != 0.0) { rx += m.x.toFloat(); ry += m.y.toFloat(); padOn = true }
            }
            val rm = hypot(rx.toDouble(), ry.toDouble()).toFloat()
            if (rm > STICK_MAX_R) { rx = rx / rm * STICK_MAX_R; ry = ry / rm * STICK_MAX_R }
            // A touchpad keeps the 8% dead zone (resting-finger noise; StickMath.PAD_DEADZONE).
            val (x, y) = StickMath.response(rx, ry, rightGain, curveExp, antiDz, if (padOn) StickMath.PAD_DEADZONE else StickMath.DEADZONE)
            rsXn = x; rsYn = y
        }

        // Gyro merged AFTER the deadzone — identical formula + signs to the JS
        // packet builder (racing lsX-gx / throttle lsY-gy; 3d rsX-gx / rsY+gy).
        // Suppressed while the phone is resting flat on a surface (activity's
        // authoritative flat+still detector — see MainActivity.gyroRestingFlat).
        // This is the correct fix for "phone set down walks the PC volume to
        // 100%": it never idles a HELD phone at any angle, only a resting one.
        var hadGyro = false
        // `active`: the "release everything" frame sent when the overlay turns off must carry no tilt.
        if (active && gyroOn && !activity.gyroRestingFlat && gyroFresh()) {
            hadGyro = true
            val deltaX = activity.fusedRollDeg - gyroZeroX
            // Normal tilt represents a pose, not accumulated revolutions. Keeping
            // whole turns here pins the stick after rotating/putting down the phone.
            // Wheel mode keeps continuous multi-turn travel, but counted from the
            // first sample (within half a turn of centre) and then by the shortest
            // step each sample, so a reset turn counter or an old zero can't add a
            // whole turn and lock the wheel.
            val nx = if (activity.wheelModeOn) {
                if (wheelLastDelta.isNaN()) wheelNx = GyroAngle.shortest(deltaX)
                else wheelNx += GyroAngle.shortest(deltaX - wheelLastDelta)
                wheelLastDelta = deltaX
                wheelNx
            } else { wheelLastDelta = Float.NaN; GyroAngle.shortest(deltaX) }
            val ny = activity.fusedPitchDeg - gyroZeroY
            val gateX = if (kotlin.math.abs(nx) < gyroDzDeg) 0f else nx
            val gateY = if (kotlin.math.abs(ny) < gyroDzDeg) 0f else ny
            val gx = (gateX / gyroSensDeg).coerceIn(-1f, 1f)
            val gy = (gateY / gyroSensDeg).coerceIn(-1f, 1f)
            if (!gyroMode3d) {
                lsXn = (lsXn - gx).coerceIn(-1f, 1f)
                if (gyroThrottle) lsYn = (lsYn - gy).coerceIn(-1f, 1f)
            } else {
                rsXn = (rsXn - gx).coerceIn(-1f, 1f)
                rsYn = (rsYn + gy).coerceIn(-1f, 1f)
            }
            // Full-lock tick, once per bottom-out (App.tsx lastGyroHitMax).
            if (gyroHaptic) {
                val isMax = (if (!gyroMode3d) kotlin.math.abs(gx) else max(kotlin.math.abs(gx), kotlin.math.abs(gy))) >= 0.99f
                if (isMax && !gyroWasMax) haptic("tick")
                gyroWasMax = isMax
            }
        }

        // Fine sticks (2.2.0): each axis is 12-bit — the byte goes where it always did,
        // the 4 extra bits ride in p[0..1] (the timestamp's low 16 bits; the C++ TX thread
        // keeps them when it stamps the time) and buttons bit 15 says so. An older OSapp
        // Server ignores bit 15 and reads the byte alone, exactly as before.
        val lx = axis12(lsXn); val ly = axis12(lsYn); val rx = axis12(rsXn); val ry = axis12(rsYn)
        if (!hadGyro) wheelLastDelta = Float.NaN
        lastBuildHadGyro = hadGyro
        if (lastBuildHadGyro) ensureGyroWatchdog()
        p[12] = (lx shr 4).toByte()
        p[13] = (ly shr 4).toByte()
        p[14] = (rx shr 4).toByte()
        p[15] = (ry shr 4).toByte()
        p[0] = ((lx and 0xF) or ((ly and 0xF) shl 4)).toByte()
        p[1] = ((rx and 0xF) or ((ry and 0xF) shl 4)).toByte()
        p[9] = (p[9].toInt() or 0x80).toByte()
        // Throwable, not Exception: a JNI linkage failure raises an Error, and it
        // must never take down the app from the sensor/touch threads.
        try { activity.injectPayload(p) } catch (e: Throwable) { /* engine not loaded */ }
        for (i in dueHaptics.indices) activity.playHapticEvent(dueHaptics[i])
        dueHaptics.clear()
    }

    /** The stick response lives in StickMath.response (unit-tested against the page's stickResponse). */
    private fun radialDeadzone(x: Float, y: Float, gain: Float = 1f): Pair<Float, Float> =
        StickMath.response(x, y, gain, curveExp, antiDz)

    private fun trigByte(fill: Float): Byte {
        val f = min(1f, fill / TRIG_THRESHOLD)
        return (f * 255f).roundToInt().coerceIn(0, 255).toByte()
    }

    /** -1..1 → 12-bit axis, centre 2048, +-2032 (= 127 byte steps x 16). Mirrors wire.rs FINE_SCALE. */
    private fun axis12(norm: Float): Int =
        (2048f + norm * 2032f).roundToInt().coerceIn(16, 4080)

    // ═══════════════════════════ Haptics ═══════════════════════════

    /** Same tiers the JS side uses; gated by the user's haptics toggle. Played right after the packet that is about to be
     *  built (2026-12-23): waking the motor's thread first sometimes let it take the processor core from this touch. */
    private fun haptic(tier: String) {
        if (tier.isEmpty() || !hapticsEnabled) return
        dueHaptics.add(tier)
    }
    private val dueHaptics = ArrayList<String>(4)

    // ═══════════════════════════ Visual feedback → JS ═══════════════════════════

    private fun scheduleVisuals() {
        if (!visScheduled.compareAndSet(false, true)) return      // one already waiting will show this change too
        activity.runOnUiThread { Choreographer.getInstance().postFrameCallback(visCallback) }
    }

    private fun pushVisuals() {
        if (!active) return
        // LATENCY: the JSON build used to sit INSIDE this synchronized block, so once
        // per frame the UI thread held the SAME `lock` that the touch handlers and the
        // ~200Hz gyro inject need — for as long as it took to allocate a JSONObject,
        // two JSONArrays, two list copies, six boxed Doubles and a String. A busy UI
        // thread therefore blocked input on a lock held by view-layer work, which is
        // the mechanism behind the "p95 spike when the UI thread is busy" symptom.
        // The lock now covers only a snapshot: nine field reads and two small set
        // copies (held buttons, typically 0-4 entries).
        val lt: Float; val rt: Float; val lx: Float; val ly: Float
        val rx: Float; val ry: Float; val mode: Char
        synchronized(lock) {
            curHeldCustom.clear(); curHeldCustom.addAll(visHeldCustom)
            curHeldStd.clear();    curHeldStd.addAll(visHeldStd)
            lt = ltFill; rt = rtFill
            lx = lsX; ly = lsY; rx = rsX; ry = rsY
            mode = stickMode
            padN = 0
            for (w in widgets) {
                val m = w.padMath ?: continue
                if (!m.active || padN >= 8) continue
                padIds[padN] = w.vis
                padVals[padN * 4] = m.fingerX.toFloat(); padVals[padN * 4 + 1] = m.fingerY.toFloat()
                padVals[padN * 4 + 2] = m.x.toFloat();   padVals[padN * 4 + 3] = m.y.toFloat()
                padN++
            }
        }
        var padSame = padN == lastPadN
        if (padSame) for (i in 0 until padN * 4) if (padVals[i] != lastPadVals[i]) { padSame = false; break }
        if (padSame) for (i in 0 until padN) if (padIds[i] != lastPadIds[i]) { padSame = false; break }
        // Dedup BEFORE building anything. The old code serialized the whole object and
        // then discarded the string on a match, paying every allocation on every frame
        // even when nothing had changed — which is the common case while a pad is held
        // steady. Comparing the raw values costs no allocation at all.
        if (mode == lastMode && lt == lastLt && rt == lastRt &&
            lx == lastLx && ly == lastLy && rx == lastRx && ry == lastRy && padSame &&
            curHeldCustom == lastHeldCustom && curHeldStd == lastHeldStd) return

        lastLt = lt; lastRt = rt; lastLx = lx; lastLy = ly
        lastRx = rx; lastRy = ry; lastMode = mode
        lastHeldCustom.clear(); lastHeldCustom.addAll(curHeldCustom)
        lastHeldStd.clear();    lastHeldStd.addAll(curHeldStd)

        // Built OUTSIDE the lock. JSONObject/JSONArray are deliberately kept rather
        // than hand-rolling a StringBuilder: widget `vis` ids come from JS-supplied
        // config, so they must keep proper JSON string escaping.
        val o = JSONObject()
        o.put("h", JSONArray(curHeldCustom.toList()))
        o.put("s", JSONArray(curHeldStd.toList()))
        o.put("lt", lt.toDouble()); o.put("rt", rt.toDouble())
        o.put("lx", lx.toDouble()); o.put("ly", ly.toDouble())
        o.put("rx", rx.toDouble()); o.put("ry", ry.toDouble())
        o.put("m", mode.toString())
        // Touchpad animation feed. Sent while any pad is active, plus once more (empty) when the
        // last one goes idle, so the page can fade its finger dot out.
        if (padN > 0 || lastPadN > 0) {
            val p = JSONArray()
            for (i in 0 until padN) {
                p.put(JSONArray().put(padIds[i]).put(padVals[i * 4].toDouble()).put(padVals[i * 4 + 1].toDouble())
                    .put(padVals[i * 4 + 2].toDouble()).put(padVals[i * 4 + 3].toDouble()))
            }
            o.put("p", p)
        }
        lastPadN = padN
        for (i in 0 until padN) lastPadIds[i] = padIds[i]
        System.arraycopy(padVals, 0, lastPadVals, 0, padN * 4)
        activity.evalJs("if(window.__nvis)window.__nvis($o);")
    }

    // ═══════════════════════════ Forward-tap synthesis ═══════════════════════════

    /**
     * A merged pointer that hit no widget (e.g. the GYRO toggle tapped while a
     * stick is held): replay it into the page as a synthetic pointerdown/up +
     * click at the same CSS coords. HUD controls use onPointerDown / onClick,
     * both of which this triggers.
     */
    private fun forwardTap(b: Binding) {
        if (b.fwdMoved) return
        if (SystemClock.uptimeMillis() - b.fwdDownMs > 600) return
        val x = b.fwdCssX; val y = b.fwdCssY
        activity.evalJs(
            "(function(){var e=document.elementFromPoint($x,$y);if(!e)return;" +
            "var o={bubbles:true,cancelable:true,clientX:$x,clientY:$y,pointerId:9999,pointerType:'touch'};" +
            "try{e.dispatchEvent(new PointerEvent('pointerdown',o));}catch(_){}" +
            "try{e.dispatchEvent(new PointerEvent('pointerup',o));}catch(_){}" +
            "try{if(e.click)e.click();}catch(_){}})();"
        )
    }

    // ═══════════════════════════ GPM metrics ═══════════════════════════

    /** How old each finger position is when it reaches us, held-back (historical) ones included. */
    private fun moveSample(ev: MotionEvent) {
        val now = SystemClock.uptimeMillis()
        for (h in 0 until ev.historySize) moveAges.add((now - ev.getHistoricalEventTime(h)).toFloat())
        moveAges.add((now - ev.eventTime).toFloat())
        moveEvents++
        if (moveLogMs == 0L || now - moveLogMs > 10_000) { moveLogMs = now; moveAges.clear(); moveEvents = 0; return }
        if (now - moveLogMs < 5000) return
        val s = moveAges.sorted()
        android.util.Log.i("GPM", "move age: positions=${s.size} deliveries=$moveEvents " +
                "avg=${"%.2f".format(s.sum() / s.size)} p50=${s[s.size / 2]} p95=${s[s.size * 95 / 100]} max=${s.last()}ms " +
                "buffered=${android.util.Log.isLoggable("GPBuffered", android.util.Log.DEBUG)}")
        moveAges.clear(); moveEvents = 0; moveLogMs = now
    }

    private fun gpmSample(ms: Float) {
        if (ms < 0f || ms > 500f) return
        synchronized(gpmSamples) {
            if (gpmSamples.size < 4000) gpmSamples.add(ms)
            val now = SystemClock.uptimeMillis()
            if (gpmLastLog == 0L) gpmLastLog = now
            if (now - gpmLastLog > 5000 && gpmSamples.isNotEmpty()) {
                val s = gpmSamples.sorted()
                val avg = s.sum() / s.size
                val p = { q: Double -> s[min(s.size - 1, (s.size * q).toInt())] }
                android.util.Log.i("GPM", "native touch->handle: n=${s.size} avg=${"%.2f".format(avg)} " +
                        "p50=${"%.2f".format(p(0.5))} p95=${"%.2f".format(p(0.95))} max=${"%.2f".format(s.last())}ms")
                gpmSamples.clear()
                gpmLastLog = now
            }
        }
    }

    private val FWD_WIDGET = Widget(
        kind = -1, x = 0f, y = 0f, r = 0f, w = 0f, h = 0f, rect = false,
        bits = 0, bitsUp = 0, bitsDown = 0, bitsLeft = 0, bitsRight = 0,
        vis = "", visUp = "", visDown = "", visLeft = "", visRight = "",
        which = 'L', sideLeft = false, digital = false, std = false, mode = 'L', hap = ""
    )
}
