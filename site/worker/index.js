// /install: a browser (only browsers send Sec-Fetch-Mode) gets the website, an agent or a script gets the steps as text. Everything else is a file.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/install') {
      const browser = request.headers.get('sec-fetch-mode') === 'navigate';
      return new Response(null, { status: 302, headers: { location: browser ? '/' : '/install.txt', vary: 'sec-fetch-mode', 'cache-control': 'no-store' } });
    }
    return env.ASSETS.fetch(request);
  }
};
