package com.gamepad.client

import android.content.Context
import android.os.Build
import android.util.Log

/**
 * Which phones may use the fast-touch window (TouchWindow.kt), since 2.2.2 (2026-12-31).
 *
 * Android updates only the app's main window when the screen changes (turning the phone, dark mode). Samsung phones reach for
 * our touch window too, from the main thread, and the app dies: CalledFromWrongThreadException in
 * ViewRootImpl.updateConfiguration, 56 crashes on 10 Samsung models (Android 13 to 17) in the first two days of 2.2.0.
 * So Samsung keeps its touches on the main thread, as in 2.1.3.
 *
 * Any other phone that does the same crashes once at most: the crash is remembered and the window is never used there again.
 */
internal object TouchWindowRules {
    private const val PREFS = "touch-window-v1"
    private const val CRASHED = "crashed"
    private var watching = false

    fun allowed(maker: String?, brand: String?, crashedBefore: Boolean): Boolean =
        !crashedBefore && listOf(maker, brand).none { it.orEmpty().trim().equals("samsung", ignoreCase = true) }

    /** Android's own class for "a window was touched from another thread"; it is not public, so it is known by its name. */
    fun isWindowCrash(classNames: List<String>): Boolean = classNames.any { it.endsWith("CalledFromWrongThreadException") }

    /** For this phone. Also starts watching for the crash. UI thread. */
    fun allowedHere(context: Context): Boolean {
        val prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val ok = allowed(Build.MANUFACTURER, Build.BRAND, prefs.getBoolean(CRASHED, false))
        Log.i("GPM", "touch window allowed on this phone: $ok")
        if (ok && !watching) {
            watching = true
            val next = Thread.getDefaultUncaughtExceptionHandler()
            Thread.setDefaultUncaughtExceptionHandler { thread, error ->
                try {
                    val names = generateSequence(error as Throwable?) { it.cause }.take(8).map { it.javaClass.name }.toList()
                    if (isWindowCrash(names)) prefs.edit().putBoolean(CRASHED, true).commit()   // commit: the app is about to end
                } catch (_: Throwable) { }
                next?.uncaughtException(thread, error)                                         // Android reports it as always
            }
        }
        return ok
    }
}
