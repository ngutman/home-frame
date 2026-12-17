# Home Frame

An Android photo frame that doubles as a glanceable Home Assistant dashboard. Leave the slideshow running, then tap the center to check the house. The frame talks to a local Home Assistant app over HTTPS. No Google login or Home Assistant token goes on the display.

![Illustrated dawn landscape included in the offline demo](android/assets/dawn.svg)

## Try it without hardware

With Node.js and npm installed, run

```sh
npm ci --ignore-scripts
node demo.mjs
```

Open **build/demo.html** locally. Everything is embedded, including the two illustrated landscapes, icons, font and invented readings. The demo makes no network requests. Resize the window to try portrait or landscape.

| Tap | Action |
| --- | --- |
| Left third | Go back through recent photos |
| Center third | Open weather, room readings and device status |
| Right third | Advance to another photo |
| Timer | Cycle through 1, 2, 5, 10, 15, 30 or 60 minutes |
| Fit / Fill | Keep the whole image with blurred margins or crop to the screen |
| Frameo | Open the original Frameo app on compatible hardware |

Taps switch photos directly. Automatic changes use a soft fade. The display preloads up to seven upcoming photos and keeps a small in-memory history. A cold start or rapid browsing can still require a download.

The dashboard closes after 30 seconds. Fit and timing survive restarts. The album shuffles without replacement and skips videos. The display stays awake while the app is visible.

## Install on a frame

### Requirements

- An Android 6+ device with authorized USB debugging and a modern WebView (tested on Chromium 106). The stock WebView on some older devices lacks required JavaScript features.
- Home Assistant OS with the Terminal & SSH app, host SSH access, and a stable LAN IPv4 address. The deployment helper expects the current HA Apps CLI and a privileged host SSH connection on port 22222. Review [deploy.sh](deploy.sh) before running it.
- Bash, Python 3.11+, OpenSSL 3+, JDK 17, Node.js, npm, Android platform tools, SDK platform 34 and build tools 34.0.0. Set `ANDROID_HOME` to the SDK directory.

### 1. Configure your own instance

```sh
umask 077
mkdir -p .private
cp settings.example.json .private/settings.json
touch .private/album.url
```

Edit **.private/settings.json**. Replace the documentation address with the Home Assistant server's LAN IPv4 address. Use your own entity IDs from Developer Tools → States. Only `server_ip` is required. Include up to four rooms. The water reading uses a climate entity's `current_temperature` attribute. The clock uses the display's local time zone.

For Google Photos, paste one short album sharing link into **.private/album.url**. Anyone with this link can see the album. Leave the file empty to use the illustrations. Album access relies on the unofficial shared-page format and can break if Google changes it. Keep a backup of your photos elsewhere.

### 2. Deploy the Home Assistant app

```sh
./deploy.sh
```

This installs a local app called Home Frame, with the slug `local_home_frame`. It refuses to replace an existing installation in install mode. The helper transfers your settings to the app's data directory over SSH, then retrieves a service certificate and a separate display key. Keep port 8743 on your LAN. The client checks the certificate and server address.

The app polls the album roughly every 30 minutes and retries failures after two minutes. Large albums may take several minutes to appear. The frame checks the catalog every minute and home readings every 30 seconds. The server fetches images on demand and returns resized JPEGs. It exposes read-only routes for status, the album index and individual images.

### 3. Build and pair over USB

```sh
npm ci --ignore-scripts
adb devices -l
export ANDROID_SERIAL='replace-with-your-usb-device-serial'
./build.sh pair
./install.sh pair
```

Pairing installs a temporary debuggable APK to write the key into private app storage, then replaces it with the release APK. Keep the USB cable attached until installation completes. If interrupted, repeat the install and confirm the final release installed. Store the signing key and password securely for future updates.

### 4. Choose the launcher

Confirm the app displays your readings. Press Android Home or use the following command.

```sh
adb -s "$ANDROID_SERIAL" shell am start -a android.intent.action.MAIN -c android.intent.category.HOME
```

Select **Home Frame → Always**. Leave the original launcher installed. Reboot once to verify the choice persists on your model. If needed, open Android's Home settings to select the previous launcher.

```sh
adb -s "$ANDROID_SERIAL" shell am start -a android.settings.HOME_SETTINGS
```

Some custom Android builds omit that settings screen. With another launcher installed, uninstalling `org.homeframe.display` also removes the Home Frame preference and its local pairing.

## Maintenance and privacy

- Run `./deploy.sh configure` after editing the local album or entities. Run `./deploy.sh update` after changing the server code. A server IP change requires a new service certificate and a rebuilt client.
- Run `./build.sh && ./install.sh` to update an already paired display. If your device supports legacy network ADB, use it only on a trusted, isolated network. Its traffic is unencrypted. Never forward it to the internet. This project does not enable it.
- Protect Home Assistant backups and the entire **.private/** directory. Share source files only. APKs include a deployment-specific server address and certificate. Keep personal photos, screenshots, secrets and build artifacts out of commits.
- To revoke access, stop the Home Assistant app and turn off sharing for the album in Google Photos. A displayed photo can remain on screen until you leave the app.

## Tests

```sh
node tests/slideshow.cjs
python3 -m unittest discover -s tests -p '*_test.py'
uv run --with aiohttp --with pillow bash tests/smoke.sh
node demo.mjs
uv run --with playwright python tests/check_demo.py
uv run --with playwright python tests/check_navigation.py
```

The smoke test uses a throwaway certificate and loopback port 8743. The optional browser test needs Google Chrome. All tests use synthetic inputs.

## Credits

Inspired by [Wes Bos's photo frame project](https://wesbos.com/hacking-smart-photo-frames). Shared album pagination follows the format used by [the community Google Photos album reader](https://www.npmjs.com/package/@marcus5914/google-photos-album-image-url-fetch). The build includes the license files for [Manrope](https://fontsource.org/fonts/manrope) and [Lucide](https://lucide.dev/).
