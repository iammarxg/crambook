// The addresses from before crambook.com lead to the same page there, for good. Copies of the skill that were installed earlier still ask the old one for a new version.
const NOW = { 'crambook.jeddah.dev': 'crambook.com', 'www.crambook.com': 'crambook.com', 'crambook-demo.jeddah.dev': 'demo.crambook.com' };
export default {
  fetch(request) {
    const url = new URL(request.url); url.protocol = 'https:'; url.hostname = NOW[url.hostname] || 'crambook.com'; url.port = '';
    return new Response(null, { status: 301, headers: { location: url.href, 'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*' } });
  }
};
