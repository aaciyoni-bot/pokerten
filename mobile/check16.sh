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
  if grep -q 'android:id/immersive_cling_title' screenshots/$n.xml && grep -q 'text="Got it".*resource-id="android:id/ok".*bounds="\[225,182\]\[296,230\]"' screenshots/$n.xml; then
    adb shell input tap 260 206
    continue
  fi
  if grep -iEq 'Play as a Guest|Continue with Google' screenshots/$n.xml; then echo "Sign-in visible on clean installation"; adb shell am force-stop "$app"; adb shell am start -W -n $app/com.orizis.pokerten.MainActivity; sleep 10; adb exec-out screencap -p > screenshots/reopened.png; adb shell uiautomator dump /sdcard/window.xml; adb exec-out cat /sdcard/window.xml > screenshots/reopened.xml; grep -iEq 'Play as a Guest|Continue with Google' screenshots/reopened.xml; echo 'Sign-in visible on restart'; exit 0; fi
done
adb logcat -d | grep -E 'Uncaught|FATAL EXCEPTION|chromium.*ERROR' | tail -10 || true
exit 1