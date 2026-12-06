package com.gamepad.camos

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Where background blur may use the graphics chip (low-end review 2026-12-01: PowerVR crashed MediaPipe). */
class VisionTest {
    @Test fun adrenoAndMaliUseTheGraphicsChip() {
        assertTrue(Vision.gpuAllowed("Adreno (TM) 618"))
        assertTrue(Vision.gpuAllowed("Mali-G57 MC2"))
        assertTrue(Vision.gpuAllowed("Mali-G610 MC6"))
    }

    @Test fun othersAndUnknownUseTheProcessor() {
        assertFalse(Vision.gpuAllowed("PowerVR Rogue GE8320"))
        assertFalse(Vision.gpuAllowed("Xclipse 920"))
        assertFalse(Vision.gpuAllowed(""))
    }
}
