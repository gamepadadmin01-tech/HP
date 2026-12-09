package com.gamepad.camos

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Rect
import android.graphics.SurfaceTexture
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraConstrainedHighSpeedCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CameraMetadata
import android.hardware.camera2.CaptureRequest
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaCodecList
import android.media.MediaFormat
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.util.Log
import android.util.Range
import android.util.Size
import android.view.Surface
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt

/** Everything the user can set. Comes from the UI as JSON (Settings tab + the live camera panel). */
data class CamSettings(
    val quality: Int = 720,          // 480 / 720 / 1080
    val fps: Int = 30,               // 15 / 24 / 30 / 60
    val bitrateKbps: Int = 0,        // 0 = automatic
    val shape: String = "auto",      // auto (as the phone is held when Start is pressed) / landscape / portrait
    val cameraId: String = "",       // "" = the main camera on the chosen side
    val front: Boolean = false,
    val zoom: Float = 1f,
    val focus: String = "auto",      // auto / manual
    val focusDistance: Float = 0f,   // manual focus: 0 = far … 1 = closest the lens can do
    val stabilize: Boolean = false,  // raw camera by default (2026-12-01): no stabilisation crop
    val ev: Int = 0,                 // brightness, in the camera's own exposure steps
    val wb: String = "auto",         // auto / daylight / cloudy / incandescent / fluorescent
    val antiband: String = "auto",   // auto / 50 / 60 / off
    val nr: String = "normal",       // off / normal / strong
    val lowLight: Boolean = false,
    val look: String = "none",       // none / warm / cool / vivid / bw / film (Premium)
    val smooth: Float = 0f,          // face smoothing 0…1 (Premium)
    val watermark: Boolean = true,
    val torch: Boolean = false,
    val mirror: Boolean = true,
    /** Mirror the picture the PC gets (and records), left to right, any lens. Off by default: the true picture
     *  (owner, 2026-12-02: "add mirror option so users can simply mirror the cam"). */
    val flipOut: Boolean = false,
    val udp: Boolean = true,         // smooth Wi-Fi mode (UdpLink.kt); the USB cable always uses TCP
    val faceExposure: Boolean = false, // face priority: exposure/focus/colour follow faces (where the camera has it)
    /** The phone maker's "video call" stream tuning (Android 13+); off by default (2026-12-01: it can soften detail). */
    val callTuning: Boolean = false,
    val blur: Boolean = false,       // Premium: background blur (Vision.kt + GlPipeline)
    val blurStrength: Float = 0.6f,  // 0 = light … 1 = strong
    val autoFrame: Boolean = false,  // Premium: keep the face framed with a gentle zoom
    /** Heat Manager rule (owner, 2026-11-29): "quality" / "balanced" never lower the stream; only "coolest" lets the
     *  phone lower the bitrate when it is about to overheat. */
    val heatRule: String = "quality",
) {
    companion object {
        fun from(json: String): CamSettings = try {
            val o = JSONObject(json)
            CamSettings(
                quality = o.optInt("quality", 720), fps = o.optInt("fps", 30), bitrateKbps = o.optInt("bitrate", 0),
                shape = o.optString("shape", "auto"), cameraId = o.optString("cameraId", ""), front = o.optBoolean("front", false),
                zoom = o.optDouble("zoom", 1.0).toFloat(), focus = o.optString("focus", "auto"),
                focusDistance = o.optDouble("focusDistance", 0.0).toFloat(), stabilize = o.optBoolean("stabilize", false),
                ev = o.optInt("ev", 0), wb = o.optString("wb", "auto"), antiband = o.optString("antiband", "auto"),
                nr = o.optString("nr", "normal"), lowLight = o.optBoolean("lowLight", false), look = o.optString("look", "none"),
                smooth = o.optDouble("smooth", 0.0).toFloat(), watermark = o.optBoolean("watermark", true),
                torch = o.optBoolean("torch", false), mirror = o.optBoolean("mirror", true), flipOut = o.optBoolean("flipOut", false),
                udp = o.optBoolean("udp", true), faceExposure = o.optBoolean("faceExposure", false), callTuning = o.optBoolean("callTuning", false),
                blur = o.optBoolean("blur", false), blurStrength = o.optDouble("blurStrength", 0.6).toFloat(),
                autoFrame = o.optBoolean("autoFrame", false),
                heatRule = o.optString("heatRule", "quality"),
            )
        } catch (_: Exception) { CamSettings() }

        val LOOKS = listOf("none", "warm", "cool", "vivid", "bw", "film")
    }
}

/**
 * The whole picture path on the phone, in one place:
 *
 *   camera (Camera2) ──► picture engine (GlPipeline: upright, crop, filters, mark) ──► video chip (H.264) ──► TCP :7780
 *                                                                              └──► the phone screen
 *
 * The wire protocol (handshake + frames) is documented in pc-server-rs/src/camera/proto.rs; the HMAC here must stay
 * byte-for-byte the same as `proto::tag` there.
 */
