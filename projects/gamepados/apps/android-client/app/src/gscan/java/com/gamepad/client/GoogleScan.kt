package com.gamepad.client

import android.app.Activity
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import com.google.android.gms.common.moduleinstall.ModuleInstall
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest
import com.google.mlkit.common.MlKitException
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning

/**
 * Google's own QR scanner (2.2.1, owner 2026-12-23), only in builds made with `-PgScan=1` for now. It is a screen of
 * Google Play services: the app needs no camera permission and only gets the text of the code back. It is a small
 * module Google downloads once; until it is on the phone (or if Play services is missing) `onUnavailable` is called
 * and the app's own camera screen is used, so pairing never waits for a download. All callbacks: main thread, one only.
 */
internal object GoogleScan {
    const val BUILT_IN = true
    private const val CHECK_LIMIT_MS = 1500L
    private val main = Handler(Looper.getMainLooper())

    private fun scanner(ctx: Context) = GmsBarcodeScanning.getClient(ctx, GmsBarcodeScannerOptions.Builder()
        .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
        .enableAutoZoom()
        .build())

    /** Ask Google to fetch the scanner now, so it is ready before the first pairing. Does nothing if it is there. */
    fun prepare(ctx: Context) {
        try {
            ModuleInstall.getClient(ctx).installModules(ModuleInstallRequest.newBuilder().addApi(scanner(ctx)).build())
                .addOnSuccessListener { Log.i("QRScan", "google scanner: already installed=${it.areModulesAlreadyInstalled()}") }
                .addOnFailureListener { Log.i("QRScan", "google scanner: cannot fetch ($it)") }
        } catch (e: Throwable) { Log.i("QRScan", "google scanner: no Play services ($e)") }
    }

    fun start(activity: Activity, stillWanted: () -> Boolean, onText: (String) -> Unit, onCancel: () -> Unit, onUnavailable: (String) -> Unit) {
        var opened = false; var done = false
        fun unavailable(why: String) { if (!done && stillWanted()) { done = true; onUnavailable(why) } }
        // Play services normally answers in a few ms; never leave the player looking at a spinner if it does not.
        main.postDelayed({ if (!opened) unavailable("no answer from Play services") }, CHECK_LIMIT_MS)
        try {
            val s = scanner(activity)
            ModuleInstall.getClient(activity).areModulesAvailable(s)
                .addOnFailureListener { unavailable("check failed: $it") }
                .addOnSuccessListener { answer ->
                    if (done || !stillWanted()) return@addOnSuccessListener
                    if (!answer.areModulesAvailable()) { prepare(activity); unavailable("not downloaded yet"); return@addOnSuccessListener }
                    opened = true
                    val t = SystemClock.elapsedRealtime()
                    // Plain listeners, not the ones tied to the activity: those are dropped while Google's screen covers us.
                    s.startScan()
                        .addOnSuccessListener { code ->
                            Log.i("QRScan", "google scanner: read after ${SystemClock.elapsedRealtime() - t} ms")
                            if (!done && stillWanted()) { done = true; val text = code.rawValue; if (text != null) onText(text) else onCancel() }
                        }
                        .addOnCanceledListener { if (!done && stillWanted()) { done = true; onCancel() } }
                        .addOnFailureListener { e ->
                            Log.i("QRScan", "google scanner: failed $e")
                            if ((e as? MlKitException)?.errorCode == MlKitException.CODE_SCANNER_CANCELLED) { if (!done && stillWanted()) { done = true; onCancel() } }
                            else unavailable("scan failed: $e")
                        }
                }
        } catch (e: Throwable) { unavailable("$e") }
    }
}
