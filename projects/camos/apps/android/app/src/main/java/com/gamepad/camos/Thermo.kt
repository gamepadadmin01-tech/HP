package com.gamepad.camos

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager

/**
 * How warm the phone is, for the temperature indicator on the live screen (owner, 2026-11-29).
 *
 * Apps can't read the chip temperatures; the battery's temperature is the one real reading Android gives every app,
 * and it follows the phone's body heat closely. Android's own "thermal status" (Android 10+) and "headroom" (how close
 * it is to slowing the phone down, Android 11+, from CamStreamer.heatWatch) are added in, so a phone that is about to
 * throttle shows Hot even while its battery still reads mild.
 *
 * Reading the battery's last report costs nothing: Android keeps it ready (a "sticky" broadcast), no listener stays on.
 */
object Thermo {

    /** `tempC` is NaN when the phone doesn't report it. `level`: cool, warm, hot or veryhot. */
    data class Reading(val tempC: Float, val charging: Boolean, val level: String)

    fun read(context: Context, headroom: Float): Reading {
        val battery = try { context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED)) } catch (_: Exception) { null }
        val tenths = battery?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Int.MIN_VALUE) ?: Int.MIN_VALUE
        // A few phones report nonsense (0, or several hundred degrees): treat it as unknown.
        val tempC = if (tenths == Int.MIN_VALUE || tenths <= 0 || tenths > 900) Float.NaN else tenths / 10f
        val charging = (battery?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0
        val status = if (Build.VERSION.SDK_INT >= 29) {
            try { (context.getSystemService(Context.POWER_SERVICE) as PowerManager).currentThermalStatus } catch (_: Exception) { 0 }
        } else 0
        val t = if (tempC.isNaN()) 0f else tempC
        val level = when {
            status >= PowerManager.THERMAL_STATUS_SEVERE || headroom >= 0.95f || t >= 45f -> "veryhot"
            status >= PowerManager.THERMAL_STATUS_MODERATE || headroom >= 0.85f || t >= 42f -> "hot"
            status >= PowerManager.THERMAL_STATUS_LIGHT || headroom >= 0.70f || t >= 38f -> "warm"
            else -> "cool"
        }
        return Reading(tempC, charging, level)
    }

    /**
     * Heat Manager (owner, 2026-11-29): minutes until the phone reaches `limit`, from recent samples (time in ms,
     * value). The value is Android's headroom (limit 1.0 = Android starts slowing the phone down) or, on phones without
     * it, the battery temperature (limit 45 °C). A straight line through the samples (least squares) gives how fast it
     * is rising. Returns -1 when unknown, not rising, or too few samples (at least 6 over 25 s); 0 when already there;
     * at most 99.
     */
    fun minutesUntil(samples: List<Pair<Long, Float>>, limit: Float): Float {
        if (samples.size < 6) return -1f
        val t0 = samples.first().first
        if (samples.last().first - t0 < 25_000) return -1f
        val last = samples.last().second
        if (last >= limit) return 0f
        val n = samples.size.toDouble()
        var sx = 0.0; var sy = 0.0; var sxx = 0.0; var sxy = 0.0
        for ((t, v) in samples) {
            val x = (t - t0) / 60_000.0   // minutes
            sx += x; sy += v; sxx += x * x; sxy += x * v
        }
        val den = n * sxx - sx * sx
        if (den <= 1e-9) return -1f
        val slope = (n * sxy - sx * sy) / den   // per minute
        // Barely rising (or falling): no useful estimate. 0.004 headroom/min ≈ the limit in over 2 hours.
        val tiny = if (limit <= 1.5f) 0.004 else 0.05
        if (slope <= tiny) return -1f
        return ((limit - last) / slope).toFloat().coerceIn(0f, 99f)
    }
}
