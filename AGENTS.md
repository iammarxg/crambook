# Working on Crambook

For everyone who changes Crambook, with an AI agent or without one. The goal: **a change by anybody looks as if the same person had made it.** If you are an agent, read this file to the end before you touch anything.

Making a study site for a course is something else: that is in [skills/crambook/SKILL.md](skills/crambook/SKILL.md).

## What is where

| Folder | What | Changed by hand? |
|---|---|---|
| `skills/crambook/SKILL.md`, `references/` | what an agent reads to build a site | yes |
| `skills/crambook/template/` | **the engine**: `public/app/` in the browser (`start.js` comes first, then `main.js`), `worker/` on the server, `build.mjs` and `quality.mjs` check a course | yes |
| `skills/crambook/scripts/` | tools for the agent, and the checks (`check_*.py`) | yes |
| `skills/crambook/references/example/` | the example course. The demo and the tests use it | yes |
| `site/src/`, `site/worker/` | crambook.com | yes |
| `tools/` | tools for this repository only | yes |
| `demo/`, `site/public/`, `engine.json`, `version.json` | made by `npm run build` | **never** |

No packages, no framework, no build step for the browser: plain JavaScript modules, one CSS file, Node.js 20.12 or newer for a site and 22 for the tools of this repository, Python only for reading files and driving browsers.

## The five rules that matter most

1. **Never guess.** Students learn from this. Marks, times, answers and claims about an exam need a source, or they stay out.
2. **Nothing jumps.** What appears, moves, closes or changes its size goes through `motion.js`.
3. **A phone first.** Most students have an iPhone. Every change is looked at on a phone and a computer, in light and dark.
4. **Nothing gets lost.** Not at a reload, in a second tab, with a full storage, without a connection, or when the phone closes the page.
5. **Nothing leaves the browser.** No tracking, no files from other servers, no key in a log, a link or a chat.

## The look

It is finished and written down. Read before you change something that can be seen: [design.md](skills/crambook/references/design.md) (colours, sizes, letters, controls), [motion.md](skills/crambook/references/motion.md), [phones.md](skills/crambook/references/phones.md).

- Use what is there: `select`, `multi`, `segmented`, `toggle`, `menuButton`, `dialog`, `confirmBox`, `toast` from `ui.js`, `icon()` from `util.js`. A new kind of control needs a reason.
- Colours are variables from the top of `style.css`. **Yellow only means "asked on a past paper".**
- One loud button on a screen. A new thing starts quiet, beside what it belongs to, and never lies over the text.
- Texts on the site: short, plain English, sentence case, curly apostrophes (don’t), no em dash, no emoji, no exclamation marks. Say what the student can do, not what the software does.

## The code

Read the file you change and the one beside it first. Then write like them:

- 2 spaces, single quotes, semicolons, `const` and arrow functions. Lines may be long when they are one thought.
- A file begins with one or two sentences about what it is for. A comment says **why**, or what surprised us ("Safari does not focus a button that is clicked"), never what the line does.
- Small functions with short, ordinary names: `keep`, `paint`, `tell`. No classes, no abstractions for later, no options that nobody uses.
- Elements are made with `h('div.box', { onclick }, …)`. Text from a student or an AI never becomes HTML.
- `store` for what is saved, `kept.js` for what can grow large (drawings, photos). Read again before you write: another tab may have written. Never write to `localStorage` yourself: `store` also makes the copy that survives when a phone ends the browser (`copy.js`).
- Keep an element and change it, instead of building it again. What is on screen can then move, and keeps the focus and what was typed.
- Python and the documents: the same plain words, `'single quotes'`, no packages beyond those that are named at the top of a script.

## Step by step

1. `git switch -c short-name` from `main`. **One change in each pull request.** Two things? Two pull requests, also when they are small. Only a release collects several. Something large: open an issue first, so nobody works for nothing.
2. Change `template/`, never a finished site. New in the interface: two lines in `design.md`. New for people who write a course: `content-format.md`.
3. **Add a check that would have failed before.** Something a student does: a few lines in `scripts/check_use.py`. Something that moves: `check_motion.py`. Something that is worked out: `template/tests/`. Run it once against the old state, to see that it finds the fault.
4. `npm run build`, and commit `engine.json` and `version.json` with it.
5. `npm run check`. It finds out what your change can break and runs only that. `npm run check -- --all` runs everything.
6. Look at it yourself: `npm run example`, then a phone width and a computer, light and dark, keyboard only, and a very long word.
7. Open the pull request and fill in the form: all seven parts, in their order, and a plain sentence as the title. With `gh pr create`, copy [the form](.github/PULL_REQUEST_TEMPLATE.md) into the text. What stands under “What is new” goes into the list of changes, under the heading that you tick under “Kind”. **Are you an AI assistant? Tick your name under “Who made this” and write your model, without being asked.** **Something looks different? Then for each such place two pictures, one from a computer and one from a phone**, before and after when it was there before. The bot takes them of the main pages and shows them in its answer. What only opens with a click, such as a menu, it does not see: add those two yourself.

The browser checks need once: `pip install playwright pymupdf` and `playwright install chromium webkit firefox`.

## Don't

- Don't set a version number and don't add to `CHANGELOG.md`: several changes go into one release.
- Don't weaken a check so that something passes. Is the check wrong? Say so in the pull request.
- Don't reformat, rename or tidy what you don't need to change. It hides your change.
- Don't put in real course material, names, student numbers, keys, or an address with an account name.
- Don't add a package, a service or a font.

## What happens on GitHub

The checks run by themselves: a change in the documentation takes seconds, one in the interface about four minutes, on computer and phone sizes, in the engines of Chrome, Safari and Firefox. Then a bot answers in the pull request: what is to fix, where, and how. Push again and it checks again, until everything passes. What fails in a browser is tried a second time, and only what fails twice is to fix: those computers are slow. After that a person looks at it.

| It says | It means | On your computer |
|---|---|---|
| Looks like the rest | a rule of this file, and old fingerprints | `node tools/standards.mjs` |
| Tests | the build, the marking of answers, the server side | `npm test` |
| Used like a hurried student | reloads, two tabs, bad connection, keyboard only | `npm run check -- --only use` |
| Phones | nine screen sizes, the keyboard, the notch, large letters | `… --only phone` |
| Writing on a real paper, Scroll bars, Movement | | `… --only desk`, `scroll`, `motion` |
| What looks different | pictures before and after, from a computer and a phone. Did you mean to change all of them? | `python tools/compare.py main <folder>` |

## Issues

There is a form for a fault, an idea and a question ([here](https://github.com/iammarxg/crambook/issues/new/choose)). The title is one plain sentence: what goes wrong, or what would help. One thing in each issue.

With `gh issue create` nobody asks you the questions. So open the form in `.github/ISSUE_TEMPLATE/`, make a heading with `###` of each question, in their order, and answer below it. Boxes are `- [x]` and `- [ ]`. Add the label that stands at the top of the form. **Are you an AI assistant? Write your name and your model, without being asked, and only send it when a person wants that.**

## Releases (for the owner)

Lines in `CHANGELOG.md` with the next number, under the headings that stand at its top, each with its person and its pull request. `npm run check -- --all`, `npm run pictures`, and a pull request. When it is merged, GitHub makes the release by itself, with `crambook.zip` in it (`release.yml`). Then `npm run deploy`, and `site.mjs update` and `check_live.py` for the study sites that are still in use. A course that is over is left alone.
