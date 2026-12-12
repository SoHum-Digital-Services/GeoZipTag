// Cloudflare Worker `geoziptag-app`: serves the browser app at https://app.geoziptag.com/ from the
// GitHub Pages build, so the address bar stays on the new domain. Installed phone apps do NOT use this:
// they keep calling the GitHub Pages address for wireless updates.
//
// This file is the reference copy. The deployed Worker lives in the Cloudflare dashboard
// (Workers & Pages -> geoziptag-app, custom domain app.geoziptag.com). To change it, edit it there and
// keep this copy in step. See docs/DOMAINS_AND_EMAIL.md.
const ORIGIN = 'https://sohum-digital-services.github.io/GeoZipTag';

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
    const upstream = await fetch(ORIGIN + url.pathname + url.search, { method: request.method, redirect: 'manual' });
    const headers = new Headers(upstream.headers);
    const location = headers.get('location');
    if (location) headers.set('location', location.replace(ORIGIN, url.origin));
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};
