package com.gamepad.client

import org.junit.Assert.*
import org.junit.Test

// The numbers the page used to work out (scaleRumble + onRumblePacket until 2.2.0), so rumble feels the same now
// that the phone works them out itself.
class RumbleMathTest {
    @Test fun samePulsesAsThePage() {
        GOLDEN.trim().lines().forEach { line ->
            val (raw, level, strength, ms) = line.trim().split(" ").map { it.toInt() }
            assertEquals("rumble $raw at point $level", strength to ms, RumbleMath.pulse(raw, level))
        }
        // Every combination, folded into one number (written out by the page's own code).
        var sum = 0L
        for (raw in 1..255) for (level in 1..10) { val (s, ms) = RumbleMath.pulse(raw, level)!!; sum = (sum * 31 + s * 1000L + ms) % 1_000_000_007L }
        assertEquals(CHECKSUM, sum)
    }

    @Test fun silenceMakesNoPulse() { assertNull(RumbleMath.pulse(0, 7)); assertNull(RumbleMath.pulse(-3, 7)) }

    @Test fun oddPointsAreHeldInRange() {
        assertEquals(RumbleMath.pulse(120, 1), RumbleMath.pulse(120, -5))
        assertEquals(RumbleMath.pulse(120, 10), RumbleMath.pulse(120, 99))
    }
}

// raw rumble, point, strength, length in ms
private const val CHECKSUM = 426769354L
private const val GOLDEN = """
        1 1 1 20
        1 7 1 20
        2 3 1 20
        10 7 12 24
        40 1 12 24
        64 4 48 35
        90 7 108 54
        128 7 154 68
        150 10 248 98
        200 7 240 95
        212 7 254 100
        213 7 255 100
        255 1 77 44
        255 6 255 105
        255 7 255 120
        255 9 255 140
        255 10 255 140
"""
