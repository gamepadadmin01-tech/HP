package com.gamepad.camos

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.SurfaceTexture
import android.graphics.Typeface
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLContext
import android.opengl.EGLDisplay
import android.opengl.EGLExt
import android.opengl.EGLSurface
import android.opengl.GLES11Ext
import android.opengl.GLES20
import android.opengl.GLUtils
import android.os.Handler
import android.os.HandlerThread
import android.util.Log
import android.view.Surface
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * The picture engine. The camera no longer draws straight into the video chip; it draws into this, and this draws
 * the finished picture twice: once into the video chip (what the PC gets) and once onto the phone screen.
 *
 *   camera ──► [1] turn upright + crop to the chosen shape + filter + low-light + smoothing ──► one finished frame
 *                     ├──► [2] video chip (MediaCodec), with the CamOS mark for free users
 *                     └──► [3] phone screen (TextureView), fitted, mirrored if the user wants, same mark
 *
 * New word: **OpenGL** is the phone's graphics chip. It does the turning, cropping and filters for almost no battery,
 * because the picture never leaves the graphics memory. Every phone that runs CamOS has it (OpenGL ES 2.0).
 *
 * Turning the picture upright: Android's camera service already turns each camera frame to the phone's natural
 * (upright) screen and mirrors the front camera, and hands us that as the SurfaceTexture's transform matrix (the
 * same thing that makes a TextureView preview look right). So we:
 *   1. apply that matrix (picture is now upright for a phone held in its natural way),
 *   2. undo the mirror if the matrix has one (the PC always gets the true, un-mirrored picture),
 *   3. turn the picture back by the screen's rotation (displayRotation), so it is upright however the phone is held.
 * We read the turn and the mirror from the matrix itself instead of assuming them, so odd phones still come out right.
 */
class GlPipeline(private val appContext: android.content.Context, private val displayRotation: () -> Int, private val onError: (String) -> Unit) {

    companion object {
        private const val TAG = "CamOS-GL"
        /** The graphics chip's name ("Adreno (TM) 618", "Mali-G57", "PowerVR Rogue GE8320"), read once a pipeline
         *  starts. Vision.kt uses it to decide where background blur may run (low-end review, 2026-12-01). */
        @Volatile var gpuName: String = ""; private set
        /** The free-plan mark is deliberately faint (owner: "as transparent as possible"). */
        private const val MARK_ALPHA = 0.28f
        /** Auto-framing never zooms in more than this (digital zoom loses detail beyond ~2×). */
        private const val MAX_FRAME_ZOOM = 2f
        /** The small copy the vision thread looks at, and how often (ms). */
        private const val SMALL_W = 256
        private const val ANALYSE_EVERY_MS = 120L
    }

    // ── what the UI can change at any time (read on the GL thread every frame) ──
    @Volatile var sensorOrientation = 90   // only for the log; the matrix is what counts
    @Volatile var front = false
    @Volatile var look = 0          // 0 none, 1 warm, 2 cool, 3 vivid, 4 black & white, 5 film
    @Volatile var smooth = 0f       // 0 = off … 1 = strongest face smoothing
    @Volatile var lowLight = 0f     // 0 = off … 1 = strongest brightening
    @Volatile var watermark = true
    @Volatile var mirrorPreview = true
    /** Mirror the picture the PC gets, left to right (CamSettings.flipOut). */
    @Volatile var flipOut = false
    /** Phone-only security camera (2026-12-03): gets the same small picture blur uses (RGBA, top row first), about
     *  10 times a second, on this thread. Null = nobody watching for motion. */
    @Volatile var motionTap: ((ByteBuffer, Int, Int) -> Unit)? = null
    @Volatile var fpsLimit = 30
    /** Heat Manager phone savings (they never touch the picture sent to the PC): draw the phone's preview on every
     *  other frame only, or not at all (the screen is covered and dark). */
    @Volatile var previewHalf = false
    @Volatile var previewOff = false
    private var previewTick = 0
    /** Pictures the camera has delivered so far (counted on the picture engine's thread). */
    @Volatile var camFrames = 0
    /** Frames actually drawn for the video chip (after the frame-rate limit). The streamer compares this with the
     *  chosen frame rate (CamStreamer.extrasDoctor, low-end phones 2026-12-01). */
    @Volatile var drawnFrames = 0
    /** How much of each frame's time the drawing takes, smoothed (1 = all of it: the engine can't keep up). */
    @Volatile var busyShare = 0f; private set
    /** Premium: blur everything that isn't a person (strength 0…1 = how soft). */
    @Volatile var blur = false
    @Volatile var blurStrength = 0.6f
    /** Premium: keep the face(s) framed with a gentle zoom (up to MAX_FRAME_ZOOM). */
    @Volatile var autoFrame = false

