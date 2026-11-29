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
}
