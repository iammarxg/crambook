# Putting this site online

You need a free Cloudflare account, [Node.js](https://nodejs.org) and an API key from your AI provider.
Run these in this folder.

1. `npm install`
2. `npx wrangler login` opens the browser to sign in to Cloudflare.
3. `npx wrangler deploy` puts the site online and prints its address.
4. `npx wrangler secret put AI_API_KEY` asks for the key. Paste it there. It is stored encrypted, never in these files.

The AI works a few seconds later. Everything else on the site already works without it.

## Changing something

After any change, run `npx wrangler deploy` again. It checks the course first and stops if something is wrong.

| I want to | Do this |
|---|---|
| Try it on this computer | Copy `.dev.vars.example` to `.dev.vars`, put a key in it, run `npm run dev` |
| Use another AI | Change `AI_PROVIDER` in `wrangler.jsonc` (and `AI_MODEL` if you want a certain model), deploy, then put in the new key with step 4 |
| Use my own domain | Add `"routes": [{ "pattern": "os101.example.com", "custom_domain": true }]` to `wrangler.jsonc`. The domain must be on the same Cloudflare account |
| Spend less on AI | Lower `AI_DAILY_LIMIT` in `wrangler.jsonc`: the number of AI requests a day for the whole site |
| Turn the AI off | `npx wrangler secret delete AI_API_KEY` |
| Run the tests | `npm test` |
| See errors | `npx wrangler tail` |

## Good to know

- Files in `public/` can be opened by anyone with the address. Files in `knowledge/` and the key cannot.
- Progress is saved in each student's browser. There are no accounts.
- Each browser can make 15 AI requests a minute, 150 an hour and 500 a day.
- A shared chat is deleted after 14 days without messages, or when its owner ends it.
