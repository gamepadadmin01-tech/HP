package com.gamepad.camos

import android.app.Activity
import android.content.Intent

// The website build (and any non-Play build) pays through Razorpay. Rupees only for now: the account takes Indian
// payments (owner, 2026-11-15). The page asks our server for the order first (the server decides the price).
object DirectPay {
    const val AVAILABLE = true
    fun start(activity: Activity, optionsJson: String): Boolean {
        activity.startActivity(Intent(activity, RazorpayActivity::class.java).putExtra(RazorpayActivity.EXTRA_OPTIONS, optionsJson))
        return true
    }
}
