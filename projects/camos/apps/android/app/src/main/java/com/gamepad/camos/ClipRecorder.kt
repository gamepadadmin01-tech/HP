package com.gamepad.camos

import android.content.ContentValues
import android.content.Context
import android.media.MediaCodec
import android.media.MediaFormat
import android.media.MediaMuxer
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.HandlerThread
import android.os.ParcelFileDescriptor
import android.os.StatFs
import android.provider.MediaStore
import android.util.Log
import java.io.File
import java.nio.ByteBuffer
import java.util.ArrayDeque
import java.util.Calendar

/**
 * Clips on the phone itself, for the phone-only security camera (owner, 2026-12-03: "the motion recordings will be
 * stored in the phone itself rather than PC (default)").
 *
 *  - Where: [Store.PHONE] always; [Store.PC] never (OSapp Server records); [Store.AUTO] only while the PC is not
 *    reachable. Clips go to Movies/CamOS, so they show in the gallery (Android 10+); on Android 7-9 they go to
 *    CamOS's own Movies folder (Android/data/com.gamepad.camos/files/Movies/CamOS), which needs no permission.
 *  - What: a manual recording (free) while [manual] is on, cut every 10 minutes; a motion clip (Premium) starting up to
 *    ~5 s before the motion (back to a full picture) and ending 15 s after the last of it.
 *  - Storage almost full: [Full.DELETE_OLDEST] deletes CamOS's own oldest clips (never anything else) or
 *    [Full.PAUSE] stops with a message — the customer chooses (owner, 2026-12-03).
 *
 * The H.264 the phone already makes is written as-is (MediaMuxer, no re-encoding). Disk work is on its own thread.
 */
class ClipRecorder(private val context: Context, private val requestKeyFrame: () -> Unit, private val onStatus: (Status) -> Unit) {
    enum class Store { PHONE, PC, AUTO }
    enum class Full { DELETE_OLDEST, PAUSE }

    data class Status(val recording: Boolean = false, val motionClip: Boolean = false, val file: String = "",
                      val sinceMs: Long = 0L, val clips: Int = 0, val error: String = "")

    companion object {
        private const val TAG = "CamOS-Clips"
        const val PRE_ROLL_MS = 5_000L
        const val POST_ROLL_MS = 15_000L
        const val SEGMENT_MS = 10 * 60_000L
        const val RING_MAX_BYTES = 24 * 1024 * 1024
        const val MIN_FREE_BYTES = 500L * 1024 * 1024
        const val FOLDER = "CamOS"

        /** "CamOS 2026-12-03 10-15-07.mp4" / "CamOS motion …" — the same names as OSapp Server's recordings. */
        fun fileName(y: Int, mo: Int, d: Int, h: Int, mi: Int, s: Int, motion: Boolean) =
            "CamOS ${if (motion) "motion " else ""}%04d-%02d-%02d %02d-%02d-%02d.mp4".format(y, mo, d, h, mi, s)

        /** Only files CamOS named are ever deleted. */
        fun isOurs(name: String): Boolean = Regex("""^CamOS (motion )?\d{4}-\d{2}-\d{2} \d{2}-\d{2}-\d{2}( \(\d+\))?\.mp4$""").matches(name)

        /** Does the phone record locally right now? */
        fun localWanted(store: Store, pcLinked: Boolean) = store == Store.PHONE || (store == Store.AUTO && !pcLinked)

        fun motionClipRunning(lastMotionMs: Long, nowMs: Long) = lastMotionMs > 0 && nowMs - lastMotionMs < POST_ROLL_MS

        /** Which clips to delete (oldest first) to free `need` bytes; `files` = (name, bytes, addedMs). */
        fun toDelete(files: List<Triple<String, Long, Long>>, need: Long, writing: String?): List<String> {
            var freed = 0L
            val out = ArrayList<String>()
            for ((name, bytes, _) in files.filter { isOurs(it.first) && it.first != writing }.sortedBy { it.third }) {
                if (freed >= need) break
                out += name; freed += bytes
            }
            return out
        }
    }

    @Volatile var store = Store.PHONE
    @Volatile var full = Full.DELETE_OLDEST
    /** Premium + switched on: motion clips. */
    @Volatile var motionOn = false
    /** The "Record now" button. */
    @Volatile var manual = false
    /** The streamer says the PC is reachable and taking the video (Automatic mode records on the PC then). */
    @Volatile var pcLinked = false

    private class Frame(val data: ByteArray, val ptsUs: Long, val key: Boolean, val atMs: Long)
    private class Writer(val muxer: MediaMuxer, val track: Int, val name: String, val startedMs: Long, val motion: Boolean,
                         val uri: Uri?, val pfd: ParcelFileDescriptor?)

