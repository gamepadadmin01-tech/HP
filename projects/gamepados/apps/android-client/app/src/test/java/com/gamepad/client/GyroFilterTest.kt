package com.gamepad.client

import org.junit.Assert.*
import org.junit.Test
import kotlin.math.*

class GyroFilterTest {
    private val dtNs = 5_000_000L   // 200 Hz
    /** ms the output trails a steady turn, after it has settled. */
    private fun lagMs(speed: Double, lock: Double, rate: Boolean): Double {
        val f = OneEuroFilter().apply { fullLockDeg = lock }
        var y = 0.0
        for (i in 0..400) y = f.filter(speed * i * 0.005, i * dtNs, if (rate) speed else Double.NaN)
        return (speed * 400 * 0.005 - y) / speed * 1000
    }
    @Test fun steadyTurnHasNoDelayWithTheGyroRate() {
        for (lock in listOf(45.0, 450.0)) for (v in listOf(5.0, 20.0, 90.0, 360.0)) assertEquals(0.0, lagMs(v, lock, true), 0.1)
    }
    @Test fun withoutTheRateItIsTheShippedFilter() {
        assertTrue(lagMs(5.0, 45.0, false) > 8)
        assertTrue(lagMs(20.0, 450.0, false) > 12)
    }
    @Test fun aWrongRateFadesOutInsteadOfDrifting() {   // gyro reads 0.5 deg/s while the phone is still
        val f = OneEuroFilter(); var y = 0.0
        for (i in 0..4000) y = f.filter(10.0, i * dtNs, 0.5)
        assertEquals(10.0, y, 0.05)
    }
    @Test fun resetLandsOnTheNewValue() {
        val f = OneEuroFilter(); for (i in 0..50) f.filter(100.0, i * dtNs, 0.0)
        f.reset(); assertEquals(3.0, f.filter(3.0, 51 * dtNs, 200.0), 0.0)
    }

    // ── The turn rate must match the angle's real change, for every hold, axis and both landscape directions. ──
    private fun cross(a: DoubleArray, b: DoubleArray) = doubleArrayOf(a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])
    @Test fun rateMatchesTheChangeOfTheAngle() {
        for (reverse in listOf(false, true)) for (r in listOf(-70, -20, 0, 35, 120)) for (p in listOf(-60, 0, 25, 60)) {
            val rr = Math.toRadians(r.toDouble()); val pr = Math.toRadians(p.toDouble())
            val u = doubleArrayOf(sin(rr) * cos(pr), cos(rr) * cos(pr), sin(pr))     // up, view axes
            for (axis in 0..2) {
                val phone = FloatArray(3).also { it[axis] = 1.5f }                    // rad/s about one PHONE axis
                val w = DoubleArray(3); TiltRate.toView(phone, reverse, w)
                val h = 1e-6; val d = cross(u, w); val n = DoubleArray(3) { u[it] + d[it] * h }
                val roll = { v: DoubleArray -> Math.toDegrees(atan2(v[0], v[1])) }
                val pitch = { v: DoubleArray -> Math.toDegrees(atan2(v[2], hypot(v[0], v[1]))) }
                val out = DoubleArray(2); TiltRate.degPerSec(u[0], u[1], u[2], w, out)
                assertEquals((roll(n) - roll(u)) / h, out[0], 0.01)
                assertEquals((pitch(n) - pitch(u)) / h, out[1], 0.01)
            }
        }
    }
    @Test fun lyingFlatGivesNoRate() {
        val out = DoubleArray(2); TiltRate.degPerSec(0.05, 0.05, 0.997, doubleArrayOf(1.0, 1.0, 1.0), out)
        assertTrue(out[0].isNaN() && out[1].isNaN())
    }
}
