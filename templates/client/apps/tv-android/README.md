# The TV app

A thin Android TV and Google TV app: one full-screen WebView showing the host's desk at
`/screen`, where the screen pairs by a code and then shows what it is set to. Nearly everything
lives in the page; the app passes the remote's keys to it, keeps the screen awake, and recovers
when the page cannot be reached, showing the last frame it showed meanwhile.

- Its id, its name and the address it loads are `product.ts`'s `tv`: `pnpm cos client
  generate` writes them to `tv.properties`, which `app/build.gradle.kts` reads. Change
  `product.ts`, never this folder. `pnpm cos app check` says what is missing.
- The address is `https://desk.<hostname>/screen` for the environment's hostname in
  `product.ts`, or `https://<tv desk>/screen` when `tv.desk` (or
  `tv.environments.<name>.desk`) names the host's desk.
- Kotlin, one activity, no libraries beyond Android's own, minSdk 26, targetSdk 36. It is not
  published to a store: it is installed on the TV over the network with `adb`.

## What you need

- Android Studio (its Java and its SDK; `pnpm tv:build` finds Android Studio's Java on a Mac,
  else set `JAVA_HOME`), or a JDK 17 or later and the Android SDK with `ANDROID_HOME` set.
- `adb` (Android Studio's platform tools: `~/Library/Android/sdk/platform-tools` on a Mac).

## Build

From the repo's root:

```sh
pnpm tv:build                    # one environment, or:
COS_ENV=staging pnpm tv:build    # when product.ts declares several
# -> apps/tv-android/app/build/outputs/apk/debug/app-debug.apk
#    (and release/app-release.apk with a keystore, below)
```

The Gradle wrapper downloads Gradle on first use. `local.properties` names the SDK
(`sdk.dir=...`); Android Studio writes it when it opens the folder, or set `ANDROID_HOME`.

## Install on the TV over the network

Once, on the TV: Settings, System, About, press Android TV OS build seven times to turn on
developer options; then in Developer options turn on USB debugging and network (wireless)
debugging. Note the TV's address (Settings, Network).

```sh
adb connect <tv address>:5555    # the TV asks once to accept this computer's key
pnpm tv:install                  # the signed release build if there is one, else the debug build
```

With more than one device connected, name the TV: `ANDROID_SERIAL=<tv address>:5555 pnpm
tv:install`. Then open the app from the TV's apps row. The first time, it shows a 6-character
code: an admin types it on the host (pairing a screen) and names the screen.

## Open and close it over adb

```sh
adb shell am start -n <app id>/dev.composableos.tv.MainActivity
adb shell am force-stop <app id>
```

## The remote

| Remote | The page receives (`KeyboardEvent.key`) |
| --- | --- |
| The arrows | `ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight` |
| OK (centre) | `Enter` |
| Back (a short press) | `Escape` (keydown and keyup, sent when Back is released) |
| Back (held about a second) | nothing: the app closes |
| Play/pause, next, previous, fast forward, rewind | `MediaPlayPause`, `MediaTrackNext`, `MediaTrackPrevious`, `MediaFastForward`, `MediaRewind` |
| Home | not sent: always goes to the TV's home screen |

Back never leaves the page, at its top level too: the page decides what Escape means.
`KeyboardEvent.code` is empty for remote keys, so match on `key`. `keyCode` is 37 to 40 for
the arrows, 13 for Enter, 27 for Escape, 179, 176, 177, 228 and 227 for the media keys (some
remotes send MediaPlay and MediaPause, both 179). The page should call `preventDefault()` on
the keys it handles: the WebView moves focus between links and buttons on arrows it does not.

## Leaving the app

- **Home** on the remote, always.
- **Hold Back for about a second.**

## A debug build on another address

Debug builds take a `url` extra (release builds ignore it), and allow plain `http://` on the
local network (release builds are HTTPS only):

```sh
adb shell am start -n <app id>/dev.composableos.tv.MainActivity --es url http://192.168.0.10:8765/
```

Or build one with another address: `COS_SCREEN_URL=http://192.168.0.10:8787/screen pnpm
tv:build`. Never for a TV in use. Debug builds also take `--el back_hold_ms 300` to shorten the
Back hold (`adb shell input keyevent --longpress` holds a key for about 400 ms), allow Chrome's
remote debugging (`chrome://inspect` while adb is connected) and copy the page's `console` to
logcat (tag `ScreenTV`). The screen's own cookies are `__Host-` cookies, which a browser keeps
only over HTTPS: pairing needs the real desk address.

`test-page/index.html` is a small page for checking the app on a TV: the last key, the origin,
the viewport, `localStorage` kept between loads, a sound on OK, and off-origin navigation
(`F` and `J`). Serve it with `python3 -m http.server 8765 --directory test-page` and open it
with `--es url`.

## Start on boot

Off. To turn it on, set `start_on_boot` to `true` in `app/src/main/res/values/config.xml`,
rebuild and reinstall. **Android 10 and later may block it** (background activity start limits:
logcat says `Abort background activity starts`): it then needs "Display over other apps" for
the app, granted on the TV if it offers it for an installed app, or with
`adb shell appops set <app id> SYSTEM_ALERT_WINDOW allow`. Without it, open the app from the
apps row after a power cut. Debug builds answer
`adb shell am broadcast -a <app id>.TEST_BOOT -p <app id>` to try it.

## Release build

Release signing reads `keystore.properties` (git-ignored, as are `*.jks` and `*.keystore`;
`cos app check` refuses a key in the repo). A person makes the key once and keeps it safe:
every later update needs the same one.

```sh
cd apps/tv-android
keytool -genkeypair -v -keystore release.jks -alias tv -keyalg RSA -keysize 4096 -validity 10000
cp keystore.properties.example keystore.properties   # then fill in the passwords
cd ../.. && pnpm tv:build
```

A release build cannot be installed over a debug build (another signature): uninstall first.

## Uninstall

```sh
adb uninstall <app id>
```

This also deletes the page's cookies and storage, so the TV pairs again: an admin removes the old
screen on the host.

## Its banner

`app/src/main/res/drawable/banner.xml` is a plain screen on dark grey. For the company's own,
add `app/src/main/res/drawable-xhdpi/banner.png` (640 by 360 pixels) and delete `banner.xml`.

## How it behaves

- The page should be designed for a 960 by 540 CSS-pixel viewport (a 1920 by 1080 TV at a
  `devicePixelRatio` of 2).
- The screen stays on while the app is in front; full screen, no system bars, landscape.
- If the page fails to load (no network, HTTP 4xx or 5xx, unreachable), the last frame it showed
  stays on the screen with a small "Reconnecting…" mark; before any was kept, a dark screen says
  it is retrying. It retries after 2 s, doubling up to 30 s, at once when the network comes back
  and when the app comes back to the front; never while in the background.
- When the network comes back after a loss, the page is loaded again (it may be out of date).
- The last frame is kept 10 s after each load and every 5 minutes, at half size, in the app's
  own storage (not backed up; gone on uninstall). It shows what was on the TV, nothing more.
- If the WebView's renderer dies, the WebView is made again and the page reloaded.
- Coming back to the app after more than 15 minutes away reloads the page.
- Cookies, `localStorage` and IndexedDB are kept in the app's data until it is uninstalled.
- No JavaScript bridge, no file access, no mixed content; it navigates only within the screen
  address's origin (scheme, host and port), and ignores links elsewhere.
