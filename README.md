# Crambook

A skill for AI coding agents that turns a folder of course slides and past papers into a study website for the exam.

**Use it in a coding agent such as Claude Code, Codex or Antigravity**, not in a normal web chat like chatgpt.com or claude.ai. It has to read your files, run commands and check the site in a browser, and most web chats can't do that.

**[Website](https://crambook.com)** · **[Example study site](https://demo.crambook.com)**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/src/img/desktop-dark.webp">
  <img src="site/src/img/desktop-light.webp" alt="A topic page of the example site: the list of topics on the left, and round robin explained with a table and a time line." width="820">
</picture>

## Install

Paste this into your agent (Claude Code, Codex, Antigravity, Copilot, OpenCode or similar):

```
Install the skill from https://crambook.com/install.txt
```

Or, with Node.js: `npx skills add iammarxg/crambook -g`

Or by hand: download [crambook.zip](https://github.com/iammarxg/crambook/releases/latest/download/crambook.zip), the whole skill, and unpack it into the skills folder of your agent: `~/.claude/skills` for Claude Code, `~/.agents/skills` for the others.

Then start a new session and say:

```
Use Crambook to make a study site for <course> from this folder: <path to your slides and past papers>
```

The agent asks a few short questions, reads every file, writes the site and checks it. It does as much as possible at the same time, and leaves nothing out to be faster. You read it through, and then it goes where you want it.

**Updates:** each time you use it, Crambook looks for a newer version, and your agent tells you [what is new](CHANGELOG.md) and asks before it installs anything. It only reads
[one small file](https://crambook.com/version.json) and sends nothing about you or your course. If you installed it before 25 December 2026, paste the install sentence once more to get this.

## You choose

**Where it lives:** Cloudflare, any website host (GitHub Pages, Netlify, Vercel, a university web space), your own server (Node.js or Docker), or one HTML file you send to friends.

**The AI helper:**

| | Who pays | Where the key is | Works on |
|---|---|---|---|
| No AI | nobody | there is none | everything |
| One key for everyone | you | on your server, never sent to students | Cloudflare, your own server |
| Each student's own key | each student | in their browser, sent only to the AI provider | everything |

The build refuses a shared key on a file host or in a single file, because visitors could read it there, and it stops when it finds a key written in the project. With students' own keys, the page has a security policy that lets it connect only to the AI provider you chose.

## What the site has

- **Topics** in order, each with its past-paper marks, a short explanation, an example and a memory trick
- **Past papers**, with a clock or with the answers beside each question
- **The real slides of each topic**, if you allow it: a tab at the edge brings them for a short look, like the notes, and a press makes one as large as the screen
- **The real pages to write on**, with an Apple Pencil, S Pen, finger, mouse or keyboard. The answers open beside the page, and you can save it as a PDF
- **Calculations** with new numbers each time, every step, and what to work out first when the question hides a step
- **Practice**: seven kinds of questions, flashcards, and a list of your mistakes, for any mix of topics, papers and kinds
- **Fair marking**: capitals, plurals and small spelling mistakes are accepted, and you see the exact spelling
- **Cram sheet** for the night before: the key points, only the equations, every “list the types of…” question with its answer, or every “compare X and Y” as a table
- **Only what was named**: when the instructor told you what the exam covers, one dropdown shows only that, on the whole site
- **Your progress on another device**, in one file and without an account. Two devices are put together, never overwritten
- **Notes** beside every topic, to type or draw on, with a pen, a finger or the mouse, and all of them as one PDF
- **AI helper**, if you want one, that knows the course material. Works with DeepSeek, OpenAI, Claude, Gemini, OpenRouter and 16 more services, with the model you choose
- **Works without internet**, and can be put on the home screen like an app. Only the AI helper needs a connection, and the real slides until you have opened them once
- Light and dark, made for phones, no tracking. Progress stays in the browser, also when a phone closes it to save memory, and an exam with a running clock goes on

Yellow has one meaning everywhere: this was asked on a past paper.

## What you need

- An AI coding agent: Claude Code, Codex, Antigravity or similar
- [Node.js](https://nodejs.org) 20.12 or newer
- Python 3, to read PDF, Word and PowerPoint files (`pip install pymupdf` for PDFs)
- To put the site online: an account at the host you choose. A single HTML file needs none
- For the AI helper: a key from an AI provider, which may charge for use

## Please check the content

The site is written by AI from your files. The skill makes the agent name the slides behind each topic, solve each past paper twice, and leave out what it can't prove. It can still misread a slide, so read the site through and check anything that looks odd.

Slides and past papers belong to the people who wrote them. A study site shows its explanations, past-paper questions and, if you choose so, the pages of the papers to anyone with the link, and its AI can quote the slides. When students use their own keys, the course texts themselves can be read too, because the AI runs in the browser. Ask before you put it online if you are not sure, and never use an exam that was not meant to be shared.

## Folders

| Folder | What it is |
|---|---|
| `skills/crambook/` | The skill: `SKILL.md`, the guides in `references/`, the checks in `scripts/` and the website engine in `template/` |
| `skills/crambook/references/example/` | A small invented course that shows how good content looks |
| `site/` | The website, crambook.com |
| `site/redirect/` | Leads the old addresses to the new ones |
| `tools/` | Builds the website, the example site and the zip, takes the pictures, and checks changes |

## Work on it

```
npm run build       build the example site, the website and crambook.zip
npm test            the same, then the tests
npm run example     the example site on http://127.0.0.1:8799
npm run website     the website on http://127.0.0.1:8798
npm run pictures    take the pictures again (the example site must be running)
```

There is nothing to install for the build and tests. With the example site running, these open it in a real browser (`pip install playwright pymupdf && playwright install chromium webkit firefox`):

```
python skills/crambook/scripts/check_use.py    http://127.0.0.1:8799/
python skills/crambook/scripts/check_desk.py   http://127.0.0.1:8799/
python skills/crambook/scripts/check_phone.py  http://127.0.0.1:8799/
python skills/crambook/scripts/check_scroll.py http://127.0.0.1:8799/
python skills/crambook/scripts/check_motion.py http://127.0.0.1:8799/
```

Run `check_motion.py` by itself, since it measures frames.
**A new version** is an entry at the top of `CHANGELOG.md` with the next number. People who have the skill are only offered an update when that number goes up, so `npm run deploy` stops if the
skill changed without one.

`npm run check` finds out what your change can break and runs only that.

## Give something back

Crambook is free, and it gets better because students give back what they improved. The next one with an exam in two days gets it too.

- Something is wrong, or you have an idea: [open an issue](https://github.com/iammarxg/crambook/issues/new/choose).
- You changed something while you made your own site: tell your agent "Give this back to Crambook". It prepares everything, shows you what would be sent, and sends nothing without your yes. You need no GitHub account.
- You want to work on it: [CONTRIBUTING.md](CONTRIBUTING.md), and for agents [AGENTS.md](AGENTS.md). A bot checks every pull request within minutes and says what is still to fix.
- A security hole: [please tell us privately](SECURITY.md).

## License

**Free to use, share and change, not to sell.** Crambook is source-available: everybody can read, use and improve the code. It is under the [PolyForm Noncommercial License](LICENSE): studying, teaching, sharing sites with your class and changing them is fine, also at a university. Selling Crambook, or the sites made with it, is not. Want to do something that earns money? [Ask first](https://github.com/iammarxg/crambook/issues/new).

What people contribute is given under the [MIT License](LICENSE-CONTRIBUTIONS), and so were versions 1 to 9. The fonts, Atkinson Hyperlegible Next and Mono, are under the [SIL Open Font License](skills/crambook/template/public/app/fonts/OFL.txt).
