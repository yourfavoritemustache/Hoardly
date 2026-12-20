# Android app: build and install

The app isn't on Google Play: build a signed APK, then install it on the phone yourself. The code is in `mobile/`, with its own packages.

## Develop

Needs Node, Android Studio (its SDK and an emulator or a phone with USB debugging) and JDK 17 (Android Studio's own works).

1. In `mobile/`: copy `.env.example` to `.env`. Empty `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` talk to a local `supabase start` from the emulator; for the hosted project fill in its URL and publishable key (Supabase → Settings → API)
2. `npm ci`
3. `npm start` in one terminal, `npm run local` in another (`mobile/scripts/run-android.sh`, in Bash: Git Bash on Windows). It boots the first emulator if no device is attached (`AVD=<name>` picks another), builds the debug app for that device's architecture only, installs it, points it at Metro on `localhost:8081` through `adb reverse`, and opens it. It finds the SDK and Android Studio's JDK unless `ANDROID_HOME` and `JAVA_HOME` are set
4. `npm test` runs the Jest tests (CI runs them too), `npm run lint` the linter

After changing `.env`: `npm start -- --reset-cache`.

## 1. Make a signing key, once

Android only installs an update signed with the same key as the installed app. Lose the key and the next APK won't install over the old one: you'd uninstall first (your Bookmarks are on the server, so only the phone's settings go).

With `keytool` from JDK 17 (Android Studio: `<Android Studio>/jbr/bin/keytool`):

```sh
keytool -genkeypair -v -storetype PKCS12 -keystore hoardly-release.keystore -alias hoardly -keyalg RSA -keysize 2048 -validity 10000
```

It asks for one password, which is both the keystore's and the key's: use it for both password settings below. Keep the file **outside the repo** (e.g. `~/.android/hoardly-release.keystore`) and back it up with its password in your password manager. Never commit it: `*.keystore` and `*.jks` are git-ignored in `mobile/` as a safety net.

## 2. Build the APK

### On GitHub (any computer)

Once, in the repo's Settings → Secrets and variables → Actions:

- Variables: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (the hosted project's)
- Secrets: `ANDROID_KEYSTORE_BASE64` (the keystore file as base64: `base64 -w0 hoardly-release.keystore` in Bash, `[Convert]::ToBase64String([IO.File]::ReadAllBytes("hoardly-release.keystore"))` in PowerShell), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`hoardly`), `ANDROID_KEY_PASSWORD`

A pushed release tag (`vX.Y.Z`, see `docs/agents/releases.md`) runs **android-release** on its own: the APK, `hoardly-X.Y.Z.apk`, is attached to the tag's GitHub Release (Releases on the repo's page). For a test build, Actions → **android-release** → **Run workflow**; when it ends, download the `hoardly-X.Y.Z-dev.<n>` artifact from the run's page: a zip holding `app-release.apk`. Each run's number is the app's version code, so each APK installs over the last. The APK is for 64-bit ARM phones (`arm64-v8a`, nearly every current phone) unless you pick all four processor types when starting the run, which takes longer. Runs keep their compiled C++ (ccache) and Gradle's build cache, so a run after the first is faster while the packages don't change.

### On your computer (Linux, macOS, WSL)

Put the key's details in `~/.gradle/gradle.properties` (your home folder, outside the repo):

```properties
MYAPP_UPLOAD_STORE_FILE=/home/you/.android/hoardly-release.keystore
MYAPP_UPLOAD_STORE_PASSWORD=...
MYAPP_UPLOAD_KEY_ALIAS=hoardly
MYAPP_UPLOAD_KEY_PASSWORD=...
```

(Or as environment variables `ORG_GRADLE_PROJECT_MYAPP_UPLOAD_STORE_FILE` and so on.) Without them the APK is signed with this computer's debug key instead, which only updates an app built on the same computer.

Fill `mobile/.env` with the hosted project's `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, and raise `APP_VERSION_CODE` above the installed app's (Android refuses a lower one). Then in `mobile/`:

```sh
npm ci
npm run build
```

The APK is `mobile/android/app/build/outputs/apk/release/app-release.apk`.

On Windows the release build fails with ninja's "Filename longer than 260 characters": use GitHub (above) or WSL. (Untested alternative: turn on Windows long paths, `LongPathsEnabled=1`, and install CMake 3.31 or newer from Android Studio's SDK Manager.)

## 3. Install

1. Copy `app-release.apk` to the phone (USB, Drive, email to yourself), or with USB debugging on: `adb install -r app-release.apk`
2. On the phone, open the file; allow your file manager or browser to **Install unknown apps** when asked
3. Open Hoardly and sign in with email and password (and the TOTP code, if it's on)

To update, install the new APK the same way: it replaces the app and you stay signed in.

## Reminder notifications

The phone notifies you when a Bookmark's Reminder is due, even with Hoardly closed or offline; tapping the notification opens the Bookmark. Hoardly asks for notifications the first time you set a Reminder. It schedules them itself (no push server) from the Bookmarks it syncs: when it opens or comes back to the screen, after you change a Bookmark, and every 15 minutes or so in the background, when Android lets it. Some phone makers stop background work hard (battery saving); there, a Reminder set on the web or in the extension may only reach the phone once you open Hoardly.

A Reminder set elsewhere that comes due before the phone has synced it notifies late, once the phone syncs. With emails on, the server clears it at its time and emails it; the phone may then never see it. Settings › Reminders › **Email me Reminders** (also in the web app's settings) turns the emails off: the server then keeps a due Reminder for a day before clearing it, so a phone that syncs within that day still notifies. One the phone doesn't sync within a day is silent everywhere. Hoardly tells you once if notifications or exact alarms are off, with a way to the setting.
