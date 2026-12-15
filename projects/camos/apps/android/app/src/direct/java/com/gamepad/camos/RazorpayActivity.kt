package com.gamepad.camos

import android.app.Activity
import android.os.Bundle
import com.razorpay.Checkout
import com.razorpay.PaymentData
import com.razorpay.PaymentResultWithDataListener
import org.json.JSONArray
import org.json.JSONObject

// A no-UI host for Razorpay's checkout sheet, website build only (the same design as GamepadOS's RazorpayActivity).
// Razorpay reports its result to the Activity that opened the sheet, and that interface exists only in this build, so
// MainActivity (shared with the Play build) cannot implement it. The answer goes back through PayRelay.
// Everything the sheet shows comes from our server's order: the page never chooses an amount.
class RazorpayActivity : Activity(), PaymentResultWithDataListener {

    // Razorpay can call back on an Activity that is being recreated; a second report would settle the NEXT purchase.
    private var reported = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // A recreated instance has already handed its sheet to Razorpay; opening another would charge twice.
        if (savedInstanceState != null) { finish(); return }

        val raw = intent.getStringExtra(EXTRA_OPTIONS)
        if (raw.isNullOrBlank()) { report(PayRelay.error("Checkout could not be started.")); return }
        try {
            val src = JSONObject(raw)
            val checkout = Checkout()
            checkout.setKeyID(src.getString("key"))
            checkout.open(this, razorpayOptions(src))
        } catch (e: Exception) {
            report(PayRelay.error(e.message))
        }
    }

    private fun razorpayOptions(src: JSONObject): JSONObject {
        val out = JSONObject()
        out.put("name", src.optString("name", "CamOS"))
        out.put("description", src.optString("description"))
        out.put("currency", src.optString("currency", "INR"))
        out.put("amount", src.optInt("amount"))
        src.optString("orderId").takeIf { it.isNotBlank() }?.let { out.put("order_id", it) }

        val prefill = JSONObject()
        src.optString("prefillEmail").takeIf { it.isNotBlank() }?.let { prefill.put("email", it) }
        src.optString("prefillName").takeIf { it.isNotBlank() }?.let { prefill.put("name", it) }
        if (prefill.length() > 0) out.put("prefill", prefill)
        if (prefill.has("email")) out.put("readonly", JSONObject().put("email", true))
        // No phone number (Razorpay's "optional contact" is on for this account), as in GamepadOS.
        out.put("hidden", JSONObject().put("contact", true))
        out.put("theme", JSONObject().put("color", "#1A1210"))
        // A light checkout for a small rupee payment: UPI first, then Cards (the same as GamepadOS and the website).
        if (src.optString("currency", "INR").ifBlank { "INR" } == "INR") {
            val blocks = JSONObject()
                .put("upi", JSONObject().put("name", "Pay via UPI")
                    .put("instruments", JSONArray().put(JSONObject().put("method", "upi"))))
                .put("cards", JSONObject().put("name", "Pay via Card")
                    .put("instruments", JSONArray().put(JSONObject().put("method", "card"))))
            val display = JSONObject()
                .put("blocks", blocks)
                .put("sequence", JSONArray().put("block.upi").put("block.cards"))
                .put("preferences", JSONObject().put("show_default_blocks", false))
            out.put("config", JSONObject().put("display", display))
        }
        out.put("modal", JSONObject().put("backdropclose", false))
        return out
    }

    override fun onPaymentSuccess(razorpayPaymentId: String?, paymentData: PaymentData?) {
        val paymentId = razorpayPaymentId ?: paymentData?.paymentId
        val signature = paymentData?.signature
        // Both are needed for the server to check the signature. Without them there is nothing to send, but the money
        // may still have moved, so say so rather than "cancelled".
        if (paymentId.isNullOrBlank() || signature.isNullOrBlank()) {
            report(PayRelay.error("Payment completed but the receipt was incomplete. It will appear shortly."))
            return
        }
        report(JSONObject()
            .put("status", "ok")
            .put("razorpay_payment_id", paymentId)
            .put("razorpay_signature", signature)
            .apply { paymentData?.orderId?.takeIf { it.isNotBlank() }?.let { put("razorpay_order_id", it) } }
            .toString())
    }

    override fun onPaymentError(code: Int, response: String?, paymentData: PaymentData?) {
        if (code == Checkout.PAYMENT_CANCELED) { report(PayRelay.cancelled()); return }
        report(PayRelay.error(describe(response)))
    }

    /** Razorpay's error body is a JSON envelope; the useful sentence is nested inside it. */
    private fun describe(response: String?): String {
        if (response.isNullOrBlank()) return "The payment was not completed."
        return try {
            JSONObject(response).optJSONObject("error")?.optString("description")?.takeIf { it.isNotBlank() }
                ?: "The payment was not completed."
        } catch (_: Exception) { "The payment was not completed." }
    }

    private fun report(json: String) {
        if (reported) return
        reported = true
        PayRelay.post(json)
        finish()
    }

    override fun onDestroy() {
        // Swipe-away or back press: the page is waiting on an answer and would sit on a spinner. Razorpay's webhook still
        // credits a payment that did go through, so calling this a cancellation costs nothing.
        if (!reported) { reported = true; PayRelay.post(PayRelay.cancelled()) }
        super.onDestroy()
    }

    companion object {
        const val EXTRA_OPTIONS = "com.gamepad.camos.RAZORPAY_OPTIONS"
    }
}
