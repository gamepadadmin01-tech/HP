package com.gamepad.client

/**
 * Work that waits for one connection to a service (Google Play billing).
 *
 * The billing library refuses a second startConnection() while the first is still connecting: it answers "developer error"
 * at once. The plan screen asks for each card's price and for earlier purchases in the same moment, so on every Play phone
 * the second card (the Pack) kept "Price shown by Google Play" and the restore was lost (found 2026-12-24). Now everyone
 * waits here for the same connection.
 *
 * An attempt that never answers (Google Play being updated) is given up after 30 seconds: the next call connects again,
 * and what waited for the old one is forgotten. A purchase sheet must not open half a minute after the tap.
 */
internal class ConnectQueue {
    private val waiting = ArrayList<() -> Unit>()
    private var attempts = 0
    private var running = 0          // the attempt now connecting, 0 = none
    private var startedAt = 0L

    /** Add work ([nowMs]: a clock that never goes back). Answers the number of the attempt the caller must start now, or 0
     *  when one is already on its way. */
    @Synchronized
    fun add(nowMs: Long, work: () -> Unit): Int {
        if (running != 0 && nowMs - startedAt >= 30_000) { running = 0; waiting.clear() }
        waiting.add(work)
        if (running != 0) return 0
        attempts += 1
        running = attempts
        startedAt = nowMs
        return running
    }

    /** That attempt is over, for good or bad: hands back the work that waited for it, once. */
    @Synchronized
    fun end(attempt: Int): List<() -> Unit> {
        if (attempt != running) return emptyList()
        running = 0
        return ArrayList(waiting).also { waiting.clear() }
    }
}
