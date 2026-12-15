# Razorpay checkout rules: the website (direct) build only, so the Google Play build keeps full R8 optimisation.
# Same rules as GamepadOS: the
# sheet calls back into onPaymentSuccess / onPaymentError by name and drives its own WebView through @JavascriptInterface.
-dontwarn com.razorpay.**
-keep class com.razorpay.** { *; }
-keep class com.gamepad.camos.RazorpayActivity { *; }
-keepclasseswithmembers class * {
    public void onPayment*(...);
}
# Razorpay's own guidance: inlining breaks its callback dispatch.
-optimizations !method/inlining/*
