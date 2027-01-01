# Where inside the PC do the phone's packets wait? Run as administrator. Records only UDP port 47799 (our test stream), first 64 bytes, with Windows' own
# pktmon, at every stage (Wi-Fi driver, filters, Windows) for $Seconds. Changes no setting; its one capture filter is removed again.
# powershell -File inside-pc.ps1 <output folder> [seconds]
param([string]$Out, [int]$Seconds = 24)
$ErrorActionPreference = 'Continue'; New-Item -ItemType Directory -Force $Out | Out-Null
Start-Transcript "$Out\log.txt" | Out-Null
$had = pktmon filter list | Out-String
if ($had -match '(?m)^\s*1\s') { "another capture filter exists, not touched: stopping"; $had; Stop-Transcript; exit 2 }
pktmon filter add phone-test -t UDP -p 47799
pktmon start --capture --pkt-size 64 --file-name "$Out\cap.etl" --file-size 200
Start-Sleep $Seconds
pktmon stop
pktmon filter remove
pktmon comp list | Out-File "$Out\comp.txt" -Encoding utf8
pktmon etl2txt "$Out\cap.etl" -o "$Out\cap.txt" | Out-Null
Get-NetAdapterBinding -Name 'Wi-Fi' -AllBindings | Out-String -Width 200 | Out-File "$Out\bindings.txt" -Encoding utf8
'done' | Out-File "$Out\done.txt"; Stop-Transcript | Out-Null
