package com.gamepad.camos

import android.content.Context
import android.os.Build
import android.os.PerformanceHintManager

/**
 * Heat Manager, layer 1 (owner, 2026-11-29): Android's performance hints (ADPF, Android 12+).
 *
 * Every frame the picture engine tells Android how long its work took and how long it may take (one frame). Android
 * then runs the processor just fast enough to finish each frame in time, and lowers the clocks as soon as the work is
 * done, instead of guessing high. Same frames, same timing, less heat. On Android 15+ the session also says "these
 * threads may prefer power efficiency". Phones without it: nothing happens.
 * https://developer.android.com/games/optimize/adpf/performance-hint-api
 */
class PerfHint(context: Context) {
    private val manager: PerformanceHintManager? =
        if (Build.VERSION.SDK_INT >= 31) try { context.getSystemService(PerformanceHintManager::class.java) } catch (_: Exception) { null } else null
    private var session: PerformanceHintManager.Session? = null
    private var targetNs = 0L

    /** Start for the calling thread (call it ON that thread). */
    fun start(targetNs: Long) {
        if (Build.VERSION.SDK_INT < 31 || manager == null || session != null) return
        try {
            session = manager.createHintSession(intArrayOf(android.os.Process.myTid()), targetNs)
            this.targetNs = targetNs
            if (Build.VERSION.SDK_INT >= 35) session?.setPreferPowerEfficiency(true)
        } catch (_: Exception) { session = null }
    }

    /** One frame's real work time; `targetNs` = one frame at the current frame rate. */
    fun report(actualNs: Long, targetNs: Long) {
        if (Build.VERSION.SDK_INT < 31) return
        val s = session ?: return
        try {
            if (targetNs != this.targetNs && targetNs > 0) { s.updateTargetWorkDuration(targetNs); this.targetNs = targetNs }
            if (actualNs > 0) s.reportActualWorkDuration(actualNs)
        } catch (_: Exception) {}
    }

    val active: Boolean get() = session != null

    fun close() {
        if (Build.VERSION.SDK_INT < 31) return
        try { session?.close() } catch (_: Exception) {}
        session = null
    }
}
