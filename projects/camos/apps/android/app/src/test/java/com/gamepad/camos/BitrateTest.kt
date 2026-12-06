package com.gamepad.camos

import org.junit.Assert.assertEquals
import org.junit.Test

/** Automatic bitrate (CamStreamer.autoBitrate): above 30 fps every picture gets as many bits as at 30 (2026-11-29). */
class BitrateTest {
    @Test fun sixtyFpsGetsTheSameBitsPerPictureAsThirty() {
        assertEquals(3_000_000, CamStreamer.autoBitrate(720, 30))
        assertEquals(6_000_000, CamStreamer.autoBitrate(720, 60))
        assertEquals(5_000_000, CamStreamer.autoBitrate(1080, 30))
        assertEquals(10_000_000, CamStreamer.autoBitrate(1080, 60))
        assertEquals(CamStreamer.autoBitrate(1080, 30) / 30, CamStreamer.autoBitrate(1080, 60) / 60)
    }

    @Test fun thirtyAndBelowUnchanged() {
        assertEquals(2_700_000, CamStreamer.autoBitrate(720, 24))
        assertEquals(2_250_000, CamStreamer.autoBitrate(720, 15))
        assertEquals(1_200_000, CamStreamer.autoBitrate(480, 30))
    }
}