class CamStreamer(
    private val context: Context,
    private val displayRotation: () -> Int,
    private val onState: (state: String, message: String, fps: Int, kbps: Int) -> Unit,
) {
    companion object {
        const val PORT = 7780
        /** A stream message that carries this phone's state for the PC window, not video (proto::FLAG_STATE). */
        const val FLAG_STATE = 8
        /** Smooth Wi-Fi mode: an empty "still here" message on TCP once a second (proto::FLAG_PING). */
        const val FLAG_PING = 16
        private const val TAG = "CamOS"

        /**
         * MediaTek 60 fps for the normal session. OFF: tested 2026-11-23 on the owner's Xiaomi 2311DRK48I — the
         * session took hfpsMode=1 and a 60-60 range, but the camera still gave 30 to an app (its own camera app
         * likely adds a recording surface or private keys). Direct 60 fps is the working path there. Turn on to
         * try other MediaTek phones; the fps doctor still falls back to direct mode if it gives 30.
         */
        const val TRY_MTK60 = false

        /** MediaTek's vendor keys for its 60 fps mode (null where the class refuses to make them). */
        // Making a vendor key by name needs Android 10 (CamOS runs from Android 7 since 2026-12-01).
        val HFPS_MODE: CaptureRequest.Key<Int>? = if (Build.VERSION.SDK_INT < 29) null else try {
            CaptureRequest.Key("com.mediatek.streamingfeature.hfpsMode", Int::class.javaPrimitiveType!!)
        } catch (_: Throwable) { null }
        val HFPS_MAX: CameraCharacteristics.Key<IntArray>? = if (Build.VERSION.SDK_INT < 29) null else try {
            CameraCharacteristics.Key("com.mediatek.streamingfeature.availableHfpsMaxResolutions", IntArray::class.java)
        } catch (_: Throwable) { null }

        /** HMAC-SHA256(key, nonce ‖ fixed[0..12] ‖ name), first 16 bytes. Mirrors proto::tag (Rust). */
        fun tag(key: String, nonce: ByteArray, fixed: ByteArray, name: ByteArray): ByteArray {
            // No key = a phone on the USB cable, which needs none (the PC accepts that only from the cable). Android's
            // HMAC refuses an empty key outright ("Empty key"), which used to abort every USB connection before the
            // phone said hello; the PC showed "hello: failed to fill whole buffer", the phone "PC not answering".
            if (key.isEmpty()) return ByteArray(16)
            val mac = Mac.getInstance("HmacSHA256")
            mac.init(SecretKeySpec(key.toByteArray(Charsets.US_ASCII), "HmacSHA256"))
            mac.update(nonce)
            mac.update(fixed, 0, 12)
            mac.update(name)
            return mac.doFinal().copyOf(16)
        }

        /** flags bit 0 = "check only" (is this PC ready? no video follows); bit 1 = "I can send the video over UDP". */
        /** bits 2-3 = quarter turns the PC applies to make the picture upright (direct 60 fps mode). */
        /** bit 5 = PC stamps the free-plan watermark; bits 6-7 = PC fits into 720p (1) / 480p (2). Direct mode only. */
        fun buildHello(key: String, nonce: ByteArray, w: Int, h: Int, fps: Int, deviceName: String, checkOnly: Boolean = false, udp: Boolean = false, rotate: Int = 0, mark: Boolean = false, fit: Int = 0, mirror: Boolean = false): ByteArray {
            val name = deviceName.toByteArray(Charsets.UTF_8).let { if (it.size > 40) it.copyOf(40) else it }
            val fixed = ByteArray(28)
            "CAMC".toByteArray(Charsets.US_ASCII).copyInto(fixed, 0)
            fixed[4] = 1
            fixed[5] = (w shr 8).toByte(); fixed[6] = w.toByte()
            fixed[7] = (h shr 8).toByte(); fixed[8] = h.toByte()
            fixed[9] = fps.toByte()
            fixed[10] = ((if (checkOnly) 1 else 0) or (if (udp) 2 else 0) or ((rotate and 3) shl 2) or
                (if (mirror) 16 else 0) or (if (mark) 32 else 0) or ((fit and 3) shl 6)).toByte()
            fixed[11] = name.size.toByte()
            tag(key, nonce, fixed, name).copyInto(fixed, 12)
            return fixed + name
        }

        fun deviceName() = (Build.MANUFACTURER.replaceFirstChar { it.uppercase() } + " " + Build.MODEL).trim()

        /** Output size for a quality and shape. 480p is 4:3 (640×480), the others 16:9. */
        fun outputSize(quality: Int, portrait: Boolean): Size {
            val (w, h) = when (quality) { 480 -> 640 to 480; 1080 -> 1920 to 1080; else -> 1280 to 720 }
            return if (portrait) Size(h, w) else Size(w, h)
        }

        /** Starting bitrate. Lower than before (1080p was 8 Mbit/s, more than many home Wi-Fi links carry steadily);
         *  the adaptive control below lowers it further when Wi-Fi struggles and climbs back when it is healthy. */
        /**
         * The zoom the app offers for a lens (owner, 2026-11-29: "my phone gives only 1x" on the front camera).
         * Phones report a large DIGITAL zoom for every lens (often 8-10x), which only crops and enlarges the picture;
         * their own camera apps keep the front camera at 1x. So: the front camera has no zoom (it keeps a below-1x
         * wide setting if the phone has one); back cameras keep the phone's range, at most 10x.
         */
        fun usableZoom(ch: CameraCharacteristics): Range<Float> {
            val zr: Range<Float> = if (Build.VERSION.SDK_INT >= 30 && ch.get(CameraCharacteristics.CONTROL_ZOOM_RATIO_RANGE) != null)
                ch.get(CameraCharacteristics.CONTROL_ZOOM_RATIO_RANGE)!!
                else Range(1f, ch.get(CameraCharacteristics.SCALER_AVAILABLE_MAX_DIGITAL_ZOOM) ?: 1f)
            val front = ch.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_FRONT
            val lower = minOf(zr.lower, 1f)
            return Range(lower, if (front) 1f else maxOf(lower, minOf(zr.upper, 10f)))
        }

        /**
         * Low-end phones (2026-12-01): the order CamOS tries when the phone's video chip can't do what was asked.
         * Keep the size and drop to 30 fps first, then smaller sizes at 30 (or less, if less was asked):
         * 1080p60 -> 1080p30 -> 720p30 -> 480p30. The first entry is what was asked.
         */
        fun stepLadder(quality: Int, fps: Int): List<Pair<Int, Int>> {
            val out = mutableListOf(quality to fps)
            if (fps > 30) out += quality to 30
            for (q in listOf(1080, 720, 480)) if (q < quality) out += q to minOf(fps, 30)
            return out.distinct()
        }

        /** Manual focus really works on this lens: it can focus at all, and the camera lets an app set the distance
         *  (MANUAL_SENSOR; the cheapest "LEGACY" cameras report a focus range but ignore a set distance). */
        fun manualFocusOk(ch: CameraCharacteristics): Boolean = try {
            val caps = ch.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES) ?: intArrayOf()
            val af = ch.get(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES) ?: intArrayOf()
            (ch.get(CameraCharacteristics.LENS_INFO_MINIMUM_FOCUS_DISTANCE) ?: 0f) > 0f &&
                caps.contains(CameraMetadata.REQUEST_AVAILABLE_CAPABILITIES_MANUAL_SENSOR) &&
                af.contains(CameraMetadata.CONTROL_AF_MODE_OFF)
        } catch (_: Exception) { false }

        /** "1080p at 60 fps" for the messages. */
        fun stepName(quality: Int, fps: Int) = "${quality}p at $fps fps"

        /** Android's own "this is a low-memory phone" flag (Android Go and most 1-2 GB phones). Background blur and
         *  auto-framing are not offered there: they need memory the camera and video chip can't spare. */
        fun lowRam(context: Context): Boolean = try {
            (context.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager).isLowRamDevice
        } catch (_: Exception) { false }

        fun autoBitrate(quality: Int, fps: Int): Int {
            val base = when (quality) { 480 -> 1_200_000; 1080 -> 5_000_000; else -> 3_000_000 }
            // Above 30 fps every picture gets as many bits as at 30 (owner, 2026-11-29: "60 fps looks like shit compared
            // to 30" — 720p60 had 75 kbit per picture against 100 at 30). 720p60 = 6 Mbit/s, 1080p60 = 10 Mbit/s; home
            // Wi-Fi carries that easily, and the adaptive control still steps down when the Wi-Fi struggles.
            if (fps > 30) return (base * fps / 30.0).toInt()
            return (base * (0.5 + 0.5 * fps / 30.0)).toInt()
        }
    }

    private class Packet(val data: ByteArray, val ptsUs: Long, val flags: Int)

    private val running = AtomicBoolean(false)
    private var camThread: HandlerThread? = null
    private var camHandler: Handler? = null
    private var camera: CameraDevice? = null
    private var chars: CameraCharacteristics? = null
    private var session: CameraCaptureSession? = null
    private var codec: MediaCodec? = null
    private var encoderSurface: Surface? = null
    private var gl: GlPipeline? = null
    /** Heat Manager phone savings, kept so a new picture engine (lens change, restart) gets them too. */
    @Volatile private var saverHalf = false
    @Volatile private var saverOff = false

    /** Phone-only heat savings: the preview at half its frame rate, or not drawn at all. The PC's picture is untouched. */
    fun phoneSaver(half: Boolean, off: Boolean) {
        saverHalf = half; saverOff = off
        gl?.previewHalf = half; gl?.previewOff = off
    }
    private var camSurface: Surface? = null
    private var socket: Socket? = null
    private val queue = ArrayBlockingQueue<Packet>(45)
    @Volatile private var codecConfig: ByteArray? = null
    @Volatile private var waitForKey = true

    @Volatile var settings = CamSettings(); private set
    /** 60 fps on phones that only film that fast in Android's "high-speed video" camera mode. */
    @Volatile private var highSpeed = false
    private var hsRange: Range<Int>? = null

    // ── "Is the camera really giving 60?" (owner, 2026-11-23: phone and PC both showed 30 at 60 fps) ──
    /** The regular mode was measured short of 60: use the high-speed mode for the rest of this stream. */
    @Volatile private var preferHighSpeed = false
    /** Frame-rate range the camera was last asked for, electronic stabilisation on/off: for the PC log. */
    @Volatile private var aeRange: Range<Int>? = null
    @Volatile private var eisOn = false
    /** What the camera delivered in the last second, and what was sent. */
    @Volatile private var camFps = 0
    @Volatile private var sentFps = 0
    private var lastCamFrames = 0
    private var lowCamSeconds = 0
    /** The UI's last state message, re-sent every 2 s with the camera facts added (see sendState). */
    @Volatile private var lastUiState: String? = null
    private var lastStateResend = 0L

    // ── Direct 60 fps (owner, 2026-11-23: "60 fps = Premium") ──
    // On phones whose camera only reaches 60 in Android's high-speed mode, that mode gives the picture engine (a
    // "preview" surface) just 30 pictures a second; only a video-chip surface gets the full rate. So for Premium at
    // 60 fps the camera feeds the video chip directly: no filters and no phone preview while it runs, and the PC
    // turns the picture upright (proto.rs hello flags, pc-server-rs/src/camera/turn.rs). Free users have the
    // watermark, which needs the picture engine, so they stay on 30 on such phones.
    /** This stream runs in direct mode. Read by the activity (phone preview off) and the UI (a short note). */
    @Volatile var direct = false; private set
    private var directSize = Size(1920, 1080)
    private var directRange: Range<Int>? = null
    /** Quarter turns clockwise the PC applies to make the picture upright. */
    private var directTurn = 0
    @Volatile private var encFrames = 0
    /** Direct mode: the phone screen as the camera's second output (null = no preview). */
    private var directPreview: Surface? = null
    /** The short side of the picture apps on the PC get, for the live label. (Direct mode sends the camera's 1080p and
     *  the PC fits it to the chosen size, so this is the chosen size in both modes.) */
    val sentShortSide: Int get() = minOf(out.width, out.height)
    /** The picture size the camera sends in direct mode (for the activity to fit the preview), or null. */
    val directPreviewSize: Size? get() = if (direct && directPreview != null) directSize else null

    /** Decide direct mode for this stream (network thread, before the hello). */
    private fun planDirect() {
        direct = false
        // Every plan (owner, 2026-11-23: "phones that support 60 fps show 60, phones with 30 cannot"). On the free
        // plan the PC stamps the watermark and shrinks to the plan's size (directMark / directFit in the hello).
        if (settings.fps < 60 || Build.VERSION.SDK_INT < 29) return
        try {
            val mgr = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
            val ch = mgr.getCameraCharacteristics(pickCameraId(mgr))
            val regular = ch.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES) ?: emptyArray()
            val regular60 = hfpsSupports(ch, max(out.width, out.height), minOf(out.width, out.height)) ||
                regular.any { it.upper >= 60 && it.lower <= 60 } && pickCaptureSize(ch, minFps = 60) != null
            // The normal way gives 60 here (and wasn't measured short before): keep the picture engine.
            if (regular60 && !preferHighSpeed && directKey() !in regularShortAt60) return
            val (range, size) = highSpeedPlan(ch, max(out.width, out.height), minOf(out.width, out.height)) ?: return
            // The activity has just locked the screen to the picture shape; give the rotation a moment to settle so
            // the turn matches what the user will see.
            val t0 = android.os.SystemClock.elapsedRealtime()
            while (android.os.SystemClock.elapsedRealtime() - t0 < 1000) {
                val r = displayRotation()
                if ((r == 0 || r == 180) == portrait) break
                Thread.sleep(50)
            }
            val sensor = ch.get(CameraCharacteristics.SENSOR_ORIENTATION) ?: 90
            val front = ch.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_FRONT
            // Android's own rule for turning a camera picture upright (CaptureRequest.JPEG_ORIENTATION).
            val device = (360 - displayRotation()) % 360
            val deg = if (front) (sensor - device + 360) % 360 else (sensor + device) % 360
            directSize = if (size.width >= size.height) size else Size(size.height, size.width)
            directRange = range
            directTurn = deg / 90
            direct = true
            Log.i(TAG, "direct 60 fps: ${directSize.width}x${directSize.height} at ${range.lower}-${range.upper}, turn ${deg}°")
        } catch (e: Exception) {
            Log.w(TAG, "direct 60 fps not possible: ${e.message}")
            direct = false
        }
    }

    // ── Phone-only security camera (owner, 2026-12-03): the camera runs without a PC; motion clips and recordings
    // are saved on the phone (ClipRecorder) and, when the paired PC is reachable, it also watches live / records. ──
    /** This run is the security camera (startGuard), not the webcam. */
    @Volatile var guard = false; private set
    @Volatile private var guardMotion = false
    @Volatile private var guardSens = Motion.Sensitivity.MEDIUM
    private var clips: ClipRecorder? = null
    private val motionDet = Motion.Detector()
    private var lastMotionCheck = 0L
    @Volatile private var lastMotionAt = 0L
    @Volatile private var clipStatus = ClipRecorder.Status()
    /** Once a second while guarding: JSON for the page (window.camosOnGuard). */
    @Volatile var onGuard: ((String) -> Unit)? = null

    // ── Low-end phones (main session's review, owner-approved 2026-12-01) ──
    /** The hardware H.264 encoder (null = Android's default). Some cheap phones' default is the software one
     *  (OMX.google.* / c2.android.*): slow, hot and short of frames. Picked once. */
    private val encoderInfo: MediaCodecInfo? by lazy { pickEncoder() }
    /** Size + frame rate the video chip refused when a stream really started ("1920x1080@60"), kept while the app
     *  runs. Only startEncoder's refusals go here; planEncoder's trial refusals last one plan (see `works`). */
    private val refusedEnc = java.util.Collections.synchronizedSet(mutableSetOf<String>())
    /** Open while the last stream's camera + video chip are still being let go on its old thread (closeAll).
     *  2026-12-05 ("i still cant do 1080p at 30fps"): switching 720p → 1080p restarts the stream, and the new
     *  stream's trial set-up ran while the old encoder still held the chip. The busy chip said no, and CamOS
     *  remembered "1080p refused" until the app was closed. planEncoder now waits for this first. */
    @Volatile private var releasing: java.util.concurrent.CountDownLatch? = null
    /** What the video chip can do in this stream (quality, fps) when CamOS had to step down; null = what was asked. */
    @Volatile private var encCap: Pair<Int, Int>? = null
    /** This stream goes to the video chip sideways (wide), and the PC turns it upright (hello rotate = 1). For chips
     *  that refuse a standing size but make the same size wide: they keep 1080p instead of dropping to 480p. */
    @Volatile private var sideways = false
    private fun forceSideways(): Boolean = BuildConfig.DEBUG && try {
        Class.forName("android.os.SystemProperties").getMethod("get", String::class.java, String::class.java)
            .invoke(null, "debug.camos.sideways", "0") == "1"
    } catch (_: Exception) { false }
    /** The size the video chip is set up for: the output, turned wide when sideways. */
    private fun encoderSize(): Size = if (sideways) Size(out.height, out.width) else out
    /** Background blur / auto-framing were switched off in this stream because the phone couldn't keep up. */
    @Volatile private var extrasOff = false
    private var slowExtrasSeconds = 0
    private var lastDrawnFrames = 0

    // ── Quality research 2026-11-23, items A1–A5 (what is active, for the PC log) ──
    @Volatile private var encHigh = false
    @Volatile private var encIr = false
    @Volatile private var facePriority = false
    @Volatile private var videoCallTuning = false
    /** The camera refused the call tuning once: don't ask again while the app runs. */
    @Volatile private var videoCallRefused = false
    /** Thermal headroom 0..1 (1 = about to throttle), -1 = unknown; and the bitrate before any heat cap. */
    @Volatile private var heat = -1f
    /** Android's "how close to slowing the phone down" (0..1, -1 unknown), for the temperature indicator (Thermo). */
    val heatHeadroom: Float get() = heat
    private var baseBitrate = 0
    private var lastHeatCheck = 0L
    /** Recent headroom and battery-temperature samples (3 minutes), for the "minutes until hot" estimate. */
    private val headroomHist = ArrayDeque<Pair<Long, Float>>()
    private val tempHist = ArrayDeque<Pair<Long, Float>>()
    /** Heat Manager: estimated minutes until Android starts slowing the phone (-1 = unknown / not rising). */
    @Volatile var minutesLeft = -1f; private set

    /**
     * Heat watch (quality research A5): every 10 s ask Android how close the phone is to throttling (Android 11+).
     * Near the limit the bitrate ceiling steps down (less work for the video chip and radio) so frames stay steady in
     * long calls; it climbs back once the phone has cooled. Phones without the API: nothing changes.
     */
    private fun heatWatch() {
        val now = android.os.SystemClock.elapsedRealtime()
        if (now - lastHeatCheck < 5_000) return
        lastHeatCheck = now
        // Heat Manager (2026-11-29): a sample every 5 s; a straight line through the last 3 minutes says how many
        // minutes are left before Android slows the phone (Thermo.minutesUntil). Headroom where Android has it
        // (limit 1.0), else the battery temperature (limit 45 °C).
        val h = if (Build.VERSION.SDK_INT >= 30) {
            val pm = context.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager
            try { pm.getThermalHeadroom(10) } catch (_: Exception) { Float.NaN }
        } else Float.NaN
        if (!h.isNaN() && h > 0f) {
            heat = h
            headroomHist.addLast(now to h); while (headroomHist.size > 36) headroomHist.removeFirst()
        }
        val t = Thermo.read(context, heat).tempC
        if (!t.isNaN()) { tempHist.addLast(now to t); while (tempHist.size > 36) tempHist.removeFirst() }
        minutesLeft = if (headroomHist.size >= 6) Thermo.minutesUntil(headroomHist.toList(), 1.0f)
            else Thermo.minutesUntil(tempHist.toList(), 45f)
        if (h.isNaN() || h <= 0f) return
        // Only the "Coolest" rule may lower the bitrate (owner: quality must not drop unless the user chose so).
        val factor = when {
            settings.heatRule != "coolest" -> 1.0
            h >= 0.95f -> 0.5
            h >= 0.85f -> 0.7
            h <= 0.75f -> 1.0
            else -> return   // in between: keep the current cap (no flapping)
        }
        val ceiling = (baseBitrate * factor).toInt()
        if (ceiling != bitrate) {
            Log.i(TAG, "heat ${"%.2f".format(h)}: bitrate ceiling ${ceiling / 1000} kbit/s")
            bitrate = ceiling
            if (curBitrate > bitrate) setBitrate(bitrate)
        }
    }

    /** One line for the PC's camos.log: which camera mode, size, range, and what it really gives. */
    private fun camLine(): String =
        "${if (direct) "direct high-speed" else if (highSpeed) "high-speed" else if (hfps) "MediaTek 60" else "regular"} mode ${cap.width}x${cap.height}, asked " +
            "${aeRange?.let { "${it.lower}-${it.upper}" } ?: "?"} fps (want ${settings.fps}), camera gives $camFps fps, " +
            "sends $sentFps fps, electronic stabilisation ${if (eisOn) "on" else "off"}, " +
            "${if (encHigh) "High profile" else "Baseline/default profile"}${if (encIr) ", intra refresh" else ""}" +
            "${if (facePriority) ", face priority" else ""}${if (videoCallTuning) ", video-call tuning" else ""}" +
            "${if (gl?.blurActive == true) ", background blur" else if (settings.blur) ", blur waiting" else ""}" +
            "${if (settings.autoFrame && gl != null) ", auto-framing zoom ${"%.2f".format(gl?.frameZoom ?: 1f)}x" else ""}" +
            "${(gl?.visionCostMs ?: 0f).let { if (it > 0f) ", vision ${it.roundToInt()} ms${if (gl?.visionOnGpu == true) " on GPU" else ""}" else "" }}" +
            "${if (gl?.perfHintActive == true) ", performance hints" else ""}, heat rule ${settings.heatRule}" +
            "${if (minutesLeft >= 0f) ", about ${minutesLeft.roundToInt()} min to hot" else ""}" +
            ", ${curBitrate / 1000} kbit/s${if (heat >= 0f) ", heat ${"%.2f".format(heat)}" else ""}" +
            Thermo.read(context, heat).let { r -> if (r.tempC.isNaN()) "" else ", battery ${"%.1f".format(r.tempC)} °C${if (r.charging) " charging" else ""}" }

    /**
     * Called once a second while streaming. Asked for 60 but the camera gives under 45 for 3 seconds in the regular
     * mode: many phones (Xiaomi, MediaTek) offer "30 to 60" and then pick 30 indoors for more light. Their
     * high-speed video mode runs at a fixed 60/120, so switch to it if the camera has one.
     */
    /**
     * Low-end phones: background blur and auto-framing are the heaviest work CamOS does. If the picture engine can't
     * keep the chosen frame rate with them on (busy most of each frame, or the vision step far too slow) for 5 seconds
     * in a row, switch them off for this stream and tell the user. Only these Premium extras: the resolution, frame
     * rate and bitrate the user chose are never touched here.
     */
    private fun extrasDoctor(secs: Double) {
        val g = gl
        val s = settings
        val drawn = g?.drawnFrames ?: 0
        val drawnFps = ((drawn - lastDrawnFrames) / secs).toFloat()
        lastDrawnFrames = drawn
        if (g == null || direct || extrasOff || !(s.blur || s.autoFrame)) { slowExtrasSeconds = 0; return }
        val short = drawnFps < s.fps * 0.8f
        val overloaded = g.busyShare > 0.85f || g.visionCostMs > 250f
        slowExtrasSeconds = if (short && overloaded) slowExtrasSeconds + 1 else 0
        if (slowExtrasSeconds < 5) return
        val both = s.blur && s.autoFrame
        val what = if (both) "Background blur and auto-framing" else if (s.blur) "Background blur" else "Auto-framing"
        Log.i(TAG, "extras off: drawn ${drawnFps.roundToInt()} of ${s.fps} fps, busy ${"%.2f".format(g.busyShare)}, vision ${g.visionCostMs.roundToInt()} ms")
        extrasOff = true
        settings = allowed(settings)
        applyFilters()
        onState("extras-off", "$what made this phone too slow, so CamOS turned ${if (both) "them" else "it"} off. Your picture quality stays the same.", 0, 0)
    }

    private fun fpsDoctor() {
        if (settings.fps < 60 || highSpeed || preferHighSpeed) { lowCamSeconds = 0; return }
        if (camFps !in 1..44) { lowCamSeconds = 0; return }
        if (++lowCamSeconds < 3) return
        val ch = chars ?: return
        if (highSpeedPlan(ch, max(out.width, out.height), minOf(out.width, out.height)) == null) {
            Log.i(TAG, "camera gives $camFps fps at 60 and has no high-speed mode")
            lowCamSeconds = Int.MIN_VALUE / 2   // don't keep checking
            return
        }
        if (Build.VERSION.SDK_INT >= 29) {
            // The high-speed mode only gives the picture engine 30 too, so go direct (every plan). That is decided
            // before the hello, hence a fresh stream; remember this camera + size so it starts direct next time.
            Log.i(TAG, "camera gives $camFps fps in the regular mode at 60: restarting in direct 60 fps mode")
            regularShortAt60 += directKey()
            lowCamSeconds = Int.MIN_VALUE / 2
            onState("restart", "Switching to the camera's fast mode for real 60 fps…", 0, 0)
            return
        }
        Log.i(TAG, "camera gives $camFps fps in the regular mode at 60: switching to its high-speed mode")
        preferHighSpeed = true
        camHandler?.post { if (running.get()) { closeCameraOnly(); openCamera() } }
    }

    /** Camera + picture sizes measured short of 60 in the regular mode (kept while the app runs). */
    private val regularShortAt60 = mutableSetOf<String>()
    private fun directKey() = "${settings.cameraId}/${settings.front}/${out.width}x${out.height}"
    @Volatile var portrait = false; private set
    private var out = Size(1280, 720)
    private var cap = Size(1280, 720)
    private var preview: SurfaceTexture? = null
    private var previewW = 0
    private var previewH = 0
    private var bitrate = 4_000_000          // the ceiling: the user's choice or the automatic starting level
    @Volatile private var curBitrate = 0     // what the video chip is told right now (adaptive)
    @Volatile private var lastKeyAsk = 0L
    private var calmSince = 0L

    @Volatile private var sentFrames = 0
    @Volatile private var sentBytes = 0L

    val facingFront get() = settings.front

    /** Start streaming with these settings. `portrait` = the picture shape decided by the activity. */
    fun start(ip: String, key: String, s: CamSettings, portrait: Boolean) {
        if (!running.compareAndSet(false, true)) return
        encCap = null
        extrasOff = false
        slowExtrasSeconds = 0
        lastDrawnFrames = 0
        settings = allowed(s)
        this.portrait = portrait
        out = outputSize(settings.quality, portrait)
        bitrate = if (s.bitrateKbps > 0) s.bitrateKbps * 1000 else autoBitrate(settings.quality, settings.fps)
        baseBitrate = bitrate
        heat = -1f
        headroomHist.clear(); tempHist.clear(); minutesLeft = -1f
        lastHeatCheck = 0L
        curBitrate = bitrate
        lastKeyAsk = 0L
        waitForKey = true
        linked = false
        udpBlocked = false
        preferHighSpeed = false
        direct = false
        sideways = false
        encFrames = 0
        lowCamSeconds = 0
        lastCamFrames = 0
        camFps = 0
        aeRange = null
        queue.clear()
        socket = null
        onState("connecting", "Connecting to $ip…", 0, 0)
        val my = generation.incrementAndGet()
        Thread({ networkMain(ip, key, my) }, "camos-net").start()
    }

    /**
     * Start the phone-only security camera. The camera starts at once (no PC needed). With a paired PC, a background
     * loop keeps trying to reach it quietly and streams to it whenever it can (live view; the PC records when the
     * user chose PC or Automatic storage). A missing PC never ends the security camera.
     */
    fun startGuard(s: CamSettings, portrait: Boolean, pcIp: String?, pcKey: String?, guardJson: String) {
        if (!running.compareAndSet(false, true)) return
        guard = true
        encCap = null; extrasOff = false; slowExtrasSeconds = 0; lastDrawnFrames = 0
        settings = allowed(s)
        this.portrait = portrait
        out = outputSize(settings.quality, portrait)
        bitrate = if (s.bitrateKbps > 0) s.bitrateKbps * 1000 else autoBitrate(settings.quality, settings.fps)
        baseBitrate = bitrate; curBitrate = bitrate
        heat = -1f; headroomHist.clear(); tempHist.clear(); minutesLeft = -1f; lastHeatCheck = 0L
        lastKeyAsk = 0L; waitForKey = true; linked = false; udpBlocked = false; preferHighSpeed = false; direct = false; sideways = false
        encFrames = 0; lowCamSeconds = 0; lastCamFrames = 0; camFps = 0; aeRange = null
        queue.clear(); socket = null
        motionDet.reset(); lastMotionAt = 0L
        clips = ClipRecorder(context, ::requestKeyFrame) { st -> clipStatus = st }
        applyGuard(guardJson)
        val my = generation.incrementAndGet()
        Thread({
            try { planEncoder() } catch (e: Exception) { Log.w(TAG, "guard plan: ${e.message}") }
            if (running.get() && generation.get() == my) startCameraThread()
            guardTick(my)
        }, "camos-guard").start()
        if (!pcIp.isNullOrEmpty() && !pcKey.isNullOrEmpty()) Thread({ guardNet(pcIp, pcKey, my) }, "camos-guard-net").start()
    }

    /** Security camera options from the page: {store, full, motion (Premium + on), sensitivity, manual}. */
    fun applyGuard(json: String) {
        val o = try { JSONObject(json) } catch (_: Exception) { JSONObject() }
        guardMotion = o.optBoolean("motion", false)
        guardSens = Motion.Sensitivity.from(o.optString("sensitivity", "medium"))
        clips?.let { c ->
            c.store = when (o.optString("store", "phone")) { "pc" -> ClipRecorder.Store.PC; "auto" -> ClipRecorder.Store.AUTO; else -> ClipRecorder.Store.PHONE }
            c.full = if (o.optString("full", "delete") == "pause") ClipRecorder.Full.PAUSE else ClipRecorder.Full.DELETE_OLDEST
            c.motionOn = guardMotion
            c.manual = o.optBoolean("manual", false)
            c.poke()
        }
        if (!guardMotion) motionDet.reset()
        applyFilters()
    }

    /** The PC, when it is there: connect, stream, and on any trouble wait and try again — quietly, forever. */
    private fun guardNet(ip: String, key: String, my: Int) {
        val mine = { running.get() && generation.get() == my }
        while (mine()) {
            try {
                connectAndStream(ip, key, mine) {}
                if (!mine()) return
            } catch (e: Exception) {
                if (!mine()) return
                Log.i(TAG, "security camera: PC not reachable (${e.javaClass.simpleName}); trying again in 15 s")
            }
            linked = false
            closeUdp()
            try { socket?.close() } catch (_: Exception) {}
            var waited = 0
            while (mine() && waited < 15_000) { Thread.sleep(500); waited += 500 }
        }
    }

    /** Once a second: what the security camera is doing, for the page. */
    private fun guardTick(my: Int) {
        var lastFrames = 0
        while (running.get() && generation.get() == my) {
            val frames = gl?.camFrames ?: 0
            val fps = (frames - lastFrames).coerceAtLeast(0); lastFrames = frames
            clips?.pcLinked = linked
            val st = clipStatus
            val now = android.os.SystemClock.elapsedRealtime()
            onGuard?.invoke(JSONObject()
                .put("fps", fps).put("pc", linked)
                .put("motionNow", lastMotionAt > 0 && now - lastMotionAt < 2_000)
                .put("lastMotionSec", if (lastMotionAt > 0) (now - lastMotionAt) / 1000 else -1)
                .put("recording", st.recording).put("motionClip", st.motionClip).put("file", st.file)
                .put("sinceMs", st.sinceMs).put("clips", st.clips).put("error", st.error)
                .toString())
            Thread.sleep(1000)
        }
    }

    /** Called on the picture engine's thread with its small picture: about 5 checks a second. */
    private val motionTap: (java.nio.ByteBuffer, Int, Int) -> Unit = { buf, w, h ->
        val now = android.os.SystemClock.elapsedRealtime()
        if (now - lastMotionCheck >= Motion.CHECK_EVERY_MS) {
            lastMotionCheck = now
            Motion.grid(buf, w, h)?.let { cells ->
                if (motionDet.feed(cells, guardSens)) {
                    if (lastMotionAt == 0L || now - lastMotionAt > 5_000) Log.i(TAG, "motion (${(motionDet.lastShare * 100).roundToInt()} % changed)")
                    lastMotionAt = now
                    clips?.motion()
                }
            }
        }
    }

    fun stop() {
        if (!running.getAndSet(false)) return
        linked = false
        closeUdp()
        try { socket?.close() } catch (_: Exception) {}
        closeAll()
        clips?.close(); clips = null
        guard = false
        onState("stopped", "", 0, 0)
    }

    fun isRunning() = running.get()

    /** What this phone can really do for this stream: the step-down (encCap), and no blur / auto-framing on a
     *  low-memory phone or once they were switched off for being too slow. Never raises anything. */
    private fun allowed(s: CamSettings): CamSettings {
        var r = s
        encCap?.let { (q, f) -> r = r.copy(quality = minOf(r.quality, q), fps = minOf(r.fps, f)) }
        if ((extrasOff || lowRam(context)) && (r.blur || r.autoFrame)) r = r.copy(blur = false, autoFrame = false)
        return r
    }

    /** The frame rate this stream really runs at (after any step-down), for the page. */
    val plannedFps: Int get() = settings.fps

    /** The app is visible again: if Android took the camera away while it was hidden, open it again. */
    /** Requests from the PC window (JSON). Set by the activity; called on the network thread. */
    @Volatile var onRemote: ((String) -> Unit)? = null

    /** Tell the PC window what is set and what this phone's plan allows (a small JSON message in the stream). */
    fun sendState(json: String) {
        lastUiState = json
        if (!running.get() || !linked) return
        // The camera facts ride along ("cam"): the PC writes them to camos.log, so a frame-rate problem can be
        // read there afterwards. Older PC servers ignore the extra field.
        val merged = try { JSONObject(json).put("cam", camLine()).toString() } catch (_: Exception) { json }
        val b = merged.toByteArray(Charsets.UTF_8)
        if (b.size > 16 * 1024) return
        queue.offer(Packet(b, 0, FLAG_STATE))
    }

    fun resumeCamera() {
        if (!running.get()) return
        camHandler?.post { if (camera == null && camSurface != null) openCamera() }
    }

    /** The phone screen preview (may arrive before or after the stream starts). */
    fun setPreview(st: SurfaceTexture?, w: Int, h: Int) {
        preview = st; previewW = w; previewH = h
        gl?.setPreview(st, w, h)
    }

    fun previewResized(w: Int, h: Int) { previewW = w; previewH = h; gl?.previewResized(w, h) }

    /** Change settings while live. Camera and filter settings apply at once; quality / frame rate / bitrate / shape
     *  need a new stream, so the UI only offers those before Start. */
    fun update(asked: CamSettings) {
        val old = settings
        val s = allowed(asked)
        settings = s
        applyFilters()
        val h = camHandler ?: return
        // Direct mode's size and turn belong to one lens: another lens needs a fresh stream (the UI restarts it).
        // A lens change also restarts when the frame rate changes or 60 is involved: each lens decides its own 60 fps
        // way (direct / high-speed / normal) and the video chip was set up for the old frame rate.
        val lensChange = s.front != old.front || s.cameraId != old.cameraId
        if (lensChange && (direct || s.fps != old.fps || s.fps >= 60)) { onState("restart", "Switching camera…", 0, 0); return }
        // Direct 60 fps: the PC does the mirroring, and it learns that only when the stream starts.
        if (direct && s.flipOut != old.flipOut) { onState("restart", "Mirroring the picture…", 0, 0); return }
        if (s.front != old.front || s.cameraId != old.cameraId) h.post { closeCameraOnly(); openCamera() }
        else h.post { repeat() }
    }

    // ───────────────────────── "where is my PC?" ─────────────────────────

    /**
     * Find Gamepad Server without knowing its address: a short UDP broadcast on port 7780 that only Gamepad Server
     * answers (proto.rs "Finding the PC"). With `key` it proves the pairing key, so the PC answers on Wi-Fi too (its
     * address may have changed); without a key only a PC on the USB cable answers. `usbOnly` = only ask on the USB
     * cable (tethering), after first trying the USB-debugging tunnel (127.0.0.1). Calls back with the PC's address
     * and name, or null.
     */
    fun find(key: String?, usbOnly: Boolean, done: (ip: String?, name: String, via: String) -> Unit) {
        Thread({
            // 1. USB debugging: Gamepad Server keeps "adb reverse tcp:7780" open, so the PC is at 127.0.0.1.
            if (usbOnly) {
                try {
                    Socket().use { s ->
                        s.connect(InetSocketAddress("127.0.0.1", PORT), 700)
                        s.soTimeout = 1500
                        val b = ByteArray(4)
                        DataInputStream(s.getInputStream()).readFully(b)
                        // "CAMS" = the greeting; "CAMA" = an answer straight away, which the PC sends when another phone
                        // is streaming (busy). Both mean OSapp Server is on this cable (2026-12-09: with a second phone
                        // streaming, the busy answer was taken for "No PC on the cable"). The home screen's check then
                        // shows the real state ("busy with another phone").
                        val hello = String(b, Charsets.US_ASCII)
                        if (hello == "CAMS" || hello == "CAMA") { done("127.0.0.1", "PC (USB debugging)", "usb"); return@Thread }
                    }
                } catch (_: Exception) {}
            }
            // 2. Broadcast on each network the phone has (the USB-tether one only, for usbOnly).
            var sock: java.net.DatagramSocket? = null
            try {
                sock = java.net.DatagramSocket().apply { broadcast = true; soTimeout = 300 }
                val nonce = ByteArray(16).also { java.security.SecureRandom().nextBytes(it) }
                val pkt = ByteArray(37)
                "CAMD".toByteArray(Charsets.US_ASCII).copyInto(pkt, 0)
                pkt[4] = 1
                nonce.copyInto(pkt, 5)
                if (!key.isNullOrEmpty()) {
                    val mac = Mac.getInstance("HmacSHA256")
                    mac.init(SecretKeySpec(key.toByteArray(Charsets.US_ASCII), "HmacSHA256"))
                    mac.update("CAMD".toByteArray(Charsets.US_ASCII)); mac.update(nonce)
                    mac.doFinal().copyOf(16).copyInto(pkt, 21)
                }
                val targets = ArrayList<java.net.InetAddress>()
                for (ni in java.util.Collections.list(java.net.NetworkInterface.getNetworkInterfaces() ?: return@Thread done(null, "", "none"))) {
                    if (!ni.isUp || ni.isLoopback) continue
                    val cable = ni.name.startsWith("rndis") || ni.name.startsWith("usb") || ni.name.startsWith("ncm")
                    if (usbOnly && !cable) continue
                    for (ia in ni.interfaceAddresses) ia.broadcast?.let { targets.add(it) }
                }
                if (!usbOnly) targets.add(java.net.InetAddress.getByName("255.255.255.255"))
                val deadline = System.currentTimeMillis() + 1800
                val buf = ByteArray(128)
                var nextSend = 0L
                while (System.currentTimeMillis() < deadline) {
                    if (System.currentTimeMillis() >= nextSend) {   // ask three times (Wi-Fi drops broadcasts now and then)
                        for (t in targets) try { sock.send(java.net.DatagramPacket(pkt, pkt.size, t, PORT)) } catch (_: Exception) {}
                        nextSend = System.currentTimeMillis() + 600
                    }
                    val r = java.net.DatagramPacket(buf, buf.size)
                    try { sock.receive(r) } catch (_: java.net.SocketTimeoutException) { continue }
                    val d = r.data
                    if (r.length >= 24 && String(d, 0, 4, Charsets.US_ASCII) == "CAMR" && d.copyOfRange(5, 21).contentEquals(nonce)) {
                        val nameLen = d[23].toInt() and 0xff
                        val name = if (24 + nameLen <= r.length) String(d, 24, nameLen, Charsets.UTF_8) else "PC"
                        done(r.address.hostAddress, name, if (usbOnly) "usb" else "wifi")
                        return@Thread
                    }
                }
                done(null, "", "none")
            } catch (_: Exception) {
                done(null, "", "none")
            } finally {
                try { sock?.close() } catch (_: Exception) {}
            }
        }, "camos-find").start()
    }

    // ───────────────────────── "is my PC ready?" ─────────────────────────

    /** Quick check right after pairing / when the home screen opens. Calls back with a status word + message. */
    fun check(ip: String, key: String, done: (status: String, message: String) -> Unit) {
        Thread({
            var s: Socket? = null
            try {
                s = Socket()
                bindToPcNetwork(s, ip)
                s.connect(InetSocketAddress(ip, PORT), 2500)
                s.soTimeout = 3000
                val input = DataInputStream(s.getInputStream())
                val hello = ByteArray(21)
                input.readFully(hello, 0, 4)
                if (String(hello, 0, 4, Charsets.US_ASCII) == "CAMA") {
                    if (input.read() == 2) done("busy", "Another phone is streaming to this PC right now.")
                    else done("error", "OSapp Server refused the check.")
                    return@Thread
                }
                input.readFully(hello, 4, 17)
                if (String(hello, 0, 4, Charsets.US_ASCII) != "CAMS" || hello[4].toInt() != 1) {
                    done("old", "Your PC's OSapp Server needs updating for CamOS."); return@Thread
                }
                s.getOutputStream().write(buildHello(key, hello.copyOfRange(5, 21), 1280, 720, 30, deviceName(), checkOnly = true))
                val ack = ByteArray(5)
                input.readFully(ack)
                when (ack[4].toInt()) {
                    0 -> done("ready", "")
                    1 -> done("badkey", "Pairing changed. Scan the QR code again.")
                    2 -> done("busy", "Another phone is streaming to this PC right now.")
                    else -> done("error", "OSapp Server refused the check.")
                }
            } catch (e: Exception) {
                // Port 7780 did not answer. A "refused" means the PC is there but nothing listens: an older Gamepad
                // Server. Usually, though, Windows' firewall drops the knock silently, and then "old server" and
                // "PC not on this Wi-Fi" look exactly the same from the phone, so say both. (An older server's own
                // ports only answer packets carrying the pairing key, which would create a virtual pad: not an option.)
                if (e is java.net.ConnectException && (e.message ?: "").contains("refused", true)) done("old", OLD_SERVER)
                else done("unreachable", NO_ANSWER)
            } finally {
                try { s?.close() } catch (_: Exception) {}
            }
        }, "camos-check").start()
    }

    // ───────────────────────── network ─────────────────────────

    private class BusyException : Exception("Another phone is already streaming to this PC.")
    /** Refusals that a retry cannot fix (wrong key, not our server): stop and say why. */
    private class FatalLinkException(message: String) : Exception(message)

    /**
     * Connect, stream, and — once the stream has been live — come back by itself after a network hiccup (owner,
     * 2026-11-23: "the PC server keeps on disconnecting" on campus Wi-Fi). The camera and video chip stay on while
     * the connection is re-made, so a drop is a short freeze on the PC instead of being thrown back to the home
     * screen. Gives up after 30 seconds without a connection.
     */
    private fun networkMain(ip: String, key: String, my: Int) {
        var wasLive = false
        var busyRetried = false
        var downSince = 0L
        // `my` = which Start this thread belongs to. After a quick Stop → Start (a restart) an old thread could wake
        // up, see "running" again and reconnect alongside the new stream, the two knocking each other off the PC
        // every second (seen on the owner's phone 2026-11-23). An out-of-date thread leaves without touching
        // anything shared.
        val mine = { running.get() && generation.get() == my }
        while (mine()) {
            try {
                connectAndStream(ip, key, mine) { wasLive = true; downSince = 0L }
                return   // returns normally only after stop()
            } catch (e: Exception) {
                if (generation.get() != my) return
                linked = false
                closeUdp()
                try { socket?.close() } catch (_: Exception) {}
                if (!mine()) return
                if (e is UdpBlockedException) {
                    // Not a drop: switch to the normal (TCP) way at once, no 30-second countdown.
                    onState("connecting", "This Wi-Fi blocks smooth mode. Switching to normal mode…", 0, 0)
                    downSince = 0L
                    continue
                }
                Log.w(TAG, "link lost (${e.javaClass.simpleName}: ${e.message})")
                if (!wasLive) {
                    // Never got going: a busy answer is usually our own "is my PC ready?" check still closing on the
                    // PC (one quiet retry); anything else is reported at once, as before.
                    if (e is BusyException && !busyRetried) { busyRetried = true; Thread.sleep(700); continue }
                    fail(firstConnectMessage(e)); return
                }
                if (e is FatalLinkException) { fail(e.message ?: "OSapp Server refused the connection."); return }
                val now = android.os.SystemClock.elapsedRealtime()
                if (downSince == 0L) downSince = now
                if (now - downSince > 30_000) {
                    fail("Lost the connection to your PC for 30 seconds. Check the Wi-Fi and press Start camera again."); return
                }
                onState("connecting", "Connection dropped. Reconnecting…", 0, 0)
                Thread.sleep(700)
            }
        }
    }

    /** Bumped on every Start (see networkMain). */
    private val generation = java.util.concurrent.atomic.AtomicInteger(0)

    private fun firstConnectMessage(e: Exception): String {
        val network = e is java.net.SocketTimeoutException || e is java.net.ConnectException || e is java.net.NoRouteToHostException
        return when {
            e is FatalLinkException -> e.message ?: "OSapp Server refused the connection."
            e is BusyException -> e.message ?: "Another phone is already streaming to this PC."
            e is java.net.ConnectException && (e.message ?: "").contains("refused", true) -> OLD_SERVER
            network -> NO_ANSWER
            else -> e.message ?: "Connection lost."
        }
    }

    /** True while a connection is up and taking frames. While it is down, frames are not queued (so a drop doesn't
     *  overflow the queue and halve the picture quality), and the next frame sent is a full picture. */
    @Volatile private var linked = false
    /** When the current write to the PC began (0 = not writing). A write stuck this long means the link is dead. */
    @Volatile private var writeSince = 0L

    /**
     * Send this socket over the network the PC is on (the Wi-Fi, or the USB cable). Without it, Android uses its
     * "default" network: on a campus/hotel Wi-Fi it considers "no internet", that is mobile data, and the PC can't be
     * reached from there.
     */
    private fun bindToPcNetwork(s: Socket, ip: String) {
        try { pcNetwork(ip)?.bindSocket(s) } catch (e: Exception) { Log.w(TAG, "bind to PC network: ${e.message}") }
    }

    private fun bindToPcNetwork(s: java.net.DatagramSocket, ip: String) {
        try { pcNetwork(ip)?.bindSocket(s) } catch (e: Exception) { Log.w(TAG, "bind UDP to PC network: ${e.message}") }
    }

    /** The network (Wi-Fi, USB tether) whose address range holds the PC's address; null for 127.0.0.1 (adb). */
    private fun pcNetwork(ip: String): android.net.Network? {
        val target = java.net.InetAddress.getByName(ip)
        if (target.isLoopbackAddress) return null   // USB debugging (adb tunnel)
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as android.net.ConnectivityManager
        @Suppress("DEPRECATION")
        for (n in cm.allNetworks) {
            val lp = cm.getLinkProperties(n) ?: continue
            if (lp.linkAddresses.any { sameSubnet(it.address, it.prefixLength, target) }) return n
        }
        return null
    }

    // ── Smooth Wi-Fi mode (UdpLink.kt) ──
    /** The video's UDP path for the current connection, or null (TCP: the USB cable, an older PC, or blocked). */
    @Volatile private var udp: UdpLink? = null
    /** This Wi-Fi didn't carry our UDP packets: stay on TCP until the next Start. */
    @Volatile private var udpBlocked = false
    private var udpFrame = 0
    @Volatile private var lastDown = 0L
    /** Spare pieces per group (0 = none); set from the PC's loss reports. */
    @Volatile private var fecK = 0
    private var fecCalmSince = 0L

    private fun closeUdp() {
        udp?.close()
        udp = null
    }

    /**
     * Quality from the PC's twice-a-second report (what video calls do): clear losses step the bitrate down at once
     * (at most once a second, the report needs time to show the effect); two clean seconds step it back up 15 %.
     * Light, random loss is left to the resends and doesn't lower the quality.
     */
    private fun onUdpReport(received: Int, lost: Int, skipped: Int) {
        val total = received + lost
        if (total <= 0) return
        val ratio = lost.toDouble() / total
        val now = android.os.SystemClock.elapsedRealtime()
        // Spare pieces while the air loses more than 2 %, off again after 5 quiet seconds (owner's campus Wi-Fi
        // lost ~9 % steadily; with spares 2 of 3 lost pieces are rebuilt on the PC at once, no ask, no wait).
        if (ratio > 0.02) { fecK = 6; fecCalmSince = now }
        else if (fecK != 0 && ratio < 0.005 && now - fecCalmSince > 5000) fecK = 0
        when {
            skipped > 0 || ratio > 0.10 -> if (now - lastDown >= 1000) { setBitrate(curBitrate * 7 / 10); lastDown = now; calmSince = now }
            ratio > 0.03 -> if (now - lastDown >= 1000) { setBitrate(curBitrate * 85 / 100); lastDown = now; calmSince = now }
            ratio < 0.01 -> if (now - calmSince >= 2000) { setBitrate(curBitrate * 115 / 100); calmSince = now }
            else -> calmSince = now
        }
    }

    private fun sameSubnet(a: java.net.InetAddress, prefix: Int, b: java.net.InetAddress): Boolean {
        val x = a.address; val y = b.address
        if (x.size != y.size || prefix <= 0) return false
        var bits = prefix
        for (i in x.indices) {
            if (bits <= 0) return true
            val mask = if (bits >= 8) 0xff else (0xff shl (8 - bits)) and 0xff
            if ((x[i].toInt() and mask) != (y[i].toInt() and mask)) return false
            bits -= 8
        }
        return true
    }

    private fun connectAndStream(ip: String, key: String, mine: () -> Boolean, onLive: () -> Unit) {
        run {
            val s = Socket()
            s.tcpNoDelay = true
            s.sendBufferSize = 128 * 1024
            bindToPcNetwork(s, ip)
            s.connect(InetSocketAddress(ip, PORT), 4000)
            s.soTimeout = 5000
            if (!mine()) { s.close(); return }   // a newer Start took over while we were connecting
            socket = s
            val input = DataInputStream(s.getInputStream())
            val outStream = DataOutputStream(BufferedOutputStream(s.getOutputStream(), 256 * 1024))

            val hello = ByteArray(21)
            input.readFully(hello, 0, 4)
            // A PC that is already busy answers straight away with "CAMA" + status, without a challenge.
            if (String(hello, 0, 4, Charsets.US_ASCII) == "CAMA") {
                if (input.read() == 2) { s.close(); throw BusyException() }
                throw FatalLinkException("OSapp Server refused the connection.")
            }
            input.readFully(hello, 4, 17)
            if (String(hello, 0, 4, Charsets.US_ASCII) != "CAMS") throw FatalLinkException("This is not OSapp Server")
            if (hello[4].toInt() != 1) throw FatalLinkException("Please update OSapp Server on your PC")
            // Ask for smooth Wi-Fi mode unless it is switched off, already failed on this Wi-Fi, or this is the adb
            // cable (127.0.0.1 can't carry UDP). The PC says no for a USB-tether cable too.
            val wantUdp = settings.udp && !udpBlocked && !java.net.InetAddress.getByName(ip).isLoopbackAddress
            // Direct 60 fps is decided once, before the camera starts (a reconnect keeps it).
            if (camThread == null) { planDirect(); planEncoder() }
            val (hw, hh) = if (direct) directSize.width to directSize.height else encoderSize().let { it.width to it.height }
            // Direct mode can't draw or shrink on the phone: the free plan asks the PC to stamp the watermark and fit
            // the camera's 1080p into the chosen (plan-allowed) size.
            val shortSide = minOf(out.width, out.height)
            val fit = if (!direct) 0 else if (shortSide <= 480) 2 else if (shortSide < 1080) 1 else 0
            outStream.write(buildHello(key, hello.copyOfRange(5, 21), hw, hh, settings.fps, deviceName(), udp = wantUdp,
                rotate = if (direct) directTurn else if (sideways) 1 else 0, mark = direct && settings.watermark, fit = fit,
                // Direct 60 fps has no picture engine: the PC mirrors the picture instead (proto.rs flags bit 4).
                mirror = direct && settings.flipOut))
            outStream.flush()
            val ack = ByteArray(5)
            input.readFully(ack)
            when (ack[4].toInt()) {
                0 -> {}
                1 -> throw FatalLinkException("Wrong pairing key. Scan the QR code on your PC again.")
                2 -> { s.close(); throw BusyException() }
                else -> throw FatalLinkException("OSapp Server refused the connection.")
            }
            closeUdp()
            if (wantUdp) {
                val g = ByteArray(15)
                input.readFully(g)
                if (String(g, 0, 4, Charsets.US_ASCII) != "CAMU") throw FatalLinkException("Please update OSapp Server on your PC")
                if (g[4].toInt() == 1) {
                    val port = ((g[5].toInt() and 0xff) shl 8) or (g[6].toInt() and 0xff)
                    val ds = java.net.DatagramSocket()
                    bindToPcNetwork(ds, ip)
                    ds.sendBufferSize = 1 shl 20
                    ds.connect(InetSocketAddress(ip, port))
                    udp = UdpLink(ds, g.copyOfRange(7, 15)) { r, l, sk -> onUdpReport(r, l, sk) }
                    udpFrame = 0
                    fecK = 0
                    Log.i(TAG, "smooth Wi-Fi mode: video over UDP to port $port")
                }
            }
            val link = udp
            val linkSince = android.os.SystemClock.elapsedRealtime()
            var lastPing = 0L
            s.soTimeout = 0

            // The camera starts with the first connection and stays on through reconnects.
            if (camThread == null) startCameraThread()
            queue.clear()
            waitForKey = true
            lastKeyAsk = 0L
            // A drop may have pushed the quality right down; start the new connection from a sensible level.
            setBitrate(max(curBitrate, bitrate * 2 / 3))
            linked = true
            requestKeyFrame()

            // Watchdog: a write that hasn't finished in 4 seconds means the Wi-Fi link is dead even though Android
            // hasn't noticed yet (it can take minutes). Closing the socket makes the sender fail and reconnect.
            Thread({
                while (running.get() && socket === s && !s.isClosed) {
                    try { Thread.sleep(500) } catch (_: InterruptedException) { break }
                    val since = writeSince
                    if (since != 0L && android.os.SystemClock.elapsedRealtime() - since > 4000) {
                        Log.w(TAG, "write stuck for 4 s: reconnecting")
                        try { s.close() } catch (_: Exception) {}
                    }
                }
            }, "camos-net-watch").start()

            // Reader: the server asks for a key frame with a single 'K', and the PC window sends requests as
            // 'C' + length + JSON ("zoom 2x"). Requests go to the UI, which applies them only if this phone's plan
            // allows (the PC never decides).
            Thread({
                try {
                    while (running.get()) {
                        val b = input.read()
                        if (b < 0) break
                        when (b) {
                            'K'.code -> requestKeyFrame()
                            'C'.code -> {
                                val len = input.readUnsignedShort()
                                if (len <= 0 || len > 16 * 1024) break   // not our protocol: stop reading
                                val msg = ByteArray(len)
                                input.readFully(msg)
                                onRemote?.invoke(String(msg, Charsets.UTF_8))
                            }
                        }
                    }
                } catch (_: Exception) {}
                // The PC closed this connection (or it broke): close it here too, so the sender notices and the
                // stream reconnects instead of ending.
                if (socket === s) try { s.close() } catch (_: Exception) {}
            }, "camos-net-read").start()

            onState("live", "", 0, 0)
            onLive()
            var window = System.nanoTime()
            var lastAdapt = System.nanoTime()
            calmSince = android.os.SystemClock.elapsedRealtime()
            while (mine()) {
                if (s.isClosed) throw java.net.SocketException("connection closed")
                if (System.nanoTime() - lastAdapt >= 500_000_000L) { adaptBitrate(); lastAdapt = System.nanoTime() }
                if (link != null) {
                    val t = android.os.SystemClock.elapsedRealtime()
                    // No report from the PC within 3 s: this Wi-Fi doesn't carry our UDP packets (some campus and
                    // office networks block it). Go back to TCP for the rest of this stream.
                    if (link.lastReportAt == 0L && t - linkSince > 3000) { udpBlocked = true; throw UdpBlockedException() }
                    if (link.lastReportAt != 0L && t - link.lastReportAt > 6000) throw java.net.SocketException("no reports over UDP for 6 s")
                    // "Still here" on TCP once a second: in UDP mode no video travels on the TCP connection.
                    if (t - lastPing >= 1000) {
                        lastPing = t
                        writeSince = t
                        try {
                            outStream.writeInt(1); outStream.writeLong(0); outStream.writeByte(FLAG_PING); outStream.writeByte(0)
                            outStream.flush()
                        } finally { writeSince = 0L }
                    }
                }
                val p = queue.poll(if (link != null) 250 else 500, TimeUnit.MILLISECONDS) ?: continue
                if (link != null && p.flags and FLAG_STATE == 0) {
                    // Video over UDP; pieces are spread out at 4× the current bitrate.
                    link.sendFrame(udpFrame++, p.flags and 2 != 0, p.ptsUs, p.data, curBitrate * 4, fecK)
                } else {
                    writeSince = android.os.SystemClock.elapsedRealtime()
                    try {
                        outStream.writeInt(p.data.size)
                        outStream.writeLong(p.ptsUs)
                        outStream.writeByte(p.flags)
                        outStream.write(p.data)
                        if (queue.isEmpty()) outStream.flush()
                    } finally { writeSince = 0L }
                }
                if (p.flags and FLAG_STATE == 0) sentFrames++
                sentBytes += p.data.size + 13
                val now = System.nanoTime()
                if (now - window >= 1_000_000_000L) {
                    val secs = (now - window) / 1e9
                    // Direct mode has no picture engine: count what the video chip produced instead.
                    val frames = if (direct) encFrames else gl?.camFrames ?: 0
                    camFps = ((frames - lastCamFrames) / secs).roundToInt().coerceAtLeast(0)
                    lastCamFrames = frames
                    sentFps = (sentFrames / secs).roundToInt()
                    fpsDoctor()
                    extrasDoctor(secs)
                    heatWatch()
                    val t = android.os.SystemClock.elapsedRealtime()
                    if (t - lastStateResend >= 2000) { lastStateResend = t; lastUiState?.let { sendState(it) } }
                    onState("live", "", (sentFrames / secs).roundToInt(), (sentBytes * 8 / 1000 / secs).toInt())
                    sentFrames = 0; sentBytes = 0; window = now
                }
            }
        }
    }

    private val OLD_SERVER = "Your OSapp Server is too old for CamOS. Install the latest one."
    private val NO_ANSWER = "No answer. Open the latest OSapp Server, use the same Wi-Fi, and turn off any VPN on the PC."

    private class UdpBlockedException : java.net.SocketException("this Wi-Fi doesn't carry UDP")
    /** The video chip refused even the plain settings (startEncoder). */
    private class EncoderRefusedException(cause: Exception) : Exception(cause.message, cause)

    private fun fail(message: String) {
        if (!running.getAndSet(false)) return
        linked = false
        closeUdp()
        try { socket?.close() } catch (_: Exception) {}
        closeAll()
        clips?.close(); clips = null
        guard = false
        onState("error", message, 0, 0)
    }

    // ───────────────────────── camera + encoder + picture engine ─────────────────────────

    private fun startCameraThread() {
        val t = HandlerThread("camos-camera").also { it.start() }
        camThread = t
        camHandler = Handler(t.looper)
        camHandler?.post {
            try {
                val mgr = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
                val id = pickCameraId(mgr)
                val ch = mgr.getCameraCharacteristics(id)
                cap = planCapture(ch)
                startEncoder()
                if (direct) {
                    // Camera → video chip, no picture engine (see planDirect). The phone screen gets the camera
                    // directly as a second output (Android's high-speed mode allows a preview at 30 fps there);
                    // MainActivity fits and turns it on the screen.
                    camSurface = encoderSurface
                    directPreview = preview?.let { st -> st.setDefaultBufferSize(directSize.width, directSize.height); Surface(st) }
                    openCamera()
                    return@post
                }
                val pipe = GlPipeline(context, displayRotation) { fail(it) }
                gl = pipe
                applyFilters()
                val st = pipe.start(out.width, out.height, cap.width, cap.height, encoderSurface!!, sideways)
                    ?: return@post
                camSurface = Surface(st)
                preview?.let { pipe.setPreview(it, previewW, previewH) }
                openCamera()
            } catch (e: Exception) {
                Log.e(TAG, "camera start failed", e)
                if (e is EncoderRefusedException && encoderRefused()) return@post
                fail(if (e is EncoderRefusedException || e is MediaCodec.CodecException || e is IllegalArgumentException)
                    "This phone's video chip can't do ${out.width}×${out.height} at ${settings.fps} fps. Try a lower quality or frame rate."
                    else "Camera failed to start: ${e.message}")
            }
        }
    }

    private fun applyFilters() {
        val g = gl ?: return
        val s = settings
        g.front = s.front
        g.look = CamSettings.LOOKS.indexOf(s.look).coerceAtLeast(0)
        g.smooth = s.smooth.coerceIn(0f, 1f)
        g.lowLight = if (s.lowLight) 0.7f else 0f
        g.watermark = s.watermark
        g.mirrorPreview = s.mirror
        g.flipOut = s.flipOut
        g.fpsLimit = s.fps
        g.previewHalf = saverHalf; g.previewOff = saverOff
        g.blur = s.blur
        g.blurStrength = s.blurStrength.coerceIn(0f, 1f)
        g.autoFrame = s.autoFrame
        g.motionTap = if (guard && guardMotion) motionTap else null
    }

    private fun pickCameraId(mgr: CameraManager): String {
        val s = settings
        if (s.cameraId.isNotEmpty() && mgr.cameraIdList.contains(s.cameraId)) {
            val f = mgr.getCameraCharacteristics(s.cameraId).get(CameraCharacteristics.LENS_FACING)
            if ((f == CameraCharacteristics.LENS_FACING_FRONT) == s.front) return s.cameraId
        }
        val wanted = if (s.front) CameraCharacteristics.LENS_FACING_FRONT else CameraCharacteristics.LENS_FACING_BACK
        return mgr.cameraIdList.firstOrNull { mgr.getCameraCharacteristics(it).get(CameraCharacteristics.LENS_FACING) == wanted }
            ?: mgr.cameraIdList.first()
    }

    /**
     * Decide how this camera will run, and at what picture size. Normally that is the regular video mode. For 60 fps
     * on a camera whose regular mode stops at 30, Android's "constrained high-speed" mode is used instead: it only
     * offers a few fixed sizes, so the picture size comes from that list.
     */
    private fun planCapture(ch: CameraCharacteristics): Size {
        if (direct) {
            highSpeed = true
            hsRange = directRange
            return directSize
        }
        highSpeed = false
        hsRange = null
        hfps = false
        if (settings.fps >= 60 && !preferHighSpeed && directKey() !in regularShortAt60 &&
            hfpsSupports(ch, max(out.width, out.height), minOf(out.width, out.height))) {
            // 0. MediaTek's 60 fps mode for the normal session: everything stays (filters, watermark, preview).
            hfps = true
            return pickCaptureSize(ch) ?: Size(max(out.width, out.height), minOf(out.width, out.height))
        }
        if (settings.fps >= 60) {
            // 1. Regular video mode, but only at a picture size the camera can really deliver 60 times a second.
            //    (Phones list "60 fps" for the camera as a whole; at big sizes they still give 30. Asking for 60 at
            //    such a size is what made 60 fps "not work".) Skipped once the camera was measured giving less than
            //    60 in this mode (preferHighSpeed, see fpsDoctor).
            val regular = ch.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES) ?: emptyArray()
            if (!preferHighSpeed && regular.any { it.upper >= 60 && it.lower <= 60 }) {
                pickCaptureSize(ch, minFps = 60)?.let { return it }
            }
            // 2. Android's high-speed video mode (often listed as 120 fps; the picture engine keeps every 2nd frame).
            highSpeedPlan(ch, max(out.width, out.height), minOf(out.width, out.height))?.let { (range, size) ->
                highSpeed = true
                hsRange = range
                return size
            }
            // 3. High-speed mode was preferred but isn't there after all: back to the regular mode.
            if (preferHighSpeed) {
                val regular = ch.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES) ?: emptyArray()
                if (regular.any { it.upper >= 60 && it.lower <= 60 }) pickCaptureSize(ch, minFps = 60)?.let { return it }
            }
            // 4. This camera can't do 60: stream at its best (30); the app tells the user.
        }
        return pickCaptureSize(ch) ?: Size(max(out.width, out.height), minOf(out.width, out.height))
    }

    private fun highSpeedPlan(ch: CameraCharacteristics, long: Int, short: Int): Pair<Range<Int>, Size>? = try {
        val map = ch.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
        val caps = ch.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES) ?: intArrayOf()
        if (map == null || !caps.contains(CameraMetadata.REQUEST_AVAILABLE_CAPABILITIES_CONSTRAINED_HIGH_SPEED_VIDEO)) null
        else {
            val want = long.toFloat() / short
            // The slowest range that reaches 60 (60 before 120 before 240), steady ranges first.
            val ranges = map.highSpeedVideoFpsRanges.filter { it.upper >= 60 }
                .sortedWith(compareBy<Range<Int>> { it.upper }.thenByDescending { it.lower })
            ranges.firstNotNullOfOrNull { r ->
                val sizes = map.getHighSpeedVideoSizesFor(r).toList()
                val same = sizes.filter { abs(it.width.toFloat() / it.height - want) < 0.02f }
                val pick = same.filter { it.width >= long }.minByOrNull { it.width } ?: same.maxByOrNull { it.width }
                    ?: sizes.maxByOrNull { it.width * it.height }
                pick?.let { r to it }
            }
        }
    } catch (_: Exception) { null }

    /**
     * Camera picture size (in the camera's own sideways frame): same shape as the output, at least as big. With
     * `minFps`, only sizes the camera can deliver that often (its minimum frame time); null if there is none.
     */
    private fun pickCaptureSize(ch: CameraCharacteristics, minFps: Int = 0): Size? {
        val long = max(out.width, out.height)
        val short = minOf(out.width, out.height)
        val want = long.toFloat() / short
        val map = ch.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP) ?: return Size(long, short)
        var sizes = map.getOutputSizes(SurfaceTexture::class.java)?.toList() ?: return Size(long, short)
        if (minFps > 0) {
            val maxFrameNs = 1_000_000_000L / minFps + 500_000L   // a little slack for 59.94-style timings
            sizes = sizes.filter { sz -> try { map.getOutputMinFrameDuration(SurfaceTexture::class.java, sz) in 1..maxFrameNs } catch (_: Exception) { false } }
            if (sizes.isEmpty()) return null
        }
        val sameShape = sizes.filter { abs(it.width.toFloat() / it.height - want) < 0.02f }
        return sameShape.filter { it.width >= long }.minByOrNull { it.width }
            ?: sameShape.maxByOrNull { it.width }
            ?: sizes.filter { it.width >= long }.minByOrNull { it.width * it.height }
            ?: sizes.maxByOrNull { it.width * it.height }
    }

    /** Prefer a hardware H.264 encoder; Android lists codecs best-first, so keep that order. */
    private fun pickEncoder(): MediaCodecInfo? = try {
        val all = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.filter { i ->
            i.isEncoder && i.supportedTypes.any { it.equals(MediaFormat.MIMETYPE_VIDEO_AVC, ignoreCase = true) }
        }
        fun soft(i: MediaCodecInfo) = if (Build.VERSION.SDK_INT >= 29) i.isSoftwareOnly || !i.isHardwareAccelerated
            else i.name.startsWith("OMX.google.", true) || i.name.startsWith("c2.android.", true) || i.name.contains(".sw.", true)
        all.firstOrNull { !soft(it) }.also { Log.i(TAG, "video encoder: ${it?.name ?: "Android's default"} (of ${all.joinToString { e -> e.name }})") }
    } catch (e: Exception) { Log.w(TAG, "encoder list failed: ${e.message}"); null }

    private fun createEncoder(): MediaCodec =
        encoderInfo?.let { info -> try { MediaCodec.createByCodecName(info.name) } catch (_: Exception) { null } }
            ?: MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC)

    private fun encoderFormat(size: Size, fps: Int, bitRate: Int) =
        MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, size.width, size.height).apply {
            setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
            setInteger(MediaFormat.KEY_BIT_RATE, bitRate)
            setInteger(MediaFormat.KEY_FRAME_RATE, fps)
            setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 2)
        }

    /**
     * Low-end phones: before the PC is told the picture size, check that this phone's video chip can really make it.
     * Each step of stepLadder is checked against what the chip says it can do (VideoCapabilities) and by setting the
     * chip up once for real (some chips only refuse there). The first step that passes is used; the user is told
     * plainly when it is lower than what they chose. Nothing is lowered on a phone that can do what was asked.
     */
    private fun planEncoder() {
        val vc = try {
            val info = encoderInfo ?: MediaCodecList(MediaCodecList.REGULAR_CODECS).let { list ->
                val n = list.findEncoderForFormat(MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, 1280, 720))
                list.codecInfos.firstOrNull { it.name == n }
            }
            info?.getCapabilitiesForType(MediaFormat.MIMETYPE_VIDEO_AVC)?.videoCapabilities
        } catch (_: Exception) { null }
        // The last stream's encoder may still be letting go of the chip on its old thread (a quality switch is a
        // Stop → Start): a trial now would be refused for being busy, not for being too much. Wait for it (capped).
        releasing?.let { r ->
            try { if (!r.await(2, java.util.concurrent.TimeUnit.SECONDS)) Log.w(TAG, "encoder: old stream still letting go") }
            catch (_: InterruptedException) {}
        }
        val asked = settings.quality to settings.fps
        fun bitsFor(q: Int, f: Int) = if (settings.bitrateKbps > 0) settings.bitrateKbps * 1000 else autoBitrate(q, f)
        fun trial(size: Size, fps: Int, bits: Int): Exception? {
            var c: MediaCodec? = null
            return try {
                c = createEncoder()
                c.configure(encoderFormat(size, fps, bits), null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
                null
            } catch (e: Exception) { e } finally { try { c?.release() } catch (_: Exception) {} }
        }
        fun works(size: Size, fps: Int, bits: Int): Boolean {
            val key = "${size.width}x${size.height}@$fps"
            if (key in refusedEnc) return false
            if (vc != null) {
                // Checked at the size rounded UP to the chip's block size. 2026-12-05 (Xiaomi 2311DRK48I, MediaTek
                // c2.mtk.avc.encoder): the chip lists 16×16 blocks, 1080 is not a multiple of 16, so Android's own
                // check said "no" to 1080p both ways up although the chip makes 1080p fine (it pads to 1088 inside).
                // The real set-up below has the last word.
                val aw = try { vc.widthAlignment } catch (_: Exception) { 1 }.coerceAtLeast(1)
                val ah = try { vc.heightAlignment } catch (_: Exception) { 1 }.coerceAtLeast(1)
                val cw = (size.width + aw - 1) / aw * aw
                val chh = (size.height + ah - 1) / ah * ah
                val sizeOk = try { vc.isSizeSupported(size.width, size.height) || vc.isSizeSupported(cw, chh) } catch (_: Exception) { true }
                if (!sizeOk) { Log.i(TAG, "encoder: $key not supported (size)"); return false }
                // The chip's own top speed for this size; clearly short of what we need = step down.
                val top = try { vc.getSupportedFrameRatesFor(cw, chh).upper } catch (_: Exception) { Double.MAX_VALUE }
                if (top < fps * 0.75) { Log.i(TAG, "encoder: $key too fast for this chip (max ${top.roundToInt()} fps)"); return false }
            }
            // Set it up once for real, with the plain settings startEncoder falls back to. A "no" gets one more try
            // after a short pause (a chip still busy from the last stream says no too), and is NOT remembered past
            // this plan: the next Start checks again. Only a real start failure (encoderRefused) is remembered.
            val first = trial(size, fps, bits) ?: return true
            Log.i(TAG, "encoder: $key refused once (${first.javaClass.simpleName}: ${first.message}), trying again")
            try { Thread.sleep(400) } catch (_: InterruptedException) {}
            val again = trial(size, fps, bits) ?: return true
            Log.i(TAG, "encoder: $key refused (${again.javaClass.simpleName}: ${again.message})")
            return false
        }
        // Direct 60 fps sends the camera's own size; if the chip can't, drop to the normal way first.
        if (direct && !works(directSize, settings.fps, bitsFor(1080, settings.fps))) {
            Log.i(TAG, "encoder can't take direct ${directSize.width}x${directSize.height}@${settings.fps}: normal mode")
            direct = false
        }
        if (direct) {
            // The chip compresses the camera's own size here (1080p), whatever size the user picked: the PC shrinks it
            // afterwards. So the automatic bitrate must be the one for the size really compressed. 2026-12-05 (owner:
            // "60fps looks like shit in camOS"): with 480p picked, 1920x1080 at 60 fps was squeezed into 480p's
            // 2.4 Mbit/s, then shrunk on the PC. A bitrate the user set by hand is left alone.
            if (settings.bitrateKbps <= 0) {
                val short = minOf(directSize.width, directSize.height)
                val q = if (short >= 1080) 1080 else if (short >= 720) 720 else 480
                bitrate = autoBitrate(q, settings.fps)
                baseBitrate = bitrate
                curBitrate = bitrate
                Log.i(TAG, "direct 60 fps: ${bitrate / 1000} kbit/s for ${directSize.width}x${directSize.height}")
            }
            return
        }
        val ladder = stepLadder(asked.first, asked.second)
        // A standing size the chip refuses gets a second chance lying down (many older / budget chips only make wide
        // pictures): the phone draws it sideways and the PC turns it upright, so the user keeps the quality chosen.
        fun fits(q: Int, f: Int): Boolean {
            val up = outputSize(q, portrait)
            // Test builds: `adb shell setprop debug.camos.sideways 1` forces this path, to try it on a phone that
            // doesn't need it.
            if (!forceSideways() && works(up, f, bitsFor(q, f))) { sideways = false; return true }
            if (up.height <= up.width) return false
            val wide = Size(up.height, up.width)
            if (!works(wide, f, bitsFor(q, f))) return false
            sideways = true
            Log.i(TAG, "encoder: ${up.width}x${up.height} refused standing; sending ${wide.width}x${wide.height} sideways, the PC turns it upright")
            return true
        }
        val pick = ladder.firstOrNull { (q, f) -> fits(q, f) } ?: ladder.last().also { sideways = false }
        if (pick == asked) return
        // Step down: everything that depends on size and speed follows.
        encCap = pick
        settings = allowed(settings)
        out = outputSize(settings.quality, portrait)
        bitrate = bitsFor(settings.quality, settings.fps)
        baseBitrate = bitrate
        curBitrate = bitrate
        val msg = "This phone's video chip can't do ${stepName(asked.first, asked.second)}, so CamOS is sending ${stepName(pick.first, pick.second)}."
        Log.i(TAG, msg)
        onState("note", msg, 0, 0)
    }

    /** startEncoder failed although planEncoder passed: remember the refusal, and ask for a fresh stream (which plans
     *  one step lower) if there is a lower step left. True = a restart was asked for. */
    private fun encoderRefused(): Boolean {
        val size = if (direct) directSize else encoderSize()
        refusedEnc += "${size.width}x${size.height}@${settings.fps}"
        val lower = stepLadder(settings.quality, settings.fps).drop(1).any { (q, f) ->
            val o = outputSize(q, portrait); "${o.width}x${o.height}@$f" !in refusedEnc
        }
        if (!lower && !direct) return false
        onState("restart", "Trying a lower quality for this phone…", 0, 0)
        return true
    }

    private fun startEncoder() {
        val c = createEncoder()
        val cbr = try {
            c.codecInfo.getCapabilitiesForType(MediaFormat.MIMETYPE_VIDEO_AVC).encoderCapabilities
                .isBitrateModeSupported(MediaCodecInfo.EncoderCapabilities.BITRATE_MODE_CBR)
        } catch (_: Exception) { false }
        val encSize = if (direct) directSize else encoderSize()
        clips?.turn = if (!direct && sideways) 90 else 0
        // Quality research 2026-11-23 (docs/webcam/QUALITY-RESEARCH-2026-11-23.md, items A3 + A4):
        //  - High profile where the chip offers it: sharper at the same bitrate than the Baseline many chips default
        //    to (the PC's Windows decoder plays High). B-frames stay off.
        //  - Intra refresh where offered: the picture is refreshed in strips over a second instead of a big full
        //    picture every 2 s, so no bursts on weak Wi-Fi. Full pictures still come on request (start, losses).
        val caps = try { c.codecInfo.getCapabilitiesForType(MediaFormat.MIMETYPE_VIDEO_AVC) } catch (_: Exception) { null }
        val high = caps?.profileLevels?.filter { it.profile == MediaCodecInfo.CodecProfileLevel.AVCProfileHigh }?.maxByOrNull { it.level }
        val canIr = try { caps?.isFeatureSupported(MediaCodecInfo.CodecCapabilities.FEATURE_IntraRefresh) == true } catch (_: Exception) { false }
        fun format(useHigh: Boolean, useIr: Boolean) = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, encSize.width, encSize.height).apply {
            // Direct 60 fps: the camera feeds 120 pictures a second; the video chip keeps 60 of them.
            if (direct && Build.VERSION.SDK_INT >= 29) setFloat(MediaFormat.KEY_MAX_FPS_TO_ENCODER, settings.fps.toFloat())
            setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
            setInteger(MediaFormat.KEY_BIT_RATE, curBitrate)
            if (cbr) setInteger(MediaFormat.KEY_BITRATE_MODE, MediaCodecInfo.EncoderCapabilities.BITRATE_MODE_CBR)
            setInteger(MediaFormat.KEY_FRAME_RATE, settings.fps)
            if (useHigh && high != null) {
                setInteger(MediaFormat.KEY_PROFILE, MediaCodecInfo.CodecProfileLevel.AVCProfileHigh)
                setInteger(MediaFormat.KEY_LEVEL, high.level)
            }
            if (useIr) {
                setInteger(MediaFormat.KEY_INTRA_REFRESH_PERIOD, settings.fps)   // one full refresh a second
                setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 10)                   // a spare full picture every 10 s
            } else {
                setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 2)
            }
            setInteger(MediaFormat.KEY_PRIORITY, 0)          // real-time
            if (Build.VERSION.SDK_INT >= 30) setInteger(MediaFormat.KEY_LOW_LATENCY, 1)
            // No reordered frames: some phone video chips hold pictures back to compress better (B-frames), which
            // adds delay and makes the PC show frames unevenly. A webcam needs every picture out at once.
            if (Build.VERSION.SDK_INT >= 29) setInteger(MediaFormat.KEY_MAX_B_FRAMES, 0)
            // Keep sending frames while the picture is still, so the PC never thinks the phone has gone.
            setLong(MediaFormat.KEY_REPEAT_PREVIOUS_FRAME_AFTER, 100_000L)
        }
        val encCallback = object : MediaCodec.Callback() {
            override fun onInputBufferAvailable(codec: MediaCodec, index: Int) {}
            override fun onOutputBufferAvailable(codec: MediaCodec, index: Int, info: MediaCodec.BufferInfo) {
                try {
                    val buf = codec.getOutputBuffer(index)
                    if (buf != null && info.size > 0) {
                        buf.position(info.offset); buf.limit(info.offset + info.size)
                        val bytes = ByteArray(info.size); buf.get(bytes)
                        onEncoded(bytes, info)
                    }
                    codec.releaseOutputBuffer(index, false)
                } catch (_: IllegalStateException) {}
            }
            override fun onError(codec: MediaCodec, e: MediaCodec.CodecException) { fail("Video encoder error: ${e.diagnosticInfo}") }
            override fun onOutputFormatChanged(codec: MediaCodec, format: MediaFormat) { clips?.setFormat(format) }
        }
        c.setCallback(encCallback, camHandler)
        // Try the better settings first; a chip that refuses them gets the plain ones that always worked.
        encHigh = high != null
        encIr = canIr
        try {
            c.configure(format(encHigh, encIr), null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
        } catch (e: Exception) {
            Log.w(TAG, "encoder refused High profile / intra refresh (${e.message}); plain settings")
            encHigh = false
            encIr = false
            try {
                c.reset()
                c.setCallback(encCallback, camHandler)
                c.configure(format(false, false), null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            } catch (e2: Exception) {
                try { c.release() } catch (_: Exception) {}
                throw EncoderRefusedException(e2)
            }
        }
        encoderSurface = c.createInputSurface()
        c.start()
        codec = c
    }

    private fun onEncoded(bytes: ByteArray, info: MediaCodec.BufferInfo) {
        if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0) encFrames++
        if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) {
            codecConfig = bytes          // SPS + PPS: the decoder's "how to read this video" header
            return
        }
        val key = info.flags and MediaCodec.BUFFER_FLAG_KEY_FRAME != 0
        // Security camera: the phone's own clips get every picture, whether or not a PC is connected.
        clips?.onFrame(bytes, info.presentationTimeUs, key)
        // Reconnecting: nothing to send to. Drop the frame (queuing it would only overflow and halve the quality);
        // the new connection starts from a full picture.
        if (!linked) { waitForKey = true; return }
        if (waitForKey && !key) return
        waitForKey = false
        val data = if (key) (codecConfig ?: ByteArray(0)) + bytes else bytes
        val flags = if (key) 2 else 0
        if (!queue.offer(Packet(data, info.presentationTimeUs, flags))) {
            // Wi-Fi fell far behind: drop what is queued, halve the bitrate, and restart from a fresh full picture
            // (at most one ask a second). Before, the full picture was sent at the same high bitrate and was itself
            // too big, so it overflowed again: 1080p never recovered.
            queue.clear()
            waitForKey = true
            setBitrate(curBitrate / 2)
            requestKeyFrame()
        }
    }

    /** Ask the video chip for a full picture: at most one a second (the PC asks too after broken frames). */
    private fun requestKeyFrame() {
        val now = android.os.SystemClock.elapsedRealtime()
        if (lastKeyAsk != 0L && now - lastKeyAsk < 1000) return
        lastKeyAsk = now
        try {
            codec?.setParameters(Bundle().apply { putInt(MediaCodec.PARAMETER_KEY_REQUEST_SYNC_FRAME, 0) })
        } catch (_: Exception) {}
    }

    /** Change the video chip's bitrate on the fly, within [ceiling / 5 (≥ 300 kbit/s), ceiling]. */
    private fun setBitrate(want: Int) {
        val b = want.coerceIn(max(300_000, bitrate / 5), bitrate)
        if (abs(b - curBitrate) < curBitrate / 30) return
        curBitrate = b
        try {
            codec?.setParameters(Bundle().apply { putInt(MediaCodec.PARAMETER_KEY_VIDEO_BITRATE, b) })
        } catch (_: Exception) {}
    }

    /**
     * Adaptive bitrate, checked twice a second from the sending loop. A queue of waiting frames means Wi-Fi is not
     * keeping up: step down 25 % at once. Two calm seconds in a row: step back up 15 %, never above the ceiling
     * (was 10 % every 3 s: after one hiccup the picture stayed soft for about 45 seconds; now about 20).
     */
    private fun adaptBitrate() {
        val now = android.os.SystemClock.elapsedRealtime()
        val backlog = queue.size
        if (udp != null) {
            // Smooth Wi-Fi mode: the PC's loss reports steer the quality (onUdpReport). Only a real pile-up here
            // (the phone itself can't send fast enough) steps it down.
            if (backlog >= 12) { setBitrate(curBitrate * 3 / 4); calmSince = now }
            return
        }
        when {
            backlog >= 6 -> { setBitrate(curBitrate * 3 / 4); calmSince = now }
            backlog <= 1 -> if (now - calmSince >= 2000) { setBitrate(curBitrate * 115 / 100); calmSince = now }
            else -> calmSince = now
        }
    }

    @SuppressLint("MissingPermission")
    private fun openCamera() {
        if (!running.get()) return
        val mgr = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        val id = pickCameraId(mgr)
        val ch = mgr.getCameraCharacteristics(id)
        chars = ch
        // A different lens may not offer the same picture size (or 60 fps the same way); ask for what it does.
        val size = planCapture(ch)
        if (size != cap) { cap = size; gl?.setCaptureSize(size.width, size.height) }
        gl?.sensorOrientation = ch.get(CameraCharacteristics.SENSOR_ORIENTATION) ?: 90
        gl?.front = ch.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_FRONT
        val my = generation.get()
        mgr.openCamera(id, object : CameraDevice.StateCallback() {
            override fun onOpened(device: CameraDevice) {
                // A camera opened for an earlier Start (quick restart) is not ours to keep.
                if (!running.get() || generation.get() != my) { device.close(); return }
                camera = device
                createSession(device)
            }
            override fun onDisconnected(device: CameraDevice) {
                // Android can still take the camera away (another app opens it, or CamService couldn't start).
                // The stream keeps its connection; resumeCamera() opens the camera again when the app is back.
                device.close()
                if (camera == device) { camera = null; session = null }
            }
            override fun onError(device: CameraDevice, error: Int) {
                device.close()
                fail(if (error == ERROR_CAMERA_IN_USE || error == ERROR_MAX_CAMERAS_IN_USE)
                    "The camera is busy in another app." else "Camera error ($error).")
            }
        }, camHandler)
    }

    private fun createSession(device: CameraDevice) {
        val target = camSurface ?: return
        val cb = object : CameraCaptureSession.StateCallback() {
            override fun onConfigured(s: CameraCaptureSession) {
                if (camera !== device) { try { s.close() } catch (_: Exception) {}; return }   // from an earlier Start
                session = s
                repeat()
                requestKeyFrame()
            }
            override fun onConfigureFailed(s: CameraCaptureSession) {
                if (videoCallTuning) {
                    // The camera refused the call tuning: the normal session, as before.
                    Log.w(TAG, "video-call tuning refused; normal session")
                    videoCallTuning = false
                    videoCallRefused = true
                    createSession(device)
                    return
                }
                if (direct && directPreview != null) {
                    // Two outputs refused: stream without the phone preview rather than not at all.
                    Log.w(TAG, "direct 60 fps with a phone preview refused; streaming without it")
                    try { directPreview?.release() } catch (_: Exception) {}
                    directPreview = null
                    createSession(device)
                    return
                }
                if (hfps) {
                    // The MediaTek 60 fps mode was refused: forget it on this phone, carry on the normal way.
                    Log.w(TAG, "MediaTek 60 fps session refused; normal session instead")
                    hfps = false
                    hfpsRefused = true
                    createSession(device)
                    return
                }
                if (highSpeed) {
                    // This phone said it could film 60 fps in high-speed mode but refused: carry on at 30.
                    Log.w(TAG, "high-speed session refused; falling back to regular video")
                    highSpeed = false
                    hsRange = null
                    chars?.let { ch -> val size = pickCaptureSize(ch) ?: cap; if (size != cap) { cap = size; gl?.setCaptureSize(size.width, size.height) } }
                    createSession(device)
                    return
                }
                fail("This camera can't stream at this size. Try a lower quality or another lens.")
            }
        }
        val modeKey = HFPS_MODE
        if (hfps && modeKey != null && Build.VERSION.SDK_INT >= 28) {
            // MediaTek 60 fps: the mode and the 60 fps range are "session parameters" there, so they go in when the
            // session is made (and again in every request, see repeat()).
            try {
                val params = device.createCaptureRequest(CameraDevice.TEMPLATE_RECORD).apply {
                    set(modeKey, 1)
                    set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, Range(60, 60))
                }.build()
                val cfg = android.hardware.camera2.params.SessionConfiguration(
                    android.hardware.camera2.params.SessionConfiguration.SESSION_REGULAR,
                    listOf(android.hardware.camera2.params.OutputConfiguration(target)),
                    { r -> camHandler?.post(r) }, cb)
                cfg.sessionParameters = params
                device.createCaptureSession(cfg)
                return
            } catch (e: Exception) {
                Log.w(TAG, "MediaTek 60 fps session: ${e.message}")
                hfps = false
                hfpsRefused = true
            }
        }
        // "Video call" tuning (quality research A2, Android 13+): tell the camera this stream is a live call, so it
        // picks the phone maker's call tuning and sensor mode (also kinder on battery). Only where the camera lists it.
        videoCallTuning = false
        val useCases = if (Build.VERSION.SDK_INT >= 33) chars?.get(CameraCharacteristics.SCALER_AVAILABLE_STREAM_USE_CASES) else null
        if (settings.callTuning && !highSpeed && !hfps && !videoCallRefused && Build.VERSION.SDK_INT >= 33 &&
            useCases?.contains(CameraMetadata.SCALER_AVAILABLE_STREAM_USE_CASES_VIDEO_CALL.toLong()) == true) {
            try {
                val oc = android.hardware.camera2.params.OutputConfiguration(target).apply {
                    streamUseCase = CameraMetadata.SCALER_AVAILABLE_STREAM_USE_CASES_VIDEO_CALL.toLong()
                }
                val cfg = android.hardware.camera2.params.SessionConfiguration(
                    android.hardware.camera2.params.SessionConfiguration.SESSION_REGULAR, listOf(oc), { r -> camHandler?.post(r) }, cb)
                videoCallTuning = true
                device.createCaptureSession(cfg)
                return
            } catch (e: Exception) {
                Log.w(TAG, "video-call tuning: ${e.message}")
                videoCallTuning = false
                videoCallRefused = true
            }
        }
        @Suppress("DEPRECATION")
        if (highSpeed) device.createConstrainedHighSpeedCaptureSession(listOfNotNull(target, if (direct) directPreview else null), cb, camHandler)
        else device.createCaptureSession(listOf(target), cb, camHandler)
    }

    // ── MediaTek 60 fps (found 2026-11-23 on the owner's Xiaomi 2311DRK48I via `dumpsys media.camera`) ──
    // MediaTek phones list only 30 fps for apps, but their camera has a "high fps" mode for the normal session
    // (com.mediatek.streamingfeature.hfpsMode, up to the size in availableHfpsMaxResolutions, e.g. 1920×1080 at
    // 60). It goes through the picture engine like 30 fps does: filters, watermark and the phone preview all stay.
    /** This stream's camera runs in the MediaTek 60 fps mode. */
    @Volatile private var hfps = false
    /** The phone refused it once: don't try again while the app runs. */
    @Volatile private var hfpsRefused = false

    /** Does this camera's MediaTek 60 fps mode reach `long`×`short` at 60? */
    private fun hfpsSupports(ch: CameraCharacteristics, long: Int, short: Int): Boolean {
        if (!TRY_MTK60 || hfpsRefused || HFPS_MODE == null || Build.VERSION.SDK_INT < 28) return false
        val m = try { ch.get(HFPS_MAX) } catch (_: Exception) { null } ?: return false
        return m.size >= 3 && m[2] >= 60 && max(m[0], m[1]) >= long && minOf(m[0], m[1]) >= short
    }

    /** Apply every camera setting to the running camera. Called on the camera thread. */
    private fun repeat() {
        val dev = camera ?: return
        val s = session ?: return
        val ch = chars ?: return
        val st = settings
        try {
            val b = dev.createCaptureRequest(CameraDevice.TEMPLATE_RECORD)
            camSurface?.let { b.addTarget(it) }
            if (direct) directPreview?.let { b.addTarget(it) }

            // Frame rate. Low-light lets the camera slow down to 15 fps in the dark for brighter frames.
            val ranges = ch.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES) ?: emptyArray()
            val want = st.fps
            val range = (if (st.lowLight) ranges.filter { it.upper == want && it.lower <= 15 }.minByOrNull { it.lower } else null)
                ?: ranges.firstOrNull { it.lower == want && it.upper == want }
                ?: ranges.filter { it.upper >= want }.minByOrNull { abs(it.upper - want) * 10 + abs(it.lower - want) }
                ?: ranges.maxByOrNull { it.upper }
            (if (hfps) Range(60, 60) else if (highSpeed) hsRange else range)?.let { b.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, it); aeRange = it }
            if (hfps) HFPS_MODE?.let { b.set(it, 1) }

            // Zoom, within the range the app offers for this lens (usableZoom: the front camera stays at 1×).
            val uz = usableZoom(ch)
            if (Build.VERSION.SDK_INT >= 30 && ch.get(CameraCharacteristics.CONTROL_ZOOM_RATIO_RANGE) != null) {
                b.set(CaptureRequest.CONTROL_ZOOM_RATIO, st.zoom.coerceIn(uz.lower, uz.upper))
            } else {
                val active = ch.get(CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE)
                val z = st.zoom.coerceIn(1f, uz.upper)
                if (active != null && z > 1f) {
                    val w = (active.width() / z).toInt(); val h = (active.height() / z).toInt()
                    val l = (active.width() - w) / 2; val t = (active.height() - h) / 2
                    b.set(CaptureRequest.SCALER_CROP_REGION, Rect(l, t, l + w, t + h))
                }
            }

            // Face priority (quality research A1): the camera uses its own face detection for exposure, colour and
            // focus, so a face against a bright window isn't left dark. Exposure/colour/focus modes stay active in
            // this scene mode. Only where the camera lists it, never in high-speed mode.
            val scenes = ch.get(CameraCharacteristics.CONTROL_AVAILABLE_SCENE_MODES) ?: intArrayOf()
            val fdModes = ch.get(CameraCharacteristics.STATISTICS_INFO_AVAILABLE_FACE_DETECT_MODES) ?: intArrayOf()
            val fd = when {
                fdModes.contains(CameraMetadata.STATISTICS_FACE_DETECT_MODE_FULL) -> CameraMetadata.STATISTICS_FACE_DETECT_MODE_FULL
                fdModes.contains(CameraMetadata.STATISTICS_FACE_DETECT_MODE_SIMPLE) -> CameraMetadata.STATISTICS_FACE_DETECT_MODE_SIMPLE
                else -> CameraMetadata.STATISTICS_FACE_DETECT_MODE_OFF
            }
            facePriority = st.faceExposure && !highSpeed && fd != CameraMetadata.STATISTICS_FACE_DETECT_MODE_OFF &&
                scenes.contains(CameraMetadata.CONTROL_SCENE_MODE_FACE_PRIORITY)
            if (facePriority) {
                b.set(CaptureRequest.CONTROL_MODE, CameraMetadata.CONTROL_MODE_USE_SCENE_MODE)
                b.set(CaptureRequest.CONTROL_SCENE_MODE, CameraMetadata.CONTROL_SCENE_MODE_FACE_PRIORITY)
                b.set(CaptureRequest.STATISTICS_FACE_DETECT_MODE, fd)
            }

            // Focus.
            val afModes = ch.get(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES) ?: intArrayOf()
            val minFocus = ch.get(CameraCharacteristics.LENS_INFO_MINIMUM_FOCUS_DISTANCE) ?: 0f
            if (st.focus == "manual" && minFocus > 0f && manualFocusOk(ch)) {
                b.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_OFF)
                b.set(CaptureRequest.LENS_FOCUS_DISTANCE, st.focusDistance.coerceIn(0f, 1f) * minFocus)
            } else if (afModes.contains(CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_VIDEO)) {
                b.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_VIDEO)
            }

            // Stabilisation (electronic, plus optical where the lens has it).
            // Electronic stabilisation is OFF at 60 fps: on many phones (MediaTek especially) it holds the camera to
            // 30 fps (owner, 2026-11-23: "kept 60 but getting 30"). A webcam usually stands still; the lens's own
            // optical stabilisation (below) stays on.
            val vs = ch.get(CameraCharacteristics.CONTROL_AVAILABLE_VIDEO_STABILIZATION_MODES) ?: intArrayOf()
            eisOn = st.stabilize && st.fps < 60 && vs.contains(CameraMetadata.CONTROL_VIDEO_STABILIZATION_MODE_ON)
            if (vs.contains(CameraMetadata.CONTROL_VIDEO_STABILIZATION_MODE_ON))
                b.set(CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE,
                    if (eisOn) CameraMetadata.CONTROL_VIDEO_STABILIZATION_MODE_ON else CameraMetadata.CONTROL_VIDEO_STABILIZATION_MODE_OFF)
            val ois = ch.get(CameraCharacteristics.LENS_INFO_AVAILABLE_OPTICAL_STABILIZATION) ?: intArrayOf()
            // Optical stabilisation moves the lens itself (no crop, no softening): on with Stabilisation, otherwise left
            // at the camera's own default instead of forced off.
            if (st.stabilize && ois.contains(CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_ON))
                b.set(CaptureRequest.LENS_OPTICAL_STABILIZATION_MODE, CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_ON)

            // Brightness.
            val evRange = ch.get(CameraCharacteristics.CONTROL_AE_COMPENSATION_RANGE)
            if (evRange != null) b.set(CaptureRequest.CONTROL_AE_EXPOSURE_COMPENSATION, st.ev.coerceIn(evRange.lower, evRange.upper))

            // White balance.
            val awb = when (st.wb) {
                "daylight" -> CameraMetadata.CONTROL_AWB_MODE_DAYLIGHT
                "cloudy" -> CameraMetadata.CONTROL_AWB_MODE_CLOUDY_DAYLIGHT
                "incandescent" -> CameraMetadata.CONTROL_AWB_MODE_INCANDESCENT
                "fluorescent" -> CameraMetadata.CONTROL_AWB_MODE_FLUORESCENT
                else -> CameraMetadata.CONTROL_AWB_MODE_AUTO
            }
            if ((ch.get(CameraCharacteristics.CONTROL_AWB_AVAILABLE_MODES) ?: intArrayOf()).contains(awb)) b.set(CaptureRequest.CONTROL_AWB_MODE, awb)

            // Anti-flicker (match the mains frequency of the room lights: 50 Hz in India and Europe, 60 Hz in the US).
            val ab = when (st.antiband) {
                "50" -> CameraMetadata.CONTROL_AE_ANTIBANDING_MODE_50HZ
                "60" -> CameraMetadata.CONTROL_AE_ANTIBANDING_MODE_60HZ
                "off" -> CameraMetadata.CONTROL_AE_ANTIBANDING_MODE_OFF
                else -> CameraMetadata.CONTROL_AE_ANTIBANDING_MODE_AUTO
            }
            if ((ch.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_ANTIBANDING_MODES) ?: intArrayOf()).contains(ab)) b.set(CaptureRequest.CONTROL_AE_ANTIBANDING_MODE, ab)

            // Noise reduction.
            // "normal" = whatever the camera itself uses for video (raw camera, 2026-12-01); only off / strong override it.
            val nr = when (st.nr) {
                "off" -> CameraMetadata.NOISE_REDUCTION_MODE_OFF
                "strong" -> CameraMetadata.NOISE_REDUCTION_MODE_HIGH_QUALITY
                else -> null
            }
            if (nr != null && (ch.get(CameraCharacteristics.NOISE_REDUCTION_AVAILABLE_NOISE_REDUCTION_MODES) ?: intArrayOf()).contains(nr)) b.set(CaptureRequest.NOISE_REDUCTION_MODE, nr)

            // Flashlight (back camera only).
            val hasFlash = ch.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
            b.set(CaptureRequest.FLASH_MODE, if (st.torch && hasFlash) CaptureRequest.FLASH_MODE_TORCH else CaptureRequest.FLASH_MODE_OFF)

            // High-speed mode takes the same request as a small burst (Android's rule for that mode); it ignores
            // the controls it doesn't support (noise reduction etc.) instead of failing.
            if (s is CameraConstrainedHighSpeedCaptureSession) s.setRepeatingBurst(s.createHighSpeedRequestList(b.build()), null, camHandler)
            else s.setRepeatingRequest(b.build(), null, camHandler)
        } catch (e: Exception) {
            Log.w(TAG, "repeat failed", e)
        }
    }

    private fun closeCameraOnly() {
        try { session?.close() } catch (_: Exception) {}
        session = null
        try { camera?.close() } catch (_: Exception) {}
        camera = null
    }

    private fun closeAll() {
        // Take this stream's objects NOW and clear the fields, then release them on the old camera thread. Before,
        // the fields were cleared only when that cleanup ran, so a quick Stop → Start could find the old camera
        // thread still set (and not start its own camera) and then lose its new camera to the old cleanup.
        val h = camHandler
        val t = camThread
        val oldSession = session; val oldCamera = camera; val oldCodec = codec; val oldGl = gl
        val oldCamSurface = camSurface; val oldEncSurface = encoderSurface; val oldPreview = directPreview
        session = null; camera = null; codec = null; gl = null; camSurface = null; encoderSurface = null; directPreview = null
        camHandler = null; camThread = null
        val done = java.util.concurrent.CountDownLatch(1)
        releasing = done
        val work = Runnable {
            try {
                try { oldSession?.close() } catch (_: Exception) {}
                try { oldCamera?.close() } catch (_: Exception) {}
                try { oldCodec?.stop() } catch (_: Exception) {}
                try { oldCodec?.release() } catch (_: Exception) {}
                try { oldGl?.release() } catch (_: Exception) {}
                try { oldCamSurface?.release() } catch (_: Exception) {}
                try { oldEncSurface?.release() } catch (_: Exception) {}
                try { oldPreview?.release() } catch (_: Exception) {}
            } finally {
                done.countDown()                      // the video chip is free again (planEncoder waits for this)
                t?.quitSafely()
            }
        }
        if (h == null || !h.post(work)) work.run()   // no thread (or it already quit): let go here, now
    }
}

