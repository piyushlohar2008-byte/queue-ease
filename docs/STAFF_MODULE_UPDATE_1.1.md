# QueueEase 1.1 Staff Module Update

## Staff arrival window and token skip reasons

- Staff choose an arrival window (1, 2, 3, 5, 10, or 15 minutes) before accepting the next token.
- Accepting starts a server-stored deadline and tells the visitor which counter to reach and when.
- Starting service clears the deadline. No separate visitor-arrival action is required.
- If the deadline expires first, the backend marks the token skipped with reason `Timeout`, records the event, updates the live queue, and notifies the visitor.
- Staff can manually skip waiting or accepted tokens by choosing a reason or entering a custom reason.
- Visitor estimates include remaining arrival time for accepted tokens and use counter handling history (with a five-minute default) rather than a per-service time setting.
- The organization admin service editor no longer includes service time allocation; counter schedules remain available.

## Database deployment

The migration `20261215130000_staff_arrival_timeout` adds `arrivalDeadline` and `skipReason`, creates an index for expired-token processing, and gives already accepted tokens a three-minute deadline. Apply migrations before starting the updated backend:

```powershell
cd backend
npx prisma migrate deploy
```

Regenerate the Prisma client when installing or updating dependencies:

```powershell
npm run prisma:generate
```
