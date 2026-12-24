package com.gamepad.client

import kotlin.math.abs
import kotlin.math.roundToInt

internal object GyroAngle {
    fun shortest(degrees: Float): Float = ((degrees + 180f) % 360f + 360f) % 360f - 180f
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