    // ── background blur + auto-framing (owner, 2026-11-23) ──
    private var vision: Vision? = null
    private var lastAnalyseNs = 0L
    private var smallFbo = 0; private var smallTex = 0; private var smallW = 0; private var smallH = 0
    private var blurA = 0; private var blurATex = 0; private var blurB = 0; private var blurBTex = 0
    private var blurW = 0; private var blurH = 0
    private var compFbo = 0; private var compTex = 0
    private var maskTex = 0; private var maskSeq = -1; private var maskW = 0; private var maskH = 0
    private var blurProg = 0; private var compProg = 0
    /** Auto-framing crop, in the output's clip space of the un-zoomed picture: centre (x, y) and zoom (1 = none). */
    private var cropX = 0f; private var cropY = 0f; private var cropZ = 1f
    private var tgtX = 0f; private var tgtY = 0f; private var tgtZ = 1f
    private var lastFacesAt = 0L; private var lastFaceMs = 0L; private var lastFrameNs = 0L
    /** How far the un-zoomed camera picture reaches past the output edges (≥ 1), from drawCamera. */
    private var coverX = 1f; private var coverY = 1f
    /** For the log: is blur actually being drawn, and the vision cost. */
    @Volatile var blurActive = false; private set
    val visionCostMs: Float get() = vision?.costMs ?: 0f
    val visionOnGpu: Boolean get() = vision?.onGpu == true
    /** Auto-framing's current zoom (1 = none), for the log. */
    val frameZoom: Float get() = cropZ

    private val thread = HandlerThread("camos-gl").also { it.start() }
    private val handler = Handler(thread.looper)
    /** Heat Manager layer 1: performance hints for this thread (PerfHint.kt). */
    private val perf = PerfHint(appContext)
    /** For the log: Android's performance hints are on for the picture engine. */
    val perfHintActive: Boolean get() = perf.active

    private var display: EGLDisplay = EGL14.EGL_NO_DISPLAY
    private var context: EGLContext = EGL14.EGL_NO_CONTEXT
    private var config: EGLConfig? = null
    private var pbuffer: EGLSurface = EGL14.EGL_NO_SURFACE
    private var encSurface: EGLSurface = EGL14.EGL_NO_SURFACE
    private var prevSurface: EGLSurface = EGL14.EGL_NO_SURFACE
    private var prevW = 0
    private var prevH = 0

    private var oesTex = 0
    var cameraTexture: SurfaceTexture? = null; private set
    private var capW = 1280
    private var capH = 720
    private var outW = 1280
    private var outH = 720
    /** Sideways to the video chip (2026-12-05, "compatible with every android device"): some chips only make wide
     *  pictures, so a standing picture is drawn turned a quarter left into a wide encoder and the PC turns it back
     *  (hello rotate = 1). outW × outH stays the upright picture; only pass [2] is turned. */
    private var encTurn = false
    private var turnNow = false
    private var fbo = 0
    private var fboTex = 0
    private var wmTex = 0
    private var wmW = 1
    private var wmH = 1

    private var camProg = 0
    private var blitProg = 0
    private val stMatrix = FloatArray(16)
    private var lastSentNs = 0L
    private var released = false

