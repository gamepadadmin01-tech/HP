package com.gamepad.camos

import android.app.Activity

/** The Play build stays on AdMob (CamAds.kt); Unity ads are only in the website build (src/direct/CamUnity.kt). */
object CamUnity {
    const val AVAILABLE = false
    fun show(activity: Activity, done: (String) -> Unit) { done("No ad is available right now.") }
}
