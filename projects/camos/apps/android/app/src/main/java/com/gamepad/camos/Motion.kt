package com.gamepad.camos

import java.nio.ByteBuffer

/**
 * Motion detection for the phone-only security camera (owner, 2026-12-03). The same rules as OSapp Server's
 * (pc-server-rs/src/camera/motion.rs), so phone and PC agree on what "motion" is:
 *
 *  - about 5 times a second the picture becomes a 64×36 grid of brightness values (from the small copy the picture
 *    engine already makes for blur / auto-framing, so nothing extra is read from the graphics chip);
 *  - each check is compared with a slowly learned "empty room"; the whole picture getting brighter or darker
 *    together is removed first; almost all of it changing at once (a light switched on, the phone moved) is
 *    re-learned, not motion;
 *  - motion means something MOVES: different from the room but still for 2 s = it becomes the room (a chair moved
 *    and left, the picture mirrored), never endless motion;
 *  - two moving checks in a row are needed (one is a flicker).
 *
 * Pure code (no Android), unit-tested in MotionTest.
 */
object Motion {
    const val GRID_W = 64
    const val GRID_H = 36
    const val CHECK_EVERY_MS = 200L
    private const val WARMUP_CHECKS = 10
    private const val WHOLE_PICTURE = 0.70f
    private const val STILL_CHECKS = 10

    enum class Sensitivity(val cell: Float, val share: Float) {
        LOW(30f, 0.04f), MEDIUM(22f, 0.02f), HIGH(15f, 0.008f);
        companion object {
            fun from(name: String?) = when (name) { "low" -> LOW; "high" -> HIGH; else -> MEDIUM }
        }
    }

    /** The 64×36 brightness grid of an RGBA picture (`w`×`h`, rows of `w*4` bytes). Every 4th pixel per cell. */
    fun grid(rgba: ByteBuffer, w: Int, h: Int): IntArray? {
        if (w < GRID_W || h < GRID_H || rgba.capacity() < w * h * 4) return null
        val out = IntArray(GRID_W * GRID_H)
        for (gy in 0 until GRID_H) {
            val y0 = gy * h / GRID_H; val y1 = (gy + 1) * h / GRID_H
            for (gx in 0 until GRID_W) {
                val x0 = gx * w / GRID_W; val x1 = (gx + 1) * w / GRID_W
                var sum = 0; var n = 0
                var y = y0
                while (y < y1) {
                    var x = x0
                    while (x < x1) {
                        val i = (y * w + x) * 4
                        val r = rgba.get(i).toInt() and 0xff; val g = rgba.get(i + 1).toInt() and 0xff; val b = rgba.get(i + 2).toInt() and 0xff
                        sum += (r * 77 + g * 150 + b * 29) shr 8; n++
                        x += 4
                    }
                    y += 4
                }
                out[gy * GRID_W + gx] = if (n > 0) sum / n else 0
            }
        }
        return out
    }

    class Detector {
        private var background: FloatArray? = null
        private var prev: IntArray? = null
        private var checks = 0
        private var streak = 0
        private var still = 0
        /** Share of the picture that changed at the last check (for the log). */
        var lastShare = 0f; private set

        fun reset() { background = null; prev = null; checks = 0; streak = 0; still = 0; lastShare = 0f }

        /** One check. True = motion now. */
        fun feed(cells: IntArray, sens: Sensitivity): Boolean {
            val bg = background
            val pv = prev
            if (bg == null || pv == null || bg.size != cells.size) {
                background = FloatArray(cells.size) { cells[it].toFloat() }
                prev = cells.copyOf()
                checks = 0; streak = 0; still = 0
                return false
            }
            checks++
            val n = cells.size.toFloat()
            var shift = 0f; var pshift = 0f
            for (i in cells.indices) { shift += cells[i] - bg[i]; pshift += cells[i] - pv[i] }
            shift /= n; pshift /= n
            var changed = 0; var moved = 0
            for (i in cells.indices) {
                if (Math.abs(cells[i] - bg[i] - shift) > sens.cell) changed++
                if (Math.abs(cells[i] - pv[i] - pshift) > sens.cell) moved++
            }
            System.arraycopy(cells, 0, pv, 0, cells.size)
            val share = changed / n
            val movedShare = moved / n
            lastShare = share
            if (share > WHOLE_PICTURE) { relearn(bg, cells); streak = 0; still = 0; return false }
            val different = share >= sens.share
            still = if (different && movedShare < sens.share * 0.5f) still + 1 else 0
            if (still >= STILL_CHECKS) { relearn(bg, cells); streak = 0; still = 0; return false }
            val moving = checks > WARMUP_CHECKS && different
            val k = if (moving) 0.01f else 0.08f
            for (i in cells.indices) bg[i] += (cells[i] - bg[i]) * k
            streak = if (moving) streak + 1 else 0
            return streak >= 2
        }

        private fun relearn(bg: FloatArray, cells: IntArray) { for (i in cells.indices) bg[i] = cells[i].toFloat() }
    }
}
