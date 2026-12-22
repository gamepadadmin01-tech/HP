#!/bin/bash
# bash render_shots.sh <v|w> <WxH> <samples> <fps> <out dir> [shot ...]   Renders every studio shot; finished frames are skipped, so it can be stopped and restarted.
B=/e/Anekbit-Studio/blender/blender-5.2.2-windows-x64/blender.exe; P=$(cygpath -m "$(dirname "$0")/phone_studio.py")
F=$1; R=$2; N=$3; FPS=$4; O=$5; shift 5
declare -A BEATS=([lens]=2.7 [pad]=2.3 [logo]=6 [camicon]=4.5 [webcam]=5.5 [camset]=3 [secure]=4 [spin]=4 [home]=6 [tilt]=8 [langs]=6 [icons]=7)
for s in ${@:-lens pad logo camicon camset secure spin home tilt langs icons}; do
  n=$(python -c "import math;print(math.ceil(${BEATS[$s]}*.4615768*$FPS)+1)"); mkdir -p "$O/$F/$s"
  $B -b --factory-startup --python "$P" -- $s "$(cygpath -m "$O")/$F/$s/f" $R $N 1-$n $FPS 2>&1 | grep -E "Error:|line [0-9]" | grep -v "HIP\|unfreed"
  echo "$F $s $n frames, on disk $(ls "$O/$F/$s" | wc -l), $(date +%H:%M:%S)"
done
