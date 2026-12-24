package com.gamepad.client

import org.junit.Assert.assertEquals
import org.junit.Test

/** The same table lives in controller-ui/wheel-travel.test.mjs: keep them in step. */
class WheelTravelTest {
    private val restart = floatArrayOf()       // CALIBRATE, tilt off, controller opened
    /** ms, fresh start number, reading, wheel angle expected */
    private fun check(vararg steps: FloatArray) {
        val w = WheelTravel()
        for (s in steps) {
            if (s.isEmpty()) { w.restart(); continue }
            assertEquals("at ${s[0]} ms, reading ${s[2]}", s[3], w.next(s[2], s[1].toInt(), s[0].toLong() + 5000), 0.01f)
        }
    }
    private fun r(ms: Int, frame: Int, delta: Int, want: Int) = floatArrayOf(ms.toFloat(), frame.toFloat(), delta.toFloat(), want.toFloat())

    @Test fun twoAndAHalfTurnsAndBack() = check(r(0, 1, 0, 0), r(5, 1, 170, 170), r(10, 1, 340, 340), r(15, 1, 450, 450), r(20, 1, 300, 300),
        r(25, 1, 140, 140), r(30, 1, 0, 0), r(35, 1, -170, -170), r(40, 1, -340, -340))
    @Test fun theSensorDropsItsOwnTurns() = check(r(0, 1, 0, 0), r(5, 1, 170, 170), r(10, 1, 340, 340), r(15, 1, 40, 400), r(20, 1, -720, 360), r(25, 1, 1, 361))
    @Test fun aSavedMiddleOneTurnAway() = check(r(0, 1, 361, 1), r(5, 1, 460, 100))
    @Test fun openedTurnedRoundThenBroughtUprightEitherWay() = check(r(0, 1, 170, 170), r(5, 1, 190, -170), r(10, 1, 320, -40), r(15, 1, 360, 0), r(20, 1, 460, 100),
        restart, r(25, 1, 530, 170), r(30, 1, 440, 80), r(35, 1, 360, 0))
    @Test fun noTurnIsCountedWhileItWasNeverUpright() = check(r(0, 1, 179, 179), r(5, 1, 181, -179), r(10, 1, 179, 179), r(15, 1, 181, -179), r(20, 1, 0, 0))
    @Test fun aFreshStartWhileTurned() = check(r(0, 1, 0, 0), r(5, 1, 170, 170), r(10, 1, 270, 270), r(15, 2, 270, -90), r(20, 2, 170, 170), r(25, 2, 0, 0),
        r(30, 2, 170, 170), r(35, 2, 270, 270), r(40, 3, 270, -90), r(45, 3, 360, 0))
    @Test fun silentForAMomentAndForLonger() = check(r(0, 1, 0, 0), r(5, 1, 150, 150), r(10, 1, 270, 270), r(900, 1, 300, 300), r(2000, 1, 300, -60), r(2005, 1, 360, 0))
    @Test fun calibrateWhileTurned() = check(r(0, 1, 0, 0), r(5, 1, 150, 150), r(10, 1, 270, 270), restart, r(15, 1, 0, 0), r(20, 1, 100, 100))
}
