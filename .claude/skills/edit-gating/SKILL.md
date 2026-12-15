---
name: edit-gating
description: Use whenever wiring up edit mode, "admin", permissions, who-can-edit, the site login, or any feature that changes the UI based on a URL parameter or client-side flag. Trigger on admin, edit mode, gate, permission, auth, login, protect, password.
---

# Edit gating: one login, nothing else

Sam's rule: one site login. If you are logged in, you can edit. There is no separate admin or edit mode.

## How it works
- The login is the `site_session` cookie set by `/api/grid/unlock` (see `lib/site-auth.ts`). One password unlocks The Grid, the Ledger and RT Management.
- Pages check it server-side with `isSiteAuthed()` and send visitors away (The Grid redirects to `/`; the Ledger shows its locked screen).
- Every write goes through a server route that calls `isSiteAuthed()` again before touching the database. For The Grid and the Ledger that is `/api/grid/db` (client side: `lib/grid-db.ts`), which runs the query with the service role.
- Once a page renders, it is fully editable: drag, quick add, settings menu, Bin. No `?admin=1`, no `localStorage` flag, no "Visitor" view. (The old `?admin=1` toggle and its `grid_admin` localStorage key were removed on 2026-12-15.)

## Rules
- Never add a second gate on top of the login (URL param, localStorage flag, hidden toggle). It adds a step Sam has to remember and protects nothing.
- Never let a client-side flag authorize a write. The server route decides, using the session cookie.
- New private data: lock the table to the service role and read/write it through a route that checks `isSiteAuthed()`. The browser anon key must not be able to reach it.
- When in doubt, fail closed: no session, no read, no write.
