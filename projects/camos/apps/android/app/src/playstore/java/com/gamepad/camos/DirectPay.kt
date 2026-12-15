package com.gamepad.camos

import android.app.Activity

// The Google Play build pays through Google Play only. It carries no Razorpay code at all (Play requires its own billing
// for digital goods); this stub keeps MainActivity identical in both builds.
object DirectPay {
    const val AVAILABLE = false
    fun start(activity: Activity, optionsJson: String): Boolean = false
}
