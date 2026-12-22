package com.gamepad.camos

import android.app.Activity
import android.webkit.WebView
import com.anekbit.kit.PlayKit

// Google Play build: Play's update screen and rating card (shared code: gamepados/apps/kit-android/PlayKit.kt).
object StoreKit {
    const val CHANNEL = "playstore"
    fun attach(activity: Activity, webView: WebView) = PlayKit.attach(activity, webView)
}
