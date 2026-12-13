# Admin access hardening

The admin login is a single password plus a signed 8-hour session cookie (HttpOnly,
Secure, SameSite=Strict, `__Host-` prefix), rate limited to 5 attempts per 15 minutes
per IP. It has no second factor. Cloudflare Access adds one without app code.

The admin area returns 404 on every `*.workers.dev` address (default and per-version
preview URLs), in middleware and in each admin handler, so Access on the custom domain
cannot be bypassed through them.

## Sign-in: Google (company account) + admin password

Two locks, in this order:

1. **Google sign-in through Cloudflare Access** — only `unitechhydropower@gmail.com` is
   allowed. Requests from anyone else are stopped by Cloudflare before they reach the site.
2. **The site's own admin password** — unchanged, still required after Google.

Turn on 2-Step Verification on the company Google account; Access then inherits it.

## One-time setup (Cloudflare dashboard, account owner, about 20 minutes)

1. Cloudflare dashboard → **Zero Trust**. If asked, create a team name and pick the **Free** plan.
2. **Settings → Authentication → Login methods → Add new → Google.** Follow the on-screen
   steps (they create a Google OAuth client and give you a Client ID and Secret to paste).
   Click **Test** and sign in with `unitechhydropower@gmail.com`; it must succeed.
3. **Access → Applications → Add an application → Self-hosted.**
   - Name: `Unitech admin`
   - Destination 1: domain `unitechhydropower.com.np`, path `admin`
   - Destination 2: domain `unitechhydropower.com.np`, path `api/admin`
   - Session duration: 24 hours
   - Login methods: **Google only** (untick One-time PIN), and enable *Instant Auth*.
4. **Policy:** name `Company admin`, Action **Allow**, Include → **Emails** →
   `unitechhydropower@gmail.com`. Save the application.

## Check it (private/incognito window)

- `https://unitechhydropower.com.np/admin` → Cloudflare page with **Sign in with Google**.
  Sign in with the company account → the site's admin password page → admin works.
- Sign in with any other Google account → **blocked** by Cloudflare.
- `https://unitechhydropower.com.np/` and `/form` → load normally, no sign-in.

## Later

- Switching to her own Google account: edit the policy's email list. No deploy needed.
- Removing access: delete the email from the policy; it applies within the session duration.
