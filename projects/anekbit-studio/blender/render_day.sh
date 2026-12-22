#!/bin/bash
# bash render_day.sh <v|w> <WxH> <samples> <fps> <feed folder> <out folder>   Renders the whole one-take scene; finished frames are skipped, so it can be stopped and restarted.
D=$(cygpath -m "$(dirname "$0")"); R=E:/Anekbit-Studio/videos/2026-12-27-anekbit-intro/v3; N=$(python -c "import math;print(math.ceil(84*.4615768*$4)+1)")
/e/Anekbit-Studio/blender/blender-5.2.2-windows-x64/blender.exe -b --factory-startup --python "$D/day.py" -- day $R/$6/$1 $2 $3 1-$N $4 $R/$5/$1 2>&1 | grep -E "^Error|Error:|line [0-9]+, in"
echo "$1 $(ls /e/Anekbit-Studio/videos/2026-12-27-anekbit-intro/v3/$6/$1 | wc -l) of $N frames $(date +%H:%M)"
