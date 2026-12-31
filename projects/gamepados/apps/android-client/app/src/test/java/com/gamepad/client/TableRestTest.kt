package com.gamepad.client

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.sin

/** Tilt rests while the phone lies on a table or the floor, also when the pad is tapped (2.2.2, 31 Dec 2026). */
class TableRestTest {
    private val rest = TableRest()
    private var ns = 5_000_000_000L

    /** [degrees] from flat at every reading (5 ms apart); true if it rested at any / at every reading */
    private fun hold(seconds: Double, degrees: (Int) -> Double): Pair<Boolean, Boolean> {
        var any = false; var all = true
        repeat((seconds * 200).toInt()) { i ->
            ns += 5_000_000L
            val p = sin(Math.toRadians(degrees(i)))
            val r = rest.resting((p * p).toFloat(), ns); any = any || r; all = all && r
        }
        return any to all
    }

    @Test fun restsOnTheFloorWhileThePadIsTapped() {
        hold(1.1) { 1.3 }
        assertTrue(hold(30.0) { i -> if (i % 60 < 6) 4.0 else 1.3 }.second)      // every tap rocks it
    }

    @Test fun openedOnATableRestsFromTheFirstReading() {
        assertTrue(hold(2.0) { 1.3 }.second)
        assertFalse(hold(1.0) { 30.0 }.first)                                      // picked up: steers at once
        assertFalse(hold(0.9) { 1.3 }.first)                                       // put down again: a second, as before
    }

    @Test fun rockingOnTheCameraDoesNotWakeIt() {
        hold(1.1) { 2.0 }
        assertTrue(hold(10.0) { i -> if (i % 40 < 10) 7.5 else 2.0 }.second)
    }

    @Test fun wakesAtOnceWhenPickedUp() {
        hold(3.0) { 1.0 }
        assertFalse(hold(5.0) { 9.0 }.first)
    }

    @Test fun neverInTheHands() {
        assertFalse(hold(60.0) { 40.0 }.first)
        assertFalse(hold(60.0) { 6.0 }.first)                                      // held almost flat
        assertFalse(hold(60.0) { i -> if (i % 200 < 150) 2.0 else 15.0 }.first)    // dips to flat while steering
    }

    @Test fun aClockThatJumpsBackStartsAnew() {
        hold(0.1) { 40.0 }; hold(0.5) { 1.0 }; ns = 1_000_000_000L
        assertFalse(hold(0.9) { 1.0 }.first)
        assertTrue(hold(0.5) { 1.0 }.first)
    }
}
