# Setup and deployment

[Documentation index](README.md)

## Site switches versus environment variables

Site switches live in [src/config.ts](../src/config.ts) and take effect after
rebuilding/redeploying (restart development when changing the generated routes).

| Switch | Purpose |
| --- | --- |
| `store.isActive` | Enables customer-facing purchase controls; currently false |
| `home.showAbout` | Displays the homepage About section; currently false |
| `conservation.isEnabled` | Generates the Conservation page and its menu link; currently true |

Conservation visibility does not select Stripe test/live data. Hiding the page
does not remove the programme tags from new checkouts. The Store switch is a UI
control, not an authentication boundary for the checkout API.

Runtime environment variables belong in Cloudflare Pages settings, not config.ts:

| Variable | Purpose | Production action |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | Checkout and server-side Stripe reads | Keep your existing live secret key |
| `STRIPE_WEBHOOK_SECRET` | Verifies payment and refund webhook signatures | Use the secret for this environment's Stripe endpoint |
| `RESEND_API_KEY` | Sends order confirmation/download emails | Keep your existing key |
| `DOWNLOAD_LINK_SECRET` | Derives private order download links | Use the existing encrypted value for the deployment environment |
| `STRIPE_AUTOMATIC_TAX` | Enables Stripe Tax calculation at checkout when set to `true` | Leave absent until tax registrations, Stripe Tax and product tax settings are ready |
| `CONSERVATION_MODE` | Chooses real or simulated purchases for the tracker | Optional: leave absent, or use live |

**CONSERVATION_MODE defaults to live. You do not need to add it to Cloudflare.**
Set it to `test` only in a separate test environment using a Stripe test key.
The tracker rejects a key/mode mismatch so test purchases cannot appear as real
fundraising. This variable does not change which account the checkout key uses.

**wrangler.local.jsonc needs no change before going live.** It sets test mode only
when explicitly selected using `--config=wrangler.local.jsonc`. The normal
Git-connected Cloudflare build does not select it. Do not use that local
configuration for a production Wrangler deployment.

## Deploy to the existing Cloudflare Pages project

1. Review and commit the intended changes, including new files under functions,
   src and tests. Never commit .env or .dev.vars secrets.
2. Push to the branch configured as Cloudflare's production branch.
3. Keep the build command `npm run build` and output directory `dist`; use
   a Node version meeting package.json's requirements.
4. Wait for the Pages deployment to succeed and confirm its commit matches yours.
5. Open /api/conservation on the deployed site. It should return JSON totals,
   then /conservation should display them.
6. Complete the [testing checklist](TESTING_GUIDE.md) before opening the Store.

