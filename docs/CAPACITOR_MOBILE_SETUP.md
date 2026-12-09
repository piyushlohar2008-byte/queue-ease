# QueueEase mobile app setup

QueueEase keeps its existing React/Vite frontend and Express API. Capacitor wraps the Vite build for Android and iOS; it does not move the React UI to a different framework.

## Project setup

Capacitor is installed in `frontend/` and configured in `frontend/capacitor.config.json` with `webDir: "dist"`. Native projects are in `frontend/android/` and `frontend/ios/`.

From `frontend/`, use:

```sh
npm install
npm run cap:sync:android
npm run cap:open:android
```

For iOS, on macOS with Xcode installed:

```sh
npm run cap:sync:ios
npm run cap:open:ios
```

`cap:sync:*` builds the correct Vite mode and copies the generated assets and plugin configuration to the native project. Re-run it after web code or dependency changes.

### Run against the local API in the Android emulator

The repository has a local API at `http://localhost:5000/api`; it does not contain a deployed HTTPS API address. For emulator-only development, the Android local mode uses ADB port forwarding so `localhost` inside the emulator reaches the developer computer. It keeps cookie sessions on the same site and does not alter production build settings.

1. Start the API from `backend/` with `npm run dev`.
2. Start an Android emulator and connect it to ADB.
3. From the repository root, forward the API port:

   ```sh
   adb reverse tcp:5000 tcp:5000
   ```

4. In `frontend/`, copy `.env.android-local.example` to `.env.android-local`.
5. Sync the local debug build:

   ```sh
   npm run cap:sync:android:local
   ```

6. Build and install the debug APK from `frontend/android/`:

   ```sh
   gradlew.bat assembleDebug
   adb install -r app/build/outputs/apk/debug/app-debug.apk
   adb shell am start -n com.queueease.app/.MainActivity
   ```

The debug-only network security file permits cleartext traffic only to `localhost`. The local sync temporarily uses `http://localhost` for the Android app origin and restores the normal HTTPS Capacitor config afterward. Re-run `adb reverse` whenever the emulator restarts. Do not distribute this local debug APK.

## API address and cookie sessions

An installed app cannot reach the developer computer through `localhost`. Set a reachable API URL when building the app. Use a real HTTPS API host, for example in `frontend/.env.android` and `frontend/.env.ios`:

```dotenv
VITE_API_BASE_URL=https://YOUR_API_HOST/api
```

Replace `YOUR_API_HOST` with the deployed API host. Vite embeds this value into the app, so it is a public URL, not a place for secrets. Do not ship `http://localhost:5000/api` in an installed build.

On the Express server, set `CORS_ORIGINS` to include the actual web origin and the Capacitor origins:

```dotenv
CORS_ORIGINS=https://YOUR_WEB_HOST,capacitor://localhost,https://localhost
COOKIE_SECURE=true
COOKIE_SAME_SITE=none
```

For local web development, keep the existing localhost web origin and use `COOKIE_SECURE=false` with `COOKIE_SAME_SITE=lax`. For production mobile sessions, HTTPS is required: `SameSite=None` cookies must also be `Secure`. The app uses the existing HttpOnly cookie sessions; the API requests continue to include credentials.

Create `.env.android` only after deploying the API to a reachable HTTPS host. The production `build:android` command rejects localhost and non-HTTPS API URLs; the local emulator configuration is separate and debug-only.

## Native tools and limits

Android builds need Android Studio, a JDK, and the Android SDK. iOS builds need macOS and Xcode. `npx cap doctor` checks whether those native tools are available. Web builds and Capacitor asset sync can run without the IDEs, but a synced project is not the same as a compiled or device-tested app.

