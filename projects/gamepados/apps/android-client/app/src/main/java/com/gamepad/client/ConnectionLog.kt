package com.gamepad.client

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Locale

/**
 * The phone's half of the connection recorder (added 2026-12-13, with OSapp Server's recorder.rs).
 *
 * Why: the PC recording of a 4-hour F1 session showed ~0.5 s freezes — a pile of 32 frames arriving
 * together — while the PC's own Wi-Fi to the router stayed normal. So the frames were held on the PHONE's
 * side of the link. This writes down what the phone's Wi-Fi was doing at those moments, so the freeze can be
 * matched to its cause (a scan, a roam, power saving, heat) by time.
 *
 * Writes `connection-log.txt` in the app's own external folder
 * (`/sdcard/Android/data/com.gamepad.client/files/`), under 1 MB (the previous file as `.old`), and to
 * logcat under the tag `ConnLog`. It only OBSERVES: it reads two numbers from the engine (milliseconds since
 * the last ACK, last round trip) every 40 ms on its own thread and never touches the input path.
 *
 *   ACK-SILENCE  the PC's ACKs stopped arriving for >= 120 ms (the freeze, as the phone sees it).
 *   WIFI-EVENT   the system announced a scan result, a link/state change, a signal change or a power change.
 *   THERMAL      the phone's heat level changed.
 *   minute       one summary line a minute.
 */
