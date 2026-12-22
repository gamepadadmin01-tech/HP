# Long 4K render of the one-take scene. Waits for -Start, keeps the laptop awake while it runs (no Windows setting is changed),
# skips finished frames, restarts Blender if it stops, writes <Out>.log. Run it again to continue after a stop.
#   powershell -ExecutionPolicy Bypass -File render_night.ps1 -Start 21:30 -Fmt w -Size 3840x2160 -Fps 60 -Samples 32 -Feed feed60 -Out take60
param([string]$Start = "", [string]$Fmt = "w", [string]$Size = "3840x2160", [int]$Fps = 60, [int]$Samples = 32,
      [string]$Feed = "feed60", [string]$Out = "take60", [int]$From = 1, [int]$To = 0)
$root = ((Resolve-Path (Join-Path $PSScriptRoot "..")).Path -replace '\\', '/') + "/renders/01-intro-v3"; $dir = "$root/$Out/$Fmt"; $log = "$root/$Out-$Fmt.log"
$blender = "E:\Anekbit-Studio\blender\blender-5.2.2-windows-x64\blender.exe"; $day = (Join-Path $PSScriptRoot "day.py") -replace '\\', '/'
if (-not $To) { $To = [int][math]::Ceiling(84 * 0.4615768 * $Fps) + 1 }
$want = $To - $From + 1
function Say($m) { "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $m" | Out-File $log -Append -Encoding utf8 }
function Done { @(Get-ChildItem $dir -Filter *.png -ErrorAction SilentlyContinue | Where-Object { $_.Length -gt 10000 -and [int]$_.BaseName -ge $From -and [int]$_.BaseName -le $To }).Count }
New-Item -ItemType Directory -Force $dir | Out-Null
$mutex = New-Object System.Threading.Mutex($false, "AnekbitRenderNight"); if (-not $mutex.WaitOne(0)) { Say "another render is already running, stopping"; exit 2 }
Add-Type 'using System.Runtime.InteropServices; public class Awake { [DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f); }'
[void][Awake]::SetThreadExecutionState([uint32]2147483649)          # stay awake until this script ends; the screen may still turn off
if ($Start) { $t = [datetime]$Start; Say "waiting until $t for frames $From-$To"; while ((Get-Date) -lt $t) { Start-Sleep 5 } }
# do not start on top of a game: wait until no game is open and the graphics chip has been quiet for a minute
function Busy { if (Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match '^(F1_?\d|speed-dreams)' }) { return $true }
  $u = 0; try { $u = [int](& nvidia-smi --query-gpu=utilization.gpu --format=csv,noheader,nounits | Select-Object -First 1) } catch {}; return $u -gt 40 }
$quiet = 0; $told = $false
while ($quiet -lt 6) { if (Busy) { $quiet = 0; if (-not $told) { Say "a game is using the graphics chip, waiting for it to close"; $told = $true } } else { $quiet++ }; Start-Sleep 10 }
$bad = 0
while ((Done) -lt $want -and $bad -lt 5) {
  # a frame cut off by a crash is tiny or broken: remove the newest one so it is made again
  $n = Get-ChildItem $dir -Filter *.png | Sort-Object LastWriteTime | Select-Object -Last 1; if ($n) { Remove-Item $n.FullName }
  $before = Done; Say "Blender starts, $before of $want done"
  $p = Start-Process $blender -PassThru -WindowStyle Hidden -RedirectStandardOutput "$log.out" -RedirectStandardError "$log.err" -ArgumentList "-b --factory-startup --python `"$day`" -- day $dir $Size $Samples $From-$To $Fps $root/$Feed/$Fmt"
  $h = $p.Handle; try { $p.PriorityClass = 'AboveNormal' } catch {}
  $last = $before; $moved = Get-Date
  while (-not $p.HasExited) {
    Start-Sleep 10; $c = Done
    if ($c -gt $last) { $last = $c; $moved = Get-Date } elseif (((Get-Date) - $moved).TotalMinutes -gt 10) { Say "no new frame for 10 minutes, restarting Blender"; $p.Kill(); Start-Sleep 5 }
  }
  $after = Done; Say "Blender ended (code $($p.ExitCode)), $after of $want done"
  if ($after -gt $before) { $bad = 0 } else { $bad++; Start-Sleep 20 }
}
$c = Done; if ($c -ge $want) { Say "FINISHED $c of $want" } else { Say "FAILED at $c of $want" }
[void][Awake]::SetThreadExecutionState([uint32]2147483648); $mutex.ReleaseMutex()
