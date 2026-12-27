import java.util.Properties

plugins {
    id("com.android.application")
}

// ── AdMob ("Watch an ad → 45 min HD", CamAds.kt) ──────────────────────────────
// Google's published TEST ids until CamOS has its own AdMob app and rewarded unit (the owner creates them in AdMob,
// then pastes them below). Debug builds always use the test ids; so does a release while the live ones are blank.
// Never watch or tap LIVE ads on our own phones (invalid traffic: AdMob limited GamepadOS for it on 2026-10-23);
// `-PtestAds=true` keeps the test ids in a release build meant for our own phone. Not secrets: they ship in the APK.
val admobTestAppId = "ca-app-pub-3940256099942544~3347511713"
val admobTestRewardedId = "ca-app-pub-3940256099942544/5224354917"
// Created by the owner 2026-12-06: AdMob app "CamOS" and the rewarded unit "HD unlock".
val admobLiveAppId = "ca-app-pub-5878015482565093~5937565727"
val admobLiveRewardedId = "ca-app-pub-5878015482565093/3723687117"
val admobLive = admobLiveAppId.isNotBlank() && admobLiveRewardedId.isNotBlank() &&
    (findProperty("testAds") ?: "false").toString() != "true"

// ── Release signing (owner, 2026-11-29: "reuse GamepadOS's key") ─────────────────
// The SAME upload key as GamepadOS, read from where GamepadOS keeps it: apps/android-client/app/release.keystore and
// its passwords in apps/android-client/local.properties (both git-ignored, never copied). Google Play App Signing
// re-signs the app with its own key for users; this one only proves the upload is ours.
val gposSigning = Properties().apply {
    val f = rootProject.file("../../../gamepados/apps/android-client/local.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "com.gamepad.camos"
    compileSdk = 36
    buildToolsVersion = "37.0.0"   // same as GamepadOS: the build-tools installed in toolchain/android-sdk

    defaultConfig {
        // Its own Play Store listing, same developer prefix as GamepadOS (com.gamepad.client).
        applicationId = "com.gamepad.camos"
        // 26 = Android 8. Adaptive icons and every Camera2/MediaCodec feature we use exist from here.
        minSdk = 24
        targetSdk = 36
        // 1.0.0 = the first Google Play release (2026-11-29). 100 sits above every test build (≤ 33), so a phone with a
        // test build can still update to the store one. Test (debug) builds show "-test" after the name.
        // 110 = 1.1.0, live ads (first Play upload, 2026-12-06). 111 = 1.1.1, the same app with Google's TEST ads for
        // closed testing (built with -PtestAds=true, owner 2026-12-06). 112 = 1.1.2, crash safety net + the two modes
        // made distinct, TEST ads, still closed testing (2026-12-08). Going public: the next code with the live ads.
        // 113 = 1.1.3 (closed testing, approved 2026-12-09). 114 = 1.1.4: shrunk with R8 + Android 15 edge-to-edge theme (Play notices of 2026-12-13).
        // 115 = 1.1.5 (2026-12-27): shared app kit, Google sign-in in both builds, "CamOS Lifetime" name; LIVE ads, meant for production.
        versionCode = 115
        versionName = "1.1.5"
        // Real phones only (64- and 32-bit ARM). The x86 copies of the native libraries exist only for PC
        // emulators and doubled the app's size once TensorFlow Lite was added.
        ndk { abiFilters += listOf("arm64-v8a", "armeabi-v7a") }

        buildConfigField("String", "ADMOB_REWARDED_ID", "\"$admobTestRewardedId\"")
        manifestPlaceholders["admobAppId"] = admobTestAppId
        // Unity rewarded ads for the website build (owner, 2026-12-15: AdMob limits CamOS until it has a public store
        // listing). Same Unity game as GamepadOS's website build (public ids). Test mode unless a live release.
        buildConfigField("String", "UNITY_GAME_ID", "\"800418226\"")
        buildConfigField("String", "UNITY_REWARDED_PLACEMENT", "\"BP_Rewarded_Android\"")
        buildConfigField("boolean", "UNITY_TEST_MODE", "true")
    }
    androidResources {
        noCompress += "tflite"   // the person model is memory-mapped straight from the APK
    }

    signingConfigs {
        create("release") {
            storeFile = rootProject.file("../../../gamepados/apps/android-client/app/release.keystore")
            storePassword = gposSigning.getProperty("keystore.password")
            keyAlias = gposSigning.getProperty("key.alias")
            keyPassword = gposSigning.getProperty("key.password")
        }
    }

    buildTypes {
        getByName("debug") {
            versionNameSuffix = "-test"
        }
        getByName("release") {
            signingConfig = signingConfigs.getByName("release")
            // Shrunk and renamed (1.1.4): Google Play warned "DEX code optimisation 0%" (deadline Feb 2027). The code reached
            // by name is kept in proguard-rules.pro. Test every feature on a phone before a build like this goes to Play.
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (admobLive) {
                buildConfigField("String", "ADMOB_REWARDED_ID", "\"$admobLiveRewardedId\"")
                manifestPlaceholders["admobAppId"] = admobLiveAppId
                buildConfigField("boolean", "UNITY_TEST_MODE", "false")
            } else {
                logger.warn("CamOS release uses Google's TEST ads: no live AdMob ids yet (build.gradle.kts, top).")
            }
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures {
        buildConfig = true
    }

    // Two builds of the same app (2026-12-15), as GamepadOS:
    //  - playstore: Google Play Billing only. Carries NO Razorpay code (Play requires its own billing for digital goods).
    //  - direct: the website build. Pays through Razorpay (UPI and cards, India), because CamOS cannot sell on Google Play
    //    until the closed test ends. The server decides the price; the page only opens the sheet.
    // Both share one applicationId, so a phone treats them as the same app (only the signing key differs on Play).
    flavorDimensions += "distribution"
    productFlavors {
        create("playstore") {
            dimension = "distribution"
            buildConfigField("String", "AD_NETWORK", "\"admob\"")
        }
        create("direct") {
            dimension = "distribution"
            buildConfigField("String", "AD_NETWORK", "\"unity\"")
            proguardFile("proguard-razorpay.pro")   // Razorpay's keep rules, only here (the Play build keeps full optimisation)
        }
    }

    // The code our apps share (PlayKit.kt). Play build only: the website build must not carry Play's libraries.
    sourceSets.getByName("playstore").kotlin.directories.add("../../../../gamepados/apps/kit-android")
}

dependencies {
    testImplementation("junit:junit:4.13.2")
    implementation("androidx.core:core-ktx:1.13.1")
    // The opening logo, as GamepadOS (2026-12-05): Android 12's splash, also on Android 7-11.
    implementation("androidx.core:core-splashscreen:1.0.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    // Serves the bundled UI from https://appassets.androidplatform.net (as GamepadOS does).
    implementation("androidx.webkit:webkit:1.10.0")
    // QR scanning only (the same CameraX + ZXing pair as GamepadOS). Streaming uses Camera2 directly
    // (CamStreamer.kt), because it must feed the phone's video chip and the screen at the same time.
    val cameraxVersion = "1.4.0"
    implementation("androidx.camera:camera-core:$cameraxVersion")
    implementation("androidx.camera:camera-camera2:$cameraxVersion")
    implementation("androidx.camera:camera-lifecycle:$cameraxVersion")
    implementation("androidx.camera:camera-view:$cameraxVersion")
    implementation("com.google.zxing:core:3.5.3")
    // Premium filters (owner, 2026-11-23), both on a small copy of the picture on their own thread (Vision.kt):
    //  - background blur: Google's MediaPipe selfie-segmenter model (assets/models, ~250 KB, Apache-2.0) run by
    //    TensorFlow Lite (~3 MB per CPU type). ML Kit's bundled selfie segmentation was tried first: +20 MB per CPU type.
    //  - auto-framing: ML Kit face detection from Google Play services (model lives in Play services, ~0 MB here).
    // MediaPipe Tasks runs the model: it carries MediaPipe's own Convolution2DTransposeBias operation, which plain
    // TensorFlow Lite refuses even with its GPU runner (tried on the owner's phone, 2026-11-23).
    implementation("com.google.mediapipe:tasks-vision:0.10.26")
    implementation("com.google.android.gms:play-services-mlkit-face-detection:17.1.0")
    // Get Premium through Google Play (CamBilling.kt), the same library and version as GamepadOS's Play build.
    // Adds the BILLING permission by itself.
    implementation("com.android.billingclient:billing-ktx:9.1.0")
    // Razorpay checkout: the website build only. 1.6.38 on purpose (GamepadOS build.gradle.kts explains: from 1.6.40 the SDK
    // splits into two artifacts with the same namespace, which AGP 9 rejects when an APK is assembled).
    "directImplementation"("com.razorpay:checkout:1.6.38")
    "directImplementation"("com.unity3d.ads:unity-ads:4.20.1")   // website build's rewarded ads (CamUnity.kt)
    // Sign in with Google (both builds since 2026-12-22): the same libraries and versions as GamepadOS.
    implementation("androidx.credentials:credentials:1.5.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    // Google Play's update screen and rating card (Play build only, 2026-12-22), the same versions as GamepadOS.
    "playstoreImplementation"("com.google.android.play:app-update:2.1.0")
    "playstoreImplementation"("com.google.android.play:review:2.0.2")
    // "Watch an ad → 45 min HD" (CamAds.kt) + Google's consent form, the same versions as GamepadOS.
    implementation("com.google.android.gms:play-services-ads:25.5.0")
    implementation("com.google.android.ump:user-messaging-platform:4.0.0")
    // The ads library asks for an old WorkManager whose rules broke GamepadOS's first shrunk build; use the current one.
    implementation("androidx.work:work-runtime:2.12.0")
}
