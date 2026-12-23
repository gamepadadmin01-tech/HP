package com.gamepad.client

import android.app.Activity
import android.content.Context

/** Builds without Google's scanner: pairing always uses the app's own camera screen. The real one is in src/gscan. */
internal object GoogleScan {
    const val BUILT_IN = false
    fun prepare(@Suppress("UNUSED_PARAMETER") ctx: Context) {}
    @Suppress("UNUSED_PARAMETER")
    fun start(activity: Activity, stillWanted: () -> Boolean, onText: (String) -> Unit, onCancel: () -> Unit, onUnavailable: (String) -> Unit) =
        onUnavailable("not in this build")
}
