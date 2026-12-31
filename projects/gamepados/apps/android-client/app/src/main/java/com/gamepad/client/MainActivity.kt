package com.gamepad.client

import androidx.appcompat.app.AppCompatActivity
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Surface
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.Toast
import androidx.camera.core.*
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

// When the WebView's process died (SystemClock ms), newest last. At FILE level on purpose: recreate() builds a new
// MainActivity, so a counter inside it would reset every time and never stop a crash loop (onRenderProcessGone).
private val renderGoneTimes = mutableListOf<Long>()

class MainActivity : AppCompatActivity(), android.hardware.SensorEventListener {

    // Native JNI hooks
    private external fun initGameplaySurface(surface: Surface, width: Int, height: Int)
    private external fun destroyGameplaySurface()
    // MUST stay private (or public), NEVER internal: Kotlin name-mangles internal
    // members with a $module suffix, which breaks the JNI symbol lookup
    // (Java_com_gamepad_client_MainActivity_injectNativePayload) → instant
    // UnsatisfiedLinkError crash at runtime (hit on-device 2026-07-20). The PHASE 3
    // NativeInputEngine goes through the injectPayload wrapper below instead.
    private external fun injectNativePayload(data: ByteArray)
    /** PHASE 3: plain-Kotlin wrapper for NativeInputEngine (safe to mangle). */
    internal fun injectPayload(data: ByteArray) = injectNativePayload(data)
    private external fun initNetworkNative(ip: String, port: Int, key: String)
    private external fun stopNetworkNative()
    // Streaming gate (checklist B0): off = engine latches NEUTRAL and drops all
    // payload injections, so leaving the controller screen can't leave a stale
    // input snapshot re-broadcasting at the keep-alive rate. private, NOT
    // internal — see the mangling warning above.
    private external fun setInputStreamingNative(on: Boolean)
    private external fun fastTouchThreadNative(): Int
    /** Called on the touch window's thread: it sends its touches itself and stays on the phone's fast cores. */
    internal fun fastTouchThread(): Int = try { fastTouchThreadNative() } catch (_: Throwable) { 0 }
    // AOA direct-USB: hand the opened accessory's raw fd to the native engine.
    private external fun initAccessoryNative(fd: Int)
    private external fun getNativePacketCount(): Long
    private external fun getNativeLatencyMs(): Float
    private external fun getNativeLastRttMs(): Float
    private external fun getNativeRttJitterMs(): Float
    private external fun getNativePacketRateHz(): Float
    private external fun getNativeAckCount(): Long
    private external fun getNativeSendFailureCount(): Long
    private external fun getMsSinceLastAck(): Long

    // ── GRX encrypted input — LIVE (GRX_ENABLED=true). The C++ JNI bridge is applied
    //    (see apps/docs/GRX_ANDROID_WIRING.md). On each non-USB connect a GrxClient is
    //    built and start() sends a CLIENT_HELLO; once the handshake establishes,
    //    onGrxControl flips nativeSetGrxReady(true) and the C++ hot path seals input.
    //    Against a non-GRX server the handshake never completes, grxReady stays false,
    //    and the legacy 20-byte cleartext path runs unchanged (graceful fallback).
    //    NOTE: requires a GRX-aware GamepadServer.exe (rebuild the PyInstaller bundle).
    private val GRX_ENABLED = true
    private var grx: GrxClient? = null
    private external fun nativeGrxSendRaw(bytes: ByteArray)   // Kotlin -> C++: send raw bytes on udpSocket
    private external fun nativeSetGrxReady(ready: Boolean)    // flips the C++ hot-path seal hook

    /** JNI up-call from the C++ hot TX path: seal a 20-byte frame -> 41-byte wire frame (null if not ready). */
    fun grxSeal(frame20: ByteArray): ByteArray? = grx?.seal(frame20)

    /** JNI up-call from the C++ RX path for GRX control frames (first byte 0xE1/0xE2/0xE3). */
    fun onGrxControl(frame: ByteArray) {
        val c = grx ?: return
        c.onServerMessage(frame)
        if (c.established) { try { nativeSetGrxReady(true) } catch (e: Exception) {} }
    }

    private lateinit var cameraExecutor: ExecutorService
    private lateinit var sensorManager: android.hardware.SensorManager
    // STEERING via SENSOR FUSION (matches the reference app): the Game Rotation
    // Vector (gyro+accel fused, no magnetometer → drift-free heading-independent,
    // and crucially NO gravity blind-spot) feeds getRotationMatrixFromVector →
    // remapCoordinateSystem(display) → getOrientation. The remap relocates the
    // Euler gimbal-singularity OUT of the steering range, so roll stays correct at
    // ANY hold angle (flat, reclined, or phone held vertical facing the player).
    private var rotationSensor: android.hardware.Sensor? = null
    private val fusionRotMatrix = FloatArray(9)
    private val fusionRemapped  = FloatArray(9)
    private var viewRotation = android.view.Surface.ROTATION_90; private var rotationReadNs = 0L; private var rotationReadLast = -1   // sensor thread only
    // internal (not private): the PHASE 3 NativeInputEngine reads these directly on
    // its native gyro→payload path (same values the JS bridge poll exposes).
    @Volatile internal var fusedRollDeg = 0f   // roll = left/right steering (deg), 1€-filtered
    @Volatile internal var fusedPitchDeg = 0f  // pitch = forward/back lean (deg) — 3D-mode look Y
    // Counts up, right after fusedRollDeg, whenever that angle started over (see onSensorChanged): WheelTravel's turns do too.
    @Volatile internal var rollFrame = 0
    private val putDown = PutDown()           // wheel mode: the phone was laid on a table, see the class
    private val tableRest = TableRest()       // every mode: tilt rests on a table, also while the pad is tapped
    // When the newest sample REACHED us, by our own clock. Not event.timestamp: Android's own test lets a phone stamp its
    // samples up to 1 s wrong, and on such a phone every sample would look older than 250 ms = no tilt at all.
    @Volatile private var lastSensorEventNs = 0L

    // ── Resting-flat detection (gyro idle) ────────────────────────────────────
    // "Placed on a flat surface" ⇔ the screen is horizontal (world-up points out
    // of the screen, |uz|≈1) AND the phone is motionless. BOTH are required:
    // orientation alone would wrongly idle a phone HELD flat like a racing wheel,
    // and stillness alone would idle a phone held perfectly still upright — which
    // the product spec explicitly forbids. A hand always carries micro-tremor, so
    // a held phone never satisfies the stillness half; only a phone resting on a
    // real surface does. Stillness is measured on the RAW up-vector, never on roll
    // (atan2 is numerically unstable near flat and would read as constant motion).
    // The authoritative flag both the native engine and the JS layer read.
    @Volatile internal var gyroRestingFlat = false
    // User setting (#2 System → Automatic Gyro Idle Detection). When off, the pad
    // never idles from pose; pushed in via setGyroConfig(idleDetect).
    @Volatile internal var gyroIdleDetectEnabled = true
    private var prevUx = 0f
    private var prevUy = 0f
    private var prevUz = 0f
    private var stillSinceNs = 0L
    // |uz| ≥ this ≈ within ~20° of horizontal. Normal holds sit near uz=0; even a
    // steep 3D-look lean (~45-60°) stays well under this, so only a truly flat
    // pose qualifies.
    private val flatUz = 0.94f
    // Per-sample up-vector L1 delta above which the phone counts as MOVING. Hand
    // tremor comfortably exceeds this; a phone on a table sits far below it.
    private val stillEps = 0.006f
    // How long flat + still must persist before idling (ns). Matches the 1s the
    // spec describes and debounces brief flat-crossings during play.
    private val idleNs = 1_000_000_000L
    // Steering (roll) + look (pitch) are read DIRECTLY from the gravity/up vector in a
    // display-remapped landscape frame: roll = atan2(up.x, up.y), pitch = asin(up.z).
    // Stable (full-magnitude legs, no short-vector jitter), decoupled (leaning forward
    // does NOT move steering), and NO gimbal-lock in play holds — it only degrades when
    // the screen faces straight up/down, which isn't a play pose. No neutral capture.
    // Flip a SIGN if an axis reads reversed on-device (tilt-right must steer-right).
    private var STEER_SIGN = 1.0
    private var PITCH_SIGN = -1.0
    // Sensor events are delivered on a DEDICATED thread (not the main/UI looper) so the
    // ~200 Hz fusion math never contends with the WebView's UI work — this removes the
    // jitter that main-thread delivery causes under load. fused* are @Volatile so the
    // JS-bridge reads on the UI thread stay safe.
    private var sensorThread: android.os.HandlerThread? = null
    private var sensorHandler: android.os.Handler? = null
    // 1€ (One Euro) filters — adaptive low-pass: smooth when slow/still, lag-free on fast
    // motion. One per axis (roll = steering, pitch = 3D look).
    private val rollFilter  = OneEuroFilter(minCutoff = 2.8, beta = 0.5)
    private val pitchFilter = OneEuroFilter(minCutoff = 2.8, beta = 0.5)

    // Tilt without delay (2.2.1, TEST builds only until he has felt it: gradle -PtiltTest=1). The gyroscope's own turn
    // rate goes into the two filters above, so smoothing no longer trails behind a steady turn. See GyroFilter.kt.
    private val gyroRateView = DoubleArray(3)      // rad/s, view axes; sensor thread only
    private var gyroRateNs = 0L
    private val tiltRates = DoubleArray(2)
    private val tiltRecorder by lazy { if (BuildConfig.TILT_TEST) TiltRecorder(getExternalFilesDir(null)) else null }

    // ── Multi-turn steering (wheel mode, 720°/900°) ───────────────────────────
    // atan2 gives roll on ±180°, so a phone rotated past half a turn snaps to the
    // opposite sign — at a steering wheel that is a violent full-lock jerk mid-corner,
    // not a visible error. unwrapRoll accumulates whole turns so the angle stays
    // CONTINUOUS across the seam, turning ±180° into true multi-turn travel.
    //
    // It runs unconditionally, not only in wheel mode: direct tilt mode has the same
    // latent flip past ±180°, and removing a discontinuity can only help a mode whose
    // output is clamped to ±1 well before it. One code path, so the two input paths
    // (JS pumpGyro and the native engine) cannot drift apart — both read fusedRollDeg,
    // so unwrapping HERE fixes both at once. That split is exactly what caused 26d5368.
    //
    // Sampling cannot alias this: at ~200 Hz you would have to spin the phone faster
    // than 100 revolutions per second to move more than half a turn between samples.
    // Set from JS via setWheelMode. Read by setScreenOrientation so entering the
    // controller screen cannot hand the orientation back to the sensor.
    @Volatile internal var wheelModeOn = false
    // Which way round the driver last turned the controller with the rotate control.
    // Remembered so leaving and re-entering the controller keeps their mount orientation.
    @Volatile internal var wheelLandscapeReverse = false
    private val sensorStateLock = Any()
    private var lastSteeringRotation = -1
    @Volatile private var guestTrialGuard = false
    private val screenAwakePolicy = ScreenAwakePolicy()
    /** UI thread. A controller is on screen: nothing heavy may start now. */
    internal val controllerOpen: Boolean get() = screenAwakePolicy.controllerActive
    private val guestTrial by lazy {
        GuestTrial(this) {
            padOff()
            evalJs("window.dispatchEvent(new Event('guest-trial-expired'))")
        }
    }
    /** UI thread. The controller off from this side, when the page cannot do it: every button let go, the PC gets neutral. */
    private fun padOff() {
        try { setInputStreamingNative(false) } catch (_: Throwable) {}
        screenAwakePolicy.controllerActive = false
        updateScreenAwake()
        if (::nativeInput.isInitialized) nativeInput.setActive(false)
    }
    /** AdsBridge (ads flavours): a signed-out player finished a rewarded ad. Returns the new snapshot. */
    internal fun creditGuestAdReward(): String = guestTrial.creditAd()
    private var rollPrevRaw = 0.0        // previous raw atan2 reading (deg, ±180)
    private var rollTurns = 0            // accumulated whole turns
    private var rollUnwrapInit = false   // false until the first sample seeds rollPrevRaw

    /**
     * ±180° atan2 → continuous multi-turn angle. Must run BEFORE the smoothing filter.
     *
     * The turn count is deliberately NOT capped. An earlier draft clamped it to ±3
     * turns as a "runaway guard", which was a mistake on both counts: nothing can run
     * away (rollTurns is an Int, so drifting it would take billions of physical
     * revolutions), and the clamp REINTRODUCED the exact defect this function exists to
     * remove — once saturated, raw keeps wrapping while the count stops, so the output
     * steps by a whole 360°. Rotating back afterwards would then land the wheel centre a
     * full turn out. Unbounded accumulation is both simpler and correct; the value is
     * clamped to ±1 downstream anyway, after the zero offset is applied.
     */
    private fun unwrapRoll(raw: Double): Double {
        if (!rollUnwrapInit) { rollPrevRaw = raw; rollUnwrapInit = true; return raw }
        val d = raw - rollPrevRaw
        // A jump larger than half a circle is the seam, never real motion: at ~200 Hz
        // you would have to spin past 100 revolutions per second to move that far.
        if (d > 180.0) rollTurns -= 1 else if (d < -180.0) rollTurns += 1
        rollPrevRaw = raw
        return raw + rollTurns * 360.0
    }

    /**
     * Drop the turn count and reseed from the next sample. Called when the wheel is
     * recentred or the mode changes — otherwise turns banked before a recalibration
     * would survive it and offset the new centre by whole revolutions.
     */
    internal fun resetRollUnwrap() = synchronized(sensorStateLock) {
        rollTurns = 0
        rollUnwrapInit = false
        rollFilter.reset()
    }
    internal fun gyroCalibrationSnapshot(): Pair<Float, Float> = synchronized(sensorStateLock) {
        fusedRollDeg to fusedPitchDeg
    }
    private var lastAnalysisTime = 0L
    @Volatile
    private var isEngineRunning = false
    private val isTransitioning = java.util.concurrent.atomic.AtomicBoolean(false)
    // ── AOA (Android Open Accessory) direct-USB transport ─────────────────────
    private var usbAccessory: android.hardware.usb.UsbAccessory? = null
    private var usbPermissionReceiver: android.content.BroadcastReceiver? = null
    private val ACTION_USB_PERMISSION = "com.gamepad.client.USB_PERMISSION"
    private var webView: android.webkit.WebView? = null
    // PHASE 3: native touch input engine (overlay above the WebView; see
    // NativeInputEngine.kt). Created in setupHybridLayout.
    internal lateinit var nativeInput: NativeInputEngine
    /** The page, for the touch window: where it is on screen, and who gets the fingers the pad does not want. */
    internal fun pageView(): View? = webView
    // Secure origin the bundled UI is served from (WebViewAssetLoader) — replaces
    // the old file:///android_asset/dist/index.html, whose file:// origin blocked
    // fetch() to the backend (feedback + update check).
    private val APP_URL = "https://appassets.androidplatform.net/assets/dist/index.html"
    // Holds the old file:// origin's localStorage (custom pads, gyro settings)
    // between migrate.html's dump and its replay into the new origin.
    private var pendingLegacyStorage: String? = null

    // Lets flavor bridges (e.g. the playstore UpdaterBridge's Play update
    // callback) push results into the JS side from any thread.
    internal fun evalJs(script: String) {
        // try/catch: evaluateJavascript throws if the WebView is already torn
        // down (e.g. a background thread posting an update after onDestroy).
        runOnUiThread { try { webView?.evaluateJavascript(script, null) } catch (e: Exception) {} }
    }

    // ── Haptics (class-level so both the JS bridge and the PHASE 3 native input
    //    path fire the exact same effects; bodies moved unchanged out of the
    //    bridge object) ─────────────────────────────────────────────────────────