The production order webhook uses the `SHOP_DB` binding for `wildatlas-shop`. Apply the [monthly profit migration](CONSERVATION_TRACKING.md#deployment) there before publishing the profit tracker. The [shop preview](DATABASE.md#connected-shop-preview) uses its own D1 database and sandbox Stripe key. For a local build to upload to that preview, set `$env:PUBLIC_SHOP_PREVIEW='true'` in PowerShell before `npm run build`. Clear the variable before a production build.
The [local CJ importer](CJ_DROPSHIPPING.md) also needs no new Cloudflare bindings
or secrets: CJ credentials stay on the importing computer.
The root functions directory must be part of the deployment source; uploading
only static files does not supply these APIs. Existing checkout/email secrets
are reused. If using a restricted Stripe key, ensure it can read Checkout
Sessions, PaymentIntents, Charges and Refunds in addition to checkout permissions.

Both [Stripe webhooks](DATABASE.md#paid-orders-and-refunds) use the 2023-10-16 API
version and listen for checkout completions and refund events. The
production webhook also sends the customer confirmation and download email.

Physical checkout allows the UK, EEA, Canada, US, Australia and New Zealand. The buyer selects their destination in the cart. Checkout restricts the address to that country and displays one rate, £4 for the UK or £10 for the other supported destinations. Product stock remains controlled in the Astro catalogue. Verify actual carrier or supplier costs and delivery estimates before enabling physical products.

Git integration behaviour: [Cloudflare's deployment guide](https://developers.cloudflare.com/pages/get-started/git-integration/).

### Search indexing and missing pages

Keep the canonical site host as `https://wildatlas.org` in Astro and the RSS
feed. The Cloudflare `www` bulk redirect should return a permanent 301 to the
same path on the canonical host, preserving query strings.

After deployment, check that `/robots.txt` returns plain text declaring
`https://wildatlas.org/sitemap-index.xml`, and that the sitemap and its child
sitemap return XML. A deliberately non-existent URL should return HTTP 404
with the custom error page, not the homepage and not a redirect to it.
`src/pages/404.astro` generates the top-level `dist/404.html` that disables
Cloudflare Pages' automatic single-page-app fallback.

## Local preview with payments

Astro dev/preview alone cannot serve the Cloudflare functions. For a full preview:

1. Use separate Stripe test credentials and test price IDs in a test checkout.
   Live Stripe price IDs cannot be used with a test key. Do not publish temporary
   test product IDs to production.
2. Put test STRIPE_SECRET_KEY in the ignored .dev.vars file. Add test email/webhook
   secrets only when testing emails. The local Wrangler configuration selects test mode.
3. Run `npm run build`, then
   `npx wrangler pages dev --config=wrangler.local.jsonc`.
4. Use the URL printed by Wrangler. For email testing, forward Stripe CLI events
   to /api/webhook and use the CLI's signing secret.
5. Keep production secrets separate from previews and restore any temporary
   Store/product changes before publishing.

For refunds and tracker-specific details, use the [Conservation guide](CONSERVATION_TRACKING.md).

## Troubleshooting

### Wrangler lists Pages projects but D1 returns authentication error 10000

If Wrangler reports that it is using `CLOUDFLARE_API_TOKEN`, the commands use
that token's permissions. The Cloudflare connector grant and your account role
are separate. A successful Pages list confirms Pages read access only.

For database setup, the credential needs **Account → D1 → Edit** on the account
that owns `wildatlas`. Changing the Pages project's database binding also needs
**Account → Cloudflare Pages → Edit**. If you maintain a dedicated token, scope
it to that account. Keep the token value out of chat, source control and logs.

Wrangler can also load `CLOUDFLARE_API_TOKEN` from the project’s local `.env`
even when PowerShell has no environment variable by that name. For a personal
OAuth login, use a fresh temporary folder for both login and the access check.
This keeps project credentials intact.

```powershell
Remove-Item Env:CLOUDFLARE_API_TOKEN -ErrorAction SilentlyContinue
$loginFolder = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid().ToString()))
Push-Location $loginFolder.FullName
npx wrangler login
npx wrangler d1 list
Pop-Location
```

A successful list (including an empty list) confirms D1 read access. Creating
the preview database is the first verification of D1 write access. Back inside
the project, Wrangler can load the project token again. Run subsequent OAuth
commands from the clean folder or use a project token with the required D1 scope.

### Seeing edits reliably

For CSS, content and layout work, use npm run dev and open the exact localhost
address it prints. Save the edited file; Astro should update the page automatically.
Use one dev server to avoid viewing an older instance on a different port.

On Windows, astro.config.mjs enables file polling every 500 ms to reduce missed
file-change notifications in synced folders such as OneDrive. Restart the dev
server after changing this configuration. Polling uses more resources than native
watching; it affects development only and does not eliminate every sync issue.

If a change still does not appear, press Ctrl+Shift+R. While developing, you can
also open browser DevTools, select Network and tick Disable cache (effective while
DevTools remains open). If the terminal reports no update when saving, restart
with Ctrl+C then npm run dev; browser cache clearing cannot fix a missed file event.

npm run preview serves the last build: run npm run build again after changes.
The public website changes only after committing/pushing and a successful deployment.
For Cloudflare function changes, use the full local preview workflow above.

Dark mode is a saved preference, not cached CSS. If you previously chose dark,
use the footer toggle to return to light; first visits without a saved preference
now start in light mode regardless of the device theme.

### Other issues

- **Tracker unavailable:** inspect function logs; check secret permissions and
  live/test mode. An error is deliberately not shown as £0.
- **£0 despite past sales:** only new tagged shop sessions count. Older untagged
  sales are not backfilled.
- **Product unavailable at checkout:** compare the active one-time GBP Stripe price
  with product frontmatter; the server rejects mismatched prices.
- **No download email:** check Resend configuration and Stripe product metadata
  (see the content guide). Tracking success does not establish email delivery.
- **A deployment regresses:** use the last known-good deployment through your
  deployment workflow and fix/redeploy the source. Checking out a local Git branch
  alone does not roll back the live website.
