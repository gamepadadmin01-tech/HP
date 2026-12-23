package com.gamepad.client

import kotlin.math.floor
import kotlin.math.min

/**
 * One pulse of game rumble at the player's strength (Settings, Game rumble, points 1 to 10; 7 is the default).
 * Point 7 is a factor of 1.2 and each point is 0.15. Past the motor's maximum (255) the extra strength becomes a
 * longer pulse, up to 1.4 times. A stronger pulse also lasts longer (20 to 100 ms), so a light bump and a crash feel
 * different even on a motor without strength control.
 */
internal object RumbleMath {
    /** The game's rumble (0..255) as (strength 1..255, length in ms), or null for silence. */
    fun pulse(raw: Int, level: Int): Pair<Int, Int>? {
        if (raw < 1) return null
        val want = raw * (0.3 + (level.coerceIn(1, 10) - 1) * 0.15)
        val strength = round(want).coerceIn(1, 255)
        val longer = if (want > 255) min(1.4, want / 255) else 1.0
        return strength to round((20 + strength / 255.0 * 80) * longer)
    }

    private fun round(v: Double): Int = floor(v + 0.5).toInt()
}
