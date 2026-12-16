# QueueEase Update 1.1.2

## Startup and mobile layout

- Render the last signed-in module immediately while validating its existing cookie session in the background. The cached profile is display state only; backend endpoints continue to enforce authentication and authorization.
- Keep staff activity, organization token and audit logs, and platform administrator assignment tables horizontally scrollable at phone and tablet widths, with a visible swipe hint and keyboard-accessible table region.
- Keep staff history summary metrics in one compact row on narrow screens.
- Separate the QueueEase mark from the back links on platform administrator access, password recovery, and CAPTCHA screens so the mark no longer overlaps the link.
- Mark the Android package as version 1.1.2 (version code 5).

## Hosting note

The website can display its app shell without waiting for the API session request. QueueEase still uses a free hosted API, which can take time to wake after inactivity; the app cannot remove that server startup delay. Protected data and actions remain dependent on the backend becoming available.
