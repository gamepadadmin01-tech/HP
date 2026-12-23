package com.gamepad.client

import java.io.File

/**
 * TEST BUILDS ONLY (gradle -PtiltTest=1). In the app's files folder (adb):
 *   tilt.rec  exists -> record every sensor sample to tilt-<time>.csv; delete it to stop.
 *   tilt.old  exists -> use the old smoothing, to compare the feel without another install.
 * Called on the sensor thread; the two files are looked at once a second.
 */
internal class TiltRecorder(private val dir: File?) {
    @Volatile var oldTilt = false; private set
    private var out: java.io.BufferedWriter? = null
    private var nextLook = 0L
    fun add(tNs: Long, gyroNs: Long, roll: Double, rollRate: Double, rollOut: Float, pitch: Double, pitchRate: Double, pitchOut: Float) {
        try {
            if (tNs > nextLook) {
                nextLook = tNs + 1_000_000_000L
                oldTilt = File(dir, "tilt.old").exists()
                val want = File(dir, "tilt.rec").exists()
                if (want && out == null) out = File(dir, "tilt-${System.currentTimeMillis() / 1000}.csv").bufferedWriter()
                    .also { it.write("t,tGyro,roll,rollRate,rollOut,pitch,pitchRate,pitchOut,old\n") }
                if (!want) { out?.close(); out = null } else out?.flush()
            }
            out?.write("$tNs,$gyroNs,$roll,$rollRate,$rollOut,$pitch,$pitchRate,$pitchOut,${if (oldTilt) 1 else 0}\n")
        } catch (_: Exception) { out = null }
    }
}
