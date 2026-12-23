# Tonight's tall video (owner, 2026-12-23): render all frames, add words + sound, save the finished file. Safe to run again: finished frames are kept.
# Log: renders\01-intro-v3\night-tall.log       -Test does 6 frames into test folders and saves nothing in FINAL VIDEOS.
param([switch]$Test)
$studio = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path; $root = "$studio\renders\01-intro-v3"; $log = "$root\night-tall.log"; $u = $root -replace '\\', '/'
$out = if ($Test) { "test60" } else { "take60" }; $from = if ($Test) { 1270 } else { 1 }; $to = if ($Test) { 1275 } else { 2328 }
$mix = "E:/Anekbit-Studio/videos/2026-12-27-anekbit-intro/media/mix3.wav"; $save = "E:\Anekbit-Studio\FINAL VIDEOS\01 Anekbit intro (Sunday 27 Dec)\FINAL - Tall - Shorts and Reels.mp4"
function Say($m) { "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $(if ($Test) { 'TEST ' })$m" | Out-File $log -Append -Encoding utf8 }
function Run($exe, $a, $name) { $p = Start-Process $exe -ArgumentList $a -PassThru -Wait -WindowStyle Hidden -RedirectStandardOutput "$root\final\$name.out" -RedirectStandardError "$root\final\$name.err"; if ($p.ExitCode) { Say "$name FAILED (code $($p.ExitCode)), see final\$name.err"; throw $name } }
$mutex = New-Object System.Threading.Mutex($false, "AnekbitNightTall"); if (-not $mutex.WaitOne(0)) { exit 2 }
Add-Type -AssemblyName System.Windows.Forms
Add-Type 'using System.Runtime.InteropServices; public class Awake2 { [DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f); }'
[void][Awake2]::SetThreadExecutionState([uint32]2147483649); New-Item -ItemType Directory -Force "$root\final" | Out-Null
Say "on, frames $from-$to"; $told = $false
while ([Windows.Forms.SystemInformation]::PowerStatus.PowerLineStatus -ne 'Online' -or -not (Test-Path $mix)) { if (-not $told) { Say "waiting for the charger and the E: disk"; $told = $true }; Start-Sleep 15 }
powercfg /change disk-timeout-ac 0                                   # a sleeping E: disk crashed Blender on 2026-12-22
try {
  $p = Start-Process powershell.exe -PassThru -Wait -WindowStyle Hidden -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\render_night.ps1`" -Fmt v -Size 1080x1920 -Fps 60 -Samples 32 -Feed feed60 -Out $out -From $from -To $to"
  $n = 0; for ($i = $from; $i -le $to; $i++) { $f = Get-Item ("$root\$out\v\{0:d5}.png" -f $i) -ErrorAction SilentlyContinue; if ($f -and $f.Length -gt 10000) { $n++ } }
  Say "frames done: $n of $($to - $from + 1)"; if ($n -lt $to - $from + 1) { throw "frames missing" }
  $c = [Globalization.CultureInfo]::InvariantCulture; $part = if ($Test) { "--from $((($from - 1) / 60).ToString($c)) --to $(($to / 60).ToString($c))" } else { "" }; $k = if ($Test) { "test-v" } else { "v" }
  Run "node.exe" "`"$studio\edits\01-intro\render.mjs`" --scene v3/scene3.html --fmt v --scale 1 --hq --fps 60 --shots $u/$out --sfps 60 --ext png $part --out $u/final/$k-words.mp4" "$k-words"; Say "words added"
  Run "ffmpeg.exe" "-v error -y -i $u/final/$k-words.mp4 -i $mix -map 0:v -map 1:a -vf `"scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p`" -c:v h264_nvenc -preset p7 -rc vbr -cq 16 -b:v 30M -maxrate 45M -bufsize 60M -profile:v high -g 60 -bsf:v h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0 -af volume=2dB -c:a aac -b:a 256k -ar 48000 $(if ($Test) { '-shortest' }) -movflags +faststart $u/final/$k-ready.mp4" "$k-ready"
  if (-not $Test) { Copy-Item -LiteralPath "$root\final\v-ready.mp4" -Destination $save -Force; if ((Get-FileHash -LiteralPath $save).Hash -ne (Get-FileHash "$root\final\v-ready.mp4").Hash) { throw "copy differs" } }
  Say "FINISHED, the tall video is saved"
} catch { Say "STOPPED: $_" }
powercfg /change disk-timeout-ac 20; [void][Awake2]::SetThreadExecutionState([uint32]2147483648); $mutex.ReleaseMutex()
