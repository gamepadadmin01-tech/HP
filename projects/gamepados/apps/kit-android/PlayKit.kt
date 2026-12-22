package com.anekbit.kit

import android.app.Activity
import android.webkit.JavascriptInterface
import android.webkit.WebView
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.UpdateAvailability
import com.google.android.play.core.review.ReviewManagerFactory

/**
 * Google Play's update screen and rating card, for the GOOGLE PLAY build of any of our apps (2026-12-22). The page side is
 * apps/controller-ui/src/kit/play.tsx. Taken from GamepadOS's UpdaterBridge.kt, with no app name in it. How to add it to an
 * app: apps/controller-ui/src/kit/README.md.
 */
class PlayKit private constructor(private val activity: Activity, private val webView: WebView) {
    companion object {
        /** Call once, before the page loads. The page then sees window.PlayKitBridge. */
        fun attach(activity: Activity, webView: WebView) = webView.addJavascriptInterface(PlayKit(activity, webView), "PlayKitBridge")
    }

    private val updates by lazy { AppUpdateManagerFactory.create(activity) }
    private val reviews by lazy { ReviewManagerFactory.create(activity) }
    private val gone get() = activity.isFinishing || activity.isDestroyed

    /** Answers through window.__onPlayKitUpdate(true|false). A copy not installed by Google Play answers false. */
    @JavascriptInterface
    fun checkUpdate() {
        updates.appUpdateInfo
            .addOnSuccessListener { i ->
                val a = i.updateAvailability()
                // An update that was started and interrupted counts too, so it can be finished.
                tell((a == UpdateAvailability.UPDATE_AVAILABLE && i.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) ||
                    a == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS)
            }
            .addOnFailureListener { tell(false) }
    }

    /** Google Play's own full-screen update. */
    @JavascriptInterface
    fun startUpdate() {
        updates.appUpdateInfo.addOnSuccessListener { i ->
            val a = i.updateAvailability()
            if (gone || (a != UpdateAvailability.UPDATE_AVAILABLE && a != UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS)) return@addOnSuccessListener
            try { updates.startUpdateFlow(i, activity, AppUpdateOptions.defaultOptions(AppUpdateType.IMMEDIATE)) }
            catch (_: Exception) { /* Play refused to open it; the next check offers it again */ }
        }
    }

    /** Google's rating card. Google decides whether it really appears and never says whether someone rated. */
    @JavascriptInterface
    fun requestReview() = activity.runOnUiThread {
        reviews.requestReviewFlow().addOnCompleteListener { task ->
            if (!task.isSuccessful || gone) return@addOnCompleteListener
            try { reviews.launchReviewFlow(activity, task.result) } catch (_: Exception) { }
        }
    }

    // Play answers later, when the page may already be gone.
    private fun tell(available: Boolean) = activity.runOnUiThread {
        if (!gone) try { webView.evaluateJavascript("window.__onPlayKitUpdate && window.__onPlayKitUpdate($available)", null) } catch (_: Exception) { }
    }
}
