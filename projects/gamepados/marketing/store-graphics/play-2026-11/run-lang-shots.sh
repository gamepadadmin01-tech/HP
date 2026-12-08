#!/bin/bash
# Store screenshots for the priority languages (2026-12-08): phone 4K (2160x3840 / 3840x2160) + tablet (2560x1600).
# Run from this folder after `npm run build:play` in apps/controller-ui. One language at a time (light on the laptop).
#   bash run-lang-shots.sh                      -> English refresh + hi-IN es-419 pt-BR id tr-TR ru-RU
#   bash run-lang-shots.sh hi-IN id             -> only these
set -e
cd "$(dirname "$0")"
LANGS="${@:-hi-IN es-419 pt-BR id tr-TR ru-RU}"
if [ -z "$1" ]; then
  echo "== en (refresh: the 'PC not replying' screen now says OSapp Server)"
  TABLET=1 RAW_DIR=raw-tablet SCALE=2 node shoot.mjs why
  RAW_DIR=raw-4k SCALE=5 node shoot.mjs why
  node compose-tablet.mjs en
  SCALE=2 RAW=raw-4k node compose.mjs en
fi
for L in $LANGS; do
  echo "== $L"
  APP_LANG=$L RAW_DIR=raw-4k-$L SCALE=5 node shoot.mjs
  APP_LANG=$L TABLET=1 RAW_DIR=raw-tablet-$L SCALE=2 node shoot.mjs
  SCALE=2 RAW=raw-4k-$L node compose.mjs $L
  node compose-tablet.mjs $L
done
echo "ALL DONE"
