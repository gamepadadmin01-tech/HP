package com.gamepad.camos

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The phone's clip rules (ClipRecorder companion): names, where to record, motion clip timing, what to delete. */
class ClipRecorderTest {
    @Test fun namesMatchThePcAndAreRecognised() {
        val a = ClipRecorder.fileName(2026, 12, 3, 9, 5, 7, false)
        assertEquals("CamOS 2026-12-03 09-05-07.mp4", a)
        val b = ClipRecorder.fileName(2026, 12, 3, 20, 15, 0, true)
        assertEquals("CamOS motion 2026-12-03 20-15-00.mp4", b)
        assertTrue(ClipRecorder.isOurs(a) && ClipRecorder.isOurs(b))
        for (other in listOf("IMG_0001.mp4", "CamOS notes.mp4", "CamOS 2026-12-03.mp4", "family video.mp4")) assertFalse(other, ClipRecorder.isOurs(other))
    }

    @Test fun whereTheRecordingHappens() {
        assertTrue(ClipRecorder.localWanted(ClipRecorder.Store.PHONE, pcLinked = true))
        assertFalse(ClipRecorder.localWanted(ClipRecorder.Store.PC, pcLinked = false))
        assertTrue("Automatic: on the phone while the PC is away", ClipRecorder.localWanted(ClipRecorder.Store.AUTO, pcLinked = false))
        assertFalse("Automatic: on the PC while it is there", ClipRecorder.localWanted(ClipRecorder.Store.AUTO, pcLinked = true))
    }

    @Test fun motionClipsEndFifteenSecondsAfterTheLastMotion() {
        assertFalse(ClipRecorder.motionClipRunning(0, 1_000))
        assertTrue(ClipRecorder.motionClipRunning(10_000, 24_999))
        assertFalse(ClipRecorder.motionClipRunning(10_000, 25_000))
    }

    @Test fun deletesOnlyOurOldestClipsAndNeverTheCurrentOne() {
        val gb = 1_000_000_000L
        val files = listOf(
            Triple("CamOS 2026-12-01 10-00-00.mp4", gb, 1L),
            Triple("holiday.mp4", 5 * gb, 0L),
            Triple("CamOS motion 2026-12-02 10-00-00.mp4", gb, 2L),
            Triple("CamOS 2026-12-03 10-00-00.mp4", gb, 3L))
        assertEquals(listOf("CamOS 2026-12-01 10-00-00.mp4"), ClipRecorder.toDelete(files, gb / 2, null))
        assertEquals(listOf("CamOS 2026-12-01 10-00-00.mp4", "CamOS motion 2026-12-02 10-00-00.mp4"), ClipRecorder.toDelete(files, gb + 1, null))
        assertEquals(listOf("CamOS 2026-12-01 10-00-00.mp4", "CamOS motion 2026-12-02 10-00-00.mp4"),
            ClipRecorder.toDelete(files, 10 * gb, "CamOS 2026-12-03 10-00-00.mp4"))
    }
}
