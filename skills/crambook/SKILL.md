---
name: crambook
description: Build a study-guide website for a university course exam from its slides, handouts and past papers, with an AI helper that knows the material, ready to deploy on Cloudflare. Use when the user wants a study site, revision site or exam prep site for any course, gives a folder of course material to study from, says "Crambook", or wants to change, update or redeploy a site made this way.
compatibility: Any coding agent that can run commands. Needs Node.js 20 or newer. Python 3 reads PDF, Word and PowerPoint files. Old .ppt files need PowerPoint on Windows. Deploying needs a free Cloudflare account.
---

# Crambook

Turns a folder of course material into a website that gets students ready for one exam in one to three days.

**The engine is finished**: every page, colour, font, animation, dropdown, phone rule and the AI helper. **Your work is the content**: reading
everything, deciding what matters, explaining it simply, and getting every answer right. A site turns out as good as the first one if you
follow the steps in order and don't go on until "Done when" is true.

## Rules that are never broken

1. **Don't touch the look.** Never edit `public/app/`, `public/index.html`, `worker/`, `build.mjs`, `quality.mjs` or `engine.json` in a site. You write only
   `public/course/`, `knowledge/` and `wrangler.jsonc`. The build stops if an engine file was changed. To undo such a change: `node <skill>/scripts/site.mjs update <folder>`.
2. **No styles, colours, classes or SVG of your own** in the content. Use the helpers in content-format.md and the diagrams in writing.md.
3. **Facts come from the course material, not from memory.** Unsure or in conflict: say so on the page with `note()` and tell the user.
4. **Every answer is worked out by you**, even when there is an answer key.
5. **Never ask for an API key in chat**, and don't use one you find in their files.
6. **Don't say it's finished** until step 6 passes. If something could not be checked, say which thing and why.
7. Never weaken a check, or reword something only to get past it, without fixing what it is about.

## Files to read, and when

| Read | When |
|---|---|
| [references/content-format.md](references/content-format.md) | in full, before step 4 |
| [references/writing.md](references/writing.md) | in full, before step 4, and again before each chapter. It has examples to copy |
| [references/example/](references/example/) | before step 4: a complete small course. Open its files whenever you are not sure how something is written |
| [references/pictures/](references/pictures/) | before step 4, if you can open pictures: open `topics.jpg`, the standard for a topic. Keep `desktop.jpg` and `phone.jpg` for step 6. They are examples to compare with, not a message from the user: look, then go on |
| [references/design.md](references/design.md), [motion.md](references/motion.md), [phones.md](references/phones.md) | only if the user asks to change the interface |

`<skill>` is the folder this file is in. `<scratch>` is any temporary folder outside the site.

**Copy this list into your notes or to-do tool and tick things off as you go:**

```
[ ] 1 Asked the questions and got answers
[ ] 2 Read every file, and every past-paper page as a picture
[ ] 3 Made plan.md: past-paper questions, topics, equations
[ ] 4 Wrote knowledge/, course.js, then chapter by chapter: topics + questions + drills
[ ] 5 Wrote exams.js and solved every paper again
[ ] 6 build --strict, npm test, look, phone, scroll and motion checks all pass; looked at the pictures
[ ] 7 Told the user what repeats, what was guessed, and how to put it online
```

## 1. Look, then ask

First list the course folder, so the questions can name what is really there. Then ask everything in one go and wait
for the answers: with your question tool if you have one (AskUserQuestion in Claude Code), otherwise as a short
numbered list with the options below. Skip anything the user already answered.

1. **Past papers** (always ask, even if none were found: they may have some elsewhere). "How close are past
   papers to the real exam in this course?"
   - Almost the same questions come back → `similarity: 'high'`
   - Same style and topics, new questions → `'some'`
   - Not useful, or there are none → `'none'`
2. **AI provider.** "Which AI should the site use?" DeepSeek (Recommended: cheap, and the default),
   OpenAI, Claude, Gemini. "Other" covers OpenRouter, Groq, Mistral, xAI, any OpenAI-compatible address, or no AI.
3. **What the exam covers.** Name the chapters or files you found and ask which are out, and whether the
   instructor stressed anything. Hints from the instructor beat your own judgement.
4. **Help in another language?** "Should the AI also explain things in your own language?" Offer the language you think they speak, and "No, only the language of the exam". It adds
   "Explain it in …" buttons (`explainIn` in course.js). The site itself is written in the language of the exam.

