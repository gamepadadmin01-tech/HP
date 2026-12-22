package com.gamepad.camos

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.SurfaceTexture
import android.os.Build
import android.os.Bundle
import android.view.Surface
import android.view.TextureView
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.appcompat.app.AppCompatActivity
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import org.json.JSONObject
import java.util.concurrent.Executors

// When the WebView's process died (SystemClock ms), newest last. At FILE level on purpose: recreate() builds a new
// MainActivity, so a counter inside it would reset every time and never stop a crash loop (onRenderProcessGone).
private val renderGoneTimes = mutableListOf<Long>()

/**
 * CamOS shell — the same pattern as GamepadOS: a native window that holds a WebView showing the React UI
 * (built from apps/controller-ui with `npm run build:camos`), plus a small bridge (`window.CamOSBridge`) the UI
 * calls for the things only Android can do: the camera, the QR scanner, the network.
 *
 * Layers, bottom to top:
 *   1. cameraView   — TextureView showing exactly what the PC gets (drawn by GlPipeline; visible only while live)
 *   2. qrView       — CameraX preview for the QR scanner (visible only while scanning)
 *   3. webView      — the UI. GamepadOS's brown, and see-through ONLY while a camera layer is showing
 *                     (the GamepadOS launch-glitch lesson: never a surface under a transparent page otherwise).
 *   4. dimCover     — black cover for "dim screen" (the PC keeps getting the picture)
 *
 * TextureView, not SurfaceView, for both camera layers: a SurfaceView punches a hole through the window, which is
 * exactly what caused GamepadOS's "app opens twice" flash.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var root: FrameLayout
    private lateinit var cameraView: TextureView
    /** A preview texture kept alive for the camera while CamOS was in the background in direct mode. */
    private var orphanPreview: SurfaceTexture? = null
    private lateinit var qrView: PreviewView
    private lateinit var webView: WebView
    private lateinit var dimCover: FrameLayout
    /** Heat Manager: the preview is hidden to save heat (the cover shows; a tap peeks). */
    private var saverHidden = false

    private lateinit var streamer: CamStreamer
    /** Google Play purchases (Get Premium). Created on first use; answers go to window.camosOnPurchase. */
    private val billing by lazy {
        CamBilling(this,
            post = { json -> js("window.camosOnPurchase && window.camosOnPurchase(${JSONObject.quote(json.toString())})") },
            postPrices = { json -> js("window.camosOnPrices && window.camosOnPrices(${JSONObject.quote(json.toString())})") })
    }
    private var billingUsed = false
    /** "Watch an ad → 45 min HD". Answers go to window.camosOnAd. */
    private val ads by lazy {
        CamAds(this) { json -> js("window.camosOnAd && window.camosOnAd(${JSONObject.quote(json.toString())})") }
    }
    private var wifiLock: android.net.wifi.WifiManager.WifiLock? = null

    private val qrExecutor = Executors.newSingleThreadExecutor()
    private var qrProvider: ProcessCameraProvider? = null
    private val qrReader = QRCodeReader()
    private val qrHints = mapOf<DecodeHintType, Any>(DecodeHintType.POSSIBLE_FORMATS to listOf(BarcodeFormat.QR_CODE))
    @Volatile private var lastQrTry = 0L
    @Volatile private var scanning = false

    private val page = Color.parseColor("#1A1210")
    // ── The opening, as GamepadOS (2026-12-05). The splash stays on top while the page loads and paints UNDER it
    // (nothing blocks drawing: never setKeepOnScreenCondition, the GamepadOS launch-jitter lesson), and fades only
    // when the page says it is ready (Bridge.onUiReady) AND the WebView confirms that state is on screen. ──
    private val mainHandler = android.os.Handler(android.os.Looper.getMainLooper())
    private var splashProvider: androidx.core.splashscreen.SplashScreenViewProvider? = null
    private var splashFading = false
    private var uiReady = false
    /** The WebView's process died (onRenderProcessGone): the WebView must not be touched any more. */
    private var webGone = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        // Before super.onCreate, so the logo paints from the very first frame.
        val splashScreen = installSplashScreen()
        splashScreen.setOnExitAnimationListener { provider ->
            splashProvider = provider
            if (uiReady) fadeOutSplash()
        }
        // Failsafe: if the page never says it is ready (a load failure), lift the logo anyway.
        mainHandler.postDelayed({ uiReady = true; fadeOutSplash() }, 4000)
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        hideSystemBars()
        // Razorpay's answer (website build only; the Play build never posts) goes to window.camosOnRazorpay.
        PayRelay.attach { json -> js("window.camosOnRazorpay && window.camosOnRazorpay(${JSONObject.quote(json)})") }

        root = FrameLayout(this).apply { setBackgroundColor(page) }
        cameraView = TextureView(this).apply {
            visibility = View.INVISIBLE
            // The picture engine draws the preview here itself, so the preview is always exactly what the PC gets.
            surfaceTextureListener = object : TextureView.SurfaceTextureListener {
                override fun onSurfaceTextureAvailable(s: SurfaceTexture, w: Int, h: Int) { streamer.setPreview(s, w, h) }
                override fun onSurfaceTextureSizeChanged(s: SurfaceTexture, w: Int, h: Int) { streamer.previewResized(w, h) }
                override fun onSurfaceTextureDestroyed(s: SurfaceTexture): Boolean {
                    streamer.setPreview(null, 0, 0)
                    // Direct 60 fps: the camera itself draws into this preview; releasing it while streaming in the
                    // background would break the camera session. Keep it until the stream ends.
                    if (streamer.direct && streamer.isRunning()) { orphanPreview = s; return false }
                    return true
                }
                override fun onSurfaceTextureUpdated(s: SurfaceTexture) {}
            }
        }
        qrView = PreviewView(this).apply {
            implementationMode = PreviewView.ImplementationMode.COMPATIBLE   // TextureView inside, no window hole
            visibility = View.INVISIBLE
        }
        dimCover = FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            visibility = View.GONE
            // A tap wakes the screen. When the Heat Manager hid the preview, the page decides how long it stays shown.
            setOnClickListener {
                if (saverHidden) js("window.camosOnPeek && window.camosOnPeek()") else setDim(false)
            }
            addView(android.widget.TextView(this@MainActivity).apply {
                text = "CamOS is streaming · tap to show the camera"
                setTextColor(Color.parseColor("#6B5C56"))
                textSize = 13f
                gravity = android.view.Gravity.CENTER
            }, FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, android.view.Gravity.CENTER))
        }

        streamer = CamStreamer(this, ::displayRotationDegrees) { state, message, fps, kbps -> runOnUiThread { onStreamState(state, message, fps, kbps) } }
        // The streaming notification's Stop button.
        CamService.onStopPressed = { runOnUiThread { streamer.stop() } }
        // Requests from the PC window go to the page, which checks them against this phone's plan before applying.
        streamer.onRemote = { json -> js("window.camosOnRemote && window.camosOnRemote(${JSONObject.quote(json)})") }
        // Phone-only security camera (2026-12-03): its state once a second.
        streamer.onGuard = { json -> js("window.camosOnGuard && window.camosOnGuard(${JSONObject.quote(json)})") }

        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)
        val assets = WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        webView = WebView(this).apply {
            setBackgroundColor(page)
            setLayerType(View.LAYER_TYPE_HARDWARE, null)   // as GamepadOS: GPU-drawn page, smooth motion
            overScrollMode = View.OVER_SCROLL_NEVER
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                    assets.shouldInterceptRequest(request.url)

                // The WebView's own process was killed (Android does this when RAM is short, mostly on 2-3 GB phones).
                // Without this, Android closes CamOS ("CamOS has stopped"). Same as GamepadOS (low-end review
                // 2026-12-01): keep the app, drop the dead WebView, and rebuild the screen. recreate() runs onDestroy,
                // which stops the stream, the camera and the streaming notification cleanly, so the new screen starts
                // from the home page with nothing half-open. 3 deaths within a minute: stop retrying and close.
                // Android 8+ only (before that the page runs inside the app itself and Android never calls this).
                @androidx.annotation.RequiresApi(26)
                override fun onRenderProcessGone(view: WebView?, detail: android.webkit.RenderProcessGoneDetail?): Boolean {
                    val now = android.os.SystemClock.elapsedRealtime()
                    renderGoneTimes.removeAll { now - it > 60_000L }
                    renderGoneTimes.add(now)
                    android.util.Log.w("CamOS", "WebView process gone (crashed=${detail?.didCrash()}) #${renderGoneTimes.size}")
                    webGone = true
                    try { (view?.parent as? android.view.ViewGroup)?.removeView(view); view?.destroy() } catch (_: Exception) {}
                    runOnUiThread { if (renderGoneTimes.size <= 3) recreate() else finish() }
                    return true
                }
            }
            addJavascriptInterface(Bridge(), "CamOSBridge")
            StoreKit.attach(this@MainActivity, this)
            loadUrl("https://appassets.androidplatform.net/assets/dist/index.html")
        }

        val full = FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
        root.addView(cameraView, full)
        root.addView(qrView, FrameLayout.LayoutParams(full))
        root.addView(webView, FrameLayout.LayoutParams(full))
        root.addView(dimCover, FrameLayout.LayoutParams(full))
        setContentView(root)

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.CAMERA), 1)
        }
        preferHighestRefreshRate()
        startUsbWatch()

        // Back: the page decides first (close the scanner, leave Connect, stop streaming, go back to the Camera tab),
        // exactly like GamepadOS; only when it has nothing to close does Back leave the app.
        onBackPressedDispatcher.addCallback(this, object : androidx.activity.OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (dimCover.visibility == View.VISIBLE) {
                    if (saverHidden) js("window.camosOnPeek && window.camosOnPeek()") else setDim(false)
                    return
                }
                if (webGone) { isEnabled = false; onBackPressedDispatcher.onBackPressed(); isEnabled = true; return }
                webView.evaluateJavascript("(window.camosBack && window.camosBack()) ? 'y' : 'n'") { r ->
                    if (r?.contains("y") != true) { isEnabled = false; onBackPressedDispatcher.onBackPressed(); isEnabled = true }
                }
            }
        })
    }

    /** Same as GamepadOS: ask for the screen's fastest refresh rate (120 Hz phones), so every animation is smooth. */
    private fun preferHighestRefreshRate() {
        try {
            val d = if (Build.VERSION.SDK_INT >= 30) display else @Suppress("DEPRECATION") windowManager.defaultDisplay
            val cur = d?.mode ?: return
            val best = d.supportedModes.filter { it.physicalWidth == cur.physicalWidth && it.physicalHeight == cur.physicalHeight }
                .maxByOrNull { it.refreshRate } ?: return
            val lp = window.attributes
            lp.preferredDisplayModeId = best.modeId
            window.attributes = lp
        } catch (_: Exception) {}
    }

    /**
     * Heat Manager phone savings, decided by the page (src/camos/heat.ts) and never touching the PC's picture:
     *   1 = the phone's preview at half its frame rate, 2 = the screen dimmed, 4 = the preview hidden behind a dark
     *   cover ("tap to show the camera"). A bit mask: the page switches steps on and off in the order the user allows.
     */
    private var saverMask = 0
    /** The user's own "dim screen" (the moon button / auto-dim): kept apart, so the two never undo each other. */
    private var manualDim = false

    private fun applySaver(mask: Int) {
        saverMask = mask
        streamer.phoneSaver(half = mask and 1 != 0, off = mask and 4 != 0)
        refreshScreen()
    }

    /** One place decides the cover and the brightness, from the Heat Manager's steps and the user's own dim. */
    private fun refreshScreen() {
        val hide = saverMask and 4 != 0
        saverHidden = hide && !manualDim
        dimCover.visibility = if (hide || manualDim) View.VISIBLE else View.GONE
        // Direct 60 fps mode draws the camera straight into the view: hiding the view stops that drawing too.
        if (streamer.isRunning()) cameraView.visibility = if (hide) View.INVISIBLE else View.VISIBLE
        val lp = window.attributes
        lp.screenBrightness = when {
            hide || manualDim -> 0.01f
            saverMask and 2 != 0 -> 0.2f
            else -> WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
        }
        window.attributes = lp
    }

    /** Android's "sustained performance" mode while streaming, on phones that have it: steady speeds the phone can
     *  hold for a long time instead of bursts that heat it up and then throttle. */
    private var sustainedOn = false
    private fun setSustained(on: Boolean) {
        try {
            val pm = getSystemService(POWER_SERVICE) as android.os.PowerManager
            if (!pm.isSustainedPerformanceModeSupported) return
            if (on == sustainedOn) return
            window.setSustainedPerformanceMode(on)
            sustainedOn = on
        } catch (_: Exception) {}
    }

    /**
     * While streaming the screen runs at 60 Hz instead of the phone's fastest (120 Hz on many phones): the preview only
     * changes 30 or 60 times a second, so the other redraws were heat for nothing (owner, 2026-11-29: "phone is highly
     * overheating"). The PC's picture is not touched. Back to the fastest when the stream stops.
     */
    private fun preferStreamingRefreshRate() {
        try {
            val d = if (Build.VERSION.SDK_INT >= 30) display else @Suppress("DEPRECATION") windowManager.defaultDisplay
            val cur = d?.mode ?: return
            val same = d.supportedModes.filter { it.physicalWidth == cur.physicalWidth && it.physicalHeight == cur.physicalHeight }
            val calm = same.filter { it.refreshRate >= 59f }.minByOrNull { it.refreshRate } ?: return
            val lp = window.attributes
            lp.preferredDisplayModeId = calm.modeId
            window.attributes = lp
        } catch (_: Exception) {}
    }

    // ───────────────────────── USB: connect by itself ─────────────────────────

    @Volatile private var usbWatch = true

    /**
     * Owner, 2026-11-22: "the phone should auto-connect after USB tethering or debugging is turned on". Every 2 s,
     * cheaply: is there a USB-tether network (rndis/usb/ncm with an address)? Or is USB debugging on while the phone
     * charges over USB, and does Gamepad Server's adb tunnel answer on 127.0.0.1:7780? On each change the page is
     * told (window.camosOnUsb), and it finds and connects to the PC. The tunnel is knocked only until it answers,
     * never while streaming, so this costs nothing in normal use.
     */
    private fun startUsbWatch() {
        Thread({
            var lastTether = false
            var lastAdb = false
            while (usbWatch) {
                val tether = try {
                    java.util.Collections.list(java.net.NetworkInterface.getNetworkInterfaces() ?: null).any { ni ->
                        ni.isUp && (ni.name.startsWith("rndis") || ni.name.startsWith("usb") || ni.name.startsWith("ncm")) &&
                            ni.interfaceAddresses.any { it.address is java.net.Inet4Address }
                    }
                } catch (_: Exception) { false }
                val usbPower = try {
                    registerReceiver(null, android.content.IntentFilter(android.content.Intent.ACTION_BATTERY_CHANGED))
                        ?.getIntExtra(android.os.BatteryManager.EXTRA_PLUGGED, 0) == android.os.BatteryManager.BATTERY_PLUGGED_USB
                } catch (_: Exception) { false }
                val adbOn = try { android.provider.Settings.Global.getInt(contentResolver, android.provider.Settings.Global.ADB_ENABLED, 0) == 1 } catch (_: Exception) { false }
                val adb = when {
                    !(adbOn && usbPower) -> false
                    lastAdb || streamer.isRunning() -> lastAdb
                    else -> try {
                        java.net.Socket().use { sk ->
                            sk.connect(java.net.InetSocketAddress("127.0.0.1", CamStreamer.PORT), 300)
                            sk.soTimeout = 800
                            val b = ByteArray(4)
                            java.io.DataInputStream(sk.getInputStream()).readFully(b)
                            // "CAMA" = the PC answered at once because another phone streams (busy): still our PC.
                            String(b, Charsets.US_ASCII).let { it == "CAMS" || it == "CAMA" }
                        }
                    } catch (_: Exception) { false }
                }
                if (tether != lastTether || adb != lastAdb) {
                    lastTether = tether; lastAdb = adb
                    val json = JSONObject().put("on", tether || adb).put("via", if (adb) "adb" else if (tether) "tether" else "none")
                    js("window.camosOnUsb && window.camosOnUsb(${JSONObject.quote(json.toString())})")
                }
                try { Thread.sleep(2000) } catch (_: InterruptedException) { break }
            }
        }, "camos-usb-watch").apply { isDaemon = true }.start()
    }

    /** How the screen is turned right now: 0, 90, 180 or 270 (Android's own Surface.ROTATION_* in degrees). */
    private fun displayRotationDegrees(): Int {
        val r = try { if (Build.VERSION.SDK_INT >= 30) display?.rotation ?: 0 else @Suppress("DEPRECATION") windowManager.defaultDisplay.rotation } catch (_: Exception) { 0 }
        return when (r) { Surface.ROTATION_90 -> 90; Surface.ROTATION_180 -> 180; Surface.ROTATION_270 -> 270; else -> 0 }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        val ok = grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED
        js("window.camosOnPermission && window.camosOnPermission(${ok})")
    }

    override fun onResume() {
        super.onResume()
        streamer.resumeCamera()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    override fun onDestroy() {
        usbWatch = false
        streamer.stop()
        CamService.stop(this)
        if (billingUsed) billing.close()
        PayRelay.detach()
        stopQr()
        releaseWifiLock()
        super.onDestroy()
    }

    private fun hideSystemBars() {
        val c = WindowInsetsControllerCompat(window, window.decorView)
        c.hide(WindowInsetsCompat.Type.systemBars())
        c.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }

    private fun js(script: String) {
        runOnUiThread { if (!webGone) webView.evaluateJavascript(script, null) }
    }

    private fun hasCamera() =
        ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

    // ───────────────────────── streaming ─────────────────────────

    /** Direct 60 fps: the camera draws straight into cameraView, so fit and turn it here (the picture engine does
     *  this itself otherwise). The camera hands it over turned for the phone held upright: a tall picture. */
    private var directFitted = false
    private fun fitDirectPreview() {
        val size = streamer.directPreviewSize ?: return
        val vw = cameraView.width.toFloat(); val vh = cameraView.height.toFloat()
        if (vw <= 0f || vh <= 0f) return
        val rot = displayRotationDegrees()
        val m = android.graphics.Matrix()
        val cx = vw / 2f; val cy = vh / 2f
        val bw = size.height.toFloat(); val bh = size.width.toFloat()   // tall
        if (rot == 90 || rot == 270) {
            val view = android.graphics.RectF(0f, 0f, vw, vh)
            val buf = android.graphics.RectF(0f, 0f, bw, bh)
            buf.offset(cx - buf.centerX(), cy - buf.centerY())
            m.setRectToRect(view, buf, android.graphics.Matrix.ScaleToFit.FILL)
            val scale = minOf(vh / bw, vw / bh)   // whole picture visible, like the picture engine's preview
            m.postScale(scale, scale, cx, cy)
            m.postRotate((rot - 180).toFloat(), cx, cy)
        } else {
            val bufAspect = bw / bh; val viewAspect = vw / vh
            if (viewAspect > bufAspect) m.setScale(bufAspect / viewAspect, 1f, cx, cy) else m.setScale(1f, viewAspect / bufAspect, cx, cy)
            if (rot == 180) m.postRotate(180f, cx, cy)
        }
        cameraView.setTransform(m)
        directFitted = true
    }

    private fun onStreamState(state: String, message: String, fps: Int, kbps: Int) {
        if (state == "live" && !directFitted) fitDirectPreview()
        if (state == "error" || state == "stopped") {
            // Back to the picture engine: undo the direct-mode fit AND the camera's buffer size (1920×1080), or the
            // engine's next preview is drawn into a wrongly sized buffer (shifted, with a black bar).
            if (directFitted) { cameraView.setTransform(null); directFitted = false }
            if (cameraView.width > 0) cameraView.surfaceTexture?.setDefaultBufferSize(cameraView.width, cameraView.height)
            cameraView.visibility = View.INVISIBLE
            // Free rotation again once the camera is off (owner: the app turns normally before Start).
            requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_FULL_USER
            if (!webGone) webView.setBackgroundColor(page)
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            applySaver(0)
            setDim(false)
            releaseWifiLock()
            preferHighestRefreshRate()
            setSustained(false)
            CamService.stop(this)
            orphanPreview?.let { o -> if (o !== cameraView.surfaceTexture) o.release() }
            orphanPreview = null
        }
        val json = JSONObject().put("state", state).put("message", message).put("fps", fps).put("kbps", kbps)
            .put("front", streamer.facingFront).put("portrait", streamer.portrait).put("direct", streamer.direct).put("height", streamer.sentShortSide).put("planFps", streamer.plannedFps)
        // The temperature indicator (Thermo.kt): once a second while live.
        if (state == "live") Thermo.read(this, streamer.heatHeadroom).let { t ->
            if (!t.tempC.isNaN()) json.put("tempC", Math.round(t.tempC * 10) / 10.0)
            json.put("heat", t.level).put("charging", t.charging)
            val m = streamer.minutesLeft
            if (m >= 0f) json.put("minutesLeft", Math.round(m * 10) / 10.0)
        }
        js("window.camosOnState && window.camosOnState(${JSONObject.quote(json.toString())})")
    }

    /** `guardJson` set = the phone-only security camera (no PC needed; `ip`/`key` may be empty). */
    private fun startStream(ip: String, key: String, json: String, guardJson: String? = null) {
        if (!hasCamera()) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.CAMERA), 1)
            onStreamState("error", "CamOS needs the camera permission to work as a webcam.", 0, 0)
            return
        }
        stopQr()
        val s = CamSettings.from(json)
        // Picture shape, and the screen holds still while streaming so the preview matches what the PC gets.
        val heldUpright = resources.configuration.orientation == Configuration.ORIENTATION_PORTRAIT
        val portrait = when (s.shape) { "portrait" -> true; "landscape" -> false; else -> heldUpright }
        requestedOrientation = when (s.shape) {
            "portrait" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
            "landscape" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            else -> ActivityInfo.SCREEN_ORIENTATION_LOCKED
        }
        cameraView.visibility = View.VISIBLE
        webView.setBackgroundColor(Color.TRANSPARENT)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        acquireWifiLock()
        preferStreamingRefreshRate()
        setSustained(true)
        if (guardJson != null) streamer.startGuard(s, portrait, ip.ifEmpty { null }, key.ifEmpty { null }, guardJson)
        else streamer.start(ip, key, s, portrait)
        CamService.guardMode = guardJson != null
        // Keep the camera when the screen goes off or another app comes in front (CamService.kt). Its notification
        // needs Android 13's notification permission; asked once, the stream works either way.
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            && !getPreferences(MODE_PRIVATE).getBoolean("askedNotify", false)) {
            getPreferences(MODE_PRIVATE).edit().putBoolean("askedNotify", true).apply()
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 2)
        }
        CamService.start(this)
    }

    private fun setDim(on: Boolean) {
        manualDim = on
        refreshScreen()
    }

    private fun acquireWifiLock() {
        try {
            val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as android.net.wifi.WifiManager
            val mode = if (Build.VERSION.SDK_INT >= 29) android.net.wifi.WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                else @Suppress("DEPRECATION") android.net.wifi.WifiManager.WIFI_MODE_FULL_HIGH_PERF
            wifiLock = wm.createWifiLock(mode, "CamOSStream").apply { setReferenceCounted(false); acquire() }
        } catch (_: Exception) {}
    }

    private fun releaseWifiLock() {
        try { wifiLock?.release() } catch (_: Exception) {}
        wifiLock = null
    }

    // ───────────────────────── QR scanner ─────────────────────────

    private fun startQr() {
        if (!hasCamera()) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.CAMERA), 1)
            return
        }
        scanning = true
        qrView.visibility = View.VISIBLE
        webView.setBackgroundColor(Color.TRANSPARENT)
        val f = ProcessCameraProvider.getInstance(this)
        f.addListener({
            try {
                val p = f.get()
                qrProvider = p
                val preview = Preview.Builder().build().also { it.setSurfaceProvider(qrView.surfaceProvider) }
                val analysis = ImageAnalysis.Builder().setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
                    .also { it.setAnalyzer(qrExecutor) { img -> decodeQr(img) } }
                p.unbindAll()
                p.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, preview, analysis)
            } catch (e: Exception) {
                js("window.camosOnState && window.camosOnState(${JSONObject.quote(JSONObject().put("state", "error").put("message", "Camera failed: ${e.message}").toString())})")
            }
        }, ContextCompat.getMainExecutor(this))
    }

    private fun stopQr() {
        scanning = false
        try { qrProvider?.unbindAll() } catch (_: Exception) {}
        qrView.visibility = View.INVISIBLE
        if (!streamer.isRunning() && !webGone) webView.setBackgroundColor(page)
    }

    @androidx.annotation.OptIn(androidx.camera.core.ExperimentalGetImage::class)
    private fun decodeQr(img: ImageProxy) {
        try {
            val now = System.currentTimeMillis()
            val image = img.image
            if (!scanning || image == null || now - lastQrTry < 250) return
            lastQrTry = now
            val w = image.width; val h = image.height
            val plane = image.planes[0]
            val buf = plane.buffer; val rs = plane.rowStride; val ps = plane.pixelStride
            val data = ByteArray(w * h)
            for (y in 0 until h) for (x in 0 until w) {
                val i = y * rs + x * ps
                if (i < buf.limit()) data[y * w + x] = buf.get(i)
            }
            val src = PlanarYUVLuminanceSource(data, w, h, 0, 0, w, h, false)
            val text = try { qrReader.decode(BinaryBitmap(HybridBinarizer(src)), qrHints).text } catch (_: Exception) { null } finally { qrReader.reset() }
            if (text != null) {
                scanning = false
                runOnUiThread {
                    stopQr()
                    js("window.camosOnQR && window.camosOnQR(${JSONObject.quote(text)})")
                }
            }
        } finally {
            img.close()
        }
    }

    // ───────────────────────── the bridge the UI calls ─────────────────────────

    /** Fade the logo out, once the page's ready state is really on screen under it (as GamepadOS). */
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
                        hideSystemBars()
                    }
                    .start()
            }
        }
        if (!webGone && ::webView.isInitialized && Build.VERSION.SDK_INT >= 23) {
            // Called when the page as it is NOW will be drawn in the next frame; wait that frame too, then fade.
            webView.postVisualStateCallback(1L, object : WebView.VisualStateCallback() {
                override fun onComplete(requestId: Long) {
                    android.view.Choreographer.getInstance().postFrameCallback {
                        android.view.Choreographer.getInstance().postFrameCallback { start() }
                    }
                }
            })
            mainHandler.postDelayed({ start() }, 700)       // never wait longer than this
        } else start()
    }

    inner class Bridge {
        /** The page has painted its final first screen (fonts loaded): the opening logo may fade. */
        @JavascriptInterface fun onUiReady() = runOnUiThread { uiReady = true; fadeOutSplash() }
        @JavascriptInterface fun startScan() = runOnUiThread { startQr() }
        @JavascriptInterface fun stopScan() = runOnUiThread { stopQr() }
        /** Start streaming with every setting as JSON (see CamSettings). */
        @JavascriptInterface fun start(ip: String, key: String, settings: String) = runOnUiThread { startStream(ip, key, settings) }
        /** The phone-only security camera: settings as for start(), `guard` = {store, full, motion, sensitivity, manual}. */
        @JavascriptInterface fun startGuard(ip: String, key: String, settings: String, guard: String) = runOnUiThread { startStream(ip, key, settings, guard) }
        @JavascriptInterface fun updateGuard(guard: String) = streamer.applyGuard(guard)
        /** Open the phone's videos (where the security camera's clips are). */
        @JavascriptInterface fun openClips() = runOnUiThread {
            val tries = listOf(
                android.content.Intent(android.content.Intent.ACTION_VIEW, android.provider.MediaStore.Video.Media.EXTERNAL_CONTENT_URI),
                android.content.Intent.makeMainSelectorActivity(android.content.Intent.ACTION_MAIN, android.content.Intent.CATEGORY_APP_GALLERY))
            for (i in tries) { try { startActivity(i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)); break } catch (_: Exception) {} }
        }
        /** Change settings while live: camera, lens, flashlight, filters apply at once. */
        @JavascriptInterface fun update(settings: String) = streamer.update(CamSettings.from(settings))
        @JavascriptInterface fun stop() = runOnUiThread { streamer.stop() }
        /** "Is my PC ready?" — answers through window.camosOnCheck({ip, status, message}). */
        @JavascriptInterface fun check(ip: String, key: String) = streamer.check(ip, key) { status, message ->
            val json = JSONObject().put("ip", ip).put("status", status).put("message", message)
            js("window.camosOnCheck && window.camosOnCheck(${JSONObject.quote(json.toString())})")
        }
        /** "Where is my PC?" — answers through window.camosOnFind({ip, name, via}); ip is null if nothing answered. */
        @JavascriptInterface fun find(key: String, usbOnly: Boolean) = streamer.find(key.ifEmpty { null }, usbOnly) { ip, name, via ->
            val json = JSONObject().put("ip", ip ?: JSONObject.NULL).put("name", name).put("via", via)
            js("window.camosOnFind && window.camosOnFind(${JSONObject.quote(json.toString())})")
        }
        /** Android's tethering settings (where "USB tethering" is switched on). */
        @JavascriptInterface fun openTetherSettings() = runOnUiThread {
            val tries = listOf(
                android.content.Intent().setClassName("com.android.settings", "com.android.settings.TetherSettings"),
                android.content.Intent(android.provider.Settings.ACTION_WIRELESS_SETTINGS),
                android.content.Intent(android.provider.Settings.ACTION_SETTINGS))
            for (i in tries) { try { startActivity(i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)); break } catch (_: Exception) {} }
        }
        /** A notification's link button (2026-12-01): https only, opened in the phone's browser. */
        @JavascriptInterface fun openUrl(url: String) = runOnUiThread {
            if (!url.startsWith("https://")) return@runOnUiThread
            val i = android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url))
                .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
            // Google Play links open Google Play itself (2026-12-09): on vivo phones they opened vivo's own App
            // Store, which says "this app is unpublished". No Play on the phone → the browser as before.
            if (url.startsWith("https://play.google.com/store/apps/")) {
                try { startActivity(android.content.Intent(i).setPackage("com.android.vending")); return@runOnUiThread }
                catch (_: android.content.ActivityNotFoundException) { /* no Google Play */ }
            }
            try { startActivity(i) } catch (_: Exception) { /* no browser */ }
        }
        /** Every lens and what it can do, for the Settings screen. */
        @JavascriptInterface fun cameras(): String = try { CameraCatalog.describe(this@MainActivity) } catch (_: Exception) { "[]" }
        /** Plain-text report of what the cameras offer to apps (Settings → About → Camera report). */
        @JavascriptInterface fun cameraReport(): String = try { CameraCatalog.report(this@MainActivity) } catch (e: Exception) { "Report failed: ${e.message}" }
        @JavascriptInterface fun dim(on: Boolean) = runOnUiThread { setDim(on) }
        /** The page's answer to the PC window: what is set and what this phone's plan allows. */
        @JavascriptInterface fun sendState(json: String) = streamer.sendState(json)
        @JavascriptInterface fun deviceName(): String = CamStreamer.deviceName()
        @JavascriptInterface fun version(): String = BuildConfig.VERSION_NAME
        /** What build this is, for the shared app kit (controller-ui/src/kit): the portal can switch off one version. */
        @JavascriptInterface fun kitInfo(): String = JSONObject().put("channel", StoreKit.CHANNEL)
            .put("versionCode", BuildConfig.VERSION_CODE).put("version", BuildConfig.VERSION_NAME).toString()
        /** Test builds can pretend to be Premium or pretend an ad was watched, so every screen can be tried. */
        @JavascriptInterface fun isTestBuild(): Boolean = BuildConfig.DEBUG
        /** Get Premium: Google Play's purchase sheet for camos_lifetime, stamped with this account. */
        @JavascriptInterface fun startPlayPurchase(userId: String) { billingUsed = true; billing.buy(userId) }
        /** Two plans (2026-11-29): camos_lifetime (CamOS only) or camos_pack (every app). */
        @JavascriptInterface fun buyPlay(userId: String, productId: String) { billingUsed = true; billing.buy(userId, productId) }
        /** Google Play's prices for both plans → window.camosOnPrices({productId: "₹19.00"}). */
        @JavascriptInterface fun queryPlayPrices() { billingUsed = true; billing.queryPrices() }
        /** Anything this phone already bought, handed back to the page (restored: true). */
        @JavascriptInterface fun restorePurchases() { billingUsed = true; billing.restore() }

        /** True only in the website build, which pays through Razorpay (src/direct). The Play build says false. */
        @JavascriptInterface fun directBuild(): Boolean = DirectPay.AVAILABLE

        /** Sign in with Google through Android's account chooser: website build only (src/direct/DirectGoogle.kt). */
        @JavascriptInterface fun googleNative(): Boolean = DirectGoogle.AVAILABLE
        @JavascriptInterface fun googleSignInNative(webClientId: String, nonce: String) {
            DirectGoogle.signIn(this@MainActivity, webClientId, nonce) { json ->
                js("window.onNativeGoogleResult && window.onNativeGoogleResult(${JSONObject.quote(json)})")
            }
        }

        /** Opens Razorpay's sheet (website build). The page built the options from the server's order. */
        @JavascriptInterface fun startRazorpayCheckout(optionsJson: String): Boolean {
            if (!DirectPay.AVAILABLE) return false
            runOnUiThread { DirectPay.start(this@MainActivity, optionsJson) }
            return true
        }

        @JavascriptInterface fun acknowledgeIfServerCredited(purchaseToken: String) { billingUsed = true; billing.acknowledge(purchaseToken) }
        /** Background blur's model (MediaPipe) exists for 64-bit phones only (16 KB page build, 0.10.26+). */
        @JavascriptInterface fun blurAvailable(): Boolean = Build.SUPPORTED_ABIS.contains("arm64-v8a")
        /** Android's low-memory flag: background blur and auto-framing are not offered (CamStreamer.allowed). */
        @JavascriptInterface fun lowRamPhone(): Boolean = CamStreamer.lowRam(this@MainActivity)
        /** Heat Manager phone savings (bit mask, see applySaver). */
        @JavascriptInterface fun previewSaver(mask: Int) = runOnUiThread { applySaver(mask) }
        /** Play a rewarded ad (Google's consent form first, where the law needs it). */
        @JavascriptInterface fun showRewardedAd() = ads.show()
        /** Load an ad while the HD card is on screen, so the tap is instant (only after consent was given once). */
        @JavascriptInterface fun preloadRewardedAd() = ads.preload()
        @JavascriptInterface fun adPrivacyOptionsRequired(): Boolean = ads.privacyOptionsRequired()
        @JavascriptInterface fun showAdPrivacyOptions() = ads.showPrivacyOptions()
    }
}
