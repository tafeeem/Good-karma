# Good Karma — rental workspace

Owner app for Good Karma Cars LLC (cars and rooms, monthly rentals) plus the customer signing page.

- `site/` — the website (plain HTML/JS, no build step). Published by GitHub Pages.
  - `index.html` — owner app (sign-in required): Overview, Calendar, Renters, Inventory, Money, Settings.
  - `sign.html?t=…` — the customer link: details, license/insurance or photo ID, drawn signature.
- `supabase/` — database schema and the two server functions (already deployed to project `mqkgicjjhhiwnueuviik`).
  - `invite` — powers the customer link (works without an account, link is single-use and expires in 7 days).
  - `daily` — runs every day at 14:00 UTC: rent reminders, owner digest, deletes ID documents older than 7 years.

## One-time setup

1. **Push this folder to GitHub** (`tafeeem/Good-karma`, branch `main`).
2. **Turn on Pages:** repo → Settings → Pages → Source: **GitHub Actions**. The workflow publishes `site/`.
   Your address will be `https://tafeeem.github.io/Good-karma/`.
3. **Create the owner login:** Supabase → Authentication → Users → **Add user** → `admin@goodkarma.com`, set a strong password, tick *Auto confirm*.
   Only emails listed in the `owners` table can see any data (add more in the app under Settings).
4. **Lock sign-ups:** Supabase → Authentication → Sign In / Providers → turn **off** “Allow new users to sign up”.
5. **Site URL:** Supabase → Authentication → URL Configuration → Site URL = your Pages address (needed for password-reset emails).
6. **Email (optional but recommended):** create a free key at resend.com, then Supabase → Edge Functions → Secrets:
   - `RESEND_API_KEY` = your key
   - `MAIL_FROM` = e.g. `Good Karma <rentals@yourdomain.com>` (a domain verified in Resend)
   Without these, everything works except emails (owner gets no “customer signed” email; renters get no rent reminders).

## Notes

- `site/assets/config.js` holds the Supabase URL and the *publishable* key. That key is safe to be public — all data is protected by row-level security (owner-only), and customer uploads go to a private bucket.
- Customer links: only a hash of the link is stored, so a link can't be shown again. Use **Copy a fresh link** on the rental to make a new one.
- The agreement wording in Settings is a generic draft — have it reviewed for your state before real use.
- Texting (SMS) isn't built in yet; the “Text it” button opens your phone's messages app with the link filled in.
