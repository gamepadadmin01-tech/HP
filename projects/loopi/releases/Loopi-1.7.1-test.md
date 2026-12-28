# Loopi 1.7.1 Android verification

Tested on a POCO X6 Pro with Instagram Reels. The diagnostic variant used isolated preferences, a limit of one Reel and two bonus views. It recorded view totals and drawing times. The regular version restored the previous plan with two Instagram views, zero YouTube views, 40 videos per app, a 7 AM reset and short-video-only breaks.

| Run | First draw | Draw count | Largest gap | Gaps over 40 ms | Notice duration |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1.7 initial baseline | Unmeasured | 328 | 149 ms | 2 | 5601 ms |
| 1.7.1 fresh process, first break | 18 ms | 338 | 32 ms | 0 | 5608 ms |
| 1.7.1 reopen while paused | 23 ms | 337 | 30 ms | 0 | 5607 ms |

After installing the final instrumented build with Instagram on Home, opening Reels counted the first view. Two swipes raised the count to three. Android accepted the Back action, Instagram returned to Home, and the notice completed. Reopening Reels triggered another Back and a second notice. The readings use raw uptime at the start of each draw, before any animation smoothing. They describe one phone and do not measure displayed frames. During development an app switch coincided with a 74 ms interval on an earlier build. A separate iteration with only the notice accelerated peaked at 52 ms.

The Android 14 and 16 simulations passed 62 service and activity cases, including a switch to YouTube during the Instagram Back delay. Four native drawing tests, both standalone JVM suites and the Chrome UI checks also passed. Live YouTube playback during a break was previously verified on 1.7. This run focused on the Instagram animation.

## Release checks

Version code 14, minimum Android API 28, target API 36. The device APK matched the installed package byte for byte. The public APK passed signature and alignment verification. Its manifest, DEX, resources and assets matched the device APK. The release APK itself was not installed over the development certificate. The private signing key stays outside the project.

The [public file checksum](Loopi-1.7.1-release.apk.sha256) identifies the final build. The shared GamepadOS and CamOS direct release certificate SHA-256 fingerprint is `5b5537c6375e2373029be69ecdc27cd85b41c48482c74941312886f10367b7cc`. This replaces the unpublished build signed with a standalone Loopi certificate.
