#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_SERIAL:?Choose an authorized device from adb devices}"
frame_adb() { adb -s "$ANDROID_SERIAL" "$@"; }
if [[ ${1:-} == pair ]]; then
  if [[ "$ANDROID_SERIAL" == *:* ]]; then
    echo 'Pair over USB to protect the frame key.' >&2
    exit 1
  fi
  [[ -s .private/frame.key && -f build/frame.apk ]] || exit 1
  frame_adb install -r build/pairing.apk
  tmp=/data/local/tmp/home-frame-$(openssl rand -hex 12)
  trap 'frame_adb shell rm -f "$tmp"; frame_adb install -r build/frame.apk' EXIT
  frame_adb push .private/frame.key "$tmp"
  frame_adb shell "chmod 600 $tmp; run-as org.homeframe.display sh -c 'umask 077; mkdir -p files; cat >files/frame.key; wc -c <files/frame.key' <$tmp" | tr -d '\r ' | grep -x 64
  frame_adb shell rm -f "$tmp"
  trap - EXIT
fi
frame_adb install -r build/frame.apk
frame_adb shell am start -W -n org.homeframe.display/.Frame
