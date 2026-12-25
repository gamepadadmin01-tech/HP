package com.gamepad.client

import android.annotation.SuppressLint
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.PerformanceHintManager
import android.util.Log
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import androidx.annotation.RequiresApi
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * The pad's touches on their own thread (2026-12-23).
 *
 * Android hands a window its touches on the thread that made the window. The app's own window belongs to the main
 * thread, which also draws the page, so a finger that lands while a frame is being drawn waits for it. Measured on the
 * owner's phone: about 5 ms for a normal press, and 60-79 ms for the let-go of the first press after a pause.
 *
 * So while a controller is open, an empty, see-through, full-screen window made by the "touch" thread lies on top of the
 * page and takes the fingers. It draws nothing and says so (requestTransparentRegion), so the screen skips it and it
 * costs no drawing time. NativeInputEngine decides what each finger does, exactly as before; a finger the pad does not
 * want (BACK, GYRO, an empty spot) is handed on to the page.
 *
 * The old touch layer inside the app's own window stays where it was, under this one. Whenever this window is not there
 * (not up yet, app paused, a phone that refuses it) touches simply reach that layer, as they always did.
 *
 * The window must be gone before the activity stops: older Android versions stop every window of the app from the main
 * thread and crash on one that belongs to another thread. That is why pausing waits for removeNow().
 */
