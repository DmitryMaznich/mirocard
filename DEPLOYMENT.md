# Mirocard2 Deployment

This repo has one production deployment path: Railway.

## Canonical Production (Railway)

- Public URL: `https://app.mironium.com/`
- Railway project: **Mirocard**, service **mirocard-backend**, environment **production**
- Source: GitHub `DmitryMaznich/mirocard`, branch `main` — Railway auto-deploys on every push to `main`
- Build: `Dockerfile` at repo root (builds the SPA via `npm run build`, installs `backend/`, runs `node backend/server.mjs`)
- The backend serves both the API and the built SPA (`SERVE_STATIC=1`) — there is no separate Caddy layer on Railway
- Data: SQLite on a Railway Volume mounted at `/data` (`MIROCARD_DATA_DIR=/data`), 5 GB allocated
- Backups: the running backend itself runs an hourly SQLite snapshot loop (`scripts/railway-backup-loop.mjs`, `VACUUM INTO` + integrity check) onto the same volume under `/data/backups/`. Only the newest 3 copies are kept (`BACKUP_KEEP`), and old ones are pruned at startup before the DB opens: the volume is 5 GB (the Hobby maximum), every copy is a full copy of the DB (photos/audio live in it), and 14 days of hourly copies filled it on 2026-10-19 -- every write and startup migration then failed with "database or disk is full". It only activates when `RAILWAY_ENVIRONMENT` is set (Railway injects this automatically), so it never runs on a local checkout.
- Env vars live in the Railway dashboard (Service → Variables), not in a local `.env` — there is nothing to SFTP or SSH for a normal deploy.

### Deploying

There is no separate `deploy:prod` step for the backend anymore. A normal deploy is:

```bash
git status --short   # must be clean
npm run build         # sanity-check the build locally first
```

Bump the app version and commit that on its own (this repo's convention — see
`git log --oneline -- package.json`, e.g. `chore: release v1.0.1968`):

```bash
npm version patch --no-git-tag-version
git add package.json
git commit -m "chore: release v$(node -p "require('./package.json').version")"
```

Then push:

```bash
git push origin main  # Railway picks this up automatically
```

Railway rebuilds the Docker image and redeploys within roughly 1–2 minutes of the push. Verify with:

```bash
curl -s https://app.mironium.com/api/version
curl -s -o /dev/null -w "%{http_code}\n" https://app.mironium.com/
```

### Remote administration

Open `https://app.mironium.com/admin.html` from a desktop or mobile browser.
The login page is public; every administrative API operation requires the
server-side `MIROCARD_ADMIN_TOKEN` from Railway service variables. Never put
that token in a URL, bookmark, repository, or message. Store it in a password
manager and paste it into the login form. The panel retains it only in the
current browser tab's session storage; logout clears it. The server secret
itself has no automatic expiry and is revoked by changing the Railway variable.

Use a cryptographically random secret of at least 32 bytes. Its current strength
has not been verified by reading production credentials. A secret page name is
not an authorization boundary. HTTPS protects the connection; the admin page
uses a restrictive CSP, denies framing, disables indexing and caching, and
bypasses the application's offline service worker. Failed credentials are
limited to 20 attempts per client IP in 15 minutes using the backend's existing
single-instance in-memory limiter. Correct credentials are not locked out by
those attempts. This is a basic defense, not a distributed WAF or MFA.

For stronger protection of user administration, add an identity-based login
with MFA/passkeys and expiring server-managed sessions. Enforce that protection
on the administrative API as well as the HTML page. A leaked bearer token
currently grants full administrative access until the server secret is changed.

### Account lifecycle in the administration panel

Administrative deletion moves accounts to the Deleted section with status
`archived`. It preserves identity, credentials needed for a fresh login after
restoration, students, lessons, media, topic assignments and financial records.
Active sessions, reset/verification links and push subscriptions are revoked.
Archived accounts cannot log in or access authenticated APIs. Their email stays
reserved. Restoration returns the previous active, pending or blocked status;
legacy deleted accounts without recorded previous status return to pending.
Subscriptions keep running and external payment mandates are not cancelled.