    private val thread = HandlerThread("camos-clips").also { it.start() }
    private val handler = Handler(thread.looper)
    private var format: MediaFormat? = null
    private val ring = ArrayDeque<Frame>()
    private var ringBytes = 0
    private var writer: Writer? = null
    private var lastMotionMs = 0L
    private var lastPtsUs = -1L
    private var cutPending = false
    private var needKey = true
    private var lastKeyAsk = 0L
    private var lastSpaceCheck = 0L
    private var pausedUntil = 0L
    private var status = Status()
    @Volatile private var closed = false

    init { handler.post { status = status.copy(clips = countClips()); onStatus(status) } }

    /** Degrees clockwise a player must turn the clips (90 when the picture goes to the video chip sideways). */
    @Volatile var turn = 0

    /** The encoder's output format (its SPS/PPS), before the first frame. */
    fun setFormat(f: MediaFormat) = handler.post { format = f }

    /** Something moved (Motion.Detector said so). */
    fun motion() = handler.post { lastMotionMs = now() }

    /** Settings changed (store, manual, motion): close a file that is no longer wanted. */
    fun poke() = handler.post { step(null) }

    /** One encoded picture (Annex-B, as the encoder gave it, without the parameter sets). */
    fun onFrame(data: ByteArray, ptsUs: Long, key: Boolean) {
        if (closed) return
        val f = Frame(data, ptsUs, key, now())
        handler.post { step(f) }
    }

    fun close() {
        closed = true
        handler.post { finish(); thread.quitSafely() }
    }

    private fun now() = android.os.SystemClock.elapsedRealtime()

    private fun step(f: Frame?) {
        val t = now()
        val local = localWanted(store, pcLinked)
        val clip = motionOn && motionClipRunning(lastMotionMs, t)
        val want = local && (manual || clip)
        if (f != null && motionOn && local) pushRing(f)
        else if (!motionOn || !local) { ring.clear(); ringBytes = 0 }

        val w = writer
        if (w != null && !want) { finish(); return }
        if (w != null && f != null) {
            if (t - w.startedMs >= SEGMENT_MS) { cutPending = true; askKey() }
            if (cutPending && f.key) { finish(); cutPending = false }
        }
        if (writer == null && want && f != null) {
            if (t < pausedUntil) return
            val fmt = format ?: return
            val fromRing = !manual && clip && ring.peekFirst()?.key == true
            if (!fromRing && !f.key) { askKey(); return }
            if (!haveSpace(null)) return
            open(fmt, motion = !manual) ?: return
            lastPtsUs = -1
            if (fromRing) { for (r in ring) write(r); return }   // `f` is already the ring's newest frame
        }
        if (f != null && writer != null) {
            write(f)
            if (t - lastSpaceCheck > 30_000) { lastSpaceCheck = t; if (!haveSpace(writer?.name)) finish() }
        }
    }

    private fun pushRing(f: Frame) {
        ring.addLast(f); ringBytes += f.data.size
        // Keep from the newest full picture that is at least PRE_ROLL old.
        val cutAt = ring.indexOfLast { it.key && f.atMs - it.atMs >= PRE_ROLL_MS }
        repeat(maxOf(0, cutAt)) { ring.pollFirst()?.let { ringBytes -= it.data.size } }
        while (ringBytes > RING_MAX_BYTES) ring.pollFirst()?.let { ringBytes -= it.data.size } ?: break
        while (ring.peekFirst()?.key == false) ring.pollFirst()?.let { ringBytes -= it.data.size }
    }

    private fun askKey() {
        val t = now()
        if (t - lastKeyAsk > 1000) { lastKeyAsk = t; requestKeyFrame() }
    }

    private fun write(f: Frame) {
        val w = writer ?: return
        if (f.ptsUs <= lastPtsUs) return   // MediaMuxer needs rising times
        lastPtsUs = f.ptsUs
        try {
            val info = MediaCodec.BufferInfo().apply { set(0, f.data.size, f.ptsUs, if (f.key) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0) }
            w.muxer.writeSampleData(w.track, ByteBuffer.wrap(f.data), info)
        } catch (e: Exception) {
            Log.w(TAG, "write failed: ${e.message}")
            report(error = "Recording stopped: ${e.message ?: "write failed"}")
            finish()
        }
    }

    // ── storage ──

    private fun freeBytes(): Long = try { StatFs(Environment.getExternalStorageDirectory().path).availableBytes } catch (_: Exception) { Long.MAX_VALUE }

    /** Enough room for another clip? Deletes CamOS's oldest clips or pauses, as the customer chose. */
    private fun haveSpace(writing: String?): Boolean {
        val free = freeBytes()
        if (free >= MIN_FREE_BYTES) return true
        if (full == Full.PAUSE) {
            pausedUntil = now() + 30_000
            report(error = "Phone storage is almost full, so recording is paused. Free some space or allow deleting old clips.")
            return false
        }
        val gone = deleteOldest(MIN_FREE_BYTES - free + 200L * 1024 * 1024, writing)
        if (freeBytes() >= MIN_FREE_BYTES) return true
        pausedUntil = now() + 30_000
        report(error = if (gone == 0) "Phone storage is almost full and there are no old CamOS clips to delete. Recording is paused." else "Phone storage is still almost full. Recording is paused.")
        return false
    }

