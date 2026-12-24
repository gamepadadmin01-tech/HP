package com.gamepad.client

import org.junit.Assert.assertEquals
import org.junit.Test
import kotlin.math.sin

/** Wheel mode counts the turns anew after the phone was laid down, and never because of a dip in the middle of a corner. */
class PutDownTest {
    /** Pairs of seconds and degrees from flat, a reading every 5 ms. How often the phone counts as picked up. */
    private fun pickUps(vararg steps: Pair<Double, Double>): Int {
        val p = PutDown(); var ns = 7_000_000_000L; var n = 0
        for ((seconds, degrees) in steps) {
            val inPlane = sin(Math.toRadians(degrees))
            repeat((seconds * 200).toInt()) { ns += 5_000_000L; if (p.pickedUp((inPlane * inPlane).toFloat(), ns)) n++ }
        }
        return n
    }

    @Test fun laidOnATableAndPickedUp() = assertEquals(1, pickUps(2.0 to 40.0, 3.0 to 0.5, 2.0 to 40.0))
    @Test fun aPhoneThatStandsOnItsCamera() = assertEquals(1, pickUps(2.0 to 40.0, 1.0 to 4.0, 2.0 to 40.0))
    @Test fun aShortDipWhileSteering() = assertEquals(0, pickUps(2.0 to 20.0, 0.3 to 1.0, 2.0 to 20.0, 0.3 to 4.0, 2.0 to 20.0))
    @Test fun heldAlmostFlatAllTheTime() = assertEquals(0, pickUps(20.0 to 8.0, 5.0 to 12.0, 20.0 to 6.0))
    @Test fun manyDipsDoNotAddUp() = assertEquals(0, pickUps(*Array(20) { if (it % 2 == 0) 0.3 to 2.0 else 0.1 to 9.0 }))
    @Test fun stillLyingThere() = assertEquals(0, pickUps(1.0 to 30.0, 10.0 to 1.0))
    @Test fun twice() = assertEquals(2, pickUps(1.0 to 30.0, 1.0 to 1.0, 1.0 to 30.0, 1.0 to 1.0, 1.0 to 30.0))
}
