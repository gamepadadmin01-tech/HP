package com.gamepad.client

import kotlin.math.abs
import kotlin.math.roundToInt

internal object GyroAngle {
    fun shortest(degrees: Float): Float = ((degrees + 180f) % 360f + 360f) % 360f - 180f
}

/**
 * The two values for SensorManager.remapCoordinateSystem, for every way the screen can be turned. A phone's
 * landscape is 90 or 270; many tablets are landscape by nature, so theirs is 0 or 180. With the phone's axes there, the stick
 * stood fully to one side and tilt could not steer at all (found 2026-12-31).
 */
internal object ScreenAxes {
    private const val X = 1; private const val Y = 2; private const val MINUS_X = 129; private const val MINUS_Y = 130   // SensorManager.AXIS_*
    /** In a window that is taller than wide the page draws the pad a quarter turn round, so the pad's side is the next one. */
    fun padRotation(display: Int, tall: Boolean) = if (tall) (display + 1) % 4 else display
    fun x(rotation: Int) = when (rotation) { 1 -> Y; 2 -> MINUS_X; 3 -> MINUS_Y; else -> X }
    fun y(rotation: Int) = when (rotation) { 1 -> MINUS_X; 2 -> MINUS_Y; 3 -> X; else -> Y }
}

/**
 * Wheel mode: how far the wheel is turned from its middle, over several turns. The sensor gives an angle, not which TURN
 * it is in, so turns are counted from reading to reading. One turn wrong = the car steers to one side with the phone held
 * straight, so counting begins only once the phone has been about straight, and begins again after anything that may have
 * lost the count. The page has the same rules (wheelTravel.ts); both are tested with the same table.
 */
internal class WheelTravel {
    private var travel = 0f
    private var counting = false
    private var frame = 0
    private var lastMs = 0L

    /** Another middle (CALIBRATE), tilt switched off, controller opened. */
    fun restart() { counting = false }

    /** [delta] = the phone's angle minus the middle, any number of whole turns out. [frame] = MainActivity.rollFrame. */
    fun next(delta: Float, frame: Int, nowMs: Long): Float {
        val near = GyroAngle.shortest(delta)
        if (frame != this.frame || nowMs - lastMs > 1000) counting = false      // no reading for a second: it may be anywhere
        travel = if (counting) near + 360f * ((travel - near) / 360f).roundToInt() else near
        if (abs(near) < 45f) counting = true
        this.frame = frame; lastMs = nowMs
        return travel
    }
}

/**
 * Wheel mode: was the phone put down? Flat on a table its left and right are chance, so the turns are counted anew once it
 * is picked up. Put down = within 5 degrees of flat for half a second. Not sooner: somebody who holds the phone almost flat
 * gets there for a moment in the middle of a corner; the angle is still good then, and forgetting the turns would steer to
 * the other side.
 */
internal class PutDown {
    private var flatSinceNs = -1L
    private var down = false

    /** Every reading. [inPlaneSq] = the part of "up" that lies in the screen, squared (0 = flat). True once: on the way up. */
    fun pickedUp(inPlaneSq: Float, ns: Long): Boolean {
        if (inPlaneSq < 0.0076f) {
            if (flatSinceNs < 0) flatSinceNs = ns
            if (ns - flatSinceNs >= 500_000_000L) down = true
            return false
        }
        val up = down
        flatSinceNs = -1L; down = false
        return up
    }
}

/**
 * The phone lies on a table or the floor, so tilt must rest (owner, 2026-12-31: "instability in gyro, when placed on floor").
 * Lying flat, left and right are chance: the camera bump decides. The older rule rests only after a second without ANY
 * movement, and every tap on the pad shakes the phone, so while playing the stick stood fully to one side, in one landscape
 * side or in both (tools/floor-tilt-sim.py). Here: within 5 degrees of flat for a second, shaken or not. It ends when the
 * phone is lifted past 8 degrees; the gap keeps a phone that rocks on its camera from switching to and fro.
 * A phone held in the hands further than 5 degrees from flat never gets here, so steering feels as before.
 */
internal class TableRest {
    private var flatSinceNs = -1L
    private var resting = false
    private var first = true          // already flat at the very first reading = opened on a table: rests at once

    /** Every reading. [inPlaneSq] = the part of "up" that lies in the screen, squared (0 = flat). */
    fun resting(inPlaneSq: Float, ns: Long): Boolean {
        if (inPlaneSq < 0.0076f) {                                  // sin(5 deg) squared
            if (flatSinceNs < 0 || ns < flatSinceNs) flatSinceNs = ns
            if (first || ns - flatSinceNs >= 1_000_000_000L) resting = true
        } else {
            flatSinceNs = -1L
            if (inPlaneSq > 0.0194f) resting = false                // sin(8 deg) squared
        }
        first = false
        return resting
    }
}
