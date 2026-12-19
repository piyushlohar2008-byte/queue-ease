# QueueEase Update 2.2

QueueEase 2.2 expands app-release notifications to every active account role and makes staff queue handovers approval-based.

## App release notifications

- Release notifications are stored for active visitors, staff, organization admins, and platform admins.
- Android push delivery targets registered devices owned by those active roles.
- Platform admins can use the in-app notification center and register Android push devices.
- Release version validation accepts this project's two-part versions (for example `v2.2`) and three-part patch versions (for example `v2.2.1`).

## Staff shift handover approval

- Sending a handover creates a pending request. The sender keeps their availability, shift, and queue until the receiver accepts.
- The selected staff member sees an in-app approval dialog with the service, counter, and reason, and can accept or reject.
- On acceptance, the sender goes offline and the receiver goes online. The handed-over queue is shown separately from the receiver's own queue.
- On rejection, the sender retains their queue and shift. The sender and organization admins receive the decision notice.
- A pending request is cancelled if the sender goes offline or signs out before it is accepted.
- Active organization admins receive request, acceptance, rejection, and return notices.

## Database change

The backend migration adds the `PENDING` handover status. The normal deployment migration step applies it before the updated API serves requests.
