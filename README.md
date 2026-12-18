# JobPrepping admin

Staff-only admin app for [JobPrepping](https://jobprepping.com). It is a static page: it holds no
database password and no AWS keys. It reads the site's staff API (`/api/staff/`, documented in the
site's repository at `api/docs/staff-api.md`) with a short-lived key that the site gives a staff
member who signs in on this app's own form, two-factor included.

No build step and no dependencies: plain JavaScript modules, Node only to run it locally and test.

## What it shows

| Page | What's on it |
|---|---|
| Overview | totals, sign-ups and interviews per day, active people and visitors, accounts by kind, newest accounts, interviews with problems |
| Accounts | search by email or name; sign-up date, email checked, last sign-in, welcome done, Terms accepted, kind, credits, resumes, interviews. Each account: sign-ins, two-factor, GitHub and LinkedIn, credits and ledger, plan, interviews and loops, resumes (never their text), prep jobs, applications, alerts |
| Interviews | per day, by role and company, scores and bands, recommendations, lengths, types, statuses, the ones that failed and why; a filterable list; each interview's grading, calls and events |
| Usage | the counts the site records (`api/analytics/`), per UTC day, per event |
| Jobs and resumes | applications, prep jobs and failed builds, job alerts, openings and failing job boards, resumes by source |
| Billing | credits held and spent, the switches, plans, Stripe events, the credit ledger |
| Companies | company hiring (switched off on the live site): companies, demo requests, company emails |
| System | the live API and web versions, health checks, what is running on the server now, the worker and its periodic tasks, queues, switches, what failed lately, AI spend |

What a superuser can do: make a test account (`name@example.invalid`, its password shown once),
give a test account a new password, delete a test account, add or take away credits, mark an email
checked, sign an account out everywhere, grade a failed interview again. Staff who aren't
superusers only read. Each change is recorded in the site's security log.

## Run it on your computer

Needs Node 20 or later.

```
node scripts/serve.mjs                                  # reads the site in config.json
node scripts/serve.mjs --api http://localhost:8000      # reads a site running on this computer
```

Then open http://localhost:5180. The site must list this app's address: set `STAFF_APP_ORIGINS`
to `http://localhost:5180` on the site (on a local site, in `api/.env`).

`npm test` runs the tests.

## Where it runs

On AWS: a private S3 bucket behind CloudFront, on CloudFront's own address (`d….cloudfront.net`),
described in `infra/main.tf`. CloudFront sends the headers listed below and caches nothing.

- Set up once: copy `infra/backend.hcl.example` to `infra/backend.hcl` and fill in the state bucket,
  then `terraform -chdir=infra init -backend-config=backend.hcl` and `terraform -chdir=infra apply`.
  `terraform -chdir=infra output -raw url` prints the address.
- Each change, once committed: `scripts/publish.sh "$(terraform -chdir=infra output -raw bucket)"`.
  It uploads what the last commit holds of `index.html`, `config.json`, `favicon.svg` and `src/`,
  and removes anything else from the bucket.
- The site lists the address in `STAFF_APP_ORIGINS` (its `api_env` in `envs/staging.tfvars`), and
  its admin must be on (`ADMIN_ENABLED`): see the site's `api/docs/staff-api.md`.

## Host it somewhere else

1. Put `index.html`, `config.json`, `favicon.svg` and `src/` on any static host with https (an S3
   bucket behind CloudFront, Cloudflare Pages, Netlify). Nothing else from this folder is needed.
2. In `config.json`, `apiBase` is the site: `https://jobprepping.com`.
3. Have the host send these headers on every file (`scripts/serve.mjs` sends the same):

   ```
   Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://jobprepping.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
   X-Content-Type-Options: nosniff
   Referrer-Policy: no-referrer
   Cross-Origin-Opener-Policy: same-origin
   Strict-Transport-Security: max-age=31536000
   Cache-Control: no-store            (index.html and config.json at least)
   ```

4. On the site: set `/interview/staging/config/api/STAFF_APP_ORIGINS` to the app's address
   (comma-separated for several), and deploy an API build that has the staff API. Until that is
   set, every staff route answers 404. `api/docs/staff-api.md` has the rest, including the
   `terraform apply` that lets the System page show what the server is running.
5. Keep it off search engines and unlinked; only staff can sign in, but its address needn't be
   public. Putting it behind the host's own access control (Cloudflare Access, a VPN) as well is
   better still.

## Signing in, and what stays where

- The app has its own sign-in form: email and password, then the 6-digit code from an
  authenticator app, or one of its recovery codes. It checks them against the site's own accounts,
  with the site's own lockouts (5 wrong passwords, or 5 wrong codes, in 5 minutes), and never goes
  to the site's pages.
- A staff account with no authenticator app sets one up on the form the first time: scan the QR
  code (or type the key), enter the code it shows, then save the 10 recovery codes it is given once.
- The password and the step in between stay in the page only while the form is open; nothing of
  them is kept.
- The key lives in this tab's `sessionStorage` only: closing the tab forgets it, and it ends after
  8 hours at most (or sooner, with the site's two-factor window). Sign out takes it back on the site.
- Only staff accounts get a key, only while the site's admin is on, and from its allowed addresses
  when it has a list. Taking someone's staff flag away ends their keys at once.
- The site never sends what people wrote or said: no transcripts, answers, resume or job text.
- The page builds everything with DOM text (no HTML from the API) under a strict content policy, and
  loads nothing from anywhere but its own host and the site.
