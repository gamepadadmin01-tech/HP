package com.gamepad.client

import org.junit.Assert.assertEquals
import org.junit.Test

/** Tilt axes on phones (landscape = 90 / 270) and on tablets that are landscape by nature (0 / 180). */
class ScreenAxesTest {
    /** "Up" as the device feels it when the SCREEN stands upright in front of the player, for each rotation. */
    private val upright = mapOf(0 to floatArrayOf(0f, 1f), 1 to floatArrayOf(1f, 0f), 2 to floatArrayOf(0f, -1f), 3 to floatArrayOf(-1f, 0f))

    /** What SensorManager.remapCoordinateSystem does: the device's X lands on screen axis [x], its Y on [y] (128 = other way). */
    private fun onScreen(x: Int, y: Int, v: FloatArray): FloatArray {
        val out = FloatArray(2)
        out[(x and 127) - 1] = if (x > 127) -v[0] else v[0]
        out[(y and 127) - 1] = if (y > 127) -v[1] else v[1]
        return out
    }

    @Test fun uprightMeansStraightInEveryRotation() {
        for ((rotation, up) in upright) {
            val s = onScreen(ScreenAxes.x(rotation), ScreenAxes.y(rotation), up)
            assertEquals("sideways at $rotation", 0f, s[0], 0f)
            assertEquals("up at $rotation", 1f, s[1], 0f)
        }
    }

    @Test fun aTallWindowUsesTheNextSide() {
        assertEquals(listOf(1, 2, 3, 0), (0..3).map { ScreenAxes.padRotation(it, true) })
        assertEquals(listOf(0, 1, 2, 3), (0..3).map { ScreenAxes.padRotation(it, false) })
    }

    @Test fun phonesKeepTheirAxes() {
        assertEquals(listOf(2, 129, 130, 1), listOf(ScreenAxes.x(1), ScreenAxes.y(1), ScreenAxes.x(3), ScreenAxes.y(3)))
    }
}
