package com.gamepad.client

// ── 1€ (One Euro) filter ──────────────────────────────────────────────────
// Casiez, Roussel & Vogel (CHI 2012). A first-order low-pass whose cutoff
// ADAPTS to signal speed: slow/still → low cutoff (strong smoothing, no jitter);
// fast motion → high cutoff (little smoothing, no lag). Beats a fixed low-pass,
// which must trade jitter for lag. Runs per sensor sample with real dt.
// Defaults mirror the SHIPPED tune (both filters are constructed with 2.8/0.5 at
// the call site) so the class is self-documenting — a reader no longer sees a
// gentler 1.0/0.1 filter than what actually runs. This is a latency-biased tune
// (higher minCutoff/beta favour low lag over still-hand smoothness); revisit with
// on-device RMS-jitter measurement if steady-hand micro-steer becomes an issue.
internal class OneEuroFilter(
    private val minCutoff: Double = 2.8,  // Hz — lower = smoother when still
    private val beta: Double = 0.5,       // speed coefficient — higher = less lag
    // Raised 1.0 -> 3.5. This is the low-pass on the SPEED estimate, and beta scales
    // the adaptive cutoff by that speed — so at 1.0 Hz the filter took ~30ms to
    // notice a flick had started and stayed over-smoothed through the onset. That is
    // the "tilt catching up" feel at the start of a quick steer, not steady-state lag
    // (which minCutoff/beta bound, and which is unchanged here).
    // Simulated at the real 200Hz sample rate, peak onset error drops roughly by half:
    // 0.92 -> 0.48 deg at 90 deg/s, 1.25 -> 0.55 at 150, 2.21 -> 1.11 at 400.
    // Cost: a noisier speed estimate with a still hand can briefly open the cutoff.
    // If resting-hand dither shows up in micro-steer, walk this back toward 2.0.
    private val dCutoff: Double = 3.5     // cutoff for the derivative low-pass
) {
    /**
     * Full-lock travel in degrees for the axis being smoothed — i.e. the tilt that
     * maps to a full ±1 output. Defaults to the angle this filter was tuned at.
     *
     * This exists because `beta` multiplies a speed in ABSOLUTE deg/s, so the same
     * tune behaves completely differently once wheel mode widens the range. Steering
     * through full lock in one second is 90 deg/s at the ±45° default, but 900 deg/s
     * at a 900° wheel — which drives the cutoff to `2.8 + 0.5*900` ≈ 453 Hz. Against
     * a 200 Hz sample rate that makes alpha ≈ 1, so the filter degenerates into a
     * pass-through and wheel mode ran with NO smoothing at all. That is what made
     * multi-turn steering feel notchy: the raw 8-bit axis steps (3.5° each at 900°
     * travel, vs 0.35° at ±45°) arrived unsmoothed.
     *
     * Scaling the speed term by REF_LOCK/fullLock makes the response proportional, so
     * a given fraction-of-lock per second yields the same cutoff at any range. At the
     * ±45° default the factor is exactly 1.0, so normal tilt mode is bit-identical.
     */
    @Volatile var fullLockDeg: Double = REF_LOCK_DEG
        set(v) { field = if (v.isFinite() && v >= 1.0) v else REF_LOCK_DEG }

    private var xPrev = 0.0
    private var dxPrev = 0.0
    private var tPrevNs = 0L
    private var started = false
    private fun alpha(cutoff: Double, dt: Double): Double {
        val tau = 1.0 / (2.0 * Math.PI * cutoff)
        return 1.0 / (1.0 + tau / dt)
    }
    /**
     * `rateDegPerSec` = how fast the gyroscope says this angle is turning right now (NaN = unknown: the filter
     * then behaves exactly as it always has). With it, the last output is first carried forward by rate x dt and
     * only the REST is smoothed. A steady turn then comes out with no delay, instead of trailing behind it.
     */
    fun filter(x: Double, tNs: Long, rateDegPerSec: Double = Double.NaN): Double {
        if (!started) { started = true; xPrev = x; dxPrev = 0.0; tPrevNs = tNs; return x }
        var dt = (tNs - tPrevNs) / 1_000_000_000.0
        if (dt <= 0.0 || dt > 0.1) dt = 1.0 / 200.0   // guard bad/large gaps
        tPrevNs = tNs
        val dx = (x - xPrev) / dt
        val aD = alpha(dCutoff, dt)
        val edx = aD * dx + (1 - aD) * dxPrev
        dxPrev = edx
        // Speed term normalised to the axis range — see fullLockDeg. Factor is 1.0
        // at the ±45° reference, so the default tune is unchanged.
        val cutoff = minCutoff + beta * (REF_LOCK_DEG / fullLockDeg) * Math.abs(edx)
        val aX = alpha(cutoff, dt)
        val from = if (rateDegPerSec.isFinite()) xPrev + rateDegPerSec * dt else xPrev
        val xFilt = aX * x + (1 - aX) * from
        xPrev = xFilt
        return xFilt
    }
    /**
     * Forget all history, so the next sample is treated as a fresh start.
     * Needed when the input jumps deliberately (a wheel recentre, or dropping the
     * multi-turn count): without it the filter smooths ACROSS the jump and emits a
     * slew toward the new value instead of simply landing on it.
     */
    fun reset() {
        started = false
        xPrev = 0.0
        dxPrev = 0.0
        tPrevNs = 0L
    }

    companion object {
        /** The full-lock angle this filter's minCutoff/beta/dCutoff were tuned at. */
        const val REF_LOCK_DEG = 45.0
    }
}

/**
 * How fast steering (roll) and lean (pitch) are turning, in deg/s, from the gyroscope and the current "up" direction.
 * Everything is in the landscape VIEW frame of MainActivity.onSensorChanged; the results have no STEER/PITCH sign yet.
 * "Up" is fixed in the world, so seen from the turning phone it moves by d(up)/dt = up x w. Pure maths, unit-tested.
 */
internal object TiltRate {
    /** Phone axes -> view axes: the same swap remapCoordinateSystem makes for the two landscape directions. */
    fun toView(v: FloatArray, reverse: Boolean, out: DoubleArray) {
        if (reverse) { out[0] = v[1].toDouble(); out[1] = -v[0].toDouble() }
        else { out[0] = -v[1].toDouble(); out[1] = v[0].toDouble() }
        out[2] = v[2].toDouble()
    }
    /** out[0] = roll rate, out[1] = pitch rate. NaN where the angle itself is not defined (phone flat / on edge). */
    fun degPerSec(ux: Double, uy: Double, uz: Double, w: DoubleArray, out: DoubleArray) {
        val dx = uy * w[2] - uz * w[1]
        val dy = uz * w[0] - ux * w[2]
        val dz = ux * w[1] - uy * w[0]
        val inPlane = ux * ux + uy * uy
        if (inPlane < 0.03) { out[0] = Double.NaN; out[1] = Double.NaN; return }
        out[0] = Math.toDegrees((uy * dx - ux * dy) / inPlane)
        out[1] = Math.toDegrees(dz / Math.sqrt(inPlane))
    }
}