/**
 * What this phone's cameras can do, for the Settings screen: every lens, its zoom range, brightness range, whether it
 * has a flashlight / manual focus / stabilisation, and which frame rates it supports.
 */
object CameraCatalog {
    fun describe(context: Context): String {
        val mgr = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        val list = JSONArray()
        val infos = mgr.cameraIdList.mapNotNull { id -> try { id to mgr.getCameraCharacteristics(id) } catch (_: Exception) { null } }
        val mainBackFocal = infos.firstOrNull { it.second.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_BACK }
            ?.second?.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.minOrNull() ?: 0f
        var backN = 0
        for ((id, ch) in infos) {
            val facing = ch.get(CameraCharacteristics.LENS_FACING)
            if (facing != CameraCharacteristics.LENS_FACING_BACK && facing != CameraCharacteristics.LENS_FACING_FRONT) continue
            val front = facing == CameraCharacteristics.LENS_FACING_FRONT
            val focal = ch.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.minOrNull() ?: 0f
            val label = if (front) "Front" else {
                backN++
                when {
                    backN == 1 -> "Back · main"
                    mainBackFocal > 0 && focal < mainBackFocal * 0.75f -> "Back · ultra-wide"
                    mainBackFocal > 0 && focal > mainBackFocal * 1.5f -> "Back · telephoto"
                    else -> "Back · lens $backN"
                }
            }
            val zr: Range<Float> = CamStreamer.usableZoom(ch)
            val ev = ch.get(CameraCharacteristics.CONTROL_AE_COMPENSATION_RANGE) ?: Range(0, 0)
            val evStep = ch.get(CameraCharacteristics.CONTROL_AE_COMPENSATION_STEP)?.toFloat() ?: 0f
            val fpsRanges = ch.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES) ?: emptyArray()
            val fpsList = JSONArray()
            val hs60 = try {
                val caps = ch.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES) ?: intArrayOf()
                val map = ch.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
                map != null && caps.contains(CameraMetadata.REQUEST_AVAILABLE_CAPABILITIES_CONSTRAINED_HIGH_SPEED_VIDEO) &&
                    map.highSpeedVideoFpsRanges.any { r -> r.upper >= 60 && map.getHighSpeedVideoSizesFor(r).any { it.width >= 1280 } }
            } catch (_: Exception) { false }
            // MediaTek's 60 fps mode counts as the normal way (it keeps the picture engine).
            val mtk60 = try {
                val m = CamStreamer.HFPS_MAX?.let { ch.get(it) }
                CamStreamer.TRY_MTK60 && CamStreamer.HFPS_MODE != null && Build.VERSION.SDK_INT >= 28 && m != null && m.size >= 3 && m[2] >= 60 && max(m[0], m[1]) >= 1280
            } catch (_: Exception) { false }
            val reg60 = mtk60 || fpsRanges.any { it.upper >= 60 && it.lower <= 60 } && try {
                val map = ch.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
                map?.getOutputSizes(SurfaceTexture::class.java)?.any { it.width >= 1280 && map.getOutputMinFrameDuration(SurfaceTexture::class.java, it) in 1..17_200_000L } == true
            } catch (_: Exception) { false }
            for (f in listOf(15, 24, 30, 60))
                if (if (f == 60) reg60 || hs60 else fpsRanges.any { it.upper >= f && it.lower <= f }) fpsList.put(f)
            val vs = ch.get(CameraCharacteristics.CONTROL_AVAILABLE_VIDEO_STABILIZATION_MODES) ?: intArrayOf()
            val ois = ch.get(CameraCharacteristics.LENS_INFO_AVAILABLE_OPTICAL_STABILIZATION) ?: intArrayOf()
            list.put(JSONObject()
                .put("id", id).put("front", front).put("label", label)
                .put("zoomMin", zr.lower.toDouble()).put("zoomMax", zr.upper.toDouble())
                .put("evMin", ev.lower).put("evMax", ev.upper).put("evStep", evStep.toDouble())
                .put("flash", ch.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true)
                .put("manualFocus", CamStreamer.manualFocusOk(ch))
                .put("fixedFocus", (ch.get(CameraCharacteristics.LENS_INFO_MINIMUM_FOCUS_DISTANCE) ?: 0f) <= 0f)
                .put("stabilize", vs.contains(CameraMetadata.CONTROL_VIDEO_STABILIZATION_MODE_ON) || ois.contains(CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_ON))
                .put("fps", fpsList)
                // 60 only through the fast mode = direct 60 fps (Premium; CamStreamer.planDirect).
                .put("direct60", hs60 && !reg60 && Build.VERSION.SDK_INT >= 29))
        }
        return list.toString()
    }

    /**
     * Plain-text camera report for Settings → About (the owner screenshots it): what each camera offers to
     * third-party apps — frame-rate ranges, high-speed ranges, and the fastest each video size can go. This is what
     * decides whether 1080p60 / 4K30 are possible here; the phone's own camera app may use private modes.
     */
    fun report(context: Context): String {
        val mgr = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        val sb = StringBuilder()
        sb.append(Build.MANUFACTURER).append(' ').append(Build.MODEL).append(" · Android ").append(Build.VERSION.RELEASE).append('\n')
        for (id in mgr.cameraIdList) {
            val ch = try { mgr.getCameraCharacteristics(id) } catch (_: Exception) { continue }
            val facing = when (ch.get(CameraCharacteristics.LENS_FACING)) { CameraCharacteristics.LENS_FACING_FRONT -> "front"; CameraCharacteristics.LENS_FACING_BACK -> "back"; else -> "other" }
            val level = when (ch.get(CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL)) { 0 -> "limited"; 1 -> "full"; 2 -> "legacy"; 3 -> "level3"; 4 -> "external"; else -> "?" }
            sb.append("\nCamera ").append(id).append(" (").append(facing).append(", ").append(level).append(")\n")
            val fr = ch.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES) ?: emptyArray()
            sb.append("  fps ranges: ").append(fr.joinToString(" ") { "[${it.lower}-${it.upper}]" }).append('\n')
            val map = ch.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
            if (map != null) {
                val hs = try { map.highSpeedVideoFpsRanges.joinToString(" ") { "[${it.lower}-${it.upper}]" } } catch (_: Exception) { "" }
                sb.append("  high-speed: ").append(hs.ifEmpty { "none" }).append('\n')
                val sizes = (map.getOutputSizes(SurfaceTexture::class.java) ?: emptyArray())
                    .filter { it.width >= 1280 }.sortedByDescending { it.width * it.height }.take(8)
                for (sz in sizes) {
                    val ns = try { map.getOutputMinFrameDuration(SurfaceTexture::class.java, sz) } catch (_: Exception) { 0L }
                    val maxFps = if (ns > 0) (1_000_000_000.0 / ns).roundToInt() else 0
                    sb.append("  ").append(sz.width).append('x').append(sz.height).append(" up to ").append(maxFps).append(" fps\n")
                }
            }
        }
        return sb.toString().trimEnd()
    }
}