The panel offers direct Archive, Erase account permanently, and Erase student
permanently actions, each with one confirmation naming the selected target.
There are no deadlines, subscription checks, preview tokens or typed phrases.
Permanent erasure removes the account row and its working-database resources,
including financial rows and identities; the email can be registered again.
Shared photos are retained if another record references them. Existing backups
are not rewritten; external payment contracts are not cancelled by erasure.
Only a minimal administrative operation record remains. Student erasure retains
an ID-only tombstone to prevent stale clients from re-creating the pupil.

Self-service DELETE /account archives the account, revokes every login and
recovery credential, retains data, and records actor=self. It appears in Deleted
and can be restored by the administrator. The device clears local account data
and logs out after success. There is no scheduled permanent erasure. Restoring
requires a fresh login; original active/pending/blocked status is preserved.
Legacy deleted accounts with no lifecycle history restore to pending.

### Telegram account notifications

The backend sends new-account and deletion events to the owner's private chat
with the existing Mirocard Feedback Bot. Set these Railway service variables:
`TELEGRAM_ACCOUNT_NOTIFICATIONS=1`, `FEEDBACK_BOT_TOKEN` (the existing bot token),
and `FEEDBACK_BOT_OWNER_ID` (positive Telegram user ID, never the testers group ID).
The owner must have started a private conversation with the bot first.
Keep the token in Railway variables, never in Git or logs. Leave the switch off
in development. Importing the HTTP router for tests does not start delivery.

Email signup creates one event immediately, marked awaiting confirmation;
Google signup creates one event marked active. Login, verification and linking
Google to an existing account do not create another new-user event. Both
self-service and administrative archive are reported with the actor; permanent
account erasure sends only the ID, action and time. The legacy confirmed archive
route is covered too. Existing accounts are never backfilled.

Events commit atomically with account creation/archive/erasure into the SQLite
`telegram_notifications` outbox. A single in-process sender attempts one message
every 1.5 seconds, with a 10-second timeout, exponential retries up to one hour,
and Telegram `retry_after` support. The outbox survives restarts; delivered rows
are deleted. Permanent erasure removes all queued personal-data snapshots for
that account before adding its ID-only event. Already delivered Telegram messages
and a request already in flight are not recalled. Delivery is at least once:
a Telegram success followed by a lost response or process crash may duplicate a
message. Intended for the current single backend instance; multiple replicas
would require shared storage and a delivery lease. Queue failures log only an
event ID and HTTP status, never credentials or payloads.

To inspect a backlog, query `SELECT type, COUNT(*), MAX(attempts) FROM
telegram_notifications GROUP BY type` on the runtime database. Setting the switch
to `0` pauses delivery without discarding queued events. After fixing bot access,
delivery resumes automatically. Registration and deletion never await Telegram.

The same queue carries two more kinds of events (since 2026-12-26):

- **Subscriptions and money** (`enqueueBillingNotification`, from the Paddle webhook): trial
  started, first payment, each later charge, cancellation scheduled / undone, failed payment,
  pause, end, plan change, refund, chargeback. Repeated webhooks and the daily reconciliation
  send nothing new.
- **Letters to hello@mironium.com** (`backend/lib/mailbox-watch.mjs`): the backend checks the
  cPanel mailbox over IMAP every 2 minutes, read-only, and sends the sender, subject, time, text
  (up to 2,800 characters) and the names of attachments. The privacy policy
  (`backend/legal/*/privacy.html`) says exactly what goes to Telegram; keep them in step. Set on the Railway service: `SUPPORT_IMAP_HOST` (cPanel → Email Accounts →
  Connect Devices → Incoming Server), `SUPPORT_IMAP_USER` (the full address) and
  `SUPPORT_IMAP_PASSWORD`. Without all three the check is off. The first run reports the last
  100 days: a summary, every letter from a registered user, the latest 30 from others; newsletters
  and automatic mail are only counted. Only INBOX is read, not the spam folder. After three
  failed checks in a row the bot says that the mailbox can't be read. Position: table `mailbox_state`.