internal class TouchWindow(
    private val activity: MainActivity,
    // Not named "handler": a View has a `handler` of its own, which is null once it is off the screen. Inside Root that one
    // won, and the app crashed when it was left with a controller open (his phone, 2026-12-24, code 85).
    private val touchHandler: Handler,
    private val onTouch: (View, MotionEvent) -> Boolean        // the pad; false = not mine
) {
    private var root: Root? = null                             // touch thread only

    /** UI thread. Put the window up, or keep the one that is waiting to close. */
    fun show() {
        val app = activity.window
        val token = app.decorView.windowToken ?: return        // the app itself is not on screen yet
        val like = WindowManager.LayoutParams().apply { copyFrom(app.attributes) }
        touchHandler.post {
            val up = root
            if (up != null) up.reopen() else add(token, like)
        }
    }

    /** Any thread. The controller closed. A finger still down keeps the window until it lifts, so its touch ends properly. */
    fun hide() { touchHandler.post { root?.close() } }

    /** UI thread. The window is gone when this returns. */
    fun removeNow() {
        val done = CountDownLatch(1)
        if (!touchHandler.post { remove(); done.countDown() }) return
        try {
            if (!done.await(1, TimeUnit.SECONDS)) Log.w("GPM", "touch window: still there after 1 s")
        } catch (e: InterruptedException) { Thread.currentThread().interrupt() }
    }

    /** Any thread. The page may have moved: lay the two touch layers over it again. */
    fun align() { touchHandler.post { root?.align() } }

    private fun add(appToken: IBinder, like: WindowManager.LayoutParams) {
        val up = Root()
        val lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_PANEL,          // attached to the app's window, laid out over all of it
            // Not focusable: the back key, the keyboard and the hidden system bars stay with the app's own window.
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_SPLIT_TOUCH,
            PixelFormat.TRANSLUCENT
        ).apply {
            token = appToken
            title = "GamepadOS touch"
            gravity = Gravity.TOP or Gravity.START
            // The same screen mode as the app's window, so this one can never pull the screen to another refresh rate.
            preferredDisplayModeId = like.preferredDisplayModeId
            preferredRefreshRate = like.preferredRefreshRate
            if (Build.VERSION.SDK_INT >= 28) layoutInDisplayCutoutMode = like.layoutInDisplayCutoutMode
            if (Build.VERSION.SDK_INT >= 30) fitInsetsTypes = 0          // reach under the system bars, like the page does
        }
        try {
            activity.windowManager.addView(up, lp)
            up.requestTransparentRegion(up.getChildAt(0))                // nothing to draw: the screen can skip this window
            root = up
            hurry()
            Log.i("GPM", "touch window up")
        } catch (e: Exception) {
            Log.w("GPM", "touch window refused, touches stay on the main thread", e)
        }
    }

    /** A touch must not wait for a processor core either. Measured on the owner's phone, a typical press left it 2.4 ms after
     *  Android delivered it before all this, 3.3 ms with this window alone and 0.9 ms with these two. Every time the window
     *  comes up, because Android may hand the thread other cores while the app is in the background. */
    private fun hurry() {
        val cores = activity.fastTouchThread()                          // fast cores only, and it sends its packets itself
        if (Build.VERSION.SDK_INT >= 31) hint = TouchHint.open(activity)
        Log.i("GPM", "touch thread: cores=$cores hint=${hint != null}")
    }
    private var hint: TouchHint? = null                        // touch thread only; none before Android 12

    private fun remove() {
        val up = root ?: return
        root = null
        if (Build.VERSION.SDK_INT >= 31) { hint?.close(); hint = null }
        try {
            activity.windowManager.removeViewImmediate(up)
            Log.i("GPM", "touch window gone")
        } catch (e: Exception) { Log.w("GPM", "touch window removal failed", e) }
    }

    @SuppressLint("ViewConstructor")
    private inner class Root : FrameLayout(activity) {
        private val pad = PadLayer()
        private var fingersDown = false
        private var closing = false

        init {
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
            // The page's stand-in below, the pad on top: Android offers each finger to the pad first and gives the ones it
            // declines to the page, finger by finger, exactly as it does with the two real views in the app's own window.
            addView(PageLayer()); addView(pad)
        }

        fun reopen() { closing = false; pad.visibility = View.VISIBLE }

        fun close() {
            if (!fingersDown) { remove(); return }
            closing = true
            pad.visibility = View.GONE                           // new fingers belong to the page from now on
        }

        override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
            val began = System.nanoTime()
            if (ev.actionMasked == MotionEvent.ACTION_DOWN) fingersDown = true
            val handled = super.dispatchTouchEvent(ev)
            if (Build.VERSION.SDK_INT >= 31) hint?.took(System.nanoTime() - began)
            if (ev.actionMasked == MotionEvent.ACTION_UP || ev.actionMasked == MotionEvent.ACTION_CANCEL) {
                fingersDown = false
                if (closing) touchHandler.post { if (closing && !fingersDown) remove() }
            }
            return handled
        }

        override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
            super.onLayout(changed, l, t, r, b)
            align()
        }

        /** Both layers must lie exactly over the page, or a press would land beside its button. The window and the page
         *  both fill the screen, so normally nothing changes here; this is for a phone that lays the two out differently. */
        fun align() {
            val here = IntArray(2); getLocationOnScreen(here)
            activity.runOnUiThread {
                val page = activity.pageView() ?: return@runOnUiThread
                if (page.width == 0 || page.height == 0) return@runOnUiThread
                val there = IntArray(2); page.getLocationOnScreen(there)
                val x = there[0] - here[0]; val y = there[1] - here[1]; val w = page.width; val h = page.height
                touchHandler.post { place(x, y, w, h) }
            }
        }

        private fun place(x: Int, y: Int, w: Int, h: Int) {
            for (i in 0 until childCount) {
                val v = getChildAt(i)
                if (v.visibility == View.GONE || (v.left == x && v.top == y && v.width == w && v.height == h)) continue
                Log.w("GPM", "touch layer moved to $x,$y ${w}x$h (was ${v.left},${v.top} ${v.width}x${v.height})")
                v.layoutParams = LayoutParams(w, h, Gravity.TOP or Gravity.LEFT).apply { leftMargin = x; topMargin = y }
            }
        }
    }

    /** The pad's fingers. */
    @SuppressLint("ViewConstructor", "ClickableViewAccessibility")
    private inner class PadLayer : View(activity) {
        init { setWillNotDraw(true) }
        override fun onTouchEvent(ev: MotionEvent): Boolean = onTouch(this, ev)
    }

    /** Fingers the pad declined: a copy goes to the page, on the page's own thread. */
    @SuppressLint("ViewConstructor", "ClickableViewAccessibility")
    private inner class PageLayer : View(activity) {
        init { setWillNotDraw(true) }
        override fun onTouchEvent(ev: MotionEvent): Boolean {
            val copy = MotionEvent.obtain(ev)
            activity.runOnUiThread {
                try { activity.pageView()?.dispatchTouchEvent(copy) } catch (e: Exception) { Log.w("GPM", "page touch failed", e) }
                copy.recycle()
            }
            return true
        }
    }
}

/** Android 12 and later: tells the phone how quickly this thread wants a touch done, so it does not run it on a slow or sleepy
 *  core. Measured in three pairs of runs: 0.4-0.6 ms sooner on a typical press. */
@RequiresApi(31)
private class TouchHint(private val session: PerformanceHintManager.Session) {
    fun took(ns: Long) = session.reportActualWorkDuration(maxOf(ns, 1L))
    fun close() = session.close()

    companion object {
        private const val WANTED_NS = 300_000L
        /** For the calling thread. Null on a phone that does not support it. */
        fun open(activity: MainActivity): TouchHint? = try {
            activity.getSystemService(PerformanceHintManager::class.java)
                ?.createHintSession(intArrayOf(android.os.Process.myTid()), WANTED_NS)?.let { TouchHint(it) }
        } catch (e: Exception) { Log.w("GPM", "no touch hint", e); null }
    }
}
