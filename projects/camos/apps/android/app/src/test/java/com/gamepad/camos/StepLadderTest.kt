package com.gamepad.camos

import org.junit.Assert.assertEquals
import org.junit.Test

/** Low-end phones (2026-12-01): what CamOS tries when the video chip can't do what the user chose. */
class StepLadderTest {
    @Test fun premium1080p60StepsDownSizeLast() {
        assertEquals(listOf(1080 to 60, 1080 to 30, 720 to 30, 480 to 30), CamStreamer.stepLadder(1080, 60))
    }

    @Test fun neverRaisesTheFrameRate() {
        assertEquals(listOf(1080 to 24, 720 to 24, 480 to 24), CamStreamer.stepLadder(1080, 24))
        assertEquals(listOf(720 to 60, 720 to 30, 480 to 30), CamStreamer.stepLadder(720, 60))
    }

    @Test fun lowestHasNothingBelow() {
        assertEquals(listOf(480 to 30), CamStreamer.stepLadder(480, 30))
        assertEquals(listOf(480 to 60, 480 to 30), CamStreamer.stepLadder(480, 60))
    }

    @Test fun messageWording() {
        assertEquals("1080p at 60 fps", CamStreamer.stepName(1080, 60))
    }
}
