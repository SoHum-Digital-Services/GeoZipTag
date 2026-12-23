# Domains, website, web app and email

Set up and checked on 2026-12-12 and 2026-12-13; the website and web app addresses were checked again on
2026-12-23. This is the record of what exists and how to change it. It holds no secrets, account IDs or mailbox addresses (the shared inbox is called "the shared inbox" below).

## At a glance

| Address | What it is | Served by |
|---|---|---|
| `https://geoziptag.com` and `https://www.geoziptag.com` | Marketing website (`site/`) | Cloudflare Pages project `geoziptag-website` |
| `https://geoziptag.sohum.cc` | Same website, **old address** (still works, does not forward; do not use it in new links) | same Pages project |
| `https://app.geoziptag.com` | Browser app (`web/`) | Cloudflare Worker `geoziptag-app`, which fetches the GitHub Pages build |
| `https://sohum-digital-services.github.io/GeoZipTag/` | Browser app, wireless-update channel (`ota/`), `privacy.html` | GitHub Pages (`gh-pages` branch, built by `.github/workflows/pages.yml`) |
| `support@`, `privacy@`, `hello@geoziptag.com` | Email | Cloudflare Email Routing to the shared inbox |

## Registrar and DNS

- `geoziptag.com` is registered at Spaceship (2026-12-12, auto-renew on). Spaceship's DNS and URL Redirect are **not**
  used any more: the nameservers are `mark.ns.cloudflare.com` and `veronica.ns.cloudflare.com`, so **all DNS is edited
  in Cloudflare** (zone `geoziptag.com`, free plan).
- Records in the zone: `@` and `www` CNAME to `geoziptag-website.pages.dev` (proxied); `app` is created by the Worker's
  custom domain; three MX (`route1/2/3.mx.cloudflare.net`), an SPF TXT, a DKIM TXT (`cf2024-1._domainkey`) and a DMARC TXT
  (`_dmarc`, `p=none`, reports to the shared inbox), all added for Email Routing.
- The `@` CNAME works only because the zone is on Cloudflare. On Spaceship's own DNS the root CNAME was flattened and
  Cloudflare Pages could not verify the apex.

## Website (`site/`)

- Cloudflare Pages project `geoziptag-website`, **Git-connected** to this repository: production branch `main`, output
  directory `site`, no build command. Every merge to `main` deploys; other branches get preview deployments.
- Preview builds are **excluded for the `gh-pages` branch** (the app publish workflow commits there, and it has no `site/`
  folder, so those previews always failed). Setting: Pages project -> Settings -> Builds -> Branch control.
- The project was first deployed by direct upload and later connected to Git; a direct-upload Pages project cannot be
  converted, so the Git connection was set up in the Cloudflare dashboard by the owner.
- Canonical URLs, `og:` tags, `sitemap.xml` and `robots.txt` use `https://geoziptag.com`. "Open web app" buttons go to
  `https://app.geoziptag.com/`. Privacy-policy links still use the GitHub Pages address, which is also the Play
  listing's privacy policy URL.
- Content-Security-Policy and other headers: `site/_headers`.
- Known, harmless: Cloudflare's analytics beacon (`static.cloudflareinsights.com`) is blocked by `script-src 'self'`
  and logs a console error. Fix by turning Web Analytics off for the project, or by allowing that host in `site/_headers`.

## Browser app at `app.geoziptag.com`

- Cloudflare Worker `geoziptag-app` with custom domain `app.geoziptag.com`. Source: `tools/cloudflare/app-proxy-worker.js`
  (the deployed copy is edited in the dashboard; keep the two in step).
- It proxies GitHub Pages, so every publish of `web/` shows up there with no extra step.
- It is a **different browser origin** from the GitHub address: saved data (register, employees, team, preferences) in
  `localStorage` and `IndexedDB` does not carry over between the two addresses.
- The Android and iPhone apps are unaffected. Their wireless-update and site URLs are hard-coded to the GitHub Pages
  address (`MainActivity.SITE_URL`, `ios/GeoZipTag/OtaUpdater.swift`), so **GitHub Pages must stay up** and the repository's
  GitHub Pages custom-domain setting must stay **off** (a custom domain would redirect the update URLs).
