#requires -Version 7.2
# Run build.ps1 first. The key and its configuration stay in the GamepadOS project.
[CmdletBinding()]
param(
    [string]$Sdk=$env:ANDROID_HOME,
    [string]$Jdk=$env:JAVA_HOME,
    [string]$AndroidClient=(Join-Path $PSScriptRoot '../gamepados/apps/android-client'),
    [switch]$Stage
)
$ErrorActionPreference='Stop'
if (!$Sdk) { $Sdk=(Resolve-Path -LiteralPath "$PSScriptRoot/../../toolchain/android-sdk").Path }
if (!$Jdk) { $Jdk='D:\AKHIL\JDownloader\jre' }
$tools=Join-Path $Sdk 'build-tools/36.1.0'
$java=(Resolve-Path -LiteralPath "$Jdk/bin/java.exe").Path
$signer=(Resolve-Path -LiteralPath "$tools/lib/apksigner.jar").Path
$client=(Resolve-Path -LiteralPath $AndroidClient).Path
$unsigned=(Resolve-Path -LiteralPath "$PSScriptRoot/build/aligned.apk").Path
$badging=& "$tools/aapt2.exe" dump badging $unsigned
if ($LASTEXITCODE -ne 0 -or ($badging -match '^application-debuggable') -or
    $badging[0] -notmatch "^package: name='app\.loopi' versionCode='([1-9][0-9]*)' versionName='([0-9]+\.[0-9]+(?:\.[0-9]+)?)'") {
    throw 'Expected a non-debuggable app.loopi APK with a numeric version.'
}
$code=$Matches[1]
$version=$Matches[2]
$releaseDir=Join-Path $PSScriptRoot 'releases'
[void][IO.Directory]::CreateDirectory($releaseDir)
$name="Loopi-$version-release.apk"
$output=Join-Path $releaseDir $name
$temporary=Join-Path $PSScriptRoot "build/verify-$([guid]::NewGuid().ToString('N')).apk"
try {
    & $java --enable-native-access=ALL-UNNAMED --class-path $signer "$PSScriptRoot/tools/SignLoopi.java" $client $unsigned $temporary
    if ($LASTEXITCODE -ne 0) { throw 'Signing or verification failed. Existing releases were preserved.' }
    & "$tools/zipalign.exe" -c -p 4 $temporary
    if ($LASTEXITCODE -ne 0) { throw 'APK alignment check failed.' }
    $hash=(Get-FileHash -LiteralPath $temporary -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($Stage) {
        $kit=(Resolve-Path -LiteralPath "$PSScriptRoot/../gamepados/releases/R2-UPLOAD").Path
        $staged=Join-Path $kit "Loopi-$version.apk"
        if ((Test-Path -LiteralPath $staged) -and (Get-FileHash -LiteralPath $staged).Hash -ne $hash) {
            throw 'A different APK is already staged for this version. Check version numbers before replacing it.'
        }
    }
    [IO.File]::Move($temporary,$output,$true)
    "$hash  $name" | Set-Content -LiteralPath "$output.sha256" -Encoding ascii
    Write-Output "Signed $output (code $code)"
    Write-Output "APK SHA-256 $hash"
    if ($Stage) {
        $folder=Join-Path $releaseDir "$(Get-Date -Format 'yyyy-MM-dd')_Loopi-${version}_code$code"
        [void][IO.Directory]::CreateDirectory($folder)
        $websiteName="Loopi-$version-website.apk"
        Copy-Item -LiteralPath $output -Destination (Join-Path $folder $websiteName)
        "$hash  $websiteName" | Set-Content -LiteralPath (Join-Path $folder 'SHA256SUMS.txt') -Encoding ascii
        Copy-Item -LiteralPath $output -Destination $staged
        if ((Get-FileHash -LiteralPath $staged).Hash -ne $hash) { throw 'Staging checksum mismatch.' }
        Write-Output "Local upload copy $staged"
    }
} finally {
    if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary }
}
