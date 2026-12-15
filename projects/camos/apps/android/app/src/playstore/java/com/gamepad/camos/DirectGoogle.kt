package com.gamepad.camos

import android.app.Activity

// The Google Play build has no Google sign-in yet (website build only, 2026-12-15); this stub keeps MainActivity
// identical in both builds. The page sees googleNative() == false and hides the Google button.
object DirectGoogle {
    const val AVAILABLE = false
    fun signIn(activity: Activity, webClientId: String, nonce: String, reply: (String) -> Unit) = Unit
}
