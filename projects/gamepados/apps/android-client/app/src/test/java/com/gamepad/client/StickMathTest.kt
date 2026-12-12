package com.gamepad.client

import org.junit.Assert.*
import org.junit.Test

// Right-stick sensitivity. Mirrors controller-ui/stickFeel.test.mjs case for case.
class StickMathTest {
    @Test fun gainOneChangesNothing() {
        assertEquals(0.5f, StickMath.applyGain(0.5f, 1f), 0f)
        assertEquals(1f, StickMath.applyGain(1f, 1f), 0f)
        assertEquals(0f, StickMath.applyGain(0f, 1f), 0f)
    }
    @Test fun halfSensitivityHalvesTheCameraSpeed() {
        assertEquals(0.4f, StickMath.applyGain(0.8f, 0.5f), 1e-6f)
        assertEquals(0.5f, StickMath.applyGain(1f, 0.5f), 1e-6f)
    }
    @Test fun doubleSensitivityReachesFullEarlyButNeverMore() {
        assertEquals(1f, StickMath.applyGain(0.8f, 2f), 0f)
        assertEquals(0.5f, StickMath.applyGain(0.25f, 2f), 1e-6f)
        assertEquals(0f, StickMath.applyGain(0f, 2f), 0f)   // at rest stays at rest
    }
    @Test fun limitsAreClamped() {
        assertEquals(0.2f, StickMath.clampGain(0.05f), 0f)
        assertEquals(2f, StickMath.clampGain(5f), 0f)
        assertEquals(0.75f, StickMath.clampGain(0.75f), 0f)
        assertEquals(1f, StickMath.clampGain(Float.NaN), 0f)       // garbage becomes the default
        assertEquals(1f, StickMath.clampGain(Float.POSITIVE_INFINITY), 0f)
    }
    // Anti-dead-zone (2.2.0). Mirrors the cases in stickFeel.test.mjs.
    @Test fun ownDeadzoneIsThreePercent() {
        assertEquals(0.03f * 60f, StickMath.DEADZONE, 1e-6f)
    }
    @Test fun antiDeadzoneStartsPastTheGamesDeadzone() {
        assertEquals(0.5f, StickMath.applyAntiDeadzone(0.5f, 0f), 0f)       // off changes nothing
        assertEquals(0f, StickMath.applyAntiDeadzone(0f, 0.2f), 0f)         // at rest stays at rest
        assertEquals(1f, StickMath.applyAntiDeadzone(1f, 0.2f), 0f)         // full stays full
        assertEquals(0.6f, StickMath.applyAntiDeadzone(0.5f, 0.2f), 1e-6f)
        assertEquals(0.25075f, StickMath.applyAntiDeadzone(0.001f, 0.25f), 1e-6f)
    }
    @Test fun antiDeadzoneLimits() {
        assertEquals(0.3f, StickMath.ANTI_DZ_MAX, 0f)
        assertEquals(0f, StickMath.clampAntiDz(-1f), 0f)
        assertEquals(0.3f, StickMath.clampAntiDz(0.9f), 0f)
        assertEquals(0f, StickMath.clampAntiDz(Float.NaN), 0f)
    }
    @Test fun antiDeadzoneThroughTheWholeResponse() {
        assertEquals(0f to 0f, StickMath.response(1f, 0f, 1f, 1f, 0.15f))   // inside our own dead zone
        val (x, y) = StickMath.response(60f, 0f, 1f, 1f, 0.15f)
        assertEquals(1f, x, 1e-6f); assertEquals(0f, y, 0f)
    }
}
