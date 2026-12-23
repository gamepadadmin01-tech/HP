# Night guard for render_night.ps1 (owner, 2026-12-22): every 5 minutes, drive gone -> stop Blender, keep the frames, shut down;
# all frames done -> put the sleep settings back, shut down; render stopped by itself -> start it again (3 times at most).
# The shutdown shows a 5 minute warning; cancel it with:  shutdown /a       -Dry only writes what it would do.
param([string]$Drive = "E:\Anekbit-Studio", [int]$Total = 2328, [int]$Every = 300, [int]$Confirm = 60, [switch]$Dry, [ValidateSet("w","v")][string]$Fmt = "w")
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path + "\renders\01-intro-v3"; $dir = "$root\take60\$Fmt"; $log = "$root\guard.log"
$size = if ($Fmt -eq "v") { "1080x1920" } else { "3840x2160" }; $cmd = "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File $PSScriptRoot\render_night.ps1 -Fmt $Fmt -Size $size -Fps 60 -Samples 32 -Feed feed60 -Out take60"
function Say($m) { $x = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $(if ($Dry) { 'TEST ' })$m"; $x | Out-File $log -Append -Encoding utf8; if ($Dry) { $x } }
function Good { $h = @{}; Get-ChildItem $dir -Filter *.png -ErrorAction SilentlyContinue | Where-Object { $_.Length -gt 10000 } | ForEach-Object { $h[[int]$_.BaseName] = 1 }; $c = 0; for ($i = 1; $i -le $Total; $i++) { if ($h[$i]) { $c++ } }; $c }
function Runner { @(Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -like '*render_night.ps1*-Out take60*' }) }
function Off($why) { Say "shutting down: $why"; if (-not $Dry) { & shutdown.exe /s /t 300 /c "Anekbit render: $why. The laptop shuts down in 5 minutes. To cancel: open Command Prompt and type  shutdown /a" } }
$mutex = New-Object System.Threading.Mutex($false, "AnekbitRenderGuard$Dry"); if (-not $mutex.WaitOne(0)) { Say "a guard is already running"; exit 2 }
$again = 0; Say "guard on, checking every $Every seconds"
while ($true) {
  $n = Good
  if ($n -ge $Total) {
    Start-Sleep ([math]::Min(30, $Every))                     # let Blender close by itself
    if (-not $Dry) { powercfg /change standby-timeout-ac 30; powercfg /change hibernate-timeout-ac 30; powercfg /change disk-timeout-ac 20; powercfg /overlaysetactive 961cc777-2547-4f9d-8174-7d86181b8a7a }
    Off "finished, all $n frames are saved"; break
  }
  if (-not (Test-Path $Drive)) {
    Start-Sleep $Confirm                                      # a loose cable can come back at once
    if (-not (Test-Path $Drive)) {
      if (-not $Dry) { Runner | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }; Get-Process blender -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 3 }
      Off "the E: disk was disconnected, $(Good) of $Total frames are saved"; break
    }
  }
  if (-not (Runner)) {
    if ($again -lt 3) { $again++; Say "the render had stopped at $n, starting it again ($again)"; if (-not $Dry) { [void](Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmd }) } }
    else { Say "the render keeps stopping at $n, giving up; laptop left on"; break }
  } else { Say "ok, $n of $Total" }
  Start-Sleep $Every
}
$mutex.ReleaseMutex()
