package com.gamepad.camos

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.ByteBuffer

/** The phone's motion rules (Motion.kt), the same cases as the PC's (motion.rs). */
class MotionTest {
    private val n = Motion.GRID_W * Motion.GRID_H
    private fun room() = IntArray(n) { 60 + (it % 7) * 10 }
    private fun withPerson(at: Int, size: Int, base: IntArray = room()) = base.copyOf().also { c ->
        for (y in 0 until size) for (x in 0 until size) { val i = (5 + y) * Motion.GRID_W + at + x; c[i] = minOf(255, c[i] + 90) }
    }
    private fun settled(s: Motion.Sensitivity) = Motion.Detector().also { d -> repeat(20) { assertFalse(d.feed(room(), s)) } }

    @Test fun gridReadsThePicture() {
        val (w, h) = 256 to 144
        val buf = ByteBuffer.allocate(w * h * 4)
        for (y in 0 until h) for (x in 0 until w) { val v = if (y < h / 2) 200 else 10; val i = (y * w + x) * 4; buf.put(i, v.toByte()); buf.put(i + 1, v.toByte()); buf.put(i + 2, v.toByte()) }
        val g = Motion.grid(buf, w, h)!!
        assertEquals(n, g.size)
        assertTrue(g[0] in 195..200)
        assertTrue(g[n - 1] in 8..12)
    }

    @Test fun aStillRoomIsNeverMotion() {
        val d = settled(Motion.Sensitivity.HIGH)
        repeat(50) { k -> assertFalse(d.feed(IntArray(n) { 60 + (it % 7) * 10 + (it + k) % 5 }, Motion.Sensitivity.HIGH)) }
    }

    @Test fun aPersonIsMotionAfterTwoChecks() {
        val d = settled(Motion.Sensitivity.MEDIUM)
        assertFalse(d.feed(withPerson(10, 8), Motion.Sensitivity.MEDIUM))
        assertTrue(d.feed(withPerson(12, 8), Motion.Sensitivity.MEDIUM))
    }

    @Test fun lightingChangesAreNotMotion() {
        val d = settled(Motion.Sensitivity.HIGH)
        val brighter = IntArray(n) { room()[it] + 40 }
        repeat(5) { assertFalse(d.feed(brighter, Motion.Sensitivity.HIGH)) }
    }

    @Test fun aNewStillSceneIsLearnedNotEndlessMotion() {
        val d = settled(Motion.Sensitivity.MEDIUM)
        val mirrored = IntArray(n) { val y = it / Motion.GRID_W; val x = it % Motion.GRID_W; room()[y * Motion.GRID_W + (Motion.GRID_W - 1 - x)] }
        var moving = 0
        repeat(40) { if (d.feed(mirrored, Motion.Sensitivity.MEDIUM)) moving++ }
        assertTrue("at most ~2 s of motion ($moving)", moving <= 10)
        repeat(20) { assertFalse(d.feed(mirrored, Motion.Sensitivity.MEDIUM)) }
        assertTrue((0 until 6).any { s -> d.feed(withPerson(4 + s * 6, 8, mirrored), Motion.Sensitivity.MEDIUM) })
    }

    @Test fun sensitivityNames() {
        assertEquals(Motion.Sensitivity.LOW, Motion.Sensitivity.from("low"))
        assertEquals(Motion.Sensitivity.MEDIUM, Motion.Sensitivity.from("nonsense"))
    }
}