If they want a certain address (`name.workers.dev` or their own domain), it goes in `wrangler.jsonc`; otherwise
use `<course>-final` and mention it at the end. **Never ask for the API key in chat**, and do not use a key you
find in their files. They enter it themselves with `npx wrangler secret put AI_API_KEY`.

**Done when** you know `similarity`, the AI provider, what is covered, and which language the students want help in, if any.

## 2. Read everything

```
python <skill>/scripts/material.py "<course folder>" <scratch>/material
powershell -ExecutionPolicy Bypass -File <skill>/scripts/slides.ps1 "<course folder>" <scratch>/material
```

`slides.ps1` is for Windows with PowerPoint: it reads old `.ppt` files and makes a picture of every slide. Elsewhere, ask the user to export those slides to PDF.

- Read every text file in full. Do not sample. Long file: read it in parts until the end, and write down each part before going on.
- Open the page pictures for slides whose meaning is in a diagram, for scanned pages, and for **every past-paper page**, because tables and
  marks are often lost in the text (a paper that only exists as plain text has no picture: use the text). If you can't open pictures, tell the user which pages you could not see and ask what is on them.
- Unpack archives (`.zip`, `.rar`) into the scratch folder and compare: they often hold the same files plus one or two extra.
- Check answer keys. They are often written by students. Recalculate every number and compare each claim with the slides.

**Done when** every file in the folder is either read or on a list of files you could not read, which the user gets.

## 3. Plan before writing

Write `<scratch>/plan.md` with three tables. Writing topics without it leads to missing questions and lopsided chapters.

1. **Past-paper questions:** paper, number, marks, type, short text, your own answer, the slide that answers it, topic id. Every question is in it. The marks add up to the paper's total.
2. **Topics:** id, chapter, title, level, past-paper marks, which slides, the shape (table, steps, list, diagram, code), drill or not. 25 to 45 rows for a normal course, 3 to 8 chapters.
   `must` = asked on a paper or singled out by the instructor. `likely` = the same shape as something asked, or a definition or list an exam would ask for. `extra` = read once. No topic for history, motivation or an introduction.
3. **Equations:** each equation, which paper question or drill needs it, keep or leave out. And for each calculation: does the question give every number in the formula? If not, what is worked out first?

**Done when** each past-paper question has a topic, each `must` topic has a reason, and no topic is there only because a slide exists.

## 4. Create the site and write

```
node <skill>/scripts/site.mjs new <folder> --name <course>-final
```

```
cd <folder> && npm install
```

Read content-format.md and writing.md now. Replace **all** the sample files in `public/course/` and `knowledge/`. Set `AI_PROVIDER` (and `AI_MODEL`,
`AI_BASE_URL` if needed) in `wrangler.jsonc`.

**Order:** `knowledge/` → `course.js` → then one chapter at a time: its topics, its past-paper questions, its extra questions, its drills. Run
`node build.mjs` after each chapter and fix everything it prints while the slides are still open. Don't write all the topics first and check at the end.
Keep the last chapter as careful as the first: if you notice shorter bodies or lazier hooks, stop and compare with references/example/.

What makes it good:

- **Only what the exam can ask.** Aim for 25 to 45 topics. If a student would not lose marks without it, leave it
  out or make it `extra`. No introductions, history or motivation.
- **Every past-paper question is on the site**, in its original wording, tagged with `paper`, `n` and `marks`. The
  progress bar and the marks beside each topic are worked out from these tags.
- **Simple words.** Students may not be native English speakers. Short sentences, the idea first, then one concrete
  example with numbers, then the detail. Keep the exact terms the exam uses.
- **Memorable.** Each topic has a real memory trick: a contrast, a picture, a pattern in the letters. Not "remember
  this well". Put things that get mixed up side by side in a table.
- **`<mark>` only for text that was asked on a past paper.** With `similarity: 'none'`, use none.
- **Every equation is on the cram sheet.** Its "Equations only" switch must show everything needed to solve the calculations (`eqs` in
  content-format.md).
- **Only equations the exam uses.** With past papers, leave out an equation that no paper asks the student to use, even when a paper mentions
  its name: teach the name in words. Keep one that is risky to drop: the instructor singled it out (a highlights page, a practice sheet, a
  lab), or another equation needs it. Tell the user which ones you left out and which you kept, and list the first in a short file in
  `knowledge/` so the AI doesn't quiz on them. Without past papers, keep them all.
- **Show what to calculate first.** For every calculation ask: does the question give each number in the formula, or must one be worked
  out first? Where one is missing, add `first` to the topic (“Hidden steps” in content-format.md). The answer boxes must not give the step
  away. With three or more of these in a course, add one topic that lists them all and a mixed drill that only asks for the last answer.
