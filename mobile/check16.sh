set -eu
mkdir screenshots
app=com.orizis.pokerten.dev
adb shell input keyevent 82
adb install mobile/android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -W -n $app/com.orizis.pokerten.MainActivity
for n in 1 2 3 4 5 6; do
  sleep 6
  adb exec-out screencap -p > screenshots/$n.png
  adb shell uiautomator dump /sdcard/window.xml >/dev/null || continue
  adb exec-out cat /sdcard/window.xml > screenshots/$n.xml
  if grep -iEq 'Play as a Guest|Continue with Google' screenshots/$n.xml; then echo "Sign-in visible on clean installation"; exit 0; fi
done
adb logcat -d | grep -E 'Uncaught|FATAL EXCEPTION|chromium.*ERROR' | tail -10 || true
exit 1