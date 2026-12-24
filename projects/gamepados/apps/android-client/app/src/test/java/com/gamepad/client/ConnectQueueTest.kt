package com.gamepad.client

import org.junit.Assert.*
import org.junit.Test

// The plan screen opening on a Play phone: two prices and a restore ask Google Play in the same moment, before the
// billing service is connected. Until 2026-12-24 only the first one was answered.
class ConnectQueueTest {
    @Test fun everybodyWaitsForTheSameConnection() {
        val q = ConnectQueue(); val done = ArrayList<String>()
        val first = q.add(0) { done += "lifetime price" }
        assertEquals(1, first)                                  // this caller starts the connection
        assertEquals(0, q.add(0) { done += "pack price" })         // these two must not start a second one
        assertEquals(0, q.add(0) { done += "restore" })
        assertTrue(done.isEmpty())
        q.end(first).forEach { it() }
        assertEquals(listOf("lifetime price", "pack price", "restore"), done)
    }
    @Test fun aSecondAnswerRunsNothingTwice() {
        val q = ConnectQueue(); var n = 0
        val a = q.add(0) { n++ }
        q.end(a).forEach { it() }; q.end(a).forEach { it() }
        assertEquals(1, n)
    }
    @Test fun afterAFailureTheNextCallConnectsAgain() {
        val q = ConnectQueue(); var ran = 0
        val a = q.add(0) { ran++ }
        assertEquals(1, q.end(a).size)                          // refused: the caller reports the error, nothing runs
        val b = q.add(0) { ran++ }
        assertTrue(b != 0 && b != a)
        q.end(b).forEach { it() }
        assertEquals(1, ran)
    }
    @Test fun anOldConnectionDroppingDoesNotTouchTheNewOne() {
        val q = ConnectQueue(); var ran = 0
        val old = q.add(0) { }
        q.end(old)
        val new = q.add(0) { ran++ }
        assertTrue(q.end(old).isEmpty())                        // "service disconnected" of the first connection, late
        q.end(new).forEach { it() }
        assertEquals(1, ran)
    }
    @Test fun aConnectionThatNeverAnswersIsGivenUp() {
        val q = ConnectQueue(); val done = ArrayList<String>()
        val stuck = q.add(1_000) { done += "buy" }
        assertEquals(0, q.add(30_999) { done += "price" })      // still waiting for it
        val next = q.add(31_000) { done += "buy again" }
        assertTrue(next != 0 && next != stuck)
        assertTrue(q.end(stuck).isEmpty())                      // its answer comes after all: too late
        q.end(next).forEach { it() }
        assertEquals(listOf("buy again"), done)                 // no purchase sheet from half a minute ago
    }
    @Test fun manyThreadsStartOnlyOneConnection() {
        val q = ConnectQueue(); val starts = java.util.concurrent.atomic.AtomicInteger(); val ran = java.util.concurrent.atomic.AtomicInteger()
        val attempt = java.util.concurrent.atomic.AtomicInteger()
        (1..16).map { Thread { val a = q.add(0) { ran.incrementAndGet() }; if (a != 0) { starts.incrementAndGet(); attempt.set(a) } }.apply { start() } }.forEach { it.join() }
        assertEquals(1, starts.get())
        q.end(attempt.get()).forEach { it() }
        assertEquals(16, ran.get())
    }
}