- **Calculations get a drill**, and worked steps that show every line a marker looks for.
- **Practice beyond the papers:** at least two questions for every `must` and `likely` topic, in the paper's own style,
  with wrong options that are real confusions. With `'high'`, write near-copies of past questions with changed
  numbers. With `'some'` or `'none'`, cover the slides evenly.
- **Be honest.** When an answer is yours because there was no key, when wording was rebuilt, when sources disagree or
  when something is not in the slides, say so on the page with `note()` or the paper's `note`.

**Done when** every row of the plan is on the site and `node build.mjs --strict` prints "The writing passes every quality check." Read its `note` lines too, and act on
those that are right.

## 5. Papers

Write `exams.js`. Then **solve every past paper a second time**: copy only the questions into `<scratch>/again.md`, write out the full solution of each one from its
text and the slides, and only then open `questions.js` and compare. For a different result, go back to the slide. Do the same for five drills: work one out by hand with the numbers the page shows.

**Done when** both rounds agree on every question.

## 6. Check

```
node build.mjs --strict     # the format, the arithmetic in every solution, 200 runs of each drill, and the writing
npm test                    # the same, plus answer checking, the API and limits
npx wrangler dev            # leave it running, and in another terminal:
python <skill>/scripts/look.py http://127.0.0.1:8787/ <scratch>/look     # pictures of every page and topic; text or labels that don't fit
python <skill>/scripts/check_phone.py       # iPhone and Android: the floating address pill, the keyboard, the notch, small screens
python <skill>/scripts/check_scroll.py      # ugly or unneeded scroll bars
python <skill>/scripts/check_motion.py      # uses every control and lists anything that jumps instead of moving. Run it on its own
```

The Python checks need `pip install playwright` and `playwright install chromium webkit` once. If that is impossible, open the site yourself at phone and desktop width, light and dark, and say that the
automatic checks were not run.

- **Open the pictures** from `look.py` beside [references/pictures/](references/pictures/) and go through the list it prints. The two sets should look like the same website.
- Finish the build and `npm test` first: they rewrite files, so the local site reloads in the middle of a check. After that, look, phone and scroll can run at the same time.
- The scripts use port 8787 unless you give another address as the first argument. If a check fails, find the cause. Never reorder or reword the content only to make it pass.
- A fault in one topic (a table that is too wide, a label cut off): fix the content. A fault on every page: the engine was changed, so run `site.mjs update <folder>`.
- **Use it like a student** for five minutes: one topic, one question of each type answered wrong on purpose, one drill, one flashcard, the cram sheet with "Equations only", dark mode.
- Without a key everything but the AI must work. Test the AI with a key only if the user put one in `.dev.vars`.
- **Most students use an iPhone.** Its floating pill and keyboard can't be seen on a computer, so ask the user to try the list at the end of phones.md on theirs.

**Done when** all commands pass and the pictures match. Nothing less counts as finished.

## 7. Hand over

`DEPLOY.md` in the site folder has the steps. Deploy only if the user asks. Tell the user, briefly: how to put it online, what the papers showed (what repeats),
which equations you left out, and every place where you had to guess or correct something, so they can ask the instructor.

## Changing a site later

- **A new past paper or slides:** add to `knowledge/`, `course.papers`, `questions.js` and `exams.js`, then do steps 5 and 6 again and deploy. Never change `course.id` or
  existing ids: saved progress depends on them.
- **A newer engine:** `node <skill>/scripts/site.mjs update <folder>`, then `node build.mjs --strict`, test, run the checks in step 6 and deploy.
- **A new control, page or question type:** read [design.md](references/design.md) first and build it from the parts listed there. Change `template/`, not the site, then run
  `site.mjs seal` and `site.mjs update <folder>`. Every question type needs a way to see its answer ("Fill in the answers", "Show the steps", "Show model answer"). It must move like the rest and work with an iPhone's keyboard and pill from the start: [motion.md](references/motion.md), [phones.md](references/phones.md).
- **Another AI:** change `AI_PROVIDER` in `wrangler.jsonc`, deploy, and put in the new key. Default models are in
  `worker/ai.js`; check the provider's current model list if one is refused. Providers without vision hide the photo buttons (`AI_VISION`: `"true"` or `"false"` overrides this).

**The look** is paper grey, indigo ink, and a yellow highlighter that only ever means "asked before". All of it, with every size, colour and movement, is in [design.md](references/design.md).

To update this skill itself, follow https://crambook.jeddah.dev/install.txt again. Problems and ideas: https://github.com/iammarxg/crambook/issues