- Limits to watch: the Workers free plan allows 100,000 requests per day for the whole account, and each page load
  costs many requests. Check Workers & Pages -> Metrics if usage grows.

### Deferred: host the app on Cloudflare Pages instead of the proxy

Decided on 2026-12-13 not to do this yet (testing stage, few users, more upkeep than benefit). An empty Pages project
`geoziptag-app` was created for it and then deleted again the same day, so nothing is waiting in Cloudflare. The change
is one workflow step, placed before the `gh-pages` publish step in `.github/workflows/pages.yml`, plus a token:

```yaml
      - name: Deploy to Cloudflare Pages
        continue-on-error: true
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
        run: |
          if [ -z "$CLOUDFLARE_API_TOKEN" ] || [ -z "$CLOUDFLARE_ACCOUNT_ID" ]; then exit 0; fi
          npx --yes wrangler@4 pages deploy _site --project-name geoziptag-app --branch main --commit-dirty=true
```

Then create a Cloudflare Pages project named `geoziptag-app` (direct upload, production branch `main`), create the two
GitHub secrets (a token with Cloudflare Pages: Edit), run the workflow once, remove `app.geoziptag.com`
from the Worker and add it to the `geoziptag-app` Pages project. Move the apps' built-in URLs only in a new Android and iPhone
build, and keep GitHub Pages running until the old builds are gone. Revisit when the web app is promoted or the Worker's
request count nears half the daily limit.

## Email

- Cloudflare Email Routing for `geoziptag.com` forwards `support@`, `privacy@` and `hello@` to the shared inbox (verified
  as a destination address). The catch-all is **disabled** (mail to any other address is dropped).
- Use `support@` for help and general support, `privacy@` for data-deletion and privacy requests (the `/delete-data/` page
  and its buttons), `hello@` for general enquiries.
- In the shared inbox, Gmail filters on the **To** header apply the labels Support, Privacy and Hello (Cloudflare keeps the
  original recipient in `To`).
- Email Routing only **receives**. Replies go out from the inbox's own address. Sending as `support@geoziptag.com` needs a
  separate sending service and Gmail "Send mail as".
- DMARC is `p=none` (monitor only). Consider `p=quarantine` after a few weeks of clean reports.

## Store listings

- Google Play, GeoZiptag app listing (owner-set 2026-12-13): support email `support@geoziptag.com`, website
  `https://geoziptag.com`. The **developer account** contact (public developer email `info@sohum.cc`, website
  `https://geoziptag.sohum.cc/`, the old address) is a separate setting that only the owner can change in Play Console. It was
  unchanged on 2026-12-13 and has not been read since.
- The listing and store documents are `android/play/PLAY-STORE.md` and `ios/appstore/APP-STORE.md`.
  The Play privacy policy URL is still `https://sohum-digital-services.github.io/GeoZipTag/privacy.html`.
- App Store Connect has not been changed from this record; update it from `ios/appstore/APP-STORE.md` when the listing is made.

## Checks and known behaviour

- After every site deploy: `/`, `/features/`, `/faq/`, `/contact/`, `/delete-data/`, `/site.js`, `/style.css`,
  `/assets/camera.webp`, `/sitemap.xml` and `/robots.txt` return 200; the CSP header lists `font-src`, `script-src` and
  `media-src` as `'self'`.
- A handful of one-off HTTP 500s appeared right after the first deployments on 2026-12-12 and none in about a thousand
  requests since. If they come back, open a Cloudflare support ticket with the deployment ID and a `cf-ray` from a failing
  request.
- Changes under `web/` also publish the live web app and the signed wireless update to installed apps (and start the iPhone
  build), so treat a merge that touches `web/` as a release.

## History (pull requests)

- #26 site canonical URLs and role-based emails; #27 store and video docs; #28 STATUS and developer-account line;
  #29 web app links to `geoziptag.com`; #30 "Open web app" links to `app.geoziptag.com`.
