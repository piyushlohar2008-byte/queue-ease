# Android push notifications for app releases

QueueEase sends visitor queue alerts and app update alerts through Firebase Cloud Messaging (FCM). The Android app registers a visitor's device after sign-in and after the visitor grants notification permission. Queue events are pushed by the API as they happen. When a GitHub Release is published, GitHub Actions asks the Express API to send an update alert to registered devices. FCM can display these notifications while QueueEase is closed.

## One-time Firebase setup

1. The Firebase project is **QueueEase Mobile** (`queueease-mobile`).
2. Its Android app is registered as `com.queueease.app` (**QueueEase Android**).
3. The downloaded `google-services.json` is placed at `frontend/android/app/google-services.json`. This file is ignored by Git and must not be committed.
4. In Firebase Project settings, open **Service accounts**, generate a private key, and keep the downloaded JSON secret.
5. In the Firebase project, confirm **Cloud Messaging** is available for the Android app.

## Backend configuration

In Render, add:

- `FIREBASE_SERVICE_ACCOUNT_PATH`: path to a protected service-account JSON file (recommended on Render: `/etc/secrets/firebase-service-account.json`). Alternatively, set `FIREBASE_SERVICE_ACCOUNT_JSON` to the complete file contents.
- `APP_UPDATE_WEBHOOK_SECRET`: a unique, randomly generated secret (at least 32 random characters).

To configure Firebase in Render, open **Environment → Secret Files → Add file**, set the filename to `firebase-service-account.json`, paste the downloaded Firebase service-account JSON into its contents, then save. Render mounts this file at `/etc/secrets/firebase-service-account.json`. The protected Firebase JSON could not be transferred from the local Downloads folder by the browser automation, so this one private file still needs to be added directly in the Render dashboard.

The release workflow also needs these GitHub repository Actions secrets:

- `APP_UPDATE_API_URL`: the backend API root, including `/api`, for example `https://your-api.onrender.com/api`.
- `APP_UPDATE_WEBHOOK_SECRET`: the exact same secret configured in Render.

Deploy the backend migration before publishing a release:

```powershell
cd backend
npx prisma migrate deploy
npx prisma generate
```

## Android build and visitor enrollment

After adding `google-services.json`, run:

```powershell
cd frontend
npm run cap:sync:android
cd android
.\gradlew.bat assembleDebug
```

`npm run cap:sync:android` requires a valid HTTPS API URL in `frontend/.env.android`.

Install that build, open QueueEase, sign in as a visitor, and accept Android's notification permission prompt. The app registers the FCM token with the authenticated QueueEase account. Users who deny notification permission, have no network, or restrict QueueEase battery/background activity may not see alerts promptly.

## Sending a release alert

For each app release, increment Android `versionCode` and `versionName` in `frontend/android/app/build.gradle`, build the APK with the same signing key as the prior public release, then publish a GitHub Release and attach the APK. Publishing the release starts `.github/workflows/notify-app-update.yml`; its report shows how many devices received the FCM message.

Tapping the update notification opens that GitHub Release page. The visitor can download the attached APK there and complete Android's update flow.

## Scope

This configures push delivery for the Android Capacitor app. Web push and iOS push need their own browser push/APNs setup; iOS cannot be tested from Windows. Firebase project configuration and service-account secrets are private owner credentials and are intentionally not included in the repository.
