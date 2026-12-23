# Progress window for render_night.ps1. If the render is not running and not finished (for example after a restart), it starts it again.
param([int]$Total = 2328, [switch]$Once, [ValidateSet("w","v")][string]$Fmt = "w")
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path + "\renders\01-intro-v3"; $dir = "$root\take60\$Fmt"
$size = if ($Fmt -eq "v") { "1080x1920" } else { "3840x2160" }; $cmd = "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File $PSScriptRoot\render_night.ps1 -Fmt $Fmt -Size $size -Fps 60 -Samples 32 -Feed feed60 -Out take60"
if ($Fmt -eq "v") { $cmd = "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File $PSScriptRoot\night_tall.ps1" }; $begin = [datetime]"2026-12-23 21:30"; $tall = "$root\night-tall.log"
function Runner { @(Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { ($Fmt -eq 'w' -and $_.CommandLine -like '*render_night.ps1*-Out take60*') -or ($Fmt -eq 'v' -and $_.CommandLine -like '*-File*night_tall.ps1*' -and $_.CommandLine -notlike '*-Test*') }).Count -gt 0 }
$Host.UI.RawUI.WindowTitle = "Anekbit 4K render"
while ($true) {
  $f = @(Get-ChildItem $dir -Filter *.png -ErrorAction SilentlyContinue | Sort-Object LastWriteTime); $n = $f.Count
  $note = "Rendering"
  if ($Fmt -eq "v" -and (Test-Path $tall) -and (Select-String $tall -Pattern "  FINISHED" -Quiet)) { $note = "FINISHED. The tall video is in Anekbit Videos" }
  elseif ($Fmt -eq "v" -and $n -ge $Total -and (Runner)) { $note = "All frames done, adding words and sound" }
  elseif ($Fmt -eq "v" -and (Get-Date) -lt $begin) { $note = "Waiting, starts by itself at 9:30 PM" }
  elseif ($Fmt -eq "w" -and $n -ge $Total) { $note = "FINISHED. Open Claude and say: check the render" }
  elseif (-not (Runner)) {
    if (-not (Test-Path "E:\Anekbit-Studio\blender")) { $note = "STOPPED: connect the E: disk" }
    else { [void](Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmd }); $note = "It was stopped. Started again, the first new frame takes about 2 minutes" }
  }
  $left = $Total - $n; $eta = ""; $sec = 0
  if ($n -gt 12 -and $left -gt 0) {
    $k = [math]::Min(20, $n - 1); $gaps = for ($i = $n - $k; $i -lt $n; $i++) { ($f[$i].LastWriteTime - $f[$i - 1].LastWriteTime).TotalSeconds }
    $sec = ($gaps | Sort-Object)[[int][math]::Floor($k / 2)]; $t = [timespan]::FromSeconds($sec * $left); $eta = "$([int][math]::Floor($t.TotalHours)) h $($t.Minutes) min left, ready about $((Get-Date).Add($t).ToString('ddd h:mm tt'))"
  }
  $p = [math]::Min(1.0, [double]$n / $Total); $b = [int](40 * $p)
  if (-not $Once) { Clear-Host }
  Write-Host ""; Write-Host "  ANEKBIT $(if ($Fmt -eq 'v') { 'TALL' } else { '4K' }) VIDEO" -ForegroundColor DarkYellow; Write-Host ""
  Write-Host ("  [" + ("#" * $b) + ("-" * (40 - $b)) + "]  " + ("{0:n1}" -f (100 * $p)) + " %"); Write-Host ""
  Write-Host "  Frames:  $n of $Total"
  if ($sec) { Write-Host ("  Speed:   {0:n0} seconds a frame" -f $sec) }
  if ($eta) { Write-Host "  Time:    $eta" }
  if ($n) { Write-Host "  Last:    frame saved at $($f[-1].LastWriteTime.ToString('h:mm:ss tt'))" }
  Write-Host "  Status:  $note"; Write-Host ""; Write-Host "  You can close this window, the render keeps going." -ForegroundColor DarkGray
  if ($Once) { break }; Start-Sleep 20
}
