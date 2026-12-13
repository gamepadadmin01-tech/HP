# CamOS shrink rules (1.1.4, 2026-12-13). Release builds are shrunk and renamed by R8 because Google Play flagged
# "DEX code optimisation 0%" on 1.1.3. Everything below is code that is reached BY NAME, which R8 cannot see.

# The page talks to the phone through window.CamOSBridge (MainActivity.Bridge). The page calls the methods by their names
# (start, stop, cameras, buyPlay ...), so those names must survive.
-keepattributes JavascriptInterface
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Manifest components (MainActivity, CamService) are kept by the build automatically.

# Google Play Billing (CamBilling.kt), same rules as GamepadOS.
-dontwarn com.android.billingclient.**
-keep class com.android.billingclient.api.** { *; }

# The ads library pulls in WorkManager, which keeps a Room database created by reflection. R8 full mode keeps the class but
# not its constructor ("Failed to create an instance of androidx.work.impl.WorkDatabase" crashed GamepadOS 1.4.6 at launch).
-keep class * extends androidx.room.RoomDatabase { <init>(); }

# MediaPipe (background blur) and ML Kit (auto-framing) ship their own rules inside their libraries; these only silence
# warnings about optional classes they mention but do not need.
-dontwarn com.google.mediapipe.**
-dontwarn com.google.auto.value.**
-dontwarn javax.annotation.**
