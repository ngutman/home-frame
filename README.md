# Home Frame

Turn an Android photo frame into a slideshow with a Home Assistant dashboard. Tap the left or right third to browse photos. Tap the center to see the weather, check room temperatures and humidity, or change the slideshow speed.

| Slideshow | Dashboard |
| :---: | :---: |
| ![Illustrated sunrise with a clock and weather overlay](docs/screenshots/slideshow.png) | ![Dashboard with four rooms, device readings and playback controls](docs/screenshots/dashboard.png) |

Both screenshots come from the offline demo and use invented readings.

> [!IMPORTANT]
> Google Photos is optional. Home Frame reads a shared album through an **unofficial** web interface that can change without notice. **Anyone with the sharing link can view the album.** Leave the link blank to use the bundled landscapes.

## Try it without hardware

With Node.js and npm installed, run

```sh
npm ci --ignore-scripts
node demo.mjs
```

Open **build/demo.html** locally. Everything is embedded, including the two illustrated landscapes, icons, font and invented readings. The demo makes no network requests. Resize the window to try portrait or landscape. In the demo, **Licenses** takes the place of the Frameo shortcut.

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

## How it works

```mermaid
flowchart LR
    Display["Android frame"] -->|"HTTPS on LAN port 8743"| Service["Home Frame app on Home Assistant OS"]
    Service -->|"Read entity states via Supervisor"| Core["Home Assistant Core"]
    Service -->|"Optional shared album over HTTPS"| Photos["Google Photos"]
```

The display uses its own pairing key and checks the server certificate. The Home Assistant token and album link stay on the server. The display needs no Google login.

- Every 30 seconds the display requests weather, rooms and device readings from `/status`.
- Every minute it checks `/album` for photo IDs. The server refreshes the shared album about every 30 minutes and retries failures after two minutes. Large albums can take several minutes to load.
- For each requested photo, including preloads, the server fetches the image from Google and returns a resized JPEG through `/photo/{key}`.

All three routes require the display key and provide read-only access. Keep port 8743 on your LAN.

## Hardware compatibility

| Component | What to check |
| --- | --- |
| Display | Android 6 or newer, a recent WebView and authorized USB debugging. The original setup ran on a 1280 × 800 Frameo frame with Android 6.0.1, 1 GB RAM and Chromium 106. |
| Orientation | Browser tests cover 1280 × 800 landscape and 800 × 1280 portrait. |
| Launcher | Check that the firmware lets you choose a default Home app if you want the slideshow to return after a reboot. Keep the original launcher installed. |
| Server | The Home Assistant OS app targets `aarch64` and `amd64`. The original setup used a 64-bit Raspberry Pi 5. |

## Install on a frame

### Requirements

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

For Google Photos, paste one short album sharing link into **.private/album.url**. Keep that file private and keep a backup of your photos elsewhere.

### 2. Deploy the Home Assistant app

```sh
./deploy.sh
```

This installs a local app called Home Frame, with the slug `local_home_frame`. It refuses to replace an existing installation in install mode. The helper transfers your settings to the app's data directory over SSH, then retrieves a service certificate and a separate display key.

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

## License

Home Frame is available under the [MIT License](LICENSE). The Android APK and standalone demo include the notices for [Manrope](https://fontsource.org/fonts/manrope) (SIL Open Font License 1.1) and [Lucide](https://lucide.dev/) (ISC and Feather MIT). In the demo, tap the center and choose **Licenses** to read them offline.

## Credits

Inspired by [Wes Bos's photo frame project](https://wesbos.com/hacking-smart-photo-frames). Shared album pagination follows the format used by [the community Google Photos album reader](https://www.npmjs.com/package/@marcus5914/google-photos-album-image-url-fetch).