    private val quad: FloatBuffer = floatBuf(floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f))
    private val quadTex: FloatBuffer = floatBuf(floatArrayOf(0f, 0f, 1f, 0f, 0f, 1f, 1f, 1f))

    /**
     * Set up for one stream. `encoder` is the video chip's input. Returns the camera's target (a SurfaceTexture
     * sized cap×cap) once ready, or null if the graphics chip refused.
     */
    fun start(outW: Int, outH: Int, capW: Int, capH: Int, encoder: Surface, sideways: Boolean = false): SurfaceTexture? {
        val done = CountDownLatch(1)
        var result: SurfaceTexture? = null
        handler.post {
            try {
                this.outW = outW; this.outH = outH; this.capW = capW; this.capH = capH; this.encTurn = sideways
                initEgl()
                encSurface = EGL14.eglCreateWindowSurface(display, config, encoder, intArrayOf(EGL14.EGL_NONE), 0)
                check(encSurface != EGL14.EGL_NO_SURFACE) { "encoder surface" }
                makeCurrent(encSurface)
                if (gpuName.isEmpty()) gpuName = try { GLES20.glGetString(GLES20.GL_RENDERER) ?: "" } catch (_: Exception) { "" }
                camProg = program(VS_CAM, FS_CAM)
                blitProg = program(VS_BLIT, FS_BLIT)
                oesTex = genTex(GLES11Ext.GL_TEXTURE_EXTERNAL_OES)
                makeFbo()
                makeWatermark()
                val st = SurfaceTexture(oesTex)
                st.setDefaultBufferSize(capW, capH)
                st.setOnFrameAvailableListener({ drawFrame() }, handler)
                cameraTexture = st
                result = st
            } catch (e: Throwable) {
                Log.e(TAG, "start failed", e)
                onError("The phone's graphics chip refused to start (${e.message}).")
            }
            done.countDown()
        }
        done.await(3, TimeUnit.SECONDS)
        return result
    }

    /** Where the phone screen preview goes; null removes it (app hidden, view gone). */
    fun setPreview(st: SurfaceTexture?, w: Int, h: Int) = handler.post {
        if (released || display == EGL14.EGL_NO_DISPLAY) return@post
        if (prevSurface != EGL14.EGL_NO_SURFACE) {
            makeCurrent(pbuffer)
            EGL14.eglDestroySurface(display, prevSurface)
            prevSurface = EGL14.EGL_NO_SURFACE
        }
        if (st != null) {
            prevSurface = try { EGL14.eglCreateWindowSurface(display, config, st, intArrayOf(EGL14.EGL_NONE), 0) } catch (_: Exception) { EGL14.EGL_NO_SURFACE }
            prevW = w; prevH = h
        }
    }

    fun previewResized(w: Int, h: Int) = handler.post { prevW = w; prevH = h }

    /** The camera changed lens and picture size (the output size stays the same). */
    fun setCaptureSize(w: Int, h: Int) {
        val done = CountDownLatch(1)
        handler.post { capW = w; capH = h; cameraTexture?.setDefaultBufferSize(w, h); done.countDown() }
        done.await(1, TimeUnit.SECONDS)
    }

    /** Tear everything down. The thread stays alive only until this finishes. */
    fun release() {
        val done = CountDownLatch(1)
        handler.post {
            released = true
            perf.close()
            try {
                cameraTexture?.setOnFrameAvailableListener(null)
                cameraTexture?.release()
                cameraTexture = null
                if (display != EGL14.EGL_NO_DISPLAY) {
                    EGL14.eglMakeCurrent(display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
                    for (s in listOf(encSurface, prevSurface, pbuffer)) if (s != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(display, s)
                    EGL14.eglDestroyContext(display, context)
                    EGL14.eglReleaseThread()
                    EGL14.eglTerminate(display)
                }
            } catch (_: Exception) {}
            display = EGL14.EGL_NO_DISPLAY
            done.countDown()
        }
        done.await(2, TimeUnit.SECONDS)
        vision?.close()
        vision = null
        thread.quitSafely()
    }

    // ───────────────────────── drawing ─────────────────────────

    private fun drawFrame() {
        if (released) return
        val st = cameraTexture ?: return
        try {
            makeCurrent(encSurface)
            st.updateTexImage()
            st.getTransformMatrix(stMatrix)
            val ts = st.timestamp
            // Every picture the camera delivers, before the frame-rate limit below: this is what the camera really
            // gives (the streamer compares it with the frame rate asked for, and tries another camera mode if short).
            camFrames++
            // Hold to the chosen frame rate even if the camera runs faster.
            val interval = 1_000_000_000L / max(1, fpsLimit)
            if (lastSentNs != 0L && ts - lastSentNs < interval * 3 / 4) return
            lastSentNs = ts
            val workStart = System.nanoTime()
            perf.start(interval)

            // Auto-framing: glide toward the latest face framing before drawing this frame.
            val nowNs = System.nanoTime()
            val dt = if (lastFrameNs == 0L) 0.033f else ((nowNs - lastFrameNs) / 1e9f).coerceIn(0f, 0.2f)
            lastFrameNs = nowNs
            updateFraming(dt)

            // [1] camera → finished frame (fbo)
            GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, fbo)
            GLES20.glViewport(0, 0, outW, outH)
            drawCamera()
            GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)

            // Background blur / auto-framing: hand a small copy to the vision thread now and then, and blur with
            // the latest person mask.
            var finished = fboTex
            if (blur || autoFrame || motionTap != null) maybeAnalyse(nowNs)
            blurActive = false
            if (blur) {
                val m = vision?.mask
                if (m != null) { uploadMask(m); finished = blurComposite(); blurActive = true }
            }

            // [2] finished frame → video chip (turned a quarter left into a wide encoder when sideways)
            if (encTurn) GLES20.glViewport(0, 0, outH, outW) else GLES20.glViewport(0, 0, outW, outH)
            GLES20.glClearColor(0f, 0f, 0f, 1f)
            GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
            turnNow = encTurn
            blit(finished, -1f, -1f, 1f, 1f, flipX = false, flipY = false, alpha = 1f)
            if (watermark) drawMark(-1f, -1f, 1f, 1f, outH)
            turnNow = false
            EGLExt.eglPresentationTimeANDROID(display, encSurface, ts)
            EGL14.eglSwapBuffers(display, encSurface)

            // [3] finished frame → phone screen, fitted inside the view with the same shape the PC gets
            previewTick++
            // Half speed only from 60 fps (preview 60 → 30). 2026-12-05 (owner: "why the preview in the phone is laggy"):
            // at a 30 fps stream the heat saver halved the preview to 15 fps, which looks broken. 30 stays 30.
            val halve = previewHalf && fpsLimit >= 50
            val drawPreview = !previewOff && (!halve || previewTick % 2 == 0)
            if (drawPreview && prevSurface != EGL14.EGL_NO_SURFACE && prevW > 0 && prevH > 0) {
                makeCurrent(prevSurface)
                EGL14.eglSwapInterval(display, 0)
                GLES20.glViewport(0, 0, prevW, prevH)
                GLES20.glClearColor(0f, 0f, 0f, 1f)
                GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
                val k = min(prevW.toFloat() / outW, prevH.toFloat() / outH)
                val hx = outW * k / prevW
                val hy = outH * k / prevH
                // The preview keeps its own rule (front camera shown like a mirror, if chosen) whatever the PC gets.
                blit(finished, -hx, -hy, hx, hy, flipX = (front && mirrorPreview) != flipOut, flipY = false, alpha = 1f)
                if (watermark) drawMark(-hx, -hy, hx, hy, (outH * k).toInt())
                EGL14.eglSwapBuffers(display, prevSurface)
            }
            val work = System.nanoTime() - workStart
            drawnFrames++
            busyShare += ((work.toFloat() / interval) - busyShare) * 0.1f
            perf.report(work, interval)
        } catch (e: Throwable) {
            Log.w(TAG, "frame failed", e)
        }
    }

    private fun drawCamera() {
        GLES20.glUseProgram(camProg)
        // What Android's matrix already did: a quarter turn swaps the picture's width and height, and a mirror shows
        // up as a positive determinant (a plain SurfaceTexture matrix has a vertical flip, so its determinant is −1).
        val m = stMatrix
        val quarterTurned = abs(m[0]) < 0.5f
        val mirrored = m[0] * m[5] - m[1] * m[4] > 0f
        val natW = if (quarterTurned) capH else capW
        val natH = if (quarterTurned) capW else capH
        // Turn back by the screen rotation: counter-clockwise on screen (as Android's own Camera2 sample does).
        val disp = displayRotation()
        val r = Math.toRadians(disp.toDouble())
        val c = cos(r).toFloat(); val s = sin(r).toFloat()
        val sideways = disp == 90 || disp == 270
        val rx = if (sideways) natH else natW
        val ry = if (sideways) natW else natH
        // Scale so the picture fills the output without stretching (the overflow is cropped).
        val k = max(outW.toFloat() / rx, outH.toFloat() / ry)
        val sx = rx * k / outW
        val sy = ry * k / outH
        coverX = sx; coverY = sy
        GLES20.glUniform3f(uni(camProg, "uCrop"), cropX, cropY, cropZ)
        GLES20.glUniformMatrix2fv(uni(camProg, "uRot"), 1, false, floatArrayOf(c, s, -s, c), 0)
        GLES20.glUniform2f(uni(camProg, "uScale"), sx, sy)
        GLES20.glUniform1f(uni(camProg, "uFlipX"), if (mirrored) -1f else 1f)
        GLES20.glUniform1f(uni(camProg, "uOutFlip"), if (flipOut) -1f else 1f)
        GLES20.glUniformMatrix4fv(uni(camProg, "uSt"), 1, false, stMatrix, 0)
        GLES20.glUniform1i(uni(camProg, "uLook"), look)
        GLES20.glUniform1f(uni(camProg, "uSmooth"), smooth)
        GLES20.glUniform1f(uni(camProg, "uLift"), lowLight)
        GLES20.glUniform2f(uni(camProg, "uTexel"), 1f / capW, 1f / capH)
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, oesTex)
        GLES20.glUniform1i(uni(camProg, "uTex"), 0)
        drawQuad(camProg)
    }

    /** The CamOS mark: bottom-right corner of the picture rectangle (clip coordinates), ~4.5 % of its height, faint.
     *  The rectangle always has the output's shape, so its width in pixels is pixelsHigh × outW / outH. */
    private fun drawMark(x0: Float, y0: Float, x1: Float, y1: Float, pixelsHigh: Int) {
        val rectPxH = max(1f, pixelsHigh.toFloat())
        val rectPxW = rectPxH * outW / outH
        val markPxH = rectPxH * 0.045f
        val markPxW = markPxH * wmW / wmH
        val marginPx = markPxH * 0.6f
        val right = x1 - (x1 - x0) * marginPx / rectPxW
        val left = right - (x1 - x0) * markPxW / rectPxW
        val bottom = y0 + (y1 - y0) * marginPx / rectPxH
        val top = bottom + (y1 - y0) * markPxH / rectPxH
        GLES20.glEnable(GLES20.GL_BLEND)
        GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE_MINUS_SRC_ALPHA)
        blit(wmTex, left, bottom, right, top, flipX = false, flipY = true, alpha = MARK_ALPHA)
        GLES20.glDisable(GLES20.GL_BLEND)
    }

    private fun blit(tex: Int, x0: Float, y0: Float, x1: Float, y1: Float, flipX: Boolean, flipY: Boolean, alpha: Float) {
        GLES20.glUseProgram(blitProg)
        GLES20.glUniform4f(uni(blitProg, "uRect"), x0, y0, x1, y1)
        GLES20.glUniform2f(uni(blitProg, "uFlip"), if (flipX) 1f else 0f, if (flipY) 1f else 0f)
        GLES20.glUniform1f(uni(blitProg, "uAlpha"), alpha)
        GLES20.glUniform1f(uni(blitProg, "uTurn"), if (turnNow) 1f else 0f)
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex)
        GLES20.glUniform1i(uni(blitProg, "uTex"), 0)
        drawQuad(blitProg)
    }

    // Uniform / attribute locations, looked up once per program instead of every frame (low-end review 2026-12-01:
    // ~20 driver calls a frame for names that never change). Program ids are only valid in this pipeline's context.
    private val uniCache = HashMap<Int, HashMap<String, Int>>()
    private val attrCache = HashMap<Int, HashMap<String, Int>>()
    private fun uni(prog: Int, name: String): Int =
        uniCache.getOrPut(prog) { HashMap() }.getOrPut(name) { GLES20.glGetUniformLocation(prog, name) }
    private fun attr(prog: Int, name: String): Int =
        attrCache.getOrPut(prog) { HashMap() }.getOrPut(name) { GLES20.glGetAttribLocation(prog, name) }

    private fun drawQuad(prog: Int) {
        val aPos = attr(prog, "aPos")
        val aTex = attr(prog, "aTex")
        GLES20.glEnableVertexAttribArray(aPos)
        GLES20.glVertexAttribPointer(aPos, 2, GLES20.GL_FLOAT, false, 0, quad)
        GLES20.glEnableVertexAttribArray(aTex)
        GLES20.glVertexAttribPointer(aTex, 2, GLES20.GL_FLOAT, false, 0, quadTex)
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
        GLES20.glDisableVertexAttribArray(aPos)
        GLES20.glDisableVertexAttribArray(aTex)
    }

    // ───────────────────────── auto-framing ─────────────────────────

    /**
     * Glide the crop toward the latest face framing. Faces come from the vision thread in the small copy's
     * coordinates (which already include the crop of that moment), so they are mapped back to the un-zoomed picture
     * first. Head and shoulders: the face takes about 28 % of the height and sits a little above the middle. A
     * dead zone keeps the picture still for small movements; with no face for 2.5 s it zooms back out.
     */
    private fun updateFraming(dt: Float) {
        val nowMs = android.os.SystemClock.elapsedRealtime()
        if (!autoFrame) {
            tgtX = 0f; tgtY = 0f; tgtZ = 1f
        } else {
            val f = vision?.faces
            if (f != null && f.atMs != lastFacesAt) {
                lastFacesAt = f.atMs
                val t = Framing.target(f.boxes, f.crop[0], f.crop[1], f.crop[2], MAX_FRAME_ZOOM)
                if (t != null) {
                    if (Framing.worthMoving(floatArrayOf(tgtX, tgtY, tgtZ), t)) { tgtX = t[0]; tgtY = t[1]; tgtZ = t[2] }
                    lastFaceMs = nowMs
                }
            }
            if (nowMs - lastFaceMs > 2500) { tgtX = 0f; tgtY = 0f; tgtZ = 1f }
        }
        val a = 1f - kotlin.math.exp(-dt / 0.45f)
        cropZ += (tgtZ - cropZ) * a
        cropX += (tgtX - cropX) * a
        cropY += (tgtY - cropY) * a
        // Never show past the edge of the camera picture.
        val c = Framing.clampCentre(cropX, cropY, cropZ, coverX, coverY)
        cropX = c[0]; cropY = c[1]
    }

    // ───────────────────────── vision (blur mask + faces) ─────────────────────────

    /** About 10 times a second, if the vision thread is free: draw a small upright copy and hand it over. */
    private fun maybeAnalyse(nowNs: Long) {
        if (nowNs - lastAnalyseNs < ANALYSE_EVERY_MS * 1_000_000L) return
        // Blur / auto-framing need the vision thread free; motion detection only needs the picture.
        val v = if (blur || autoFrame) vision ?: Vision(appContext).also { vision = it } else null
        val visionFree = v?.idle() == true
        val tap = motionTap
        if (!visionFree && tap == null) return
        lastAnalyseNs = nowNs
        if (smallFbo == 0) {
            smallW = SMALL_W
            smallH = (SMALL_W * outH / outW) and 1.inv()
            val (f, t) = targetFbo(smallW, smallH); smallFbo = f; smallTex = t
        }
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, smallFbo)
        GLES20.glViewport(0, 0, smallW, smallH)
        blit(fboTex, -1f, -1f, 1f, 1f, flipX = false, flipY = true, alpha = 1f)   // flipped: read back top row first
        val buf = ByteBuffer.allocateDirect(smallW * smallH * 4).order(ByteOrder.nativeOrder())
        GLES20.glReadPixels(0, 0, smallW, smallH, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, buf)
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
        try { tap?.invoke(buf, smallW, smallH) } catch (e: Exception) { Log.w(TAG, "motion check failed: ${e.message}") }
        if (visionFree) v?.submit(buf, smallW, smallH, wantMask = blur, wantFaces = autoFrame, crop = floatArrayOf(cropX, cropY, cropZ))
    }

    private fun uploadMask(m: Vision.Mask) {
        if (m.seq == maskSeq) return
        maskSeq = m.seq
        if (maskTex == 0) maskTex = genTex(GLES20.GL_TEXTURE_2D)
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, maskTex)
        GLES20.glPixelStorei(GLES20.GL_UNPACK_ALIGNMENT, 1)
        GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_LUMINANCE, m.w, m.h, 0, GLES20.GL_LUMINANCE, GLES20.GL_UNSIGNED_BYTE, ByteBuffer.wrap(m.bytes))
        GLES20.glPixelStorei(GLES20.GL_UNPACK_ALIGNMENT, 4)
        maskW = m.w; maskH = m.h
    }

    /**
     * Blur the background: shrink the finished frame to a quarter, soften it with a Gaussian blur (once or twice,
     * by strength), then mix sharp (person) and soft (everything else) using the mask. All on the graphics chip.
     */
    private fun blurComposite(): Int {
        if (blurProg == 0) {
            blurProg = program(VS_BLIT, FS_BLUR)
            compProg = program(VS_BLIT, FS_COMP)
            blurW = max(2, outW / 4); blurH = max(2, outH / 4)
            targetFbo(blurW, blurH).let { (f, t) -> blurA = f; blurATex = t }
            targetFbo(blurW, blurH).let { (f, t) -> blurB = f; blurBTex = t }
            targetFbo(outW, outH).let { (f, t) -> compFbo = f; compTex = t }
        }
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, blurA)
        GLES20.glViewport(0, 0, blurW, blurH)
        blit(fboTex, -1f, -1f, 1f, 1f, flipX = false, flipY = false, alpha = 1f)
        val spread = 1f + 1.5f * blurStrength.coerceIn(0f, 1f)
        val passes = if (blurStrength > 0.5f) 2 else 1
        repeat(passes) {
            blurPass(blurATex, blurB, spread / blurW, 0f)
            blurPass(blurBTex, blurA, 0f, spread / blurH)
        }
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, compFbo)
        GLES20.glViewport(0, 0, outW, outH)
        GLES20.glUseProgram(compProg)
        GLES20.glUniform4f(uni(compProg, "uRect"), -1f, -1f, 1f, 1f)
        GLES20.glUniform2f(uni(compProg, "uFlip"), 0f, 0f)
        bindTex(compProg, "uSharp", 0, fboTex)
        bindTex(compProg, "uBlur", 1, blurATex)
        bindTex(compProg, "uMask", 2, maskTex)
        drawQuad(compProg)
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
        return compTex
    }

    private fun blurPass(src: Int, dst: Int, dx: Float, dy: Float) {
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, dst)
        GLES20.glViewport(0, 0, blurW, blurH)
        GLES20.glUseProgram(blurProg)
        GLES20.glUniform4f(uni(blurProg, "uRect"), -1f, -1f, 1f, 1f)
        GLES20.glUniform2f(uni(blurProg, "uFlip"), 0f, 0f)
        GLES20.glUniform2f(uni(blurProg, "uStep"), dx, dy)
        bindTex(blurProg, "uTex", 0, src)
        drawQuad(blurProg)
    }

    private fun bindTex(prog: Int, name: String, unit: Int, tex: Int) {
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0 + unit)
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex)
        GLES20.glUniform1i(uni(prog, name), unit)
    }

    /** An off-screen picture of w×h to draw into: (framebuffer, texture). */
    private fun targetFbo(w: Int, h: Int): Pair<Int, Int> {
        val tex = genTex(GLES20.GL_TEXTURE_2D)
        GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, w, h, 0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, null)
        val f = IntArray(1)
        GLES20.glGenFramebuffers(1, f, 0)
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, f[0])
        GLES20.glFramebufferTexture2D(GLES20.GL_FRAMEBUFFER, GLES20.GL_COLOR_ATTACHMENT0, GLES20.GL_TEXTURE_2D, tex, 0)
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
        return f[0] to tex
    }

    // ───────────────────────── setup helpers ─────────────────────────

    private fun initEgl() {
        display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
        val v = IntArray(2)
        check(EGL14.eglInitialize(display, v, 0, v, 1)) { "eglInitialize" }
        val attribs = intArrayOf(
            EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8,
            EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT,
            EGL14.EGL_SURFACE_TYPE, EGL14.EGL_WINDOW_BIT or EGL14.EGL_PBUFFER_BIT,
            0x3142, 1, // EGL_RECORDABLE_ANDROID: allowed to draw into the video chip
            EGL14.EGL_NONE)
        val configs = arrayOfNulls<EGLConfig>(1)
        val n = IntArray(1)
        check(EGL14.eglChooseConfig(display, attribs, 0, configs, 0, 1, n, 0) && n[0] > 0) { "eglChooseConfig" }
        config = configs[0]
        context = EGL14.eglCreateContext(display, config, EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE), 0)
        check(context != EGL14.EGL_NO_CONTEXT) { "eglCreateContext" }
        pbuffer = EGL14.eglCreatePbufferSurface(display, config, intArrayOf(EGL14.EGL_WIDTH, 1, EGL14.EGL_HEIGHT, 1, EGL14.EGL_NONE), 0)
    }

    private fun makeCurrent(s: EGLSurface) {
        EGL14.eglMakeCurrent(display, s, s, context)
    }

    private fun genTex(target: Int): Int {
        val t = IntArray(1)
        GLES20.glGenTextures(1, t, 0)
        GLES20.glBindTexture(target, t[0])
        GLES20.glTexParameteri(target, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
        GLES20.glTexParameteri(target, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
        GLES20.glTexParameteri(target, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
        GLES20.glTexParameteri(target, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
        return t[0]
    }

    private fun makeFbo() {
        fboTex = genTex(GLES20.GL_TEXTURE_2D)
        GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, outW, outH, 0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, null)
        val f = IntArray(1)
        GLES20.glGenFramebuffers(1, f, 0)
        fbo = f[0]
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, fbo)
        GLES20.glFramebufferTexture2D(GLES20.GL_FRAMEBUFFER, GLES20.GL_COLOR_ATTACHMENT0, GLES20.GL_TEXTURE_2D, fboTex, 0)
        check(GLES20.glCheckFramebufferStatus(GLES20.GL_FRAMEBUFFER) == GLES20.GL_FRAMEBUFFER_COMPLETE) { "framebuffer" }
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
    }

    /** "CamOS" in white with a soft shadow, drawn once into a texture (premultiplied alpha). */
    private fun makeWatermark() {
        val textPx = 64f
        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = textPx
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            setShadowLayer(4f, 0f, 1f, Color.argb(90, 0, 0, 0))   // just enough to read on a white wall
        }
        val label = "CamOS"
        val w = (p.measureText(label) + 24).toInt()
        val h = (textPx * 1.4f).toInt()
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        Canvas(bmp).drawText(label, 12f, textPx * 1.05f, p)
        wmTex = genTex(GLES20.GL_TEXTURE_2D)
        GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, bmp, 0)
        wmW = w; wmH = h
        bmp.recycle()
    }

    private fun program(vs: String, fs: String): Int {
        fun shader(type: Int, src: String): Int {
            val s = GLES20.glCreateShader(type)
            GLES20.glShaderSource(s, src)
            GLES20.glCompileShader(s)
            val ok = IntArray(1)
            GLES20.glGetShaderiv(s, GLES20.GL_COMPILE_STATUS, ok, 0)
            check(ok[0] != 0) { "shader: " + GLES20.glGetShaderInfoLog(s) }
            return s
        }
        val p = GLES20.glCreateProgram()
        GLES20.glAttachShader(p, shader(GLES20.GL_VERTEX_SHADER, vs))
        GLES20.glAttachShader(p, shader(GLES20.GL_FRAGMENT_SHADER, fs))
        GLES20.glLinkProgram(p)
        val ok = IntArray(1)
        GLES20.glGetProgramiv(p, GLES20.GL_LINK_STATUS, ok, 0)
        check(ok[0] != 0) { "link: " + GLES20.glGetProgramInfoLog(p) }
        return p
    }

    private fun floatBuf(a: FloatArray): FloatBuffer =
        ByteBuffer.allocateDirect(a.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().apply { put(a); position(0) }
}