- **Answering from Telegram** (`backend/lib/support-replies.mjs`): the owner replies to the bot's
  message about a letter, and the text is emailed through Resend from `SUPPORT_REPLY_FROM`
  (default hello@mironium.com) in the same mail thread; the bot confirms or says why not. Text
  only. Telegram calls `POST /api/telegram/webhook`; its secret is derived from the bot token.
  The webhook is set only when the mailbox is configured, and re-set every 10 minutes. **A bot has
  either a webhook or polling:** the old testers' bot (`feedback-bot/`, 👀 in the group) can't
  receive messages with the same token while this is on. `support_letters` maps a Telegram message to a
  letter (no text; kept a year, removed with the account).

- **Weekly report** (`backend/lib/audience-report.mjs`): every Monday from 9:00 (Ljubljana) the bot
  gets the totals of the week that ended — sign-ups and their sources, deletions, active accounts,
  paying accounts, top topics — next to the week before. Numbers only. Sent weeks: table
  `owner_weekly_reports`; a missed Monday is sent at the next start. The admin page's section
  «Сводка» (`GET /api/admin/audience`, cached for 10 minutes) comes from the same module. The developer's account
  (flag `catalog_all_access`) and accounts at `@mironium.com` are left out of both; `all_access` users count.

### Email delivery

