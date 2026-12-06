package com.gamepad.camos

import org.junit.Assert.assertEquals
import org.junit.Test

/** The Heat Manager's "minutes until Android slows the phone" estimate (Thermo.minutesUntil). */
class ThermoTest {
    private fun samples(vararg v: Float, everyMs: Long = 5_000) = v.mapIndexed { i, x -> i * everyMs to x }

    @Test fun risingHeadroomGivesMinutesLeft() {
        // +0.05 every 5 s = +0.6 per minute; last value 0.75 → (1.0 − 0.75) / 0.6 ≈ 0.42 min
        val m = Thermo.minutesUntil(samples(0.50f, 0.55f, 0.60f, 0.65f, 0.70f, 0.75f), 1.0f)
        assertEquals(0.4167f, m, 0.01f)
    }

    @Test fun slowRiseGivesLongerTime() {
        // +0.01 per minute (0.000833 every 5 s) from 0.5 → about 49 minutes left
        val m = Thermo.minutesUntil((0 until 12).map { it * 5_000L to 0.5f + it * 0.01f / 12f }, 1.0f)
        assertEquals(49.4f, m, 1.0f)
    }

    @Test fun flatOrCoolingIsUnknown() {
        assertEquals(-1f, Thermo.minutesUntil(samples(0.6f, 0.6f, 0.6f, 0.6f, 0.6f, 0.6f, 0.6f), 1.0f), 0f)
        assertEquals(-1f, Thermo.minutesUntil(samples(0.8f, 0.78f, 0.76f, 0.74f, 0.72f, 0.70f), 1.0f), 0f)
    }

    @Test fun tooFewOrTooShortIsUnknown() {
        assertEquals(-1f, Thermo.minutesUntil(samples(0.5f, 0.6f, 0.7f), 1.0f), 0f)
        assertEquals(-1f, Thermo.minutesUntil(samples(0.5f, 0.6f, 0.7f, 0.8f, 0.85f, 0.9f, everyMs = 2_000), 1.0f), 0f)
    }

    @Test fun alreadyAtTheLimitIsZero() {
        assertEquals(0f, Thermo.minutesUntil(samples(0.9f, 0.95f, 1.0f, 1.02f, 1.04f, 1.05f), 1.0f), 0f)
    }

    @Test fun batteryTemperatureTowards45() {
        // +0.5 °C per minute from 40 °C, last 41 °C → 8 minutes to 45 °C
        val m = Thermo.minutesUntil((0..12).map { it * 10_000L to 40f + it * 0.5f / 6f }, 45f)
        assertEquals(8.0f, m, 0.3f)
    }

    @Test fun capsAt99() {
        val m = Thermo.minutesUntil((0 until 12).map { it * 5_000L to 0.1f + it * 0.0005f }, 1.0f)
        assertEquals(99f, m, 0f)
    }
}