private const val VS_CAM = """
attribute vec2 aPos;
attribute vec2 aTex;
uniform mat4 uSt;
uniform mat2 uRot;
uniform vec2 uScale;
uniform float uFlipX;
uniform float uOutFlip;
uniform vec3 uCrop;
varying vec2 vTex;
void main() {
    vec2 p = (uRot * vec2(aPos.x * uFlipX, aPos.y)) * uScale;
    p.x *= uOutFlip;                // mirror the upright picture left to right (before the crop, so auto-framing follows)
    p = (p - uCrop.xy) * uCrop.z;   // auto-framing: zoom uCrop.z around (uCrop.x, uCrop.y)
    gl_Position = vec4(p, 0.0, 1.0);
    vTex = (uSt * vec4(aTex, 0.0, 1.0)).xy;
}
"""

// Filters. Looks are simple colour maths; face smoothing is an edge-keeping blur (it softens skin but keeps eyes,
// hair and outlines sharp, because pixels that differ a lot from the centre get almost no weight); low-light lifts
// the shadows more than the highlights.
private const val FS_CAM = """
#extension GL_OES_EGL_image_external : require
precision mediump float;
varying vec2 vTex;
uniform samplerExternalOES uTex;
uniform int uLook;
uniform float uSmooth;
uniform float uLift;
uniform vec2 uTexel;
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 sat(vec3 c, float s) { return mix(vec3(luma(c)), c, s); }
void main() {
    vec3 c = texture2D(uTex, vTex).rgb;
    if (uSmooth > 0.0) {
        vec3 sum = c;
        float wsum = 1.0;
        float r = 1.5 + 3.0 * uSmooth;
        for (int i = 0; i < 12; i++) {
            float a = float(i) * 0.5235988;
            float ring = (i < 6) ? 1.0 : 2.0;
            vec2 o = vec2(cos(a + ring * 0.26), sin(a + ring * 0.26)) * uTexel * r * ring;
            vec3 s = texture2D(uTex, vTex + o).rgb;
            vec3 d = s - c;
            float w = exp(-dot(d, d) * 90.0);
            sum += s * w;
            wsum += w;
        }
        c = mix(c, sum / wsum, 0.35 + 0.6 * uSmooth);
    }
    if (uLift > 0.0) {
        c = pow(max(c, 0.0), vec3(1.0 / (1.0 + 0.9 * uLift)));
        c *= 1.0 + 0.15 * uLift;
    }
    if (uLook == 1) { c = c * vec3(1.07, 1.0, 0.88) + vec3(0.02, 0.01, 0.0); }
    else if (uLook == 2) { c = c * vec3(0.9, 0.99, 1.1); }
    else if (uLook == 3) { c = sat((c - 0.5) * 1.08 + 0.5, 1.35); }
    else if (uLook == 4) { float l = luma(c); c = vec3(clamp((l - 0.5) * 1.12 + 0.5, 0.0, 1.0)); }
    else if (uLook == 5) { c = sat(c, 0.82); c = mix(c, vec3(luma(c)) * vec3(1.07, 0.99, 0.86), 0.18); c = c * 0.9 + 0.06; }
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
"""

