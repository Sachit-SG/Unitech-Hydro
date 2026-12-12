# Unitech Hydropower

Next.js marketing website and admin CMS, deployed to Cloudflare Workers through OpenNext. Data uses Neon Postgres; contact/subscribe delivery uses Resend. Node **22** is required by this project.

## Local development

```sh
npm ci --ignore-scripts
cp .env.example .env.local
# Supply development-only credentials; shareholder collection stays disabled by default.
npm run dev
```

Never reuse the previously exposed credentials. Read [the security release gate](docs/SECURITY-RELEASE.md) before deploying or enabling real data collection.

## Shareholder service

- `/form`: shareholder submission and consent-aware public name search.
- `/admin?tab=shareholders`: private staff review; approval/unpublish controls.
- Public results contain only name, address and contact number.
- DOB uses AD. Number of shares is optional. Other listed identity fields are required and kept out of public responses.
- Collection/search remain disabled unless `SHAREHOLDER_FORMS_ENABLED=true`; private data also needs a separate encryption key and the additive schema.

See [confirmed requirements](docs/SHAREHOLDER-REQUIREMENTS.md), [QA evidence](docs/QA-2026-12-11.md), and [release instructions](docs/SECURITY-RELEASE.md).

## Checks and builds

```sh
npm run lint
npm test
npm run test:db       # Requires local PostgreSQL tools; synthetic temporary database only.
npm run build
npm run build:worker # Builds the actual Cloudflare bundle without deploying.
```

`npm run preview` starts a Worker preview. `npm run deploy` changes production and requires the security release gate plus explicit release authorization.

The pinned CI workflow runs lint, security regressions, PostgreSQL checks, dependency audit and the Worker build. CI's remote result is unverified until the branch is pushed through the required pre-push gate.
