package com.gamepad.camos

import android.app.Activity
import com.unity3d.ads.IUnityAdsInitializationListener
import com.unity3d.ads.IUnityAdsLoadListener
import com.unity3d.ads.IUnityAdsShowListener
import com.unity3d.ads.UnityAds
import com.unity3d.ads.UnityAdsShowOptions
import com.unity3d.ads.metadata.MetaData
import java.util.Locale

/**
 * Unity rewarded ads for the website build (2026-12-15). AdMob only serves CamOS a trickle until the app has a public
 * store listing, so the website APK plays Unity ads instead (as GamepadOS's website build does). The Play build has an
 * inert copy of this object and stays on AdMob. [done] gets "rewarded", "closed", or a sentence explaining a failure.
 */
object CamUnity {
    const val AVAILABLE = true
    private var ready = false
    private var starting = false
    private val waiting = mutableListOf<() -> Unit>()

    /** EEA, UK, Switzerland: no personalised ads without consent (we never ask), elsewhere personalised. */
    private val CONSENT_REGIONS = setOf("AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","GR","HU","IE","IT","LV",
        "LT","LU","MT","NL","PL","PT","RO","SK","SI","ES","SE","IS","LI","NO","GB","CH")

    fun show(activity: Activity, done: (String) -> Unit) {
        start(activity, { problem -> done(problem) }) {
            UnityAds.load(BuildConfig.UNITY_REWARDED_PLACEMENT, object : IUnityAdsLoadListener {
                override fun onUnityAdsAdLoaded(placementId: String?) = activity.runOnUiThread { play(activity, done) }
                override fun onUnityAdsFailedToLoad(placementId: String?, error: UnityAds.UnityAdsLoadError?, message: String?) =
                    activity.runOnUiThread { done("No ad is available right now. Try again in a minute. (Error ${error?.name ?: "unknown"})") }
            })
        }
    }

    private fun play(activity: Activity, done: (String) -> Unit) {
        UnityAds.show(activity, BuildConfig.UNITY_REWARDED_PLACEMENT, UnityAdsShowOptions(), object : IUnityAdsShowListener {
            override fun onUnityAdsShowFailure(placementId: String?, error: UnityAds.UnityAdsShowError?, message: String?) =
                activity.runOnUiThread { done("The ad couldn't play. Try again in a minute. (Error ${error?.name ?: "unknown"})") }
            override fun onUnityAdsShowStart(placementId: String?) {}
            override fun onUnityAdsShowClick(placementId: String?) {}
            override fun onUnityAdsShowComplete(placementId: String?, state: UnityAds.UnityAdsShowCompletionState?) =
                activity.runOnUiThread { done(if (state == UnityAds.UnityAdsShowCompletionState.COMPLETED) "rewarded" else "closed") }
        })
    }

    private fun start(activity: Activity, fail: (String) -> Unit, then: () -> Unit) {
        if (ready) { then(); return }
        waiting += then
        if (starting) return
        starting = true
        val region = Locale.getDefault().country.uppercase()
        MetaData(activity).apply { set("gdpr.consent", region !in CONSENT_REGIONS); commit() }
        UnityAds.initialize(activity.applicationContext, BuildConfig.UNITY_GAME_ID, BuildConfig.UNITY_TEST_MODE,
            object : IUnityAdsInitializationListener {
                override fun onInitializationComplete() = activity.runOnUiThread {
                    ready = true; starting = false
                    val copy = waiting.toList(); waiting.clear(); copy.forEach { it() }
                }
                override fun onInitializationFailed(error: UnityAds.UnityAdsInitializationError?, message: String?) =
                    activity.runOnUiThread {
                        starting = false; waiting.clear()
                        fail("Couldn't start the ad service. Check your internet, or turn off Private DNS, VPN or ad blockers, then try again. (Error ${error?.name ?: "unknown"})")
                    }
            })
    }
}