private const val VS_BLIT = """
attribute vec2 aPos;
attribute vec2 aTex;
uniform vec4 uRect;
uniform vec2 uFlip;
uniform float uTurn;
varying vec2 vTex;
void main() {
    vec2 p = mix(uRect.xy, uRect.zw, aPos * 0.5 + 0.5);
    if (uTurn > 0.5) p = vec2(-p.y, p.x);   // a quarter turn left: the top of the picture lands on the left edge
    gl_Position = vec4(p, 0.0, 1.0);
    vTex = vec2(uFlip.x > 0.5 ? 1.0 - aTex.x : aTex.x, uFlip.y > 0.5 ? 1.0 - aTex.y : aTex.y);
}
"""

private const val FS_BLIT = """
precision mediump float;
varying vec2 vTex;
uniform sampler2D uTex;
uniform float uAlpha;
void main() { gl_FragColor = texture2D(uTex, vTex) * uAlpha; }
"""

// A 9-tap Gaussian blur along uStep, using the graphics chip's free in-between sampling (5 reads for 9 taps).
private const val FS_BLUR = """
precision mediump float;
varying vec2 vTex;
uniform sampler2D uTex;
uniform vec2 uStep;
void main() {
    vec4 c = texture2D(uTex, vTex) * 0.2270270;
    c += (texture2D(uTex, vTex + uStep * 1.3846154) + texture2D(uTex, vTex - uStep * 1.3846154)) * 0.3162162;
    c += (texture2D(uTex, vTex + uStep * 3.2307692) + texture2D(uTex, vTex - uStep * 3.2307692)) * 0.0702703;
    gl_FragColor = c;
}
"""

// Sharp where the mask says "person", soft elsewhere, with a soft edge. The mask's top row is row 0 (it came from a
// top-first read-back), hence the flipped lookup.
private const val FS_COMP = """
precision mediump float;
varying vec2 vTex;
uniform sampler2D uSharp;
uniform sampler2D uBlur;
uniform sampler2D uMask;
void main() {
    vec3 s = texture2D(uSharp, vTex).rgb;
    vec3 b = texture2D(uBlur, vTex).rgb;
    float m = texture2D(uMask, vec2(vTex.x, 1.0 - vTex.y)).r;
    float person = smoothstep(0.3, 0.8, m);
    gl_FragColor = vec4(mix(b, s, person), 1.0);
}
"""
