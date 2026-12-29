param([string]$Sdk=$env:ANDROID_HOME,[string]$Jdk=$env:JAVA_HOME)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
if (!$Sdk) { $Sdk=(Resolve-Path '../../toolchain/android-sdk').Path }
if (!$Jdk) { $Jdk='D:\AKHIL\JDownloader\jre' }
$tools=Join-Path $Sdk 'build-tools/36.1.0'
$android=Join-Path $Sdk 'platforms/android-36/android.jar'
$src='app/src/main'
$bin=Join-Path $Jdk 'bin'
function Invoke-BuildStep($exe) {
    & $exe @args
    if ($LASTEXITCODE -ne 0) { throw "Build step $exe failed with code $LASTEXITCODE" }
}
New-Item -Force -ItemType Directory build/classes,build/generated,build/test,build/dex | Out-Null
$manifest=Get-Content "$src/AndroidManifest.xml" -Raw
$manifest.Replace('<manifest ','<manifest package="app.loopi" android:versionCode="16" android:versionName="1.8.0" ') | Set-Content build/manifest.xml -Encoding utf8NoBOM
Invoke-BuildStep "$tools/aapt2.exe" compile --dir "$src/res" -o build/res.zip
Invoke-BuildStep "$tools/aapt2.exe" link -I $android --manifest build/manifest.xml --min-sdk-version 28 --target-sdk-version 36 --java build/generated -A "$src/assets" -o build/app.apk build/res.zip
$sources=(Get-ChildItem "$src/java",build/generated -Recurse -Filter *.java).FullName
Invoke-BuildStep "$bin/javac.exe" -encoding UTF-8 --release 11 -classpath $android -d build/classes @sources
Invoke-BuildStep "$bin/jar.exe" cf build/classes.jar -C build/classes .
Invoke-BuildStep "$bin/java.exe" -cp "$tools/lib/d8.jar" com.android.tools.r8.D8 --lib $android --min-api 28 --output build/dex build/classes.jar
Invoke-BuildStep "$bin/jar.exe" uf build/app.apk -C build/dex classes.dex
Invoke-BuildStep "$tools/zipalign.exe" -f -p 4 build/app.apk build/aligned.apk
$key="$HOME/.android/debug.keystore"
if (!(Test-Path $key)) {
    New-Item -Force -ItemType Directory "$HOME/.android" | Out-Null
    Invoke-BuildStep "$bin/keytool.exe" -genkeypair -keystore $key -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Android Debug,O=Android,C=US'
}
Invoke-BuildStep "$bin/java.exe" -jar "$tools/lib/apksigner.jar" sign --ks $key --ks-pass pass:android --ks-key-alias androiddebugkey --out build/Loopi.apk build/aligned.apk
Invoke-BuildStep "$bin/java.exe" -jar "$tools/lib/apksigner.jar" verify --verbose build/Loopi.apk
if (Test-Path tests/CoreTest.java) {
    Invoke-BuildStep "$bin/javac.exe" -encoding UTF-8 --release 11 -cp build/classes -d build/test tests/CoreTest.java tests/DetectorTest.java tests/fixtures/AccessibilityNodeInfo.java
    Invoke-BuildStep "$bin/java.exe" -ea -cp 'build/test;build/classes' app.loopi.CoreTest
    Invoke-BuildStep "$bin/java.exe" -ea -cp "build/test;build/classes;$android" app.loopi.DetectorTest
}