Email verification and password-reset emails send via the Resend HTTP API (`RESEND_API_KEY`, `backend/lib/mailer.mjs`), not SMTP — the old `mail.kaplieva.help` SMTP relay (unreachable from Railway's network) is no longer used for this. The `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS` variables may still linger on the Railway service from before the switch; they're dead config, not read by `mailer.mjs`.

### Railway dashboard reference

- `railway.json` at repo root pins the builder to the Dockerfile (`"builder": "DOCKERFILE"`) — do not let this drift back to Nixpacks/Railpack auto-detect, which historically misidentified this repo as a static site.
- Service settings must have `startCommand` explicitly set to `node backend/server.mjs` — if it falls back to `npm start`, every redeploy's old-container shutdown logs a noisy (harmless) "Deploy Crashed" email because `npm`'s process wrapper doesn't forward `SIGTERM` cleanly.
- Railway Volumes are single-service — a volume cannot be shared across two services, which is why backups run in-process rather than as a separate scheduled service.

---

## Former production path (retired 2026-08-23)

The sections below describe the previous production setup — a self-hosted Windows/Caddy machine on the home network. It has been decommissioned (`MirocardBackend2` scheduled task disabled, backend stopped) in favor of Railway above. Kept here for historical reference only; do not follow these steps for new deploys.

### Old Canonical Production

- Public URL: `https://mirocard.kaplieva.help/`
- Runtime host: Windows/Caddy machine reachable by Tailscale or LAN
- LAN check URL: `http://192.168.1.163:8080/`
- Remote app root: `C:/Users/dmazn/Projects/Mirocard2`
- Remote frontend root: `C:/Users/dmazn/Projects/Mirocard2/dist`
- Backend API on the runtime host: `127.0.0.1:3012`
- Caddy rule: `/api/*` reverse-proxies to `127.0.0.1:3012`

`mirocard.kaplieva.help` used to point to this Windows/Caddy runtime. The backend there is now stopped; the domain may still resolve to Caddy serving a stale static `dist/`, but `/api/*` returns 502.

### Old Required Agent Workflow

Before any production deploy, Codex and Claude Code both used this flow:

1. `git status --short`
2. Commit or stash all changes. Production is deployed only from a clean worktree.
3. Run the relevant tests/checks for the change.
4. Run `npm run build`.
5. Commit the deployed state and push it to `origin`.
6. Run `npm run deploy:prod`.
7. Verify both `https://mirocard.kaplieva.help/` and `http://192.168.1.163:8080/`.

The deploy script refuses a dirty worktree unconditionally. It pushes the current branch before uploading any production file, then checks the worktree again after the build. This prevents a deployment of files that do not exist in a recoverable commit on `origin`.

### Old Commands

```bash
npm run deploy:prod
npm run deploy:verify
```

`npm run deploy:prod` builds the app, writes a fresh `dist/version.json`, uploads the entire `dist/` directory plus the Caddy config to the Windows/Caddy runtime, then verifies the public and LAN URLs.

`npm run deploy:verify` does not upload. It checks the currently deployed runtime.

### Old Backend Deploy (was NOT covered by `npm run deploy:prod`)

`npm run deploy:prod` only uploaded `dist/` (frontend). It never touched `backend/`.

The remote `C:/Users/dmazn/Projects/Mirocard2` on the runtime host is **not a git repository** — it was a plain file copy. Backend source changes had to be copied manually via SFTP, then the process restarted:

```python
import os, paramiko, time

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect('192.168.1.163', port=22, username='dmazn', password=os.environ['MIROCARD_DEPLOY_PASSWORD'], timeout=15)

sftp = client.open_sftp()
for f in ['server.mjs', 'lib/db.mjs', 'lib/account-repository.mjs', 'lib/mailer.mjs']:  # whichever changed
    sftp.put(f'C:/Users/dmazn/Projects/Mirocard2/backend/{f}', f'C:/Users/dmazn/Projects/Mirocard2/backend/{f}')
sftp.close()

# Kill whatever currently listens on 3012, then restart via the scheduled task
stdin, stdout, stderr = client.exec_command('netstat -ano | findstr :3012')
for line in stdout.read().decode().splitlines():
    if 'LISTENING' in line:
        pid = line.strip().split()[-1]
        client.exec_command(f'taskkill /PID {pid} /F')
time.sleep(2)
client.exec_command('schtasks /run /tn "MirocardBackend2"')
client.close()
```

The **`MirocardBackend2`** scheduled task (`Logon Mode: Interactive/Background`) is now **disabled** (not deleted) — re-enable with `schtasks /change /tn "MirocardBackend2" /enable` plus a manual restart if this host is ever needed again. `MirocardBackend` (`Logon Mode: Interactive only`) was never reliable for unattended restarts and should stay untouched.

Backend `.env` lives at `C:/Users/dmazn/Projects/Mirocard2/backend/.env` on the host (not in git). It held `ANTHROPIC_API_KEY` plus `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS`/`SMTP_FROM` (mail.kaplieva.help, shared with the Kaplieva project) and `APP_BASE_URL=https://mirocard.kaplieva.help`.

### Old Required Local Secrets

```bash
MIROCARD_DEPLOY_PASSWORD=...
```

Optional overrides:

```bash
MIROCARD_DEPLOY_HOSTS=100.72.91.115,192.168.1.163
MIROCARD_DEPLOY_USER=dmazn
MIROCARD_DEPLOY_PORT=22
MIROCARD_DEPLOY_KEY_PATH=C:/path/to/private/key
MIROCARD_REMOTE_ROOT=C:/Users/dmazn/Projects/Mirocard2
MIROCARD_PUBLIC_URL=https://mirocard.kaplieva.help
MIROCARD_LAN_URL=http://192.168.1.163:8080
```

### Old Deprecated Paths

These were already deprecated before the Railway migration:

- `node deploy.mjs`: compatibility wrapper only; delegated to `deploy-prod.mjs`.
- `node deploy-163.mjs`: compatibility wrapper only; delegated to `deploy-prod.mjs`.
- `scripts/deploy-to-hosting.py`: deprecated direct static deploy to shared hosting.
- `scripts/setup-hosting-proxy.py`, `scripts/fix-htaccess.py`: one-time hosting infrastructure scripts only, not app deploy scripts.

### Old Verification Contract

A successful production deploy on the old host meant:

- `https://mirocard.kaplieva.help/version.json` matched the deployed commit/build time.
- `http://192.168.1.163:8080/version.json` matched the same commit/build time.
- `https://mirocard.kaplieva.help/api/version` responded from the same runtime backend.
- `sw.js`, `index.html`, `manifest.json`, and app assets came from the same `dist/` build.


## User usage statistics

The admin user card has a Usage tab for today (Europe/Ljubljana), rolling 7/30
 days, or all time. Reports are admin-authenticated and scoped to the selected
account. Historical completed sessions remain available; unknown active duration
is NULL and is never reconstructed from elapsed wall time.

New usage events contain only account-scoped identifiers, screen/topic/mode,
time, generic device class and app version. No request bodies, user agent strings,
student names, tokens or exercise answers are added to this event stream.
Foreground/active time is sampled every second and queued about every 10 seconds;
hidden tabs, sleep gaps and idle after 60 seconds are excluded from active time.
The existing IndexedDB sync queue retries offline events with stable event IDs;
server insertion is idempotent and time samples are capped at 30 seconds.
Concurrent devices are summed. This is an interaction estimate, not proof of
attention; the last seconds can be lost on forced close.

Session IDs stay stable from start to completion. Explicit exits without a saved
completion are distinguished from starts with no ending event. Resumed sessions
can later become completed; old records have no opening/exit events. Exercise
active duration measures the currently mounted run; resuming after a reload can
underestimate it. Period selection applies to event timestamps and session start
 timestamps; milestones and last technical delivery are all-time. API/sync errors
are recorded as generic status codes at most once a minute, excluding telemetry
failures themselves. Topic acquisition records indicate account ownership, not
proof of successful ZIP download. Collection begins with the new app version;
there is no retroactive reconstruction of openings. Archived users retain these
records under the current account retention policy.


The usage pane refreshes every 15 seconds while open and visible, preserving
expanded topic cards and scroll. Continuous time samples appear as minute-level
activity summaries in the timeline, not fake logins or repeated topic openings.
Per-token heartbeat metadata reports the last declared app version and screen;
no credential identifiers are exposed. Cached clients must load the updated app
once; signing out is not required. Activity before collection began cannot be
recovered from login/logout records. Mobile pagehide/visibility/freeze events
flush pending time, and pageshow resumes the timer without counting suspension.


### Topic administration

The Topics section of /admin.html lists repository topic manifests, latest
published ZIP manifests, catalog entries, standalone renderer drafts and
built-in topics. scripts/build-topic-inventory.mjs generates the private
backend/generated/topic-inventory.json before builds when Git is present.
Source dates come from Git history, never container file modification times.
Deployments without .git use the committed inventory; regenerate and commit it
whenever topic sources/packages change. Unknown dates are shown as unknown.
Built-ins expose a global show/hide setting. Bootstrap propagates this policy to
clients; the client stores it for offline startup and applies it whenever topic
records are refreshed. Updating an older client is required to honor the policy.
Hiding a builtin does not erase lesson history or create a downloadable catalog entry.

GET /api/admin/topics returns the full registry. POST /api/admin/topics/:id
changes listed, status (release/beta/individual/hidden), and access (paid/free).
Overrides and audit history live on the persistent SQLite volume and survive
redeployments. All catalog reads, grants, claims, download authorization and
public catalog responses use the effective catalog. Conflicting revision writes
return 409. Missing packages cannot be made visible to users. Removing from the
catalog does not erase repository source, cached installed copies or lesson
history; new downloads/claims become unavailable. The registry retains the topic
for restoration. Version metadata is read-only; uploading/building new packages
continues through the repository. Source and catalog versions are shown separately.


Chat-practice manifests under content/topics are packaged with
scripts/build-chat-practice-decks.mjs. Prepared public/decks ZIPs remain outside
the catalog until an administrator explicitly adds them and chooses publication
and access flags. These scripts run locally with predefined dialogue choices,
not a remote AI service. Source files remain authoritative.
