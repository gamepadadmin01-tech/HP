package com.gamepad.camos

import android.app.Activity
import android.os.CancellationSignal
import androidx.core.content.ContextCompat
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialManagerCallback
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import org.json.JSONObject

// Sign in with Google (website build 2026-12-15, Google Play build 2026-12-22): Android's own account chooser, no browser. The same door
// GamepadOS has (AdsBridge.googleSignInNative): the page passes our public web client id and a server nonce, Google
// hands back an ID token, the page trades it for a session at /api/account/google/idtoken.
// Needs one Android OAuth client for com.gamepad.camos per signing key in the Google Cloud project: our upload key (website
// build) and Google Play's own app signing key (installs from Play). Without it Google answers "unavailable" and the page
// says so.
object DirectGoogle {
    const val AVAILABLE = true

    fun signIn(activity: Activity, webClientId: String, nonce: String, reply: (String) -> Unit) {
        fun send(idToken: String? = null, error: String? = null, detail: String? = null) {
            val j = JSONObject()
            if (idToken != null) j.put("idToken", idToken)
            if (error != null) j.put("error", error)
            if (detail != null) j.put("detail", detail.take(200))
            reply(j.toString())
        }
        activity.runOnUiThread {
            try {
                val option = GetSignInWithGoogleOption.Builder(webClientId).setNonce(nonce).build()
                val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
                CredentialManager.create(activity).getCredentialAsync(
                    activity, request, CancellationSignal(), ContextCompat.getMainExecutor(activity),
                    object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
                        override fun onResult(result: GetCredentialResponse) {
                            val c = result.credential
                            if (c is CustomCredential && c.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                                try { send(idToken = GoogleIdTokenCredential.createFrom(c.data).idToken) }
                                catch (e: GoogleIdTokenParsingException) { send(error = "unavailable", detail = "parse: " + e.message) }
                            } else send(error = "unavailable", detail = "unexpected credential " + c.type)
                        }
                        override fun onError(e: GetCredentialException) {
                            // As in GamepadOS: only a real "I closed it" is a cancel; a failed account re-check is not.
                            val reauth = e.message.orEmpty().contains("reauth", ignoreCase = true)
                            send(error = if (e is GetCredentialCancellationException && !reauth) "cancelled" else "unavailable",
                                detail = e.javaClass.simpleName + " / " + e.type + " / " + e.message)
                        }
                    })
            } catch (t: Throwable) {
                send(error = "unavailable", detail = t.javaClass.simpleName + ": " + t.message)
            }
        }
    }
}