    private fun legacyDir(): File = File(context.getExternalFilesDir(Environment.DIRECTORY_MOVIES), FOLDER).also { it.mkdirs() }

    private fun listClips(): List<Triple<String, Long, Long>> {
        if (Build.VERSION.SDK_INT >= 29) {
            val out = ArrayList<Triple<String, Long, Long>>()
            try {
                context.contentResolver.query(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY),
                    arrayOf(MediaStore.Video.Media.DISPLAY_NAME, MediaStore.Video.Media.SIZE, MediaStore.Video.Media.DATE_ADDED),
                    "${MediaStore.Video.Media.RELATIVE_PATH}=?", arrayOf("${Environment.DIRECTORY_MOVIES}/$FOLDER/"), null)?.use { c ->
                    while (c.moveToNext()) out += Triple(c.getString(0) ?: "", c.getLong(1), c.getLong(2) * 1000)
                }
            } catch (e: Exception) { Log.w(TAG, "list clips: ${e.message}") }
            return out
        }
        return legacyDir().listFiles()?.map { Triple(it.name, it.length(), it.lastModified()) } ?: emptyList()
    }

    private fun countClips() = listClips().count { isOurs(it.first) }

    private fun deleteOldest(need: Long, writing: String?): Int {
        val names = toDelete(listClips(), need, writing)
        var n = 0
        for (name in names) {
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    n += context.contentResolver.delete(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY),
                        "${MediaStore.Video.Media.RELATIVE_PATH}=? AND ${MediaStore.Video.Media.DISPLAY_NAME}=?",
                        arrayOf("${Environment.DIRECTORY_MOVIES}/$FOLDER/", name))
                } else if (File(legacyDir(), name).delete()) n++
                Log.i(TAG, "deleted old clip $name (storage almost full)")
            } catch (e: Exception) { Log.w(TAG, "could not delete $name: ${e.message}") }
        }
        if (n > 0) report(clips = countClips())
        return n
    }

    private fun open(fmt: MediaFormat, motion: Boolean): Writer? {
        val c = Calendar.getInstance()
        val name = fileName(c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH),
            c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE), c.get(Calendar.SECOND), motion)
        return try {
            val w = if (Build.VERSION.SDK_INT >= 29) {
                val cv = ContentValues().apply {
                    put(MediaStore.Video.Media.DISPLAY_NAME, name)
                    put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
                    put(MediaStore.Video.Media.RELATIVE_PATH, "${Environment.DIRECTORY_MOVIES}/$FOLDER")
                    put(MediaStore.Video.Media.IS_PENDING, 1)
                }
                val uri = context.contentResolver.insert(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), cv)
                    ?: throw IllegalStateException("the gallery refused a new file")
                val pfd = context.contentResolver.openFileDescriptor(uri, "w") ?: throw IllegalStateException("could not open the file")
                val m = MediaMuxer(pfd.fileDescriptor, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
                if (turn != 0) m.setOrientationHint(turn)
                val track = m.addTrack(fmt); m.start()
                Writer(m, track, name, now(), motion, uri, pfd)
            } else {
                val m = MediaMuxer(File(legacyDir(), name).path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
                if (turn != 0) m.setOrientationHint(turn)
                val track = m.addTrack(fmt); m.start()
                Writer(m, track, name, now(), motion, null, null)
            }
            writer = w
            Log.i(TAG, "recording $name${if (motion) " (motion)" else ""}")
            status = status.copy(recording = true, motionClip = motion, file = name, sinceMs = System.currentTimeMillis(), error = "")
            onStatus(status)
            w
        } catch (e: Exception) {
            Log.w(TAG, "could not start a clip: ${e.message}")
            pausedUntil = now() + 10_000
            report(error = "Can't record on this phone: ${e.message}")
            null
        }
    }

    private fun finish() {
        val w = writer ?: return
        writer = null
        try { w.muxer.stop() } catch (e: Exception) { Log.w(TAG, "finish ${w.name}: ${e.message}") }
        try { w.muxer.release() } catch (_: Exception) {}
        try { w.pfd?.close() } catch (_: Exception) {}
        if (w.uri != null) try {
            context.contentResolver.update(w.uri, ContentValues().apply { put(MediaStore.Video.Media.IS_PENDING, 0) }, null, null)
        } catch (_: Exception) {}
        Log.i(TAG, "saved ${w.name} (${(now() - w.startedMs) / 1000} s)")
        status = status.copy(recording = false, motionClip = false, file = "", sinceMs = 0L, clips = status.clips + 1)
        onStatus(status)
    }

    private fun report(error: String? = null, clips: Int? = null) {
        status = status.copy(error = error ?: status.error, clips = clips ?: status.clips)
        onStatus(status)
    }
}
