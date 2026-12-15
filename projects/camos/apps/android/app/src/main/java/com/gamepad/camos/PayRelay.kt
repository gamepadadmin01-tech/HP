package com.gamepad.camos

import org.json.JSONObject

// One-way channel from the Razorpay sheet (website build only, src/direct) back to the page. Kept in main because
// MainActivity attaches the sink in every build; the Play build never posts to it. A result that arrives after the
// page is gone is dropped, which is safe: Razorpay's webhook credits the payment on the server whether or not the
// phone ever reports back, and the account is re-read the next time CamOS opens.
object PayRelay {
    @Volatile private var sink: ((String) -> Unit)? = null
    fun attach(f: (String) -> Unit) { sink = f }
    fun detach() { sink = null }
    fun post(json: String) { sink?.invoke(json) }

    fun cancelled(): String = JSONObject().put("status", "cancelled").toString()
    fun error(message: String?): String =
        JSONObject().put("status", "error").put("message", message ?: "The payment was not completed.").toString()
}
