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

## Native tools and limits

Android builds need Android Studio, a JDK, and the Android SDK. iOS builds need macOS and Xcode. `npx cap doctor` checks whether those native tools are available. Web builds and Capacitor asset sync can run without the IDEs, but a synced project is not the same as a compiled or device-tested app.