    // Shared robust vibrator (matches the reference app): VibratorManager
    // on Android 12+ (else legacy), and uses a custom amplitude ONLY when
    // the device supports it — otherwise a custom amplitude can be silently
    // ignored on some phones, giving no buzz at all.
    internal fun doVibrate(durationMs: Int, amplitude: Int) {
        try {
            val vibrator: android.os.Vibrator =
                if (android.os.Build.VERSION.SDK_INT >= 31)
                    (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as android.os.VibratorManager).defaultVibrator
                else @Suppress("DEPRECATION") (getSystemService(Context.VIBRATOR_SERVICE) as android.os.Vibrator)
            if (!vibrator.hasVibrator()) return
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                if (amplitude in 1..255 && vibrator.hasAmplitudeControl()) {
                    // Variable-amplitude motor (e.g. POCO): scale amplitude directly — best feel.
                    vibrator.vibrate(android.os.VibrationEffect.createOneShot(durationMs.toLong(), amplitude.coerceIn(1, 255)))
                } else if (amplitude in 1..254) {
                    // No amplitude control (e.g. Moto G84): every custom amplitude silently
                    // collapses to FULL strength, so weak rumble feels as strong as strong
                    // rumble — and under sustained rumble the back-to-back full pulses read
                    // as one continuous buzz. Emulate intensity with a duty-cycle (PWM)
                    // waveform: on-time per ~16ms cycle is proportional to the requested
                    // amplitude, so a low value pulses briefly (gentle) and a high value
                    // stays on longer (strong).
                    val period = 16L
                    val on = (period * amplitude / 255).coerceIn(1, period)
                    val off = (period - on).coerceAtLeast(0)
                    val cycles = (durationMs / period).toInt().coerceIn(1, 8)
                    val timings = LongArray(cycles * 2 + 1) { i ->
                        if (i == 0) 0L else if (i % 2 == 1) on else off
                    }
                    vibrator.vibrate(android.os.VibrationEffect.createWaveform(timings, -1))
                } else {
                    // amplitude <= 0 (DEFAULT requested) or == 255 (max): plain full-strength oneshot.
                    vibrator.vibrate(android.os.VibrationEffect.createOneShot(durationMs.toLong(), android.os.VibrationEffect.DEFAULT_AMPLITUDE))
                }
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(durationMs.toLong())
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    // ── Premium haptics: capability detection + tiered rendering ──
    // Tier A: VibrationEffect.Composition primitives (OEM-tuned → the
    //   most consistent feel across devices). Tier B: amplitude waveform.
    //   Tier C: plain oneshot. Picks the best the device supports.
    internal fun vib(): android.os.Vibrator =
        if (android.os.Build.VERSION.SDK_INT >= 31)
            (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as android.os.VibratorManager).defaultVibrator
        else @Suppress("DEPRECATION") (getSystemService(Context.VIBRATOR_SERVICE) as android.os.Vibrator)

    /** Why the phone may be silencing our vibration (owner, 2026-12-08, from a "Vibration not working" ticket).
     *  Android never says whether a vibration actually played, so this reads the phone's own switches that mute app
     *  vibration. Our buzzes carry no special label, so Android treats them as "general" vibration: battery saver
     *  blocks those outright, and the phone's vibration / media-vibration switches turn them off. Silent mode and Do
     *  Not Disturb block them on some brands. A setting this phone will not share is simply left out. */
    internal fun vibrationStatus(): org.json.JSONObject {
        val o = org.json.JSONObject()
        try { o.put("hasVibrator", vib().hasVibrator()) } catch (_: Exception) {}
        try { o.put("batterySaver", (getSystemService(Context.POWER_SERVICE) as android.os.PowerManager).isPowerSaveMode) } catch (_: Exception) {}
        try {
            o.put("ringer", when ((getSystemService(Context.AUDIO_SERVICE) as android.media.AudioManager).ringerMode) {
                android.media.AudioManager.RINGER_MODE_SILENT -> "silent"
                android.media.AudioManager.RINGER_MODE_VIBRATE -> "vibrate"
                else -> "normal"
            })
        } catch (_: Exception) {}
        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
            o.put("dnd", nm.currentInterruptionFilter > android.app.NotificationManager.INTERRUPTION_FILTER_ALL)
        } catch (_: Exception) {}
        val cr = contentResolver
        fun sys(key: String): Int? = try { android.provider.Settings.System.getInt(cr, key) } catch (_: Exception) { null }
        // "Use vibration & haptics" (Android 13+) and the media-vibration level: both silence general vibration.
        sys("vibrate_on")?.let { o.put("vibrationSwitch", it != 0) }
        sys("media_vibration_intensity")?.let { o.put("mediaVibration", it) }
        sys(android.provider.Settings.System.HAPTIC_FEEDBACK_ENABLED)?.let { o.put("touchFeedback", it != 0) }
        return o
    }

    /** Open the phone's own settings page that fixes what vibrationStatus found ("battery" or "sound"). */
    internal fun openPhoneSettings(kind: String) {
        val action = if (kind == "battery") android.provider.Settings.ACTION_BATTERY_SAVER_SETTINGS
                     else android.provider.Settings.ACTION_SOUND_SETTINGS
        runOnUiThread {
            try { startActivity(Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
            catch (_: Exception) {
                try { startActivity(Intent(android.provider.Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (_: Exception) {}
            }
        }
    }

    /** Play a button haptic as a plain vibration (owner, 2026-11-11: "device max minus 20 percent"). It used to be
     *  a TOUCH vibration, which Android scales down by the phone's touch-feedback setting (often set low), so the
     *  buttons felt far weaker than the 80% they were set to. */
    private fun vibrateTouch(v: android.os.Vibrator, effect: android.os.VibrationEffect) {
        if (android.os.Build.VERSION.SDK_INT >= 26) v.vibrate(effect)
    }

    // App vibration strength (2.1.2, owner 2026-11-27): a 10-point slider; point 7 (the default) = factor 1.2 = 20%
    // stronger than 2.1.1. Kept here (and saved) because the native touch engine buzzes without asking the page.
    @Volatile internal var hapticFactor: Float = 1.2f
    // Vibration has its own thread (2026-12-23). Asking the phone to vibrate is a call into the system that can take
    // milliseconds; it used to run on the touch thread, inside the button press and BEFORE the press was sent to the PC.
    private val tapThread = android.os.HandlerThread("haptics", android.os.Process.THREAD_PRIORITY_URGENT_DISPLAY).apply { start() }
    private val tapHandler = android.os.Handler(tapThread.looper)

    // ── Game rumble (2026-12-23) ──
    // The engine calls onGameRumble the moment the PC's rumble arrives. The page used to fetch it every 33 ms.
    @Volatile private var rumbleOn = false       // the player's switch, and only while a controller is open
    @Volatile private var onScreen = false       // between onStart and onStop
    @Volatile private var rumbleLevel = 7        // Settings, Game rumble: 1..10
    private val rumbleToken = Any()              // marks a waiting pulse: a newer one replaces it, so pulses never queue up

    /** Called by C++ on its send thread, by name: keep it public. */
    fun onGameRumble(left: Int, right: Int) {
        if (!rumbleOn || !onScreen) return       // not in a pocket: Android 7 and 8 let a hidden app vibrate
        val (strength, ms) = RumbleMath.pulse(maxOf(left, right), rumbleLevel) ?: return
        playRumble(strength, ms)
    }

    private fun playRumble(strength: Int, ms: Int) {
        tapHandler.removeCallbacksAndMessages(rumbleToken)
        tapHandler.postAtTime({ doVibrate(ms, strength) }, rumbleToken, android.os.SystemClock.uptimeMillis())
    }

    // Simple on/off motors (2.1.4): when the current tap ends, so the let-go tap can wait for it. Haptics thread only.
    private var simplePressEndsAt = 0L
    private val letGoToken = Any()   // marks a waiting let-go tap, so a new tap drops only that and never a queued press

    /** What the phone's vibration motor can do, read ONCE (2.1.4). Asking on every tap is a call into the system
     *  each time, and the answer never changes while the app runs. Research behind the four kinds (2026-12-10):
     *  - AMPLITUDE: the motor can play any strength, almost always a linear motor with a driver chip that starts and
     *    stops it in ~10 ms, so a 9-16 ms tap is crisp (owner's POCO X6 Pro). Checked first, as before.
     *  - PRIMITIVES: no free strength, but the maker's tuned click/tick building blocks; also crisp.
     *  - ONOFF: neither, so full strength only, usually a spinning-weight (ERM) motor that needs ~20-50 ms just to reach
     *    speed (TI app notes) and coasts after power stops. Short taps are not felt (his mother's vivo I2219).
     *  - LEGACY: Android 7, plain vibrate(ms). */
    private enum class Motor { AMPLITUDE, PRIMITIVES, ONOFF, LEGACY }
    private val motor: Motor by lazy {
        val v = vib()
        when {
            android.os.Build.VERSION.SDK_INT >= 26 && v.hasAmplitudeControl() -> Motor.AMPLITUDE
            android.os.Build.VERSION.SDK_INT >= 30 && v.areAllPrimitivesSupported(
                android.os.VibrationEffect.Composition.PRIMITIVE_CLICK,
                android.os.VibrationEffect.Composition.PRIMITIVE_TICK) -> Motor.PRIMITIVES
            android.os.Build.VERSION.SDK_INT >= 26 -> Motor.ONOFF
            else -> Motor.LEGACY
        }
    }
    internal fun setHapticLevel(level: Int) {
        val l = level.coerceIn(1, 10)
        hapticFactor = 0.3f + (l - 1) * 0.15f
        getSharedPreferences("gamepad_prefs", Context.MODE_PRIVATE).edit().putInt("hapticLevel", l).apply()
    }
    internal fun loadHapticLevel() {
        val l = getSharedPreferences("gamepad_prefs", Context.MODE_PRIVATE).getInt("hapticLevel", 7).coerceIn(1, 10)
        hapticFactor = 0.3f + (l - 1) * 0.15f
    }

    internal fun playHapticEvent(event: String) {
        tapHandler.post {
            try {
                val v = vib()
                if (!v.hasVibrator()) return@post
                // Strength from the slider: amplitude 204 × factor (245 at the default point); past the motor's
                // maximum (255) the extra becomes a slightly longer tick, up to 1.4×. On/off motors: longer pulses.
                val f = hapticFactor
                val want = 204f * f
                val amp = want.coerceAtMost(255f).toInt().coerceAtLeast(1)
                val longer = if (want > 255f) (want / 255f).coerceAtMost(1.4f) else 1f
                fun ms(base: Int) = (base * longer).toLong().coerceAtLeast(1)
                fun pulse(base: Int) = (base * f).toLong().coerceIn(3, 26)
                // DEVICE MAXIMUM MINUS 20% (owner, 2026-11-11; was "80%" of the softer preset click since 2026-11-08).
                // Still a short button TICK, never a buzz (owner's haptic rule). Per kind of motor:
                //   1. motors with amplitude control      -> a one-shot at 204 of 255 (80% of the motor's maximum),
                //      long enough (14-16 ms) for the motor to actually reach that strength;
                //   2. motors with composition primitives only -> the CLICK/TICK primitive at scale 0.8;
                //   3. on/off motors (no amplitude)       -> one pulse whose LENGTH follows the slider (2.1.4; the old 13 ms pulses
                //      were too short to feel on these motors) and a let-go tap after it; see the Motor notes above.
                // Played as a plain vibration (vibrateTouch), so the phone's touch-feedback setting does not shrink it.
                val release = event == "tick" || event == "uiToggle" || event == "buttonRelease"
                val trigger = event == "triggerPull"
                val kind = motor
                if (kind == Motor.AMPLITUDE && android.os.Build.VERSION.SDK_INT >= 26) {
                    val effect = when {
                        release -> android.os.VibrationEffect.createOneShot(ms(9), amp)
                        trigger -> android.os.VibrationEffect.createOneShot(ms(16), amp)
                        else    -> android.os.VibrationEffect.createOneShot(ms(14), amp)
                    }
                    vibrateTouch(v, effect)
                } else if (kind == Motor.PRIMITIVES && android.os.Build.VERSION.SDK_INT >= 30) {
                    val prim = if (release) android.os.VibrationEffect.Composition.PRIMITIVE_TICK
                               else android.os.VibrationEffect.Composition.PRIMITIVE_CLICK
                    vibrateTouch(v, android.os.VibrationEffect.startComposition().addPrimitive(prim, (0.8f * f).coerceIn(0.05f, 1f)).compose())
                } else if (kind == Motor.ONOFF && android.os.Build.VERSION.SDK_INT >= 26) {
                    // SIMPLE ON/OFF MOTORS (2.1.4, owner 2026-12-10). Measured on his mother's vivo I2219 (Android 16, no
                    // strength control, no tuned effects at all): our 9-15 ms taps "finished" but were not felt; the
                    // phone's own 50 ms click felt "negligible"; game rumble (35-105 ms) was felt. Such a motor can only
                    // feel stronger by running LONGER, so here the slider sets the tap length:
                    //   press  40 ms (point 1) .. 100 ms (point 10), 80 ms at the default point 7. Below ~40 ms a
                    //          spinning-weight motor barely reaches speed (it needs ~20-50 ms even when driven hard);
                    //   let-go 60% of the press, never under 40 ms, so it is felt too;
                    //   "tick" the let-go length. NOTE: tick is not only the stick rim / gyro edge / pad edge: the D-pad
                    //          and View/Home/Menu (light buttons, App.tsx STD_BTN_HAPTIC <= 30) PRESS with "tick" too,
                    //          so a tick is treated exactly like a light press and is never skipped. How often ticks fire
                    //          is already limited where they come from (once per full deflection / bottom-out / edge).
                    // The let-go tap WAITS for the tap before it to end plus 50 ms: a new vibration cuts off the one
                    // playing, and this motor keeps spinning a moment after power stops, so without the gap the two taps
                    // blur into one (owner wants press + let-go = two taps, as on his phone). Any new tap drops a let-go
                    // tap still waiting, so fast tapping never queues up late buzzes.
                    val pressMs = (40f + (f - 0.3f) / 1.35f * 60f).coerceIn(40f, 100f).toLong()
                    val smallMs = (pressMs * 0.6f).toLong().coerceAtLeast(40L)
                    val now = android.os.SystemClock.uptimeMillis()
                    fun buzz(ms: Long) = vibrateTouch(v, android.os.VibrationEffect.createOneShot(ms, android.os.VibrationEffect.DEFAULT_AMPLITUDE))
                    if (event == "buttonRelease") {
                        val wait = (simplePressEndsAt + 50L - now).coerceAtLeast(0L)
                        if (wait == 0L) buzz(smallMs)
                        else tapHandler.postAtTime({ try { buzz(smallMs) } catch (_: Exception) {} }, letGoToken, now + wait)
                    } else {
                        val ms = if (release) smallMs else pressMs   // tick / uiToggle : press / trigger pull
                        tapHandler.removeCallbacksAndMessages(letGoToken)
                        simplePressEndsAt = now + ms
                        buzz(ms)
                    }
                } else {
                    // API 24-25: plain on/off vibration at about 80% (full was 22 ms / 255 and 14 ms / 150).
                    doVibrate(pulse(if (release) 11 else 18).toInt(), ((if (release) 120 else 204) * f).toInt().coerceIn(1, 255))
                }
            } catch (e: Exception) { e.printStackTrace() }
        }
    }
    private lateinit var gameContainer: FrameLayout
    private lateinit var previewView: PreviewView
    private var activeCameraProvider: ProcessCameraProvider? = null
    // ZXing QR decoder (used on the single-threaded cameraExecutor → no sharing issues).
    private val qrReader = QRCodeReader()
    private val qrHints = mapOf<DecodeHintType, Any>(
        DecodeHintType.POSSIBLE_FORMATS to listOf(BarcodeFormat.QR_CODE),
        DecodeHintType.TRY_HARDER to true
    )

    // Connection cache to support seamless reconnects
    private var serverIp = ""
    private var connectionType = "wireless"  // "wired" (USB tether) or "wireless" (Wi-Fi)
    private var serverPort = 0
    private var serverKey = ""

    // Subnet-agnostic USB-tether detection: any interface named rndis*/usb* that
    // is UP with an IPv4 address. Works across all OEMs regardless of the subnet
    // they assign (Samsung/Pixel/Xiaomi etc. differ).
    private fun isUsbTetherActiveInternal(): Boolean = usbBroadcastAddress() != null

    // Returns the USB-tether interface's DIRECTED broadcast address (e.g.
    // "192.168.42.255"), or null if no USB link is up. This is the key to USB
    // working: a limited broadcast (255.255.255.255) only egresses the default
    // route (Wi-Fi), so it never reaches the PC over USB. A directed subnet
    // broadcast is routed out the interface that owns that subnet (rndis0).
    // Read live from the OS → works on any OEM/subnet, nothing hardcoded.
    private fun usbBroadcastAddress(): String? {
        try {
            val ifaces = java.net.NetworkInterface.getNetworkInterfaces() ?: return null
            for (el in ifaces) {
                val n = el.name?.lowercase() ?: continue
                if ((n.contains("rndis") || n.contains("usb") || n.startsWith("ncm")) && el.isUp) {   // ncm0: newer Pixels
                    for (ia in el.interfaceAddresses) {
                        val a = ia.address
                        val b = ia.broadcast
                        if (a is java.net.Inet4Address && !a.isLoopbackAddress && b is java.net.Inet4Address) {
                            return b.hostAddress
                        }
                    }
                }
            }
        } catch (e: Exception) { e.printStackTrace() }
        return null
    }

    // Flipped true once the React UI has painted its first frame (via
    // AndroidBridge.onUiReady, with a failsafe timeout). While false, the native
    // splash screen is kept on screen so the cold-start never shows a blank/black
    // window — it hands straight off to the JS splash.
    @Volatile private var uiReady = false
    // The splash, once Android has handed it to us (see onCreate), until it has faded out.
    private var splashProvider: androidx.core.splashscreen.SplashScreenViewProvider? = null
    private var splashFading = false
    // Heavy start-up work that is NOT needed to show the app (warming an ad) waits until the launch has settled:
    // half a second after the logo has gone. Started during the fade it stalled the phone's main thread and the
    // opening stuttered, but only for players who had watched an ad before, hence "sometimes" (2026-11-10).
    private var launchSettled = false
    private val afterLaunch = ArrayList<() -> Unit>()
    internal fun runAfterLaunch(block: () -> Unit) {
        runOnUiThread { if (launchSettled) block() else afterLaunch.add(block) }
    }
    private fun settleLaunch() {
        if (launchSettled) return
        launchSettled = true
        val queued = ArrayList(afterLaunch); afterLaunch.clear()
        queued.forEach { try { it() } catch (e: Exception) { e.printStackTrace() } }
    }

    // UI State
    private var lastTopDp = 44f
    private var lastBottomDp = 24f
    private var seenTopInset = false
    private var seenBottomInset = false
    private var lastLeftDp = 0f
    private var lastRightDp = 0f

    private lateinit var prefs: SharedPreferences
    private val mainHandler = Handler(Looper.getMainLooper())
    private var multicastLock: android.net.wifi.WifiManager.MulticastLock? = null
    // Keeps the Wi-Fi radio in a high-performance, low-latency state while
    // streaming. Without this, Android power-saves the radio between our small
    // UDP packets, causing 10–40ms latency spikes. WIFI_MODE_FULL_LOW_LATENCY
    // (API 29+) is the strongest hint; we fall back to HIGH_PERF on older OSes.
    private var wifiLock: android.net.wifi.WifiManager.WifiLock? = null

    // Phone-side connection recorder (ConnectionLog.kt): writes what the Wi-Fi did around a freeze to
    // /sdcard/Android/data/com.gamepad.client/files/connection-log.txt. Observation only.
    private var connLog: ConnectionLog? = null
    private fun startConnLog() {
        // Off unless asked for: a release build must not write a log nobody requested. To record a session:
        //   adb shell "run-as com.gamepad.client touch files/connection-log.on"  (debug-signed)  or create the file
        //   /sdcard/Android/data/com.gamepad.client/files/connection-log.on  with a file manager, then connect.
        val on = try { java.io.File(getExternalFilesDir(null), "connection-log.on").exists() } catch (_: Exception) { false }
        if (!on) return
        try {
            connLog?.stop()
            connLog = ConnectionLog(applicationContext, { getMsSinceLastAck() }, { getNativeLastRttMs() }, { getNativePacketRateHz() }, wifiLock).also { it.start() }
        } catch (e: Exception) { connLog = null }
    }
    private fun stopConnLog() {
        try { connLog?.stop() } catch (_: Exception) {}
        connLog = null
    }

    // ── Continuous USB-tether watcher ─────────────────────────────────────────
    // Polls the USB interface every second for the entire app lifetime and
    // notifies the web layer on any change. This covers every ordering needed
    // for a Play Store release:
    //   • server first, then app          → state already true on first tick
    //   • app first, then plug in USB      → rising edge fires while app open
    //   • both open, cable plugged later   → rising edge fires
    //   • cable unplugged / replugged      → falling then rising edge
    // It only NOTIFIES; the web layer decides whether to auto-connect (it skips
    // if already connected), so we never double-start the engine.
    // Runs on its own thread (2026-12-23): listing the phone's network interfaces takes milliseconds, and on the main
    // thread it held up touches every 1.5 s during play.
    private val usbWatchThread = android.os.HandlerThread("usb-watch").apply { start() }
    private val usbWatchHandler = Handler(usbWatchThread.looper)
    @Volatile private var usbWatchOn = false
    @Volatile private var lastUsbActive: Boolean? = null
    // What the watcher saw last ("" = no cable), so the page's question never has to list the interfaces itself
    // (2026-12-23). null = not looked yet since the app came back.
    @Volatile private var usbBroadcastSeen: String? = null
    private val usbWatchRunnable = object : Runnable {
        override fun run() {
            val address = usbBroadcastAddress()
            usbBroadcastSeen = address ?: ""                 // before the page is told: it asks for this at once
            val active = address != null
            // Fire when the state just changed (cable plugged in or pulled out) OR, with a cable, while the engine isn't
            // running yet (keep nudging until the server appears). The JS handler no-ops if already connecting.
            val changed = active != (lastUsbActive ?: false)
            lastUsbActive = active
            if (changed || (active && !isEngineRunning)) {
                evalJs("if(window.onUsbTetherChanged)window.onUsbTetherChanged(true);")
            }
            usbWatchHandler.removeCallbacks(this)            // never two loops
            if (usbWatchOn) usbWatchHandler.postDelayed(this, 1500)   // a pause during this check ends it
        }
    }

    private val REQUEST_CODE_PERMISSIONS = 10
    private val REQUIRED_PERMISSIONS = arrayOf(android.Manifest.permission.CAMERA)

    private fun allPermissionsGranted() = REQUIRED_PERMISSIONS.all {
        ContextCompat.checkSelfPermission(baseContext, it) == android.content.pm.PackageManager.PERMISSION_GRANTED
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQUEST_CODE_PERMISSIONS) {
            if (allPermissionsGranted()) {
                cameraBehindPage(true)
                startCameraXScanner()
            } else {
                Toast.makeText(this, getString(R.string.camera_permission_denied), Toast.LENGTH_SHORT).show()
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        // Install the SplashScreen BEFORE super.onCreate so it paints from the very
        // first frame — this is what removes the ~1s black window on cold start.
        // Keep it up until the WebView/React UI has actually painted (uiReady), then
        // cross-fade it out so it dissolves into the identical JS splash beneath it
        // (same #1A1210 bg as the page) = one continuous, smooth opening.
        //
        // THE LAUNCH JITTER (owner, 2026-11-09: "the jitter is between logo closing and app opening ... not every time",
        // faster than a screen recording can catch). Three things happened in that gap, all timing-dependent:
        //   1. setKeepOnScreenCondition BLOCKS the app from drawing while the logo is up. So the WebView drew for the
        //      very first time at the moment the fade began, and on some launches its first frame or two were not
        //      filled in yet: the page popped in mid-fade.
        //   2. Removing the splash can reset the window's "draw behind the system bars" setting for a frame: the page
        //      shrank below the status bar (and the header spacing fell back to 44 px), then snapped back.
        //   3. At the hand-off the system bars take the app theme's colours (black on Android 12-14).
        // Now: nothing blocks drawing. Android hands the splash over as soon as the app's first frame exists, we keep
        // it on top while the page loads and paints UNDER it, and fade it only when the page is ready (onUiReady) AND
        // the WebView confirms that state is on screen (postVisualStateCallback) plus one more frame. After removing
        // it, edge-to-edge is re-applied in the same moment, the bar-height values ignore a transient zero, and the
        // app theme's bars are transparent (themes.xml Theme.App.Main).
        val splashScreen = installSplashScreen()
        splashScreen.setOnExitAnimationListener { provider ->
            // Android 12+ shows the logo AGAIN when the app comes back and its last picture no longer fits (the phone was
            // turned, dark mode changed). The page is ready then, so it goes at once. Until 2.2.2 this second one was never
            // taken away: a brown, dead screen until the app was closed for good (found on a Galaxy A57, 2026-12-31).
            if (splashFading) {
                provider.remove()
                WindowCompat.setDecorFitsSystemWindows(window, false)
                if (barsHidden) hideSystemUI()
            } else {
                splashProvider?.remove()     // a second logo before the page was ready: the first must not stay behind
                splashProvider = provider
                if (uiReady) fadeOutSplash()
            }
        }
        // Failsafe: if the JS side never signals (load failure), lift the splash anyway so the app never hangs on it.
        mainHandler.postDelayed({ uiReady = true; fadeOutSplash() }, 4000)
        if (GoogleScan.BUILT_IN) runAfterLaunch { GoogleScan.prepare(applicationContext) }
        mainHandler.postDelayed({ settleLaunch() }, 6000)          // whatever happens to the splash

        super.onCreate(savedInstanceState)
        loadHapticLevel()   // App vibration strength saved by the Settings slider (2.1.2)

        // Cutout handling. Android 15 (SDK 35) DEPRECATED the DEFAULT/SHORT_EDGES/
        // NEVER modes — apps targeting 35 get ALWAYS behaviour regardless, and Play
        // Console flags the deprecated constant. ALWAYS (API 30+) is the supported
        // replacement and is safe here because the window insets listener already
        // reads displayCutout() and pads the UI, so nothing lands under the notch.
        // Pre-API-30 devices keep SHORT_EDGES (not deprecated on those releases).
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
            window.attributes.layoutInDisplayCutoutMode =
                android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
        } else if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) {
            @Suppress("DEPRECATION")
            window.attributes.layoutInDisplayCutoutMode =
                android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
        
        // Keep-awake is controlled by controller activity, not app launch.
        updateScreenAwake()
        // Brand-colored decor (matches the splash + JS splash) instead of pure black,
        // so any handoff frame between the native splash and the React UI is invisible.
        window.decorView.setBackgroundColor(Color.parseColor("#1A1210"))   // = splash_bg = the app's page colour
        WindowCompat.setDecorFitsSystemWindows(window, false)
        // Render at the display's highest refresh rate UP TO 120Hz instead of the default 60Hz, so the
        // WebView UI + animations are smooth on high-refresh phones. 120 is the cap (owner, 2026-11-02):
        // a 144/165Hz mode gives the web view a ~6ms frame budget, and it drops frames under load, so a
        // steady 120 feels better. The touchpad and stick visuals are tied to this frame clock, so they
        // are capped too. If a phone has no mode at or below 120 (rare), the lowest mode is used.
        // Harmless/no-op on 60Hz-only devices.
        try {
            val disp = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) display
                       else @Suppress("DEPRECATION") windowManager.defaultDisplay
            // ONLY modes at the screen's CURRENT resolution (fixed 2026-11-08). Phones that offer the same
            // refresh rate at two resolutions (FHD+ and QHD+) could get the other one; a resolution switch
            // changes the screen density, which this activity does not handle in configChanges, so Android
            // destroyed and recreated it right after launch -- the random "opens, closes, opens" flash on
            // start (random because it only happened when the phone was not already in that mode).
            val current = disp?.mode
            // 2026-11-10: the "only seamless rates" rule (Display.Mode.alternativeRefreshRates, added 2026-11-08 while
            // hunting the launch flash) is GONE. Many phones list no alternative rates at all, so the app was never
            // asking for 120 Hz there and ran at 60: every animation looked low-frame (owner: "my phone is 120hz ...
            // the frames are very low"). The launch flash had other causes (CLAUDE.md, Scars), fixed since.
            val modes = disp?.supportedModes?.filter {
                current == null || (it.physicalWidth == current.physicalWidth && it.physicalHeight == current.physicalHeight)
            }
            (modes?.filter { it.refreshRate <= 121f }?.maxByOrNull { it.refreshRate }
                ?: modes?.minByOrNull { it.refreshRate })?.let { best ->
                if (best.modeId != current?.modeId) {      // already there: change nothing
                    val lp = window.attributes
                    lp.preferredDisplayModeId = best.modeId
                    lp.preferredRefreshRate = best.refreshRate
                    window.attributes = lp
                }
            }
        } catch (e: Exception) {}
        // The manifest sets windowSoftInputMode="adjustNothing" so the immersive
        // fullscreen layout never pans/resizes when the keyboard opens. The JS
        // layer instead uses visualViewport.offsetTop + visualViewport.height to
        // position any dialog exactly over the still-visible area.

        prefs = getSharedPreferences("gamepad_prefs", Context.MODE_PRIVATE)
        wheelLandscapeReverse = prefs.getBoolean("wheel_landscape_reverse", false)   // a phone mounted camera-right stays so

        cameraExecutor = Executors.newSingleThreadExecutor()

        sensorManager = getSystemService(Context.SENSOR_SERVICE) as android.hardware.SensorManager
        // Prefer the fused GAME_ROTATION_VECTOR (gyro+accel, no mag → no slow yaw
        // drift); fall back to ROTATION_VECTOR (adds magnetometer) if the device
        // lacks it. Both are consumed identically via getRotationMatrixFromVector.
        rotationSensor =
            sensorManager.getDefaultSensor(android.hardware.Sensor.TYPE_GAME_ROTATION_VECTOR)
            ?: sensorManager.getDefaultSensor(android.hardware.Sensor.TYPE_ROTATION_VECTOR)

        onBackPressedDispatcher.addCallback(this, object : androidx.activity.OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // Check if the soft keyboard is visible using WindowInsets (reliable on all Android versions).
                // If visible, just hide it — do NOT call handleAndroidBack which would navigate the JS app.
                val imeVisible = androidx.core.view.ViewCompat
                    .getRootWindowInsets(window.decorView)
                    ?.isVisible(androidx.core.view.WindowInsetsCompat.Type.ime()) ?: false
                if (imeVisible) {
                    val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager
                    val focusedView = currentFocus ?: window.decorView
                    imm.hideSoftInputFromWindow(focusedView.windowToken, 0)
                    focusedView.clearFocus()
                    return
                }
                if (webView == null) { finish(); return }          // showNoWebView
                webView?.evaluateJavascript("if (window.handleAndroidBack) { window.handleAndroidBack(); } else { AndroidBridge.exitApp(); }", null)
            }
        })

        setupHybridLayout()
        
        // Fix for large-screen guard: apply letterboxing on cold launch, not just rotation
        applyLetterboxing(resources.configuration)
    }

    private fun showNoWebView() {
        val box = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.VERTICAL; gravity = android.view.Gravity.CENTER; setPadding(64, 64, 64, 64)
        }
        box.addView(android.widget.TextView(this).apply {
            text = getString(R.string.no_webview); textSize = 18f; gravity = android.view.Gravity.CENTER
            setTextColor(Color.parseColor("#F5EDE8")); setPadding(0, 0, 0, 48)
        })
        box.addView(android.widget.Button(this).apply {
            text = "Android System WebView"
            setOnClickListener {
                try { startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("market://details?id=com.google.android.webview"))) } catch (e: Exception) {}
            }
        }, android.widget.LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        gameContainer.addView(box, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        setContentView(gameContainer)
    }

    private fun setupHybridLayout() {
        gameContainer = FrameLayout(this)

        // 1. (Removed 2026-11-09) There used to be a SurfaceView here for a "JNI game canvas". Nothing ever drew on it:
        //    the native side only stored its size and never read it. But a SurfaceView punches a BLACK HOLE through the
        //    window wherever the views above it have not painted yet, and at launch the WebView paints a moment after
        //    the splash starts to fade, so the screen went brown -> BLACK -> brown. That was the "app opens twice"
        //    glitch, with or without the logo. The container's colour now shows instead, the same brown as the page.
        gameContainer.setBackgroundColor(Color.parseColor("#1A1210"))

        // 2. CameraX PreviewView in the middle (starts invisible)
        previewView = PreviewView(this).apply {
            visibility = View.INVISIBLE
            implementationMode = PreviewView.ImplementationMode.COMPATIBLE
        }
        gameContainer.addView(previewView, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)

        // Android's web component can be missing, switched off, or in the middle of an update: say so instead of closing.
        val made = try { android.webkit.WebView(this) } catch (t: Throwable) {
            android.util.Log.e("GamepadOS", "no WebView", t); showNoWebView(); return
        }

        // Only allow Chrome DevTools to attach to the WebView in debug builds.
        // In a signed release this would let anyone with adb invoke every
        // AndroidBridge method (connectToPC, exitApp, …) — so gate it off.
        if (BuildConfig.DEBUG || BuildConfig.WEB_DEBUG) {
            android.webkit.WebView.setWebContentsDebuggingEnabled(true)
        }

        // 3. Transparent high-performance WebView to host our "Smart React Brain" on top
        val webViewInstance = made.apply {
            setBackgroundColor(Color.parseColor("#1A1210"))   // see-through only while the camera is on (cameraBehindPage)
            // No setLayerType(HARDWARE) here (removed 2026-12-15): the window is already hardware-accelerated, and an
            // extra layer is an off-screen copy of the page that Android may drop while the app is behind the lock
            // screen or in recents. The page did not repaint it, so the app sometimes came back BLANK.

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                allowFileAccess = true
                allowContentAccess = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                cacheMode = android.webkit.WebSettings.LOAD_NO_CACHE

                // The UI is served via WebViewAssetLoader on the secure
                // https://appassets.androidplatform.net origin (see webViewClient
                // below) instead of file:///android_asset. fetch() from a file://
                // page is blocked by modern WebView no matter what flags are set —
                // that's what silently broke the in-app feedback + update check —
                // and the old allow*FromFileURLs escape hatches are deprecated and
                // flagged by Play's pre-launch security report.
                // Allow the WebView to open ws://127.0.0.1 (USB-debugging transport)
                mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            }
            // Keep the WebView compilation/resource cache across launches.

            // Purchase results (Play Billing or Razorpay, depending on flavor)
            // reach JS through here. JSONObject.quote makes the payload a valid
            // JS string literal — an SDK error message can contain quotes and
            // newlines, and this is being concatenated into a script.
            PurchaseRelay.attach { json ->
                evalJs("window.onPurchaseResult && window.onPurchaseResult(" +
                    org.json.JSONObject.quote(json) + ")")
            }
            
            // JSI-like JS-to-Java WebView Bridge. Extends BillingBridge, which
            // extends UpdaterBridge — both flavor-specific classes (src/direct,
            // src/playstore or src/store) that either do or don't add
            // startApkUpdate / startRazorpayCheckout / startPlayPurchase to this
            // object's class hierarchy; see UpdaterBridgeBase.kt for why that's
            // the store-safety boundary. A method absent from the chain is
            // absent from window.AndroidBridge, not merely disabled.
            addJavascriptInterface(object : BillingBridge(this@MainActivity) {
                @android.webkit.JavascriptInterface
                fun getSafeAreaTop(): Float { return lastTopDp }
                @android.webkit.JavascriptInterface
                fun getSafeAreaBottom(): Float { return lastBottomDp }
                @android.webkit.JavascriptInterface
                fun getSafeAreaLeft(): Float { return lastLeftDp }
                @android.webkit.JavascriptInterface
                fun getSafeAreaRight(): Float { return lastRightDp }

                @android.webkit.JavascriptInterface
                fun sendGamepadPacketNative(base64Data: String) {
                    try {
                        val bytes = android.util.Base64.decode(base64Data, android.util.Base64.NO_WRAP)
                        injectNativePayload(bytes)
                    } catch (e: Exception) {
                        android.util.Log.e("GamepadEngine", "Error decoding JSI gamepad telemetry packet", e)
                    }
                }

                /**
                 * PERF (hot path): latin1 passthrough — the fast replacement for the
                 * base64 bridge above. The old path did, per packet: an O(n) JS string
                 * concat, btoa(), JS->Java String marshal, THEN android.util.Base64
                 * .decode() allocating a fresh array. Every payload byte is 0..255, so
                 * the JS side can hand us the bytes directly as one 20-char latin1
                 * string and we map it back 1:1 with ISO-8859-1 — dropping BOTH base64
                 * encode and decode plus their allocations. Byte-exact round trip:
                 * chars 0..255 (including NUL) survive JS->Java marshalling unchanged.
                 * sendGamepadPacketNative is kept for compatibility/fallback.
                 */
                /**
                 * PHASE 0: metric sink. The WebView has no WebChromeClient, so
                 * console.log() from injected JS is discarded — it never reaches
                 * logcat. This gives the measurement harness a real output path:
                 *   adb logcat -s GPM
                 */
                @android.webkit.JavascriptInterface
                fun logMetric(line: String) {
                    android.util.Log.i("GPM", line)
                }

                @android.webkit.JavascriptInterface
                fun sendGamepadPacketL1(data: String) {
                    try {
                        injectNativePayload(data.toByteArray(Charsets.ISO_8859_1))
                    } catch (e: Exception) {
                        android.util.Log.e("GamepadEngine", "Error decoding latin1 gamepad packet", e)
                    }
                }

                // ── PHASE 3: native touch input path (see NativeInputEngine.kt) ──
                // JS publishes the pad geometry + activates the overlay when the
                // controller screen is live (feature-flagged; the overlay declines
                // everything while inactive, so behaviour is unchanged by default).
                @android.webkit.JavascriptInterface
                fun setNativeInputGeometry(json: String) {
                    runOnUiThread {
                        try { nativeInput.setGeometry(json) }
                        catch (e: Exception) { android.util.Log.e("NIN", "setGeometry failed", e) }
                    }
                }

                @android.webkit.JavascriptInterface
                fun setNativeInputActive(active: Boolean) {
                    runOnUiThread {
                        try { nativeInput.setActive(active && !(guestTrialGuard && guestTrial.exhausted())) } catch (e: Exception) {}
                    }
                }

                @android.webkit.JavascriptInterface
                fun setNativeGyroConfig(json: String) {
                    try { nativeInput.setGyroConfig(json) } catch (e: Exception) {}
                }

                @android.webkit.JavascriptInterface
                fun nativeGyroCalibrate(): String {
                    return try { nativeInput.calibrate() } catch (e: Exception) { "{}" }
                }

                @android.webkit.JavascriptInterface
                fun startCameraScan() {
                    runOnUiThread {
                        val turn = ++scanTurn
                        if (!GoogleScan.BUILT_IN) { startOwnScanner(); return@runOnUiThread }
                        GoogleScan.start(this@MainActivity, stillWanted = { turn == scanTurn && !isFinishing },
                            onText = { deliverQr(it) },
                            onCancel = { evalJs("if(window.onScanCancelled)window.onScanCancelled();") },
                            onUnavailable = { why ->
                                android.util.Log.i("QRScan", "own scanner instead of Google's: $why")
                                evalJs("if(window.onScanFallback)window.onScanFallback();")
                                startOwnScanner()
                            })
                    }
                }

                /** true = this build opens Google's scanner screen first, so the page must not show its camera window. */
                @android.webkit.JavascriptInterface
                fun usesGoogleScanner(): Boolean = GoogleScan.BUILT_IN

                @android.webkit.JavascriptInterface
                fun stopCameraScan() {
                    runOnUiThread {
                        scanTurn++
                        stopCameraXScanner()
                        cameraBehindPage(false)
                    }
                }

                @android.webkit.JavascriptInterface
                fun connectToPC(ip: String, port: Int, key: String) {
                    runOnUiThread {
                        // The transition guard is the ONLY gate here — a connect call while a
                        // session is live/being established must be a harmless NO-OP, never a
                        // teardown. (JS retry/nudge paths call this repeatedly before the first
                        // ACK lands; tearing down on each call caused disconnect→reconnect
                        // flapping. Transport switches go through stopEngine() first, which is
                        // what releases this guard.)
                        if (isTransitioning.compareAndSet(false, true)) {
                            try {
                                isEngineRunning = true
                                serverIp = ip
                                serverPort = port
                                serverKey = key
                                // GRX (dormant unless GRX_ENABLED): derive PSK from the pairing
                                // key + start the handshake. start() must run AFTER the socket is
                                // up (initNetworkNative) when wiring — harmless while disabled.
                                grx?.stop()      // a previous session's pending hello re-sends must not continue
                                grx = if (GRX_ENABLED && key != "usb") {
                                    try { GrxClient(GrxCrypto.pskFromPairingKey(key), GrxCrypto.GRX_LTID) { b -> nativeGrxSendRaw(b) } }
                                    catch (e: Exception) { null }
                                } else null
                                // Classify the link for the dashboard badge by the ACTUAL
                                // active interface (works on every OEM/subnet), not a
                                // hardcoded IP prefix. Explicit "usb" connect mode also counts.
                                connectionType = if (key == "usb") "wired" else "wireless"
                                
                                // Acquire MulticastLock for reliable UDP broadcasting on this device
                                try {
                                    val wifiManager = applicationContext.getSystemService(Context.WIFI_SERVICE) as android.net.wifi.WifiManager
                                    multicastLock = wifiManager.createMulticastLock("GamepadOSBroadcastLock").apply {
                                        setReferenceCounted(true)
                                        acquire()
                                    }
                                    android.util.Log.i("GamepadOS", "MulticastLock successfully acquired.")

                                    // Pin the Wi-Fi radio to low-latency mode — biggest single
                                    // anti-jitter win (stops between-packet radio power saving).
                                    val lockMode = if (android.os.Build.VERSION.SDK_INT >= 29)
                                        android.net.wifi.WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                                    else
                                        @Suppress("DEPRECATION") android.net.wifi.WifiManager.WIFI_MODE_FULL_HIGH_PERF
                                    wifiLock = wifiManager.createWifiLock(lockMode, "GamepadOSLowLatencyLock").apply {
                                        setReferenceCounted(false)
                                        acquire()
                                    }
                                    android.util.Log.i("GamepadOS", "Wi-Fi low-latency lock acquired (mode=$lockMode).")
                                } catch (e: Exception) {
                                    e.printStackTrace()
                                }

                                startChargeBypass()
                                initNetworkNative(serverIp, serverPort, serverKey)
                                startConnLog()   // phone half of the connection recorder (ConnectionLog.kt)
                                // GRX: socket is up now → start the handshake (sends CLIENT_HELLO
                                // via nativeGrxSendRaw). Null-safe → no-op unless GRX_ENABLED.
                                try { grx?.start() } catch (e: Exception) {}
                                // Re-assert the native seal flag against the CURRENT session state.
                                //
                                // stopNetworkNative() clears grxReady along with the rest of the
                                // session state, but nativeSetGrxReady(true) is only ever called
                                // from onGrxControl — i.e. on a handshake control frame. If this
                                // session is ALREADY established, the server has no reason to send
                                // another one, so without this line the flag would stay false for
                                // the rest of the process and every frame would go out in cleartext.
                                // The server still accepts legacy cleartext, so that failure is
                                // completely silent: input keeps working, encryption just stops.
                                // Kotlin holds the truth (grxSeal returns null unless established),
                                // so re-assert from it rather than trusting a one-way latch.
                                try {
                                    if (grx?.established == true) nativeSetGrxReady(true)
                                } catch (e: Exception) {}

                                hideSystemUI()
                                // SUCCESS: isTransitioning stays true — it acts as the connected
                                // mutex and is released only by stopEngine() or cleanupSessionAndReturn().
                            } catch (e: Exception) {
                                // initNetworkNative or another step threw — undo everything
                                // and release the guard so the user can retry.
                                android.util.Log.e("GamepadOS", "connectToPC failed: ${e.message}")
                                isEngineRunning = false
                                stopConnLog()
                                try { stopNetworkNative() } catch (ignored: Exception) {}
                                // Release the Wi-Fi/multicast locks acquired above —
                                // otherwise a failed connect leaks them (a retry
                                // overwrites the fields, orphaning the held locks and
                                // pinning the radio in low-latency mode till process death).
                                try { multicastLock?.let { if (it.isHeld) it.release() }; multicastLock = null } catch (ignored: Exception) {}
                                try { wifiLock?.let { if (it.isHeld) it.release() }; wifiLock = null } catch (ignored: Exception) {}
                                isTransitioning.set(false)
                            }
                        }
                    }
                }

                @android.webkit.JavascriptInterface
                fun exitSession() {
                    runOnUiThread {
                        cleanupSessionAndReturn()
                    }
                }

                // Stop the network engine WITHOUT leaving the session UI. Used by
                // the USB auto-retry: if a connect attempt gets no response, we
                // stop cleanly so the next attempt can start. CRITICAL: this must
                // reset isTransitioning, otherwise connectToPC's compareAndSet
                // guard stays locked and all future connects are silently blocked.
                @android.webkit.JavascriptInterface
                fun stopEngine() {
                    runOnUiThread {
                        isEngineRunning = false
                        isTransitioning.set(false)
                        stopConnLog()
                        grx?.stop()      // no hello re-sends after the session ends
                        try { stopNetworkNative() } catch (e: Exception) {}
                        try {
                            multicastLock?.let { if (it.isHeld) it.release() }
                            multicastLock = null
                            wifiLock?.let { if (it.isHeld) it.release() }
                            wifiLock = null
                        } catch (e: Exception) {}
                    }
                }

                // Streaming gate (checklist B0), driven by ControllerScreen's
                // isActive effect in App.tsx — the native sibling of
                // usbWS.setStreaming. Catch Throwable, not Exception: a JNI
                // registration problem surfaces as UnsatisfiedLinkError (an
                // Error), and input gating must never crash the app.
                @android.webkit.JavascriptInterface
                fun setInputStreaming(on: Boolean) {
                    try { setInputStreamingNative(on && !(guestTrialGuard && guestTrial.exhausted())) } catch (t: Throwable) {}
                    runOnUiThread {
                        screenAwakePolicy.controllerActive = on && !(guestTrialGuard && guestTrial.exhausted())
                        updateScreenAwake()
                    }
                }

                @android.webkit.JavascriptInterface
                fun getGuestTrialState(): String = guestTrial.snapshot()

                @android.webkit.JavascriptInterface
                fun setGuestTrialActive(on: Boolean): String {
                    guestTrialGuard = on
                    return guestTrial.setActive(on)
                }

                /** 1.4.11+: the server's guest rules (GET /api/app-config), clamped in GuestQuota. */
                @android.webkit.JavascriptInterface
                fun setGuestRules(welcomeSeconds: Int, adRewardSeconds: Int, adCapSeconds: Int): String =
                    guestTrial.setRules(welcomeSeconds, adRewardSeconds, adCapSeconds)

                /** 1.4.11+: "Get free time", after the server granted it (POST /api/guest/free-time). */
                @android.webkit.JavascriptInterface
                fun creditGuestFreeTime(seconds: Int, belowSeconds: Int): String =
                    guestTrial.creditFreeTime(seconds, belowSeconds)

                /**
                 * Send a playtime capability ticket to the PC server.
                 *
                 * The ticket rides the SAME UDP socket as input, unencrypted,
                 * because that is the only channel every user actually has: the
                 * native engine opens exactly one socket (SOCK_DGRAM), and the
                 * loopback WebSocket bridge is reachable only through
                 * `adb reverse`, i.e. USB debugging. Wi-Fi and tether users --
                 * the whole population this gates -- never touch it. The server
                 * agrees; see the comment above the ticket drain in
                 * pc-server-rs/src/main.rs.
                 *
                 * Not encrypted, and it does not need to be: the ticket is
                 * Ed25519-signed and the server verifies the signature. GRX
                 * seals 20-byte input frames into 41 bytes, so an encrypted
                 * ticket would not survive `looks_like_ticket` anyway.
                 *
                 * Not flavor-gated. Quota applies to every build; only the
                 * ability to BUY is flavor-specific (see BillingBridge).
                 */
                @android.webkit.JavascriptInterface
                fun sendPlaytimeTicket(base64Ticket: String) {
                    try {
                        val bytes = android.util.Base64.decode(base64Ticket, android.util.Base64.NO_WRAP)
                        nativeGrxSendRaw(bytes)
                    } catch (t: Throwable) {
                        // A ticket that cannot be sent is not fatal: the PC's
                        // gate stays un-armed and simply never tears the session
                        // down, which is the same permissive behaviour every
                        // pre-2.1.0 server already has.
                        android.util.Log.w("Playtime", "ticket send failed", t)
                    }
                }

                /**
                 * Wheel mode (multi-turn steering) on/off.
                 *
                 * Records the flag and drops the accumulated turn count — turns banked
                 * before a mode change must not offset the new centre by whole revolutions.
                 *
                 * Deliberately does NOT touch requestedOrientation. An earlier version set
                 * it here, which meant merely *having* wheel mode saved forced the whole
                 * app landscape the instant it started — menus and settings included —
                 * because the JS side pushes this flag on mount, not on entering the
                 * controller. Orientation belongs to setScreenOrientation alone, which
                 * knows which screen is showing; it reads wheelModeOn to decide between a
                 * pinned and a sensor-following landscape.
                 */
                @android.webkit.JavascriptInterface
                fun setWheelMode(on: Boolean) {
                    runOnUiThread {
                        try {
                            wheelModeOn = on
                            resetRollUnwrap()
                        } catch (e: Exception) {
                            e.printStackTrace()
                        }
                    }
                }

                /**
                 * Flip between the two landscape directions, for the rotate control inside
                 * the controller.
                 *
                 * Wheel mode pins the orientation, which removes the driver's ability to
                 * simply turn the phone to whichever way round suits their mount — so the
                 * choice has to come back as an explicit control.
                 *
                 * Resets the unwrap: the sensor axis remap is picked from the display
                 * rotation, so flipping it re-frames steering, and any turn count banked
                 * in the old frame is meaningless in the new one.
                 */
                @android.webkit.JavascriptInterface
                fun rotateControllerScreen() {
                    runOnUiThread {
                        try {
                            wheelLandscapeReverse = !wheelLandscapeReverse
                            prefs.edit().putBoolean("wheel_landscape_reverse", wheelLandscapeReverse).apply()
                            requestedOrientation = if (wheelLandscapeReverse)
                                android.content.pm.ActivityInfo.SCREEN_ORIENTATION_REVERSE_LANDSCAPE
                            else
                                android.content.pm.ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
                            resetRollUnwrap()
                            hideSystemUI()
                        } catch (e: Exception) {
                            e.printStackTrace()
                        }
                    }
                }

                @android.webkit.JavascriptInterface
                fun setScreenOrientation(orientation: String) {
                    runOnUiThread {
                        try {
                            // Android's own turn animation, as in 1.4.16 (owner, 2026-11-11: 1.4.16 is the reference).
                            // The page's LOADING curtain is up while it plays, and it hides the switch itself.
                            if (orientation == "landscape-locked") {
                                // The CONTROLLER asks for this one. Wheel mode pins the
                                // orientation here and only here: the sensor axis remap is
                                // chosen from the display rotation, so a mounted phone being
                                // turned would otherwise invert the steering frame under the
                                // driver mid-corner. Direction is whichever they last picked
                                // with the rotate control, so leaving the controller and
                                // coming back keeps their mount orientation.
                                //
                                // With wheel mode OFF this behaves exactly like "landscape",
                                // so nothing changes for anyone not using it.
                                requestedOrientation = if (wheelModeOn) {
                                    if (wheelLandscapeReverse)
                                        android.content.pm.ActivityInfo.SCREEN_ORIENTATION_REVERSE_LANDSCAPE
                                    else
                                        android.content.pm.ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
                                } else {
                                    android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                                }
                                hideSystemUI()
                            } else if (orientation == "landscape") {
                                // Everything else that wants landscape — the layout editor,
                                // the preset editor. These are NOT the controller, so wheel
                                // mode must not pin them; the phone should still turn freely.
                                requestedOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                                hideSystemUI()
                            } else if (orientation == "portrait") {
                                requestedOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                                showSystemUI()
                            } else {
                                requestedOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                            }
                        } catch (e: Exception) {
                            e.printStackTrace()
                        }
                    }
                }
                @android.webkit.JavascriptInterface
                fun getSystemStatsJson(): String {
                    var batteryPct = 75
                    var tempC = 38.4f
                    try {
                        val filter = android.content.IntentFilter(android.content.Intent.ACTION_BATTERY_CHANGED)
                        val batteryStatus = this@MainActivity.registerReceiver(null, filter)
                        val level = batteryStatus?.getIntExtra(android.os.BatteryManager.EXTRA_LEVEL, -1) ?: -1
                        val scale = batteryStatus?.getIntExtra(android.os.BatteryManager.EXTRA_SCALE, -1) ?: -1
                        if (level >= 0 && scale > 0) {
                            batteryPct = (level * 100) / scale
                        }
                        val tempDeciC = batteryStatus?.getIntExtra(android.os.BatteryManager.EXTRA_TEMPERATURE, 0) ?: 384
                        tempC = tempDeciC / 10.0f
                    } catch (e: Exception) {
                        e.printStackTrace()
                    }

                    return "{\"battery\":$batteryPct,\"temp\":$tempC,\"shizuku\":false,\"shizukuRunning\":false,\"bypass\":false}"
                }

                @android.webkit.JavascriptInterface
                fun getGyroscopeDataJson(): String {
                    // Real, already-normalized tilt (-1..1) straight from the native
                    // sensor-fusion filter. `nx`=roll(left/right), `ny`=pitch(up/down).
                    // The JS indicator consumes these directly (no re-processing) for
                    // a true zero-lag readout.
                    // Tilt is valid whenever the sensor is feeding the native filter —
                    // independent of the network engine, so gyro also works in
                    // USB-debugging (WebSocket) mode where the native engine isn't started.
                    // nx = roll (left/right STEERING, deg), ny = pitch (fwd/back, deg),
                    // both from the fused rotation-vector pipeline (onSensorChanged).
                    // age = ms since the newest sample reached the app; the page drops a tilt older than 250 ms.
                    val frame = rollFrame   // before the angle, see the field
                    val nx = fusedRollDeg   // steering vs captured neutral (recenter baked into sensor math)
                    val ny = fusedPitchDeg
                    val age = if (lastSensorEventNs == 0L) -1.0
                              else (android.os.SystemClock.elapsedRealtimeNanos() - lastSensorEventNs) / 1e6
                    // idle = the authoritative resting-flat flag; the JS layer uses
                    // it for the "Idle" indicator AND to gate its own gyro merge, so
                    // both transports share one detector (see gyroRestingFlat docs).
                    // Locale.US: a comma-decimal locale would emit "2,5" and break JSON.parse.
                    return "{\"nx\":$nx,\"ny\":$ny,\"frame\":$frame,\"idle\":$gyroRestingFlat,\"age\":${String.format(java.util.Locale.US, "%.1f", age)}}"
                }



                @android.webkit.JavascriptInterface
                fun getNetworkTelemetryJson(): String {
                    val count = if (isEngineRunning) getNativePacketCount() else 0L
                    // The engine is event-driven, so a fixed 1000 Hz value was
                    // misleading. This is the real one-second send-rate window.
                    val hz = if (isEngineRunning) getNativePacketRateHz() else 0f
                    // Real measured round-trip latency from the native engine (via PC ACK).
                    val latency = if (isEngineRunning) getNativeLatencyMs() else 0f
                    val lastRtt = if (isEngineRunning) getNativeLastRttMs() else 0f
                    // EWMA of consecutive RTT changes: a stability indicator, not loss.
                    val jitter = if (isEngineRunning) getNativeRttJitterMs() else 0f
                    val acks = if (isEngineRunning) getNativeAckCount() else 0L
                    val sendFailures = if (isEngineRunning) getNativeSendFailureCount() else 0L
                    val conn = if (isEngineRunning) connectionType else "none"
                    // linkAlive = the PC actually responded recently (ACK within 2.5s).
                    // This is the true "connected" signal — packetCount only proves WE
                    // are sending (UDP sendto succeeds even with nothing listening), so
                    // closing the PC server now correctly flips the UI to disconnected.
                    val sinceAck = if (isEngineRunning) getMsSinceLastAck() else -1L
                    val linkAlive = sinceAck in 0..2500
                    // engineRunning = the native UDP TX thread is alive and transmitting
                    // REGARDLESS of ACKs. The transport coordinator must use THIS (not
                    // linkAlive) to decide whether a native socket already owns a pad,
                    // otherwise it can open the USB-debug WebSocket during an ACK gap and
                    // produce two virtual controllers.
                    //
                    // sinceAck is exported RAW (-1 = no ACK has EVER arrived) because the
                    // UI needs to tell two very different failures apart:
                    //   -1        we are transmitting and the PC has never once answered
                    //             -> wrong IP, or something is eating the return path
                    //                (VPN, firewall). Input may still be working!
                    //   > 2500    it answered before and went quiet
                    //             -> server closed, PC asleep, Wi-Fi dropped.
                    // Collapsing both into "disconnected" is what made the VPN bug of
                    // 2026-08-10 so confusing: the app said disconnected while the game
                    // was responding to the sticks. See linkState.ts.
                    return "{\"packetCount\":$count,\"hz\":$hz,\"latency\":$latency,\"lastRtt\":$lastRtt,\"jitter\":$jitter,\"ackCount\":$acks,\"sendFailures\":$sendFailures,\"connectionType\":\"$conn\",\"linkAlive\":$linkAlive,\"engineRunning\":$isEngineRunning,\"sinceAck\":$sinceAck}"
                }

                // Game rumble. The page says whether it is wanted (a controller is open and the switch is on) and how
                // strong. gameRumble is for USB debugging, where the PC's packets arrive in the page.
                @android.webkit.JavascriptInterface
                fun setGameRumble(on: Boolean) { rumbleOn = on }

                @android.webkit.JavascriptInterface
                fun setRumbleStrength(level: Int) { rumbleLevel = level.coerceIn(1, 10) }

                @android.webkit.JavascriptInterface
                fun gameRumble(left: Int, right: Int) = onGameRumble(left, right)

                // ── In-app update check ──────────────────────────────────────
                // The web UI compares these to the backend version manifest and,
                // if newer, offers a direct download via openUrl().
                @android.webkit.JavascriptInterface
                fun getAppVersionName(): String = BuildConfig.VERSION_NAME

                @android.webkit.JavascriptInterface
                fun getAppVersionCode(): Int = BuildConfig.VERSION_CODE

                // Device details for in-app rating feedback (feedback.ts).
                // Returns a JSON string with model, manufacturer, OS, app
                // version, and version code so ratings land in the admin
                // inbox with full device context.
                @android.webkit.JavascriptInterface
                fun getDeviceInfoJson(): String {
                    return org.json.JSONObject().apply {
                        put("model", android.os.Build.MODEL)
                        put("manufacturer", android.os.Build.MANUFACTURER)
                        put("os", "Android " + android.os.Build.VERSION.RELEASE)
                        put("appVersion", BuildConfig.VERSION_NAME)
                        put("appCode", BuildConfig.VERSION_CODE)
                    }.toString()
                }

                // Sign in with Google: hand the web layer the result the browser sent back
                // through gamepados://auth — once (handleAuthIntent keeps it until asked).
                @android.webkit.JavascriptInterface
                fun takeAuthReturn(): String {
                    val v = pendingAuthReturn ?: return ""
                    pendingAuthReturn = null
                    return v
                }

                // Open a URL (e.g. the new APK) in the browser / package installer.
                @android.webkit.JavascriptInterface
                fun openUrl(url: String) {
                    runOnUiThread {
                        try {
                            val i = android.content.Intent(android.content.Intent.ACTION_VIEW,
                                                           android.net.Uri.parse(url))
                            i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
                            // Google Play links go to Google Play itself (2026-12-09): on vivo phones a bare
                            // market:// link opened vivo's own App Store, which said "this app is unpublished"
                            // when the owner tapped Update. No Play on the phone → the normal chooser below.
                            val play = url.startsWith("market://") || url.startsWith("https://play.google.com/store/apps/")
                            if (play) {
                                try { startActivity(android.content.Intent(i).setPackage("com.android.vending")); return@runOnUiThread }
                                catch (_: android.content.ActivityNotFoundException) { /* no Google Play: fall through */ }
                            }
                            startActivity(i)
                        } catch (e: Exception) { e.printStackTrace() }
                    }
                }

                // In-app one-click update (direct flavor only): download the new APK
                // (progress + status posted back to JS), verify its SHA-256, then
                // launch the system installer. startApkUpdate itself now comes from
                // the flavor-specific UpdaterBridge superclass — present for
                // "direct", absent for every store flavor. The JS UI falls back to
                // openUrl() (opening the store listing) whenever it's absent.

                // Tells the JS UI which build this is ("direct", "playstore",
                // "aptoide", "uptodown", "amazonstore") so the update-check request
                // can ask the backend for the right update destination.
                @android.webkit.JavascriptInterface
                fun getDistributionChannel(): String = BuildConfig.DISTRIBUTION_CHANNEL

                @android.webkit.JavascriptInterface
                fun getNetworkDetailsJson(): String {
                    // "wifiIp" is the PC server's address from the last connect (the
                    // web UI labels it that way). Empty when never connected — no
                    // fabricated placeholder values that look like detected IPs.
                    val wifiIp = serverIp

                    var usbIp = ""
                    try {
                        val interfaces = java.net.NetworkInterface.getNetworkInterfaces()
                        if (interfaces != null) {
                            while (interfaces.hasMoreElements()) {
                                val element = interfaces.nextElement()
                                if (element.name.contains("rndis") || element.name.contains("usb") || element.name.startsWith("ncm")) {
                                    val addresses = element.inetAddresses
                                    while (addresses.hasMoreElements()) {
                                        val addr = addresses.nextElement()
                                        if (!addr.isLoopbackAddress && addr is java.net.Inet4Address) {
                                            usbIp = addr.hostAddress ?: ""
                                        }
                                    }
                                }
                            }
                        }
                    } catch (e: Exception) {
                        e.printStackTrace()
                    }

                    // Build via JSONObject so a scanned-QR IP containing a quote or
                    // backslash can't break out of the string and corrupt the JSON
                    // (wifiIp comes from the QR payload; usbIp is locally derived).
                    return org.json.JSONObject().put("wifiIp", wifiIp).put("usbIp", usbIp).toString()
                }

                // True only when a USB-tether (RNDIS) interface is actually UP with
                // an IPv4 address — used to auto-pair over USB with no QR scan.
                @android.webkit.JavascriptInterface
                fun isUsbTetherActive(): Boolean = isUsbTetherActiveInternal()

                // USB interface directed-broadcast address (e.g. "192.168.42.255"),
                // or "" if no USB link. The web layer sends USB discovery here so
                // it actually egresses the USB interface, not the Wi-Fi default route.
                @android.webkit.JavascriptInterface
                fun getUsbBroadcastAddress(): String = usbBroadcastSeen ?: usbBroadcastAddress() ?: ""

                // Is a cable plugged in at all? (owner, 2026-12-20) "USB debugging" mode also works over Android's
                // Wireless debugging, with no cable; the page then says "Wireless debugging" instead of "USB debugging".
                // Read from the battery status: USB or AC power means a cable (a laptop's USB-C port can report either).
                @android.webkit.JavascriptInterface
                fun isCablePlugged(): Boolean = try {
                    val b = registerReceiver(null, android.content.IntentFilter(android.content.Intent.ACTION_BATTERY_CHANGED))
                    val plugged = b?.getIntExtra(android.os.BatteryManager.EXTRA_PLUGGED, 0) ?: 0
                    plugged and (android.os.BatteryManager.BATTERY_PLUGGED_USB or android.os.BatteryManager.BATTERY_PLUGGED_AC) != 0
                } catch (_: Exception) { true }

                @android.webkit.JavascriptInterface
                fun requestShizukuPermission() {
                    runOnUiThread {
                        // Shizuku removed for v1.0 — no-op.
                    }
                }

                @android.webkit.JavascriptInterface
                fun setChargeBypass(enabled: Boolean) {
                    runOnUiThread {
                        try {
                            prefs.edit().putBoolean("charge_bypass", enabled).apply()
                            if (enabled) {
                                startChargeBypass()
                            } else {
                                stopChargeBypass()
                            }
                        } catch (e: Exception) {
                            e.printStackTrace()
                        }
                    }
                }

                @android.webkit.JavascriptInterface
                fun exitApp() {
                    runOnUiThread {
                        moveTaskToBack(true)
                    }
                }

                // React calls this on its first painted frame → dismiss the native
                // splash now so it hands off to the JS splash with no blank frame.
                @android.webkit.JavascriptInterface
                fun onUiReady() {
                    uiReady = true
                    runOnUiThread { fadeOutSplash() }
                }

                // doVibrate / vib / the playHaptic body moved to MainActivity level
                // (see playHapticEvent) so the PHASE 3 NativeInputEngine can fire the
                // exact same tiers from the native touch path. The @JavascriptInterface
                // wrappers below delegate — JS behaviour is unchanged.
                @android.webkit.JavascriptInterface
                fun triggerHaptic(durationMs: Int) {
                    tapHandler.post { doVibrate(durationMs, -1) }   // -1 => DEFAULT_AMPLITUDE
                }

                @android.webkit.JavascriptInterface
                fun setHapticStrength(level: Int) {
                    setHapticLevel(level)   // 1..10 from the Settings slider (2.1.2)
                }

                @android.webkit.JavascriptInterface
                fun triggerRumble(left: Double, right: Double, durationMs: Int) {
                    val intensity = Math.max(left, right).toInt().coerceIn(0, 255)
                    if (intensity >= 1) playRumble(intensity, durationMs)
                }

                @android.webkit.JavascriptInterface
                fun getHapticCapabilities(): String {
                    return try {
                        val v = vib()
                        val hasAmp = android.os.Build.VERSION.SDK_INT >= 26 && v.hasAmplitudeControl()
                        var prims = false
                        if (android.os.Build.VERSION.SDK_INT >= 30) {
                            prims = v.areAllPrimitivesSupported(
                                android.os.VibrationEffect.Composition.PRIMITIVE_CLICK,
                                android.os.VibrationEffect.Composition.PRIMITIVE_TICK)
                        }
                        "{\"hasVibrator\":${v.hasVibrator()},\"amplitude\":$hasAmp,\"primitives\":$prims}"
                    } catch (e: Exception) {
                        "{\"hasVibrator\":false,\"amplitude\":false,\"primitives\":false}"
                    }
                }

                // The vibration check in Settings → Feel and the phone details in feedback (2026-12-08).
                @android.webkit.JavascriptInterface
                fun getVibrationStatusJson(): String = vibrationStatus().toString()

                @android.webkit.JavascriptInterface
                fun openPhoneSettings(kind: String) = this@MainActivity.openPhoneSettings(kind)

                // Semantic haptic event → best available effect (intent, not raw ms).
                // Body lives in MainActivity.playHapticEvent so the PHASE 3 native
                // input path fires the identical tiers.
                @android.webkit.JavascriptInterface
                fun playHaptic(event: String) {
                    playHapticEvent(event)
                }

                // Arbitrary amplitude envelope (for the ripple-synced 'expanding' feel).
                // timingsCsv/ampsCsv are comma-separated; amps 0-255 used only when the
                // device has amplitude control, else a plain on/off waveform.
                @android.webkit.JavascriptInterface
                fun playHapticWaveform(timingsCsv: String, ampsCsv: String) {
                    tapHandler.post {
                        try {
                            val v = vib()
                            if (!v.hasVibrator()) return@post
                            val timings = timingsCsv.split(",").mapNotNull { it.trim().toLongOrNull() }.toLongArray()
                            if (timings.isEmpty()) return@post
                            if (android.os.Build.VERSION.SDK_INT >= 26) {
                                val amps = ampsCsv.split(",").mapNotNull { it.trim().toIntOrNull()?.coerceIn(0, 255) }.toIntArray()
                                val effect = if (v.hasAmplitudeControl() && amps.size == timings.size)
                                    android.os.VibrationEffect.createWaveform(timings, amps, -1)
                                else
                                    android.os.VibrationEffect.createWaveform(timings, -1)
                                v.vibrate(effect)
                            } else {
                                @Suppress("DEPRECATION") v.vibrate(timings, -1)
                            }
                        } catch (e: Exception) { e.printStackTrace() }
                    }
                }

                // ── Latency diagnostics: Wi-Fi band/link + battery optimization ──
                @android.webkit.JavascriptInterface
                fun getWifiInfoJson(): String {
                    return try {
                        val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as android.net.wifi.WifiManager
                        @Suppress("DEPRECATION") val info = wm.connectionInfo
                        val freq = info.frequency   // MHz
                        val band = when {
                            freq >= 5925 -> "6 GHz"
                            freq >= 4900 -> "5 GHz"
                            freq >= 2400 -> "2.4 GHz"
                            else -> "—"
                        }
                        "{\"band\":\"$band\",\"freq\":$freq,\"linkSpeed\":${info.linkSpeed},\"rssi\":${info.rssi}}"
                    } catch (e: Exception) {
                        "{\"band\":\"—\",\"freq\":0,\"linkSpeed\":0,\"rssi\":0}"
                    }
                }

                @android.webkit.JavascriptInterface
                fun showTextInput(currentValue: String, hint: String) {
                    runOnUiThread {
                        // Native EditText inside a dialog — keyboard opens in NATIVE layer,
                        // completely separate from the WebView. No WebView pan ever occurs.
                        val editText = android.widget.EditText(this@MainActivity).apply {
                            setText(currentValue)
                            setHint(hint)
                            setSingleLine(true)
                            inputType = android.text.InputType.TYPE_CLASS_TEXT or
                                android.text.InputType.TYPE_TEXT_FLAG_CAP_WORDS
                            setSelectAllOnFocus(true)
                            filters = arrayOf(android.text.InputFilter.LengthFilter(24))
                        }
                        val container = android.widget.FrameLayout(this@MainActivity).apply {
                            val pad = (16 * resources.displayMetrics.density).toInt()
                            setPadding(pad, 0, pad, 0)
                            addView(editText)
                        }
                        android.app.AlertDialog.Builder(this@MainActivity)
                            .setTitle(getString(R.string.layout_name))
                            .setView(container)
                            .setPositiveButton(getString(R.string.done)) { _, _ ->
                                val result = editText.text.toString().trim()
                                val escaped = result
                                    .replace("\\", "\\\\")
                                    .replace("'", "\\'")
                                webView?.evaluateJavascript(
                                    "if(window.__textInputCallback){window.__textInputCallback('$escaped');delete window.__textInputCallback;}",
                                    null
                                )
                            }
                            .setNegativeButton(getString(R.string.cancel), null)
                            .show()
                        // Auto-show keyboard for the native EditText
                        editText.postDelayed({
                            editText.requestFocus()
                            val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager
                            imm.showSoftInput(editText, android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT)
                        }, 100)
                    }
                }

                // One-time storage migration receiver — migrate.html (loaded once
                // from the legacy file:// origin) dumps that origin's localStorage
                // here; onPageFinished replays it into the new https origin so
                // users keep their custom pads + gyro settings across the switch.
                @android.webkit.JavascriptInterface
                fun onLegacyStorageDump(json: String) {
                    pendingLegacyStorage = json
                    runOnUiThread { loadUrl(APP_URL) }
                }
            }, "AndroidBridge")
            
            // Serves the bundled UI from https://appassets.androidplatform.net —
            // a real secure origin, so fetch()/CORS to the backend work normally
            // (file:// pages block them, which is what broke in-app feedback).
            val assetLoader = androidx.webkit.WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", androidx.webkit.WebViewAssetLoader.AssetsPathHandler(this@MainActivity))
                .build()

            webViewClient = object : android.webkit.WebViewClient() {
                override fun shouldInterceptRequest(
                    view: android.webkit.WebView,
                    request: android.webkit.WebResourceRequest
                ): android.webkit.WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                // Pin in-WebView navigation to our own origins. The AndroidBridge
                // (connectToPC, exitApp, and in the direct flavor startApkUpdate)
                // is attached to EVERY page loaded here, so a stray navigation to
                // an external URL would hand a foreign page those privileged
                // methods. Anything that isn't our UI opens in the real browser.
                override fun shouldOverrideUrlLoading(
                    view: android.webkit.WebView,
                    request: android.webkit.WebResourceRequest
                ): Boolean {
                    val u = request.url ?: return false
                    // Compare PARSED scheme/host, never a raw string prefix: a URL
                    // like https://appassets.androidplatform.net@evil.com/ or
                    // https://appassets.androidplatform.net.evil.com/ passes a
                    // startsWith() check yet actually resolves to evil.com, which
                    // would then inherit the AndroidBridge. Match the host exactly.
                    val http = u.scheme == "https" && u.host == "appassets.androidplatform.net"
                    val asset = u.scheme == "file" && u.host.isNullOrEmpty() && (u.path?.startsWith("/android_asset/") == true)
                    val dbg = BuildConfig.DEBUG && u.scheme == "http" && (u.host?.startsWith("192.168.") == true)
                    val allowed = http || asset || dbg
                    if (allowed) return false // let the WebView load it
                    // External link: open in the user's browser, keep it out of ours.
                    val view = android.content.Intent(android.content.Intent.ACTION_VIEW, u)
                    // Play links → Google Play itself, not the phone maker's store (see openUrl, 2026-12-09).
                    if (u.scheme == "market" || (u.host == "play.google.com" && u.path?.startsWith("/store/apps/") == true)) {
                        try { startActivity(android.content.Intent(view).setPackage("com.android.vending")); return true }
                        catch (_: Exception) { /* no Google Play */ }
                    }
                    try { startActivity(view) } catch (_: Exception) {}
                    return true
                }

                // The WebView's own process was killed (Android does this when RAM is short, mostly on low-end phones
                // with 2-3 GB, or while the app sits in the background). Without this handler Android closes the whole
                // app ("GamepadOS has stopped"). Returning true keeps the app alive; we then rebuild the screen by
                // recreating the activity. If it keeps dying (3 times within a minute) we stop retrying and close
                // quietly instead of looping. Only phones on Android 8+ can hit this (before that the WebView runs
                // inside the app's own process, and this method is never called). (2.1.2, low-end review 2026-12-01)
                @androidx.annotation.RequiresApi(26)
                override fun onRenderProcessGone(
                    view: android.webkit.WebView?,
                    detail: android.webkit.RenderProcessGoneDetail?
                ): Boolean {
                    val now = android.os.SystemClock.elapsedRealtime()
                    renderGoneTimes.removeAll { now - it > 60_000L }
                    renderGoneTimes.add(now)
                    android.util.Log.w("GamepadOS", "WebView process gone (crashed=${detail?.didCrash()}) #${renderGoneTimes.size}")
                    runOnUiThread { if (renderGoneTimes.size <= 3) recreate() else finish() }
                    return true
                }

                override fun onPageFinished(view: android.webkit.WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    if (url != null && url.startsWith("https://appassets.androidplatform.net")) pageLoadedOnce = true

                    // Replay the legacy file:// origin's localStorage into the new
                    // origin exactly once, then reload so React boots from the
                    // restored values (its useState initializers already ran).
                    val dump = pendingLegacyStorage
                    if (dump != null && url != null && url.startsWith("https://appassets.androidplatform.net")) {
                        pendingLegacyStorage = null
                        getSharedPreferences("gamepados", MODE_PRIVATE)
                            .edit().putBoolean("webstorage_migrated", true).apply()
                        if (dump != "{}") {
                            val b64 = android.util.Base64.encodeToString(dump.toByteArray(Charsets.UTF_8), android.util.Base64.NO_WRAP)
                            // Reload UNCONDITIONALLY (finally) even if a setItem throws
                            // (e.g. QuotaExceededError). Otherwise the page would never
                            // reload, so the sendGamepadPacket/exitSession bridge below
                            // never injects and controller input is dead for the session.
                            view?.evaluateJavascript(
                                "try{var d=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob('$b64'),function(c){return c.charCodeAt(0)})));" +
                                "for(var k in d){try{localStorage.setItem(k,d[k]);}catch(_){}}}" +
                                "catch(e){console.error('storage migration failed',e);}" +
                                "finally{location.reload();}",
                                null
                            )
                            return // reload re-enters onPageFinished; bridge JS injects then
                        }
                    }

                    view?.evaluateJavascript("""
                        // ── PHASE 0: latency measurement harness (defined FIRST) ───
                        // Declared before sendGamepadPacket because the send path
                        // reads GPM on every packet — input must never depend on a
                        // later statement having executed.
                        window.GPM = { on: true, dispatch: [], bridge: [], last: 0,
                            add: function(a, v) { if (a.length < 4000) a.push(v); },
                            stat: function(a) {
                                if (!a.length) return 'n/a';
                                var s = a.slice().sort(function(x, y) { return x - y; });
                                var sum = 0; for (var i = 0; i < s.length; i++) sum += s[i];
                                var p = function(q) { return s[Math.min(s.length - 1, Math.floor(s.length * q))]; };
                                return 'n=' + s.length + ' avg=' + (sum / s.length).toFixed(2)
                                     + ' p50=' + p(0.5).toFixed(2) + ' p95=' + p(0.95).toFixed(2)
                                     + ' max=' + s[s.length - 1].toFixed(2) + 'ms';
                            },
                            out: function(s) {
                                // console.log is a dead end here (no WebChromeClient),
                                // so send metrics through the bridge to real logcat.
                                if (window.AndroidBridge && window.AndroidBridge.logMetric) {
                                    window.AndroidBridge.logMetric(s);
                                } else { console.log(s); }
                            },
                            report: function() {
                                this.out('touch->JS dispatch: ' + this.stat(this.dispatch));
                                this.out('JS->native bridge : ' + this.stat(this.bridge));
                                this.dispatch = []; this.bridge = [];
                            } };

                        // ── PERF: fast send path (latin1, no base64) ──────────────
                        // 20 bytes -> one 20-char latin1 string -> ISO-8859-1 in Kotlin.
                        // Removes the O(n) concat loop, btoa(), and the Java base64
                        // decode + allocation that the old bridge did on every packet.
                        // Falls back to the legacy base64 method on older shells.
                        var GP_L1 = !!(window.AndroidBridge && window.AndroidBridge.sendGamepadPacketL1);
                        window.sendGamepadPacket = function(buffer) {
                            var bytes = new Uint8Array(buffer);
                            var t0 = GPM.on ? performance.now() : 0;
                            if (GP_L1) {
                                window.AndroidBridge.sendGamepadPacketL1(
                                    String.fromCharCode.apply(null, bytes));
                            } else if (window.AndroidBridge && window.AndroidBridge.sendGamepadPacketNative) {
                                var binary = '';
                                for (var i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
                                window.AndroidBridge.sendGamepadPacketNative(window.btoa(binary));
                            }
                            if (GPM.on) GPM.add(GPM.bridge, performance.now() - t0);
                        };

                        // Measures the segment the RTT badge CANNOT see:
                        //   dispatch = performance.now() - event.timeStamp
                        //              i.e. hardware/OS input timestamp -> JS handler.
                        //              This is the WebView input pipeline cost.
                        //   bridge   = synchronous cost of the JS->native send call
                        //              (encode + marshal + JNI + native enqueue).
                        // Both use the same clock domain, so no correlation needed.
                        // Summary prints every 5s -> visible via logcat (tag chromium)
                        // or CDP. Set window.GPM.on = false to silence.
                        // Capture phase so we time the event BEFORE React's handlers run.
                        window.addEventListener('pointerdown', function(e) {
                            if (!GPM.on || !e.timeStamp) return;
                            var d = performance.now() - e.timeStamp;
                            if (d >= 0 && d < 500) GPM.add(GPM.dispatch, d);
                        }, true);
                        setInterval(function() {
                            if (GPM.on && (GPM.dispatch.length || GPM.bridge.length)) GPM.report();
                        }, 5000);

                        window.exitSession = function() {
                            if (window.AndroidBridge && window.AndroidBridge.exitSession) {
                                window.AndroidBridge.exitSession();
                            }
                        };
                        console.log('JSI sendGamepadPacket bridge injected!');
                        
                        document.documentElement.style.setProperty('--android-safe-top', '${lastTopDp}px');
                        document.documentElement.style.setProperty('--android-safe-bottom', '${lastBottomDp}px');
                        document.documentElement.style.setProperty('--android-safe-left', '${lastLeftDp}px');
                        document.documentElement.style.setProperty('--android-safe-right', '${lastRightDp}px');
                    """.trimIndent(), null)
                }
            }

            // ─── URL Loader ─────────────────────────────────────────────────
            // DEBUG builds only: probe the live Vite dev server first (instant
            // hot-reload), falling back to the bundled assets. RELEASE builds
            // always load the bundled production assets directly — they must
            // never probe the LAN for a dev server (a hostile host answering at
            // that address would otherwise be loaded into this privileged WebView).
            // First launch after the file:// → https origin switch goes through
            // migrate.html (old origin) to carry localStorage over; afterwards —
            // and on fresh installs after one pass — straight to APP_URL.
            val prefs = getSharedPreferences("gamepados", MODE_PRIVATE)
            val needsStorageMigration = !prefs.getBoolean("webstorage_migrated", false)
            val startUrl = if (needsStorageMigration) "file:///android_asset/migrate.html" else APP_URL

            if (needsStorageMigration) {
                // Watchdog: if migrate.html never calls back (JS failure), don't
                // hang on a blank page — skip migration and boot the app.
                postDelayed({
                    if (this.url?.startsWith("file://") == true) {
                        android.util.Log.w("GamepadOS", "Storage migration watchdog fired — booting without migration")
                        prefs.edit().putBoolean("webstorage_migrated", true).apply()
                        loadUrl(APP_URL)
                    }
                }, 4000)
            }

            if (BuildConfig.DEBUG) {
                val DEV_SERVER = "http://192.168.1.39:5173"
                Thread {
                    val useLiveServer = try {
                        val conn = java.net.URL("$DEV_SERVER/").openConnection() as java.net.HttpURLConnection
                        conn.connectTimeout = 800
                        conn.readTimeout = 800
                        conn.responseCode == 200
                    } catch (e: Exception) { false }

                    val urlToLoad = if (useLiveServer) DEV_SERVER else startUrl
                    android.util.Log.i("GamepadOS", "Loading UI from: $urlToLoad")
                    runOnUiThread { loadUrl(urlToLoad) }
                }.start()
            } else {
                loadUrl(startUrl)
            }
        }
        
        webView = webViewInstance
        
        androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(webViewInstance) { view, insets ->
            val systemBars = insets.getInsets(androidx.core.view.WindowInsetsCompat.Type.systemBars() or androidx.core.view.WindowInsetsCompat.Type.displayCutout())
            val displayMetrics = resources.displayMetrics
            
            // A real value, or keep the last real one: a transient zero (the splash hand-off can briefly stop the app
            // drawing behind the bars) used to drop to 44 px for a frame and make the header jump (2026-11-09).
            if (systemBars.top > 0) { lastTopDp = systemBars.top / displayMetrics.density; seenTopInset = true }
            else if (!seenTopInset) lastTopDp = 44f
            if (systemBars.bottom > 0) { lastBottomDp = systemBars.bottom / displayMetrics.density; seenBottomInset = true }
            else if (!seenBottomInset) lastBottomDp = 24f
            lastLeftDp = if (systemBars.left > 0) systemBars.left / displayMetrics.density else 0f
            lastRightDp = if (systemBars.right > 0) systemBars.right / displayMetrics.density else 0f
            
            webViewInstance.evaluateJavascript("""
                document.documentElement.style.setProperty('--android-safe-top', '${lastTopDp}px');
                document.documentElement.style.setProperty('--android-safe-bottom', '${lastBottomDp}px');
                document.documentElement.style.setProperty('--android-safe-left', '${lastLeftDp}px');
                document.documentElement.style.setProperty('--android-safe-right', '${lastRightDp}px');
            """.trimIndent(), null)
            
            insets
        }

        gameContainer.addView(webViewInstance, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)

        // PHASE 3: invisible native touch overlay ABOVE the WebView. It consumes
        // touches only while the JS controller screen has published geometry and
        // called setNativeInputActive(true); otherwise it is GONE and the WebView
        // receives every event exactly as before.
        nativeInput = NativeInputEngine(this)
        gameContainer.addView(nativeInput.overlay, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)

        setContentView(gameContainer)

        // Force the inset dispatch immediately
        androidx.core.view.ViewCompat.requestApplyInsets(webViewInstance)
    }

    // Immersive fullscreen via the modern WindowInsetsController only. The legacy
    // View.SYSTEM_UI_FLAG_* bitmask was deprecated in API 30 and is exactly what
    // Play Console flags as "deprecated APIs for edge-to-edge"; edge-to-edge layout
    // is already established by WindowCompat.setDecorFitsSystemWindows(window, false)
    // in onCreate, so the controller.hide() below is all that's needed to also hide
    // the bars during gameplay.
    /** Fade the splash out, but only once the page's ready state is really on screen under it (see onCreate). */
    private fun fadeOutSplash() {
        val provider = splashProvider ?: return            // not handed over yet: the exit listener calls this again
        if (!uiReady || splashFading) return
        splashFading = true
        var started = false
        val start = {
            if (!started) {
                started = true
                provider.view.animate()
                    .alpha(0f)
                    .setDuration(240L)                      // the logo fades into the app
                    .setInterpolator(android.view.animation.DecelerateInterpolator())
                    .withEndAction {
                        provider.remove()
                        splashProvider = null
                        // Removing the splash can reset this for a frame (the page jumps under the status bar).
                        WindowCompat.setDecorFitsSystemWindows(window, false)
                        mainHandler.postDelayed({ settleLaunch() }, 500)   // now the held-back start-up work may run
                    }
                    .start()
            }
        }
        val wv = webView
        if (wv != null && android.os.Build.VERSION.SDK_INT >= 23) {
            // Called when the page as it is NOW will be drawn in the next frame; wait that frame too, then fade.
            wv.postVisualStateCallback(1L, object : android.webkit.WebView.VisualStateCallback() {
                override fun onComplete(requestId: Long) {
                    android.view.Choreographer.getInstance().postFrameCallback {
                        android.view.Choreographer.getInstance().postFrameCallback { start() }
                    }
                }
            })
            mainHandler.postDelayed({ start() }, 700)       // never wait longer than this
        } else start()
    }

    private var barsHidden = false

    /** Android 10 and older bring the status bar back when the app is left and opened again: the clock stood on BACK. */
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus && barsHidden && android.os.Build.VERSION.SDK_INT < 30) hideSystemUI()
    }

    private fun hideSystemUI() {
        runOnUiThread {
            barsHidden = true
            try {
                val windowInsetsController = WindowCompat.getInsetsController(window, window.decorView)
                windowInsetsController.systemBarsBehavior =
                    WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                windowInsetsController.hide(WindowInsetsCompat.Type.systemBars())
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    private fun showSystemUI() {
        runOnUiThread {
            barsHidden = false
            try {
                val windowInsetsController = WindowCompat.getInsetsController(window, window.decorView)
                windowInsetsController.show(WindowInsetsCompat.Type.systemBars())
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    /** The QR camera shows THROUGH the page, so the WebView is see-through only while the camera is on;
     *  otherwise it is the app's brown, so an unpainted page frame is never a different colour (2026-11-09). */
    private fun cameraBehindPage(on: Boolean) {
        previewView.visibility = if (on) View.VISIBLE else View.INVISIBLE
        webView?.setBackgroundColor(if (on) Color.TRANSPARENT else Color.parseColor("#1A1210"))
    }

    // Counts scans, so an answer that arrives after the scanner was closed or restarted is ignored. Main thread only.
    private var scanTurn = 0

    private fun startOwnScanner() {
        if (allPermissionsGranted()) {
            cameraBehindPage(true)
            startCameraXScanner()
        } else {
            ActivityCompat.requestPermissions(this, REQUIRED_PERMISSIONS, REQUEST_CODE_PERMISSIONS)
        }
    }

    /** Hand the text of a QR code to the page. */
    private fun deliverQr(text: String) = evalJs("if (window.onQRScanned) window.onQRScanned(${org.json.JSONObject.quote(text)});")

    private fun startCameraXScanner() {
        val turn = scanTurn
        val cameraProviderFuture = ProcessCameraProvider.getInstance(this)
        cameraProviderFuture.addListener({
            // The scanner was closed (or opened again) while the camera was getting ready: do not switch it on behind the page.
            if (turn != scanTurn || isFinishing || isDestroyed) return@addListener
            try {
                val cameraProvider = cameraProviderFuture.get()
                activeCameraProvider = cameraProvider
                val preview = Preview.Builder().build().also { it.setSurfaceProvider(previewView.surfaceProvider) }
                val imageAnalysis = ImageAnalysis.Builder().build().also {
                    it.setAnalyzer(cameraExecutor) { imageProxy -> processImage(imageProxy) }
                }
                cameraProvider.unbindAll()
                cameraProvider.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, preview, imageAnalysis)
            } catch (e: Exception) {
                e.printStackTrace()
                Toast.makeText(this, getString(R.string.camera_failed, e.message ?: ""), Toast.LENGTH_LONG).show()
            }
        }, ContextCompat.getMainExecutor(this))
    }

    private fun stopCameraXScanner() {
        try {
            activeCameraProvider?.unbindAll()
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    @androidx.annotation.OptIn(androidx.camera.core.ExperimentalGetImage::class)
    private fun processImage(imageProxy: ImageProxy) {
        val now = System.currentTimeMillis()
        if (now - lastAnalysisTime < 300) {
            try { imageProxy.close() } catch(e: Exception) {}
            return
        }
        lastAnalysisTime = now

        if (isEngineRunning) {
            try { imageProxy.close() } catch(e: Exception) {}
            return
        }

        try {
            val mediaImage = imageProxy.image
            if (mediaImage == null) {
                try { imageProxy.close() } catch(e: Exception) {}
                return
            }

            // Decode with ZXing off the Y (luminance) plane of the YUV_420_888 frame.
            val width = mediaImage.width
            val height = mediaImage.height
            val plane = mediaImage.planes[0]
            val buffer = plane.buffer
            val rowStride = plane.rowStride
            val pixelStride = plane.pixelStride
            val data = ByteArray(width * height)
            val rowBytes = ByteArray(rowStride)
            buffer.rewind()
            var outPos = 0
            for (row in 0 until height) {
                val toRead = minOf(rowStride, buffer.remaining())
                if (toRead <= 0) break
                buffer.get(rowBytes, 0, toRead)
                if (pixelStride == 1) {
                    System.arraycopy(rowBytes, 0, data, outPos, minOf(width, toRead))
                } else {
                    var col = 0
                    while (col < width && col * pixelStride < toRead) { data[outPos + col] = rowBytes[col * pixelStride]; col++ }
                }
                outPos += width
            }

            // Try center-crop first (QR rarely fills the frame), then the full frame;
            // and two binarizers (Hybrid, then GlobalHistogram) — raw ZXing needs the help.
            val full = PlanarYUVLuminanceSource(data, width, height, 0, 0, width, height, false)
            val cropW = (width * 0.8).toInt().coerceAtLeast(1)
            val cropH = (height * 0.8).toInt().coerceAtLeast(1)
            val cropped = try {
                PlanarYUVLuminanceSource(data, width, height, (width - cropW) / 2, (height - cropH) / 2, cropW, cropH, false)
            } catch (e: Exception) { full }
            val payload: String? = run decode@{
                for (src in listOf(cropped, full)) {
                    for (useGlobal in listOf(false, true)) {
                        try {
                            val binarizer = if (useGlobal) com.google.zxing.common.GlobalHistogramBinarizer(src) else HybridBinarizer(src)
                            return@decode qrReader.decode(BinaryBitmap(binarizer), qrHints).text
                        } catch (e: Exception) {
                            // not found with this combo — try next
                        } finally { qrReader.reset() }
                    }
                }
                null
            }
            android.util.Log.d("QRScan", "frame ${width}x${height} stride=$rowStride px=$pixelStride decoded=${payload != null}")

            if (payload != null && !isEngineRunning) {
                deliverQr(payload)
            }
            try { imageProxy.close() } catch(e: Exception) {}
        } catch (e: Exception) {
            e.printStackTrace()
            try { imageProxy.close() } catch(e: Exception) {}
        }
    }

    private fun cleanupSessionAndReturn() {
        isEngineRunning = false
        isTransitioning.set(false)
        stopChargeBypass()
        stopConnLog()
        stopNetworkNative()

        // Release MulticastLock safely to prevent battery drainage
        try {
            multicastLock?.let {
                if (it.isHeld) {
                    it.release()
                }
            }
            multicastLock = null
            wifiLock?.let { if (it.isHeld) it.release() }
            wifiLock = null
            android.util.Log.i("GamepadOS", "MulticastLock + Wi-Fi low-latency lock released.")
        } catch (e: Exception) {
            e.printStackTrace()
        }
        
        runOnUiThread {
            scanTurn++
            cameraBehindPage(false)
            stopCameraXScanner()
            showSystemUI()
            // PHASE 3: session teardown must also take the native overlay out of the
            // touch path (JS deactivates on screen-leave too; this is belt-and-braces).
            try { if (::nativeInput.isInitialized) nativeInput.setActive(false) } catch (e: Exception) {}
            webView?.evaluateJavascript("if (window.onSessionExited) window.onSessionExited();", null)
        }
    }

    private fun startChargeBypass() {
        // Charge bypass removed for v1.0 (was Shizuku-only) — no-op.
    }

    private fun stopChargeBypass() {
        // Charge bypass removed for v1.0 — no-op.
    }

    override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
        super.onConfigurationChanged(newConfig)
        applyLetterboxing(newConfig)
    }

    private fun applyLetterboxing(config: android.content.res.Configuration) {
        runOnUiThread {
            try {
                if (gameContainer.parent !is android.widget.FrameLayout) return@runOnUiThread
                val lp = gameContainer.layoutParams as? android.widget.FrameLayout.LayoutParams ?: return@runOnUiThread
                // Tablets used to get a phone-shaped box (20:9 / 9:20) in the middle of the screen
                // (smallestScreenWidthDp >= 600). Seen on the owner's Lenovo Tab M10 (2026-12-01): the
                // home screen was a narrow strip with its bottom bar not reaching the edges, and the
                // controller had empty bands above and below. The pages are already built for any width
                // (centred content, the controller scales to fill), so every device now gets the whole
                // screen. The touch layer sits in this same container, so it always lines up.
                lp.width = ViewGroup.LayoutParams.MATCH_PARENT
                lp.height = ViewGroup.LayoutParams.MATCH_PARENT
                lp.gravity = android.view.Gravity.TOP or android.view.Gravity.START
                gameContainer.layoutParams = lp
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    private fun updateScreenAwake() {
        if (screenAwakePolicy.keepAwake) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }

    override fun onStart() { super.onStart(); onScreen = true }

    override fun onStop() { onScreen = false; super.onStop() }

    override fun onResume() {
        super.onResume()
        if (::nativeInput.isInitialized) nativeInput.onHostResumed()
        screenAwakePolicy.resumed = true
        updateScreenAwake()
        if (isEngineRunning) {
            try { multicastLock?.let { if (!it.isHeld) it.acquire() } } catch (_: Exception) {}
            try { wifiLock?.let { if (!it.isHeld) it.acquire() } } catch (_: Exception) {}
        }
        // Register ONLY the fused rotation-vector sensor for steering. Raw accel/gyro
        // are no longer used (they had a gravity blind-spot at steep/vertical holds).
        // FASTEST = up to 200 Hz on this device (vs 50 Hz for GAME) → more samples
        // than the display refresh, so the indicator never repeats a frame = smooth.
        if (sensorThread == null) {
            sensorThread = android.os.HandlerThread("gyro-sensor").apply { start() }
            sensorHandler = android.os.Handler(sensorThread!!.looper)
        }
        synchronized(sensorStateLock) { lastSteeringRotation = -1 }     // the phone may have been turned any way meanwhile
        rotationSensor?.let {
            // 4-arg overload → events delivered on sensorHandler's thread, off the UI looper.
            sensorManager.registerListener(this, it, android.hardware.SensorManager.SENSOR_DELAY_FASTEST, sensorHandler)
            if (BuildConfig.TILT_TEST) sensorManager.getDefaultSensor(android.hardware.Sensor.TYPE_GYROSCOPE)?.let { g ->
                sensorManager.registerListener(this, g, android.hardware.SensorManager.SENSOR_DELAY_FASTEST, sensorHandler)
            }
        }
        // (Re)start the USB-tether watcher. Reset lastUsbActive so the current
        // state is re-broadcast on resume — handles "plugged in while app was
        // backgrounded" and "returned to app after enabling USB tethering".
        usbWatchHandler.removeCallbacks(usbWatchRunnable)
        lastUsbActive = null
        usbBroadcastSeen = null
        usbWatchOn = true
        usbWatchHandler.post(usbWatchRunnable)
        // Catch a cold-start launch via USB accessory attach (the launch Intent
        // persists across onCreate→onResume; handleAccessoryIntent no-ops if we're
        // already on an AOA session).
        handleAccessoryIntent(intent)
        handleAuthIntent(intent)
        checkPageAfterResume()
    }

    // Set once the page has loaded; until then an empty page is just "still starting".
    @Volatile private var pageLoadedOnce = false

    /** Back from the lock screen / recents: make sure the page is really on screen (blank-screen reports 2026-12-15).
     *  Repaint it, and if the page itself came back empty (its content was lost while hidden), load it again. */
    private fun checkPageAfterResume() {
        val wv = webView ?: return
        wv.invalidate()
        if (!pageLoadedOnce) return
        mainHandler.postDelayed({
            if (isFinishing || webView !== wv) return@postDelayed
            wv.evaluateJavascript("(function(){var r=document.getElementById('root');return r?r.childElementCount:-1})()") { n ->
                if (n == "0" || n == "-1") {
                    android.util.Log.w("GamepadOS", "page empty after resume ($n) - reloading")
                    padOff()      // the page starts again on Home and knows of no controller: its touch window would stay on top
                    guestTrial.setActive(false)     // and nobody would stop a signed-out player's clock
                    wv.loadUrl(APP_URL)
                } else wv.invalidate()
            }
        }, 400)
    }

    override fun onPause() {
        super.onPause()
        screenAwakePolicy.resumed = false
        sensorManager.unregisterListener(this)
        // The UDP engine keeps running while paused (see the note below) and re-sends the
        // LAST payload as its keep-alive. With the sensor now off, that froze whatever tilt
        // was in it: notification shade, a pop-up over the game or the lock screen left the
        // PC holding the wheel to one side ("gyro locked to the right", 2026-12-12). Tell
        // the native engine so it drops the gyro and every held touch, and sends neutral.
        if (::nativeInput.isInitialized) nativeInput.onHostPaused()
        usbWatchOn = false
        usbWatchHandler.removeCallbacks(usbWatchRunnable)

        // ── Release everything that only makes sense while the user is here ──
        //
        // Until this was added, a backgrounded-but-still-paired app kept the
        // screen forced awake, Wi-Fi power-save disabled and a multicast lock
        // held — indefinitely, because none of them were released anywhere
        // except on explicit teardown. Leaving the app entirely did not stop
        // them. That is the battery and heat complaint a paying user notices,
        // and it costs nothing to fix.
        //
        // FLAG_KEEP_SCREEN_ON is the worst of the three: it was added once,
        // under a comment reading "OLED Blackout & Thermal Optimization", and
        // never cleared. It did the exact opposite of what the comment claims.
        updateScreenAwake()
        releaseRadioLocks()

        // NOTE: the UDP engine is deliberately NOT stopped here. It holds the
        // standing link the PC server expects on every screen, and tearing it
        // down on a notification shade or an incoming call would drop the
        // session and force a re-pair. Stopping it needs the reconnect path
        // exercised on a real device first — see the audit's P0-2.
    }

    /**
     * Drop the Wi-Fi low-latency and multicast locks if we hold them.
     *
     * Safe to call when they are already released or were never taken: both are
     * null-checked and `isHeld`-checked. They are re-acquired by the connect
     * path, so a resume that reconnects gets them back.
     */
    private fun releaseRadioLocks() {
        try { multicastLock?.let { if (it.isHeld) it.release() } } catch (ignored: Exception) {}
        try { wifiLock?.let { if (it.isHeld) it.release() } } catch (ignored: Exception) {}
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        // Phone already running when plugged into the PC → warm USB-accessory attach.
        handleAccessoryIntent(intent)
        handleAuthIntent(intent)
    }

    // ── Sign in with Google ───────────────────────────────────────────────────
    // Google refuses OAuth inside a WebView, so the web layer opens the phone's browser and
    // the browser comes back through gamepados://auth?code=… (or ?error=…). The page may not
    // be loaded yet (cold start through the link), so the result waits here until the web
    // layer asks for it with takeAuthReturn(); the DOM event below is only a nudge.
    @Volatile private var pendingAuthReturn: String? = null

    private fun handleAuthIntent(intent: Intent?) {
        val data = intent?.data ?: return
        if (data.scheme != "gamepados" || data.host != "auth") return
        val code = data.getQueryParameter("code")
        val json = org.json.JSONObject().apply {
            if (!code.isNullOrEmpty()) put("code", code) else put("error", data.getQueryParameter("error") ?: "failed")
        }.toString()
        pendingAuthReturn = json
        intent.data = null   // consumed: a later onResume must not replay it
        try {
            webView?.evaluateJavascript("window.dispatchEvent(new Event('gamepados:auth-return'))", null)
        } catch (e: Exception) { /* the web layer also checks on focus and on start */ }
    }

    override fun onSensorChanged(event: android.hardware.SensorEvent) {
        val t = event.sensor.type
        if (BuildConfig.TILT_TEST && t == android.hardware.Sensor.TYPE_GYROSCOPE) {
            TiltRate.toView(event.values, lastSteeringRotation == android.view.Surface.ROTATION_270, gyroRateView)
            gyroRateNs = event.timestamp
            return
        }
        if (t != android.hardware.Sensor.TYPE_GAME_ROTATION_VECTOR &&
            t != android.hardware.Sensor.TYPE_ROTATION_VECTOR) return

        // Fused attitude → rotation matrix (device→world).
        synchronized(sensorStateLock) {
        android.hardware.SensorManager.getRotationMatrixFromVector(fusionRotMatrix, event.values)

        // Remap into a consistent LANDSCAPE-VIEW frame so the zero + axes are identical in
        // either landscape orientation (app is SENSOR_LANDSCAPE → ROTATION_90 or _270).
        // Asked 20 times a second, not on all ~200 samples: it is a system lookup and only changes when the phone is flipped.
        if (event.timestamp - rotationReadNs > 50_000_000L || event.timestamp < rotationReadNs) {
            val tall = resources.configuration.orientation == android.content.res.Configuration.ORIENTATION_PORTRAIT
            val now = ScreenAxes.padRotation(currentDisplayRotation(), tall)
            // The two change one after the other while the screen turns: a new value counts when it was read twice.
            if (now == rotationReadLast || rotationReadNs == 0L) viewRotation = now
            rotationReadLast = now; rotationReadNs = event.timestamp
        }
        val rotation = viewRotation
        android.hardware.SensorManager.remapCoordinateSystem(fusionRotMatrix, ScreenAxes.x(rotation), ScreenAxes.y(rotation), fusionRemapped)

        // World-up in the remapped view frame (3rd row). Level phone (screen vertical,
        // facing you) → up ≈ (0, 1, 0).
        val ux = fusionRemapped[6]
        val uy = fusionRemapped[7]
        val uz = fusionRemapped[8].coerceIn(-1f, 1f)
        // "Not a number" from the sensor: it would stay in the filters for good, and the next packet could not be built (a
        // crash). Skipped: with no good reading for 250 ms the tilt goes neutral, and the next good one steers again.
        if ((ux + uy + uz).isNaN()) return
        // The angle starts over when the screen was turned round or the sensor was off (onResume). In wheel mode also when the
        // phone is picked up from a table: the wheel was often a whole turn out then.
        val pickedUp = putDown.pickedUp(ux * ux + uy * uy, event.timestamp)
        val startOver = rotation != lastSteeringRotation || (pickedUp && wheelModeOn)
        if (startOver) {
            resetRollUnwrap()
            pitchFilter.reset()
            lastSteeringRotation = rotation
        }
        // ROLL = angle of up WITHIN the screen plane = left/right steering. Both legs
        // (ux,uy) stay large in play holds → stable; ratio is preserved as you lean
        // forward/back → decoupled from pitch; no gimbal-lock except screen-flat.
        val rollRaw  = STEER_SIGN  * Math.toDegrees(Math.atan2(ux.toDouble(), uy.toDouble()))
        // Unwrap the ±180° seam into continuous multi-turn travel BEFORE smoothing.
        // Order is load-bearing: filtering across the discontinuity produces a garbage
        // spike, which at a steering wheel is a full-lock jerk mid-corner. See unwrapRoll.
        val rollDeg  = unwrapRoll(rollRaw)
        // PITCH = how far up tips OUT of the screen plane = forward/back lean (3D look Y).
        val pitchDeg = PITCH_SIGN * Math.toDegrees(Math.asin(uz.toDouble()))
        var rollRate = Double.NaN; var pitchRate = Double.NaN
        if (BuildConfig.TILT_TEST && kotlin.math.abs(event.timestamp - gyroRateNs) < 30_000_000L) {   // a fresh reading only
            TiltRate.degPerSec(ux.toDouble(), uy.toDouble(), uz.toDouble(), gyroRateView, tiltRates)
            rollRate = STEER_SIGN * tiltRates[0]; pitchRate = PITCH_SIGN * tiltRates[1]
        }
        val useRate = tiltRecorder?.oldTilt != true
        fusedRollDeg  = rollFilter.filter(rollDeg, event.timestamp, if (useRate) rollRate else Double.NaN).toFloat()
        fusedPitchDeg = pitchFilter.filter(pitchDeg, event.timestamp, if (useRate) pitchRate else Double.NaN).toFloat()
        tiltRecorder?.add(event.timestamp, gyroRateNs, rollDeg, rollRate, fusedRollDeg, pitchDeg, pitchRate, fusedPitchDeg)
        if (startOver) rollFrame++
        lastSensorEventNs = android.os.SystemClock.elapsedRealtimeNanos()   // arrival time, see the field

        // Resting-flat detection — see the field docs. Uses the raw up-vector
        // (well-defined at every pose, unlike roll), gated by the user setting.
        val onTable = tableRest.resting(ux * ux + uy * uy, event.timestamp)
        if (gyroIdleDetectEnabled) {
            val flat = kotlin.math.abs(uz) >= flatUz
            val moved = kotlin.math.abs(ux - prevUx) + kotlin.math.abs(uy - prevUy) +
                        kotlin.math.abs(uz - prevUz) > stillEps
            if (moved || !flat) stillSinceNs = event.timestamp
            gyroRestingFlat = onTable || (flat && (event.timestamp - stillSinceNs) >= idleNs)
        } else {
            gyroRestingFlat = false
            stillSinceNs = event.timestamp
        }
        prevUx = ux; prevUy = uy; prevUz = uz
        }
        // PHASE 3: while the native input path owns the payload, each ~200 Hz fused
        // sample rebuilds + injects it right here on the sensor thread — gyro cadence
        // is decoupled from the WebView AND the display refresh (the Phase 3a goal).
        // No-op unless the overlay is active and gyro is on.
        if (::nativeInput.isInitialized) nativeInput.onGyroSample()
    }

    /** ms since the newest fused sample; huge when there has never been one. The sensor stops on pause and
     *  can stop silently on some phones — a tilt older than this must never keep steering. */
    internal fun gyroSampleAgeMs(): Float {
        val last = lastSensorEventNs
        if (last == 0L) return Float.MAX_VALUE
        return (android.os.SystemClock.elapsedRealtimeNanos() - last) / 1e6f
    }

    // Display rotation, version-safe (Activity.display on API 30+, else WindowManager).
    private fun currentDisplayRotation(): Int = try {
        if (android.os.Build.VERSION.SDK_INT >= 30) display?.rotation ?: android.view.Surface.ROTATION_0
        else @Suppress("DEPRECATION") windowManager.defaultDisplay.rotation
    } catch (e: Exception) { android.view.Surface.ROTATION_0 }

    override fun onAccuracyChanged(sensor: android.hardware.Sensor, accuracy: Int) {}

    /**
     * Tell the fusion filters the current full-lock travel (the gyro "sensitivity", and
     * in wheel mode the lock-to-lock range) so their speed term stays proportional to the
     * axis range instead of raw degrees. Both axes get it: the JS path divides nx AND ny
     * by the same sensDeg, so both are widened together by wheel mode.
     *
     * Deliberately routed through the Activity rather than read in NativeInputEngine: the
     * filters run here in onSensorChanged and feed BOTH input paths (JS pumpGyro and the
     * native engine), so fixing it here fixes both at once and they cannot drift — the
     * same reasoning as unwrapRoll above, and the drift that caused 26d5368.
     */
    internal fun setGyroFullLock(deg: Double) {
        rollFilter.fullLockDeg = deg
        pitchFilter.fullLockDeg = deg
    }

    // ── AOA direct-USB transport (Plan B): ~1-2 ms wired latency ──────────────
    // When the phone is plugged into the PC running GamepadServer (which performs
    // the AOA handshake), Android delivers a USB_ACCESSORY_ATTACHED intent. We open
    // the accessory, hand its raw fd to the native engine, and the existing low-
    // latency TX thread write()s/read()s 20-byte frames over USB bulk — no IP stack,
    // no adb. Identity strings must match res/xml/accessory_filter.xml AND the PC's
    // handshake (apps/pc-server/aoa_transport.py).
    private fun handleAccessoryIntent(intent: Intent?) {
        if (intent == null) return
        if (intent.action != android.hardware.usb.UsbManager.ACTION_USB_ACCESSORY_ATTACHED) return
        // Already on an AOA session? don't double-start. (If we're on Wi-Fi/tether,
        // usbAccessory is null, so we proceed and switch transports below.)
        if (isEngineRunning && usbAccessory != null) return
        val accessory: android.hardware.usb.UsbAccessory? =
            intent.getParcelableExtra(android.hardware.usb.UsbManager.EXTRA_ACCESSORY)
        if (accessory != null) connectAccessory(accessory)
    }

    private fun connectAccessory(accessory: android.hardware.usb.UsbAccessory) {
        val usbManager = getSystemService(Context.USB_SERVICE) as android.hardware.usb.UsbManager
        if (usbManager.hasPermission(accessory)) {
            openAccessoryAndStart(usbManager, accessory)
            return
        }
        // Register a one-shot permission receiver, then ask the user.
        if (usbPermissionReceiver == null) {
            usbPermissionReceiver = object : android.content.BroadcastReceiver() {
                override fun onReceive(ctx: Context, recvIntent: Intent) {
                    if (recvIntent.action != ACTION_USB_PERMISSION) return
                    val granted = recvIntent.getBooleanExtra(
                        android.hardware.usb.UsbManager.EXTRA_PERMISSION_GRANTED, false)
                    val acc: android.hardware.usb.UsbAccessory? =
                        recvIntent.getParcelableExtra(android.hardware.usb.UsbManager.EXTRA_ACCESSORY)
                    if (granted && acc != null) {
                        openAccessoryAndStart(
                            getSystemService(Context.USB_SERVICE) as android.hardware.usb.UsbManager, acc)
                    } else {
                        android.util.Log.w("GamepadOS", "USB accessory permission denied.")
                    }
                }
            }
            val filter = android.content.IntentFilter(ACTION_USB_PERMISSION)
            // API 33+ requires an explicit exported/not-exported flag on runtime receivers.
            if (android.os.Build.VERSION.SDK_INT >= 33) {
                registerReceiver(usbPermissionReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
            } else {
                @Suppress("UnspecifiedRegisterReceiverFlag")
                registerReceiver(usbPermissionReceiver, filter)
            }
        }
        val piFlags = if (android.os.Build.VERSION.SDK_INT >= 31)
            android.app.PendingIntent.FLAG_MUTABLE else 0
        val pi = android.app.PendingIntent.getBroadcast(
            this, 0, Intent(ACTION_USB_PERMISSION).setPackage(packageName), piFlags)
        usbManager.requestPermission(accessory, pi)
    }

    private fun openAccessoryAndStart(
        usbManager: android.hardware.usb.UsbManager,
        accessory: android.hardware.usb.UsbAccessory
    ) {
        runOnUiThread {
            // Single engine / single TX thread: tear down any existing Wi-Fi or
            // tether session first (mirrors connectToPC's transition guard).
            if (isEngineRunning) {
                stopConnLog()
                try { stopNetworkNative() } catch (e: Exception) {}
                try {
                    multicastLock?.let { if (it.isHeld) it.release() }; multicastLock = null
                    wifiLock?.let { if (it.isHeld) it.release() }; wifiLock = null
                } catch (e: Exception) {}
                isEngineRunning = false
                isTransitioning.set(false)
            }
            // BUG 8 FIX: null out the old GrxClient so grxSeal() doesn't use the
            // stale Wi-Fi UDP session to send encrypted frames over a dead socket.
            grx?.stop()
            grx = null
            try {
                val pfd = usbManager.openAccessory(accessory) ?: run {
                    android.util.Log.e("GamepadOS", "openAccessory returned null.")
                    return@runOnUiThread
                }
                // detachFd() transfers fd ownership to native (which close()s it in
                // stopNetworkNative). The ParcelFileDescriptor must NOT also close it.
                val fd = pfd.detachFd()
                usbAccessory = accessory
                isEngineRunning = true
                connectionType = "wired"
                startChargeBypass()
                initAccessoryNative(fd)
                hideSystemUI()
                // Tell the web UI it's on the AOA wired path (so it shows the right
                // badge and doesn't also try the WebSocket/UDP transports).
                webView?.evaluateJavascript(
                    "if(window.onAccessoryConnected)window.onAccessoryConnected();", null)
                android.util.Log.i("GamepadOS", "AOA accessory engine started (fd=$fd).")
            } catch (e: Exception) {
                // BUG 4 FIX: if initAccessoryNative (or anything above) throws, reset
                // isEngineRunning so the app isn't permanently stuck thinking it's connected.
                android.util.Log.e("GamepadOS", "Failed to start AOA accessory: ${e.message}")
                isEngineRunning = false
                usbAccessory = null
            }
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        if (::nativeInput.isInitialized) nativeInput.destroy()
        tapThread.quit()   // also drops a let-go tap still waiting (2.1.4)
        // Before anything else: a payment SDK can call back on its own thread
        // well after this point, and the sink it would reach is about to die.
        PurchaseRelay.detach()
        guestTrial.setActive(false)
        cameraExecutor.shutdown()
        try { sensorManager.unregisterListener(this) } catch (e: Exception) {}
        sensorThread?.quitSafely(); sensorThread = null; sensorHandler = null
        usbWatchThread.quit()
        try { usbPermissionReceiver?.let { unregisterReceiver(it) }; usbPermissionReceiver = null } catch (e: Exception) {}
        // BUG 5 FIX: always reset both flags in onDestroy so a recreated Activity
        // (rotation, memory pressure) starts fresh and isn't blocked by stale state.
        isTransitioning.set(false)
        if (isEngineRunning) {
            stopChargeBypass()
            stopConnLog()
            stopNetworkNative()
        }
        isEngineRunning = false
        // Release the Wi-Fi/multicast locks here too. exitApp() and swipe-from-
        // recents reach onDestroy without going through cleanupSessionAndReturn,
        // so without this the low-latency WifiLock + MulticastLock would stay held
        // by the cached process and drain the battery.
        try {
            multicastLock?.let { if (it.isHeld) it.release() }
            multicastLock = null
            wifiLock?.let { if (it.isHeld) it.release() }
            wifiLock = null
        } catch (e: Exception) {}
        destroyGameplaySurface()
        // Destroy the WebView so its renderer threads don't outlive the activity.
        try {
            webView?.let {
                (it.parent as? ViewGroup)?.removeView(it)
                it.destroy()
            }
            webView = null
        } catch (e: Exception) {}
    }


    companion object {
        init { System.loadLibrary("gamepad_engine") }
    }
}
