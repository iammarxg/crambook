# Security

Crambook handles API keys that cost real money, and the notes and answers of students. So please tell us about a hole **privately**, not in an issue: [report it here](https://github.com/iammarxg/crambook/security/advisories/new). We answer within a week, and name you in the release if you like.

**What matters most**

- A key that a visitor, another student or a log can see: the shared key of a site (`worker/`, `server.mjs`), or a student's own key in their browser.
- Text from an AI, a chat, a shared link or a course that runs as code in the page.
- Reading or changing somebody else's chat, or getting around the limits that protect a shared key.
- `scripts/update.mjs`, `site.mjs` or `share.mjs` writing outside their folder, or sending something the user did not agree to.
- The GitHub workflows: getting the rights of `answer.yml` from a pull request.

**Not a hole:** the texts in `knowledge/` can be read by visitors when each student brings their own key. The build says so, and DEPLOY.md too.

Only the newest version gets fixes. `node scripts/update.mjs` brings a copy up to date, and `node scripts/site.mjs update <folder>` a site.

**Did a key get out?** Delete it at the provider first, then write to us.