class ConnectionLog(
    private val ctx: Context,
    private val sinceAckMs: () -> Long,
    private val rttMs: () -> Float,
    private val rateHz: () -> Float,
    private val lock: WifiManager.WifiLock?,
) {
    private val thread = HandlerThread("conn-log").also { it.start() }
    private val h = Handler(thread.looper)
    private val wm = ctx.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    private val pm = ctx.applicationContext.getSystemService(Context.POWER_SERVICE) as PowerManager
    private val clock = SimpleDateFormat("HH:mm:ss.SSS", Locale.US)
    private var out: FileOutputStream? = null
    private var running = false

    // ACK-silence episode
    private var inEp = false
    private var epStartWall = 0L
    private var epPeak = 0L
    private var epLongLogged = false
    // recent system events, so a silence can name what happened just before it
    private var lastEvent = ""
    private var lastEventAt = 0L
    // minute summary
    private var minStart = SystemClock.elapsedRealtime()
    private var minSilences = 0
    private var minWorst = 0L
    private var minRttMax = 0f
    private var thermalListener: PowerManager.OnThermalStatusChangedListener? = null

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context?, i: Intent?) {
            val a = i?.action ?: return
            val text = when (a) {
                WifiManager.SCAN_RESULTS_AVAILABLE_ACTION -> "scan results available (the phone's Wi-Fi just scanned)"
                WifiManager.RSSI_CHANGED_ACTION -> "signal changed " + link()
                WifiManager.NETWORK_STATE_CHANGED_ACTION -> "network state changed " + link()
                WifiManager.SUPPLICANT_STATE_CHANGED_ACTION -> "supplicant " + (i.getParcelableExtra<android.os.Parcelable>(WifiManager.EXTRA_NEW_STATE)?.toString() ?: "?")
                PowerManager.ACTION_POWER_SAVE_MODE_CHANGED -> "battery saver " + (if (pm.isPowerSaveMode) "ON" else "off")
                PowerManager.ACTION_DEVICE_IDLE_MODE_CHANGED -> "doze " + (if (pm.isDeviceIdleMode) "ON" else "off")
                else -> a
            }
            note(text)
        }
    }

    @Suppress("DEPRECATION")
    private fun link(): String = try {
        val i = wm.connectionInfo
        val tx = if (Build.VERSION.SDK_INT >= 29) " tx ${i.txLinkSpeedMbps}" else ""
        "[rssi ${i.rssi} dBm, link ${i.linkSpeed} Mbps$tx, ${i.frequency} MHz]"
    } catch (e: Exception) { "[wifi n/a]" }

    private fun stamp(wall: Long = System.currentTimeMillis()): String = synchronized(clock) { clock.format(wall) }

    private fun write(line: String) {
        Log.i("ConnLog", line)
        try { out?.write((stamp() + "  " + line + "\n").toByteArray()); out?.flush() } catch (_: Exception) {}
    }

    private fun note(text: String) {
        lastEvent = text
        lastEventAt = SystemClock.elapsedRealtime()
        write("WIFI-EVENT  $text")
    }

    fun start() {
        if (running) return
        running = true
        h.post {
            try {
                val dir = ctx.getExternalFilesDir(null)
                if (dir != null) {
                    val f = File(dir, "connection-log.txt")
                    if (f.exists() && f.length() > 1_000_000) f.renameTo(File(dir, "connection-log.old.txt"))
                    out = FileOutputStream(f, true)
                }
            } catch (_: Exception) {}
            val supported = try {
                WifiManager::class.java.getMethod("isLowLatencyModeSupported").invoke(wm)?.toString() ?: "?"
            } catch (_: Exception) { "unknown (API ${Build.VERSION.SDK_INT})" }
            write("---- phone connection log started ---- ${Build.MANUFACTURER} ${Build.MODEL}, Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})")
            write("wifi lock held=${lock?.isHeld} | low-latency mode supported=$supported | battery saver=${pm.isPowerSaveMode} | ${link()}")
            val f = IntentFilter().apply {
                addAction(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION)
                addAction(WifiManager.RSSI_CHANGED_ACTION)
                addAction(WifiManager.NETWORK_STATE_CHANGED_ACTION)
                addAction(WifiManager.SUPPLICANT_STATE_CHANGED_ACTION)
                addAction(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED)
                addAction(PowerManager.ACTION_DEVICE_IDLE_MODE_CHANGED)
            }
            try {
                if (Build.VERSION.SDK_INT >= 33) ctx.registerReceiver(receiver, f, null, h, Context.RECEIVER_EXPORTED)
                else ctx.registerReceiver(receiver, f, null, h)
            } catch (e: Exception) { write("could not listen for Wi-Fi events: $e") }
            if (Build.VERSION.SDK_INT >= 29) {
                val l = PowerManager.OnThermalStatusChangedListener { s -> write("THERMAL  status $s (0 none, 1 light, 2 moderate, 3 severe, 4+ critical)") }
                thermalListener = l
                try { pm.addThermalStatusListener({ r -> h.post(r) }, l) } catch (_: Exception) {}
            }
            h.postDelayed(poll, 40)
        }
    }

    private val poll = object : Runnable {
        override fun run() {
            if (!running) return
            try { tick() } catch (_: Exception) {}
            h.postDelayed(this, 40)
        }
    }

    private fun tick() {
        val a = sinceAckMs()
        if (a >= 0) {
            if (!inEp && a >= 120) {
                inEp = true
                epStartWall = System.currentTimeMillis() - a
                epPeak = a
                epLongLogged = false
            } else if (inEp) {
                if (a > epPeak) epPeak = a
                if (a < 60) {
                    // The ACKs are back: the silence is over.
                    val recent = if (SystemClock.elapsedRealtime() - lastEventAt < 3000) " | just before: $lastEvent" else ""
                    write("ACK-SILENCE  ${epPeak} ms (began ${stamp(epStartWall)}) | ${link()} | rate ${"%.0f".format(rateHz())} Hz$recent")
                    minSilences++
                    if (epPeak > minWorst) minWorst = epPeak
                    inEp = false
                } else if (epPeak >= 5000 && !epLongLogged) {
                    write("NO-ACK  silent for 5 s+ (connection lost?) ${link()}")
                    epLongLogged = true
                }
            }
        }
        val r = rttMs()
        if (r > minRttMax) minRttMax = r
        val now = SystemClock.elapsedRealtime()
        if (now - minStart >= 60_000) {
            minStart = now
            write("minute  ACK silences $minSilences | worst $minWorst ms | worst round trip ${"%.0f".format(minRttMax)} ms | rate ${"%.0f".format(rateHz())} Hz | ${link()}")
            minSilences = 0; minWorst = 0; minRttMax = 0f
        }
    }

    fun stop() {
        if (!running) return
        running = false
        h.post {
            h.removeCallbacks(poll)
            try { ctx.unregisterReceiver(receiver) } catch (_: Exception) {}
            if (Build.VERSION.SDK_INT >= 29) thermalListener?.let { try { pm.removeThermalStatusListener(it) } catch (_: Exception) {} }
            write("---- phone connection log stopped ----")
            try { out?.close() } catch (_: Exception) {}
            out = null
            thread.quitSafely()
        }
    }
}
