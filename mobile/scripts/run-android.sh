#!/usr/bin/env bash
# Builds the debug app, installs it on the emulator (booting one if no device is attached) or USB phone, and opens it on Metro.
# Usage, from mobile/: npm run local  (Metro must already run: npm start). AVD=<name> picks the emulator.
set -euo pipefail
export MSYS_NO_PATHCONV=1 # Git Bash would rewrite device paths such as /data/local/tmp

cd "$(dirname "$0")/.."
PKG=app.hoardly
PORT=8081

: "${ANDROID_HOME:=${ANDROID_SDK_ROOT:-}}"
if [ -z "$ANDROID_HOME" ]; then
	for d in "${LOCALAPPDATA:-}/Android/Sdk" "$HOME/Library/Android/sdk" "$HOME/Android/Sdk"; do
		[ -d "$d" ] && ANDROID_HOME=$d && break
	done
fi
[ -d "$ANDROID_HOME" ] || { echo "Android SDK not found: set ANDROID_HOME" >&2; exit 1; }
export ANDROID_HOME
if [ -z "${JAVA_HOME:-}" ]; then
	for d in "/c/Program Files/Android/Android Studio/jbr" "/Applications/Android Studio.app/Contents/jbr/Contents/Home" "/opt/android-studio/jbr"; do
		[ -d "$d" ] && export JAVA_HOME=$d && break
	done
fi
ADB="$ANDROID_HOME/platform-tools/adb"

curl -s -m 3 "http://localhost:$PORT/status" | grep -q running || { echo "Metro isn't running: start it with npm start in another terminal" >&2; exit 1; }

if ! "$ADB" devices | grep -q -w device; then
	AVD=${AVD:-$("$ANDROID_HOME/emulator/emulator" -list-avds | head -1 | tr -d '\r')}
	[ -n "$AVD" ] || { echo "No device attached and no emulator: make one in Android Studio's Device Manager" >&2; exit 1; }
	echo "Booting emulator $AVD"
	nohup "$ANDROID_HOME/emulator/emulator" -avd "$AVD" >/dev/null 2>&1 &
fi
"$ADB" wait-for-device
until [ "$("$ADB" shell getprop sys.boot_completed | tr -d '\r')" = 1 ]; do sleep 2; done
# An emulator can boot with its network down: the app then can't reach Supabase
"$ADB" get-serialno | grep -q '^emulator-' && "$ADB" shell "svc wifi enable; svc data enable"

# Only the device's architecture: all four take over 15 minutes
ABI=$("$ADB" shell getprop ro.product.cpu.abi | tr -d '\r')
(cd android && ./gradlew app:installDebug -PreactNativeArchitectures="$ABI" -PreactNativeDevServerPort=$PORT)

# The app looks for Metro at 10.0.2.2, which some machines' firewalls block: send it to localhost through adb instead
"$ADB" reverse tcp:$PORT tcp:$PORT
PREFS=android/build/dev-prefs.xml # relative: Windows adb can't open Git Bash's /tmp
mkdir -p android/build
printf '%s' "<?xml version='1.0' encoding='utf-8' standalone='yes' ?><map><string name=\"debug_http_host\">localhost:$PORT</string></map>" >"$PREFS"
"$ADB" push "$PREFS" /data/local/tmp/hoardly-prefs.xml >/dev/null
rm "$PREFS"
"$ADB" shell "run-as $PKG mkdir -p shared_prefs && run-as $PKG cp /data/local/tmp/hoardly-prefs.xml shared_prefs/${PKG}_preferences.xml"

"$ADB" shell am force-stop $PKG
"$ADB" shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null
echo "Opened $PKG ($ABI). The first bundle after npm start -- --reset-cache takes a few minutes."
