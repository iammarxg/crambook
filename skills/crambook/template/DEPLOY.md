# Putting this site online

`settings.json` says where the site lives and whose AI key it uses. Build it, look at it on this computer, then follow the part for its `host`.

```
npm run dev         builds the site and shows it on http://127.0.0.1:8787 (any host, nothing to install)
npm test            checks the course and everything else
```

| `host` | What it is | AI it can have |
|---|---|---|
| `cloudflare` | Cloudflare, free for a site of this size | off, shared or own |
| `server` | A server that runs Node.js or Docker: Render, Railway, Fly, a VPS, a university server | off, shared or own |
| `static` | Any place for files: GitHub Pages, Netlify, Vercel, a web space | off or own |
| `file` | One HTML file to send to people | off or own |

| `ai` | What it means |
|---|---|
| `off` | No AI, and no button for it. Everything else works |
| `shared` | One key for everyone. The site's owner pays. The key stays on the server and is never sent to a student |
| `own` | Each student puts in their own key and pays for their own use. It goes straight from their browser to the AI provider. Anyone who opens the site can then also read the texts in `knowledge/` |

To change your mind later, change `settings.json`, build, and put the site online again.

## Without internet

After the first visit the site also opens without internet, on every host with `https` (and on this computer). Only the AI needs a connection. There is nothing to set up: the build writes `sw.js`, `manifest.webmanifest` and the icons into `public/`, so upload the whole folder.
A new version shows at the next visit, as before. Students can put the site on the home screen like an app: the end of the home page says how. On an iPhone that is best done before learning, because the app and Safari keep their progress apart.

## Cloudflare

You need a free Cloudflare account. The first command opens the browser to sign in.

1. `npx wrangler@4 login`
2. `npx wrangler@4 deploy` puts the site online and prints its address.
3. Only for `shared`: `npx wrangler@4 secret put AI_API_KEY` asks for the key. Paste it there. The AI works a few seconds later.

Your own domain: add `"routes": [{ "pattern": "os101.example.com", "custom_domain": true }]` to `wrangler.jsonc`. The domain must be on the same Cloudflare account.
Errors: `npx wrangler@4 tail`. Turn a shared AI off at once: `npx wrangler@4 secret delete AI_API_KEY`.
Only here can students share a live chat with a code. A shared chat is deleted after 14 days without messages.

## A server

Anything that runs Node.js 20.12 or newer. There are no packages to install.

- **Render, Railway, Fly and similar:** put this folder in a **private** repository, because `knowledge/` holds course material, and connect it. If they ask, it runs with Docker: the `Dockerfile` is here.
  For `shared`, type the key into their page for environment variables or secrets as `AI_API_KEY`. Also set `TRUST_PROXY` to `1`.
- **Your own server with Docker:** `docker build -t study-site .`, then `docker run -d --restart unless-stopped -p 127.0.0.1:8080:8080 -e TRUST_PROXY=1 --env-file .env study-site`.
- **Without Docker:** `node build.mjs`, then `PORT=8080 HOST=127.0.0.1 TRUST_PROXY=1 node server.mjs`, kept running by systemd or pm2.

On a server of your own, put Caddy or nginx with HTTPS in front (Caddy: `caddy reverse-proxy --from os101.example.com --to :8080`). Without HTTPS, others on the same network can read what students ask.
For `shared`, copy `.env.example` to `.env` and put the key there. The limits are counted in memory and start again when the server restarts, so also set a spending limit at the AI provider.

## Any host for files

After the build, everything students need is in `public/`. **Upload only that folder**, not the whole project. It also works in a subfolder, like `name.github.io/os101/`.

- **GitHub Pages:** in a repository on GitHub, `npx gh-pages -d public --nojekyll`, then choose the branch `gh-pages` in Settings, Pages. Keep the rest of the project out of a public repository: `knowledge/` holds course material.
- **Netlify:** drag `public` onto https://app.netlify.com/drop, or `npx netlify-cli deploy --prod --dir public`.
- **Vercel:** `npx vercel deploy public --prod`.
- **A web space:** copy what is inside `public/` with its file manager or SFTP.

## One HTML file

The build writes `dist/<course>.html`, about one megabyte, and more with the pages of real papers and the real slides: 200 slides make it about 10 MB larger. Send it by e-mail, chat or USB stick. It opens in a browser, also without internet (the AI needs internet).

- On an iPhone, a file from a chat may open in a preview where buttons don't work. Then put the file on any website host and send the link.
- Progress is saved in the browser for that file, so a new version may start from zero if it is opened from another place.
- A new version means sending the file again.

## After every deploy

Open the site on your phone, and one topic. With the Crambook skill at hand, `python <skill>/scripts/check_live.py https://your-address/` in this folder opens every page online, checks that the newest version is there, that the AI is switched on
(it asks nothing, so it costs nothing: ask it one question yourself), and that nobody can download the course material.

## The API key

- **Never** write a key in a chat with an agent, in `settings.json`, in a course file or in git. The build looks for keys in the project and stops if it finds one.
- `shared`: the key is only in the host's secret store or in `.env`. The site's own code uses it on the server, and only pages of this site may ask it. Each browser can make 15 AI requests a minute, 150 an hour and
  500 a day, one network can bring 300 new browsers an hour, and the whole site gets `dailyLimit` a day. Lower that number to spend less, and set a spending limit at the provider too.
- `own`: the key stays in the student's browser until the tab closes, or on that device if they ask for it. The page has a security policy that lets it connect to the chosen AI providers and to nobody else.
- A key that was ever visible is no longer secret: delete it at the provider and make a new one.

## Which AI

In `settings.json`: `"providers": ["deepseek"]`. One for `shared`, one or more for `own` (students choose from the list).

| Name | Needs |
|---|---|
| `deepseek`, `openai`, `anthropic`, `gemini` | nothing more, they have a default model |
| `xai`, `mistral`, `moonshot` (Kimi), `qwen`, `minimax`, `cohere` | a model: `"models": { "mistral": "model-name" }` |
| `zai` (GLM) | a model, and `"ai": "shared"`: it refuses calls from a web page |
| `openrouter`, `vercel`, `huggingface`, `together`, `fireworks`, `deepinfra`, `groq`, `cerebras` | a model. One key opens many models, so names look like `maker/model-name` |
| `opencode` (pay as you go), `opencode-go` (the monthly plan) | a model, and `"ai": "shared"`. OpenCode's terms only allow your own use: fine for a site that only you open, not for one that classmates use |
| `custom` | any address in the OpenAI format: `"baseUrl": "https://…/v1"` and `"models": { "custom": "model-name" }`. For `own`, it must allow requests from web pages (CORS) |

`"models"` can also replace a default model. `"photos"`: `"auto"`, or `"on"` or `"off"` when the site is wrong about whether the AI can read photos.

## Good to know

- Files in `public/` can be opened by anyone with the address. With `own`, that includes the texts in `knowledge/`, because the AI runs in the browser and needs them. With `off` and `shared` they stay private.
- Progress is saved in each student's browser. There are no accounts and no tracking.
- Cloudflare likes to put its own visitor statistics into pages on your own domain. `public/_headers` stops that. If you want the statistics, take the word `no-transform` out of it and deploy again.
