---
name: crambook
description: Build a study-guide website for a university course exam from its slides, handouts and past papers, with an optional AI helper that knows the material. It can go on Cloudflare, any website host or server, or be one HTML file. Use when the user wants a study site, revision site or exam prep site for any course, gives a folder of course material to study from, says "Crambook", or wants to change, update or redeploy a site made this way.
compatibility: Any coding agent that can run commands. Needs Node.js 20.12 or newer. Python 3 reads PDF, Word and PowerPoint files. Old .ppt files need PowerPoint on Windows. Made for coding agents such as Claude Code, Codex and Antigravity, not for web chats that cannot run commands.
---

# Crambook

Turns a folder of course material into a website that gets students ready for one exam in one to three days.

**You need to be able to read files and run commands**, as in Claude Code, Codex, Antigravity, Copilot or OpenCode. In a normal web chat you can't: say so, and tell the user to
open the folder in one of those instead of trying to write the site by hand.

**The engine is finished**: every page, colour, font, animation, dropdown, phone rule and the AI helper. **Your work is the content**: reading
everything, deciding what matters, explaining it simply, and getting every answer right. A site turns out as good as the first one if you
follow the steps in order and don't go on until "Done when" is true.

## Rules that are never broken

1. **Don't touch the look.** Never edit `public/app/`, `public/index.html`, `worker/`, `*.mjs` or `engine.json` in a site. You write only
   `public/course/`, `knowledge/`, `settings.json` and `wrangler.jsonc`. The build stops if an engine file was changed. To undo such a change: `node <skill>/scripts/site.mjs update <folder>`.
2. **No styles, colours, classes or SVG of your own** in the content. Use the helpers in content-format.md and the diagrams in writing.md.
3. **Never guess.** Facts come from the course material, not from memory. Unsure or in conflict: say so on the page with `note()` and tell the user. That also goes for the exam: no marks, totals, times or years that are not printed or
   told by the instructor, no "often asked" or "usually half the marks", and a word that a photo cut off is only completed when you are more than 90% sure of it (“Cut-off photos” in step 5). A number may only be worked out from printed ones. What can't be proven stays out, also when a note would say that it is a guess.
4. **Every answer is worked out by you**, even when there is an answer key.
5. **Protect the API key.** Never ask for one in chat, use one you find, or write one into a file. A shared key only ever lives on a server (step 1).
6. **The user's choices are asked, not made**: where the site lives, AI or not, whose key, which AI, which language.
7. **Don't say it's finished** until step 6 passes. If something could not be checked, say which thing and why.
8. Never weaken a check, or reword something only to get past it, without fixing what it is about.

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
[ ] 0 Looked for a newer version of this skill
[ ] 1 Asked the questions and got answers
[ ] 2 Read every file, and every past-paper page as a picture
[ ] 3 Made plan.md: past-paper questions, topics, equations
[ ] 4 Wrote knowledge/, course.js, then chapter by chapter: topics + questions + drills
[ ] 5 Wrote exams.js and solved every paper again. If the user wants it: the real papers to write on (originals.js)
[ ] 6 build --strict, npm test, look, use, desk, phone, scroll and motion checks all pass; looked at the pictures
[ ] 7 Told the user what repeats, what could not be proven, and how to put it online. If it was deployed: check_live.py passes
```

## 0. Is there a newer version?

Run this first, every time this skill is used, also when the user only wants to change a site:

```
node <skill>/scripts/update.mjs
```

It takes a second, changes nothing and sends nothing about the user. Then do what it prints:

- **The newest version**, or it could not find out: go on, and don't mention it.
- **A newer version is out:** tell the user what is new in a sentence or two and ask if you should update now. Wait for the answer. Yes: run the `install` command it prints, then
  read this file again from the start. No: go on with this version, and don't ask again in this session.

Never update without a yes, and never in the middle of building a site.

## 1. Look, then ask

First list the course folder, so the questions can name what is really there. Then ask, with your question tool if you have one (AskUserQuestion in
Claude Code), otherwise as a short numbered list with the options below, and wait for the answers. Skip what the user already answered.

**These are their choices. Never fill one in yourself**, and don't push one option. If they say "you choose", choose, and tell them what you chose and that it can be changed.

**First round, in one go:**

1. **Past papers** (always ask, even if none were found: they may have some elsewhere). "How close are past
   papers to the real exam in this course?"
   - Almost the same questions come back → `similarity: 'high'`
   - Same style and topics, new questions → `'some'`
   - Not useful, or there are none → `'none'`

   When they came as PDF, scans or photos, also ask: "Should students be able to write on the real pages, with a pen or a finger?" Say that anyone with the link can then see the pages. Yes → “The real papers” in step 5.
2. **What the exam covers, and what it looks like now.** Name the chapters or files you found and ask which are out, and whether the
   instructor stressed anything. Then ask what kinds of questions this semester's exam has, how many and for how many marks. A midterm or quiz by the same
   instructor **from this semester** shows it best. Hints from the instructor beat your own judgement, and this semester's format beats every old paper.
   **"Not in depth" is not the same as "out".** When the instructor said that something will not be asked deeply, or the user is not sure: keep what one easy question could ask (what it is, what is different, one short command), in one small topic with
   easy questions, and make the rest `extra` or leave it out. Write the hint into `knowledge/exam-format.md`.
   A list of what the exam covers, or words the instructor put in bold, also go into `named` in `course.js` (content-format.md): students can then show only that on the whole site.
3. **Where should the site live?**
   - Cloudflare: free for this size, gives a link, needs an account → `--host cloudflare`
   - Another website host for files, such as GitHub Pages, Netlify, Vercel or a university web space → `--host static`
   - A server of their own, or a service that runs Node.js or Docker, such as Render, Railway, Fly or a VPS → `--host server`
   - One HTML file to send to friends, no account and no hosting → `--host file`
4. **Do they want an AI helper on it, and whose key does it use?** Say that the AI provider charges for use, and that everything else works without AI.
   - No AI → `--ai off`
   - One key for everyone: they pay, students type in nothing. The key is kept on the server → `--ai shared`
   - Each student puts in their own key and pays for their own use. The course texts in `knowledge/` can then be read by anyone who opens the site → `--ai own`

**Not every pair works.** One shared key needs `cloudflare` or `server`: on a file host or in a single file every visitor could read the key. If they picked
that pair, explain it in one sentence and ask which of the two they want to change. Don't decide it for them, and don't look for a way around it.

**Second round, only what the first answers call for:**

5. **Which AI?** (not with `off`) DeepSeek (cheap), OpenAI, Claude, Gemini, or another: OpenRouter, Groq, Mistral, xAI, any address in the OpenAI format. With `own` they
   may allow several, and each student picks one → `--providers gemini,deepseek`. If they have no preference with `shared`, use `deepseek`.
6. **Help in another language?** (not with `off`) "Should the AI also explain things in your own language?" Offer the language you think they speak, and "No, only the language of the exam". It adds
   "Explain it in …" buttons (`explainIn` in course.js). The site's content is written in the language of the exam, also in Arabic or Hebrew; its menus and buttons stay in English.
7. **A certain address?** (not with `file`) The host's own address, or a domain they have. If they don't mind, use `<course>-final`.

**The API key.** Never ask for it in chat, never use one you find in their files, and never write one into a file yourself. If they paste one in the chat, don't use it and
don't write it again, not even a part of it. Say only: "Please delete the key you pasted at the provider and make a new one, because a key in a chat is no longer secret." With `shared` the user types the key in, not you, where DEPLOY.md
says: into the host's secret store, or into `.env` for a server of their own. With `own` there is nothing to set up: each student types theirs into the site.

**Done when** you know `similarity`, what is covered, the host, off, shared or own, and, if there is AI, which one and in which languages. All of it from the user, not from you.

## 2. Read everything

```
python <skill>/scripts/material.py "<course folder>" <scratch>/material
powershell -ExecutionPolicy Bypass -File <skill>/scripts/slides.ps1 "<course folder>" <scratch>/material
```

`slides.ps1` is for Windows with PowerPoint: it reads old `.ppt` files and makes a picture of every slide. Elsewhere, ask the user to export those slides to PDF.

`material.py` also writes, when it finds something:

- `highlights/`: the words an instructor put **in another colour** on the slides. Nobody does that for nothing: read them before you decide what is `must`.
- `knowledge/`: a first draft of each source file for the AI, with footers and page numbers taken out and the slide numbers kept. Read it, add in words what the pictures show, and correct slips
  of the slides in a line that starts with "Remark:". Then it can go into the site's `knowledge/`.

It also prints which pages have pictures worth opening. Then:

- Read every text file in full. Do not sample. Long file: read it in parts until the end, and write down each part before going on.
- Open the page pictures for slides whose meaning is in a diagram, for scanned pages, and for **every past-paper page**, because tables and
  marks are often lost in the text (a paper that only exists as plain text has no picture: use the text). If you can't open pictures, tell the user which pages you could not see and ask what is on them.
- Unpack archives (`.zip`, `.rar`) into the scratch folder and compare: they often hold the same files plus one or two extra.
- Student notes and photos of papers are worth reading, but they are not papers: words are missing, and there are seldom marks. Look at each photo, also when a typed copy exists.
- Check answer keys. They are often written by students. Two keys for the same paper often disagree: the slides decide. Recalculate every number and compare each claim with the slides. Leave its wrong
  answers out of the site and out of `knowledge/` (the AI would believe them), and say in the paper's `note` which ones you corrected.

**Done when** every file in the folder is either read or on a list of files you could not read, which the user gets.

## 3. Plan before writing

Write `<scratch>/plan.md` with three tables. Writing topics without it leads to missing questions and lopsided chapters.

1. **Past-paper questions:** paper, number, marks, type, short text, your own answer, the slide that answers it, topic id. Every question is in it. The marks add up to the paper's total.
2. **Topics:** id, chapter, title, level, past-paper marks, which slides, the shape (table, steps, list, diagram, code), drill or not. 25 to 45 rows for a normal course, 3 to 8 chapters.
   A short course has fewer: never add a topic to reach a number.
   For a final over six or more big chapters it may be up to 8 small topics for each chapter: two short pages are learned faster than one long one.
   `must` = asked on a paper or singled out by the instructor (also in colour on the slides). `likely` (students see “Good to know”) = the same shape as something asked, or a definition or list of the slides that belongs to the subject. `extra` = read once. No topic for history, motivation or an introduction.
3. **Equations:** each equation, which paper question or drill needs it, keep or leave out. And for each calculation: does the question give every number in the formula? If not, what is worked out first?

**Done when** each past-paper question has a topic, each `must` topic has a reason, and no topic is there only because a slide exists.

## 4. Create the site and write

```
node <skill>/scripts/site.mjs new <folder> --name <course>-final --host <their answer> --ai <their answer> --providers <their answer>
```

`<folder>` is a new, empty folder beside the course folder, not inside it. Leave out `--providers` with `--ai off`; with `shared` it is one name, with `own` one or more: `gemini,deepseek`. `--name` is always needed,
also for one HTML file. The language for "Explain it in …" goes in `course.js` later.

It writes the answers to `settings.json`; every setting is explained in `DEPLOY.md` in the site folder. There is nothing to install.

Read content-format.md and writing.md now. Replace **all** the sample files in `public/course/` and `knowledge/`.

**Order:** `knowledge/` → `course.js` → then one chapter at a time: its topics, its past-paper questions, its extra questions, its drills. Run
`node build.mjs` after each chapter and fix everything it prints while the slides are still open. Don't write all the topics first and check at the end.
With more than about 30 topics, use one file for each part of the course: `topics-security.js`, `questions-security.js` and so on, and let `topics.js` and `questions.js` only join them (“Large courses” in content-format.md).
Keep the last chapter as careful as the first: if you notice shorter bodies or lazier hooks, stop and compare with references/example/.

What makes it good:

- **Only what the exam can ask.** Aim for 25 to 45 topics. If a student would not lose marks without it, leave it
  out or make it `extra`. No introductions, history or motivation.
- **Every past-paper question is on the site**, in its original wording, tagged with `paper`, `n` and `marks`. The
  progress bar and the marks beside each topic are worked out from these tags.
- **Simple words.** Students may not be native English speakers. Short sentences, the idea first, then one concrete
  example with numbers, then the detail. Keep the exact terms the exam uses.
- **Memorable.** Each topic has a real memory trick: a pattern in the letters, a contrast, a picture from a life that every student in the world has (phone, school, road). Not "remember
  this well", and nothing that only one country knows. Put things that get mixed up side by side in a table.
- **`<mark>` only for text that was asked on a past paper.** With `similarity: 'none'`, use none.
- **Answers are short and in lines.** "Explain X and Y" has a line for X and a line for Y (`bullets`, or `steps` when the order counts), and only what earns marks.
- **Every list the exam could ask is in `lists.js`**: types, steps, parts, reasons, advantages. The cram sheet shows them under “List questions”.
- **Every "compare X and Y" the exam could ask is in `comparisons.js`**, one difference in each row. The cram sheet shows them under “Comparisons”.
- **Every equation is on the cram sheet.** Its "Equations only" switch must show everything needed to solve the calculations (`eqs` in
  content-format.md).
- **Only equations the exam uses.** With `'high'`, leave out an equation that no paper asks the student to use, even when a paper mentions
  its name: teach the name in words. Keep one that is risky to drop: the instructor singled it out (a highlights page, a practice sheet, a
  lab), or another equation needs it. With `'some'`, the exam brings new questions, so also keep every equation the material works out an
  example with, and give it a question of its own. With `'none'`, keep them all. Tell the user which ones you left out and which you kept,
  and list the first in `knowledge/not-on-past-papers.md` so the AI doesn't quiz on them.
- **Show what to calculate first.** For every calculation ask: does the question give each number in the formula, or must one be worked
  out first? Where one is missing, add `first` to the topic (“Hidden steps” in content-format.md). The answer boxes must not give the step
  away. With three or more of these in a course, add one topic that lists them all and a mixed drill that only asks for the last answer
  (its result has `first: 'the-topic-with-that-step'`).
- **Calculations get a drill**, and worked steps that show every line a marker looks for.
- **Practice in the format of the coming exam:** at least two questions for every `must` and `likely` topic, in the paper's own style, with wrong options that are real confusions. When the user told you that
  this semester is different, use that format instead: for "list the steps, compare X and Y, 1 mark each", every topic gets a `short` question like that with `marks: 1`. Write what they said into `knowledge/exam-format.md`, so the AI writes and marks in that format too. With `'high'`, write near-copies of past questions with changed
  numbers. With `'some'` or `'none'`, cover the slides evenly.
- **Question banks and other websites** only when the user allows it: for ideas about what is asked, never as a source of facts. Check every answer against the slides, and say it on the page when something is not in them.
- **No names.** The site is public: not the instructor's name, not the student's, no student number. "Written from the OS-101 slides" is enough.
- **Be honest.** When an answer is yours because there was no key, when wording was rebuilt, when sources disagree or
  when something is not in the slides, say so on the page with `note()` or the paper's `note`.

**Done when** every row of the plan is on the site and `node build.mjs --strict` prints "The writing passes every quality check." Read its `note` lines too, and act on
those that are right.

## 5. Papers

Write `exams.js`. Then **solve every past paper a second time**: copy only the questions into `<scratch>/again.md`, write out the full solution of each one from its
text and the slides, and only then open `questions.js` and compare. For a different result, go back to the slide. Do the same for five drills: work one out by hand with the numbers the page shows.

- **The same question on two papers** can be on one of them only. Put it on the newest, and say in the other paper's `note` which ones came back: that is what students want to know.
- **Only some pages of a paper**: `part: true`. Its marks are shown, but the marks tracker on the home page only counts complete papers.
- **Notes and copies without marks** can be a paper of their own, such as "Older finals (typed by students)", with `unmarked: true`. Then the site shows that something was asked, and no marks. Never make marks up.
- **Never add a practice exam you invented** to `exams.js`. The site counts everything there as "asked before": the yellow marks, the progress bar and the table under Past papers would no longer be true.

**The real papers**, when the user wants them (question 1). They get a tab of their own under Past papers, where students write on the pages and open the answers beside them. Two commands make the pages; the format is in
content-format.md under “originals.js”:

```
python <skill>/scripts/papers.py look "<paper.pdf, or a folder with photos>" <scratch>/look        # then open every picture
python <skill>/scripts/papers.py make "<the same>" <site folder> <id> --pages 3,1,2                 # prints the lines for originals.js
```

- **Empty is best.** Answers that someone typed into a PDF are left out by themselves (notes and highlights lie on top of the page), and `--erase blue` takes out handwriting in blue ink. A shared answer key is often wrong, and students should think first: the answers of
  the site stand beside the page.
- **Photos**: give the four corners of each sheet with `--corners`, and the script makes it straight, white and free of what lies around it. Put the pages in the order of the paper, and leave out what is there twice.
- **Cut-off photos.** Complete a missing word only when you are more than 90% sure of exactly that word: its visible letters allow only one, another paper has the same sentence, it is a definition from the slides or a known source, or a number can be worked
  out from the others. "Which" or "what", "customer" or "client" is not sure. `"write"` in the corners file puts the word on the page in blue (content-format.md). For the rest, add nothing: no "[cut off]" and no "[…]", on the page or in the text. The picture stays as it is, and in
  `questions.js` you ask the question with the words that can be read. Say in the paper's `note` that the photo was cut and that the blue words were added.
- **Nobody may be recognised.** Open every finished page: no name of a student or an instructor, no student number, no greeting, no face or hand. Cut it off (`--pages 13:0-50`) or make it white (`"blank"`).
- Only papers that were given back or shared by the instructor or the students. An exam that is still used, or was not meant to be shared, stays out: say so to the user.
- Give each page its `items`, in the order of the page, or students can't open the answers beside it.

**A second AI checks the facts. Optional:** most users have one AI, and the site is complete without this. Offer it once, in one sentence, and only when you can start an AI of another company from here, or the user said that they have one. No answer means no. It finds mistakes that the one who made
them doesn't see. Give it the slides, `topics*.js`, `questions*.js` and `exams.js`, and this task: "Solve every question yourself first, from the slides, and only then compare. List only what is wrong or not in the slides, each with the slide that proves it. Change nothing." It can be wrong too: look up
every point on its list in the slides before you change anything, and tell the user what it found.

**Done when** both rounds agree on every question, and you have opened every page of every real paper.

## 6. Check

```
node build.mjs --strict     # the format, the arithmetic in every solution, 200 runs of each drill, and the writing
npm test                    # the same, plus answer checking, the AI's limits and the protection of the key
npm run dev                 # shows the site on this computer, whatever its host. Leave it running, and in another terminal:
python <skill>/scripts/look.py http://127.0.0.1:8787/ <scratch>/look     # pictures of every page and topic; text or labels that don't fit
python <skill>/scripts/check_use.py         # uses the site like a hurried student: types in every answer, leaves and comes back, reloads, two tabs, a bad connection
python <skill>/scripts/check_desk.py        # only with real papers: writes on one with a mouse, a finger and a pen, zooms, erases, reloads, saves the PDF
python <skill>/scripts/check_phone.py       # iPhone and Android: the floating address pill, the keyboard, the notch, small screens, large text
python <skill>/scripts/check_scroll.py      # ugly or unneeded scroll bars
python <skill>/scripts/check_motion.py      # uses every control and lists anything that jumps instead of moving. Run it on its own
```

The Python checks need `pip install playwright` and `playwright install chromium webkit` once. If that is impossible, open the site yourself at phone and desktop width, light and dark, and say that the
automatic checks were not run.

- **Open the pictures** from `look.py` beside [references/pictures/](references/pictures/) and go through the list it prints. The two sets should look like the same website.
- Finish the build and `npm test` first: they rewrite files, so the local site reloads in the middle of a check. After that, look, use, desk, phone and scroll can run at the same time, two or three at once.
- The scripts use port 8787 unless you give another address as the first argument. If a check fails, find the cause. "An answer the site shows is not accepted" is about that question: its blank or number is written in a way nobody can type. Never reorder, shorten or reword the content only to make it pass. If you are sure that the content is right and the check is wrong, leave the content as it is and tell the user which check it was.
- A fault in one topic (a table that is too wide, a label cut off): fix the content. A fault on every page: the engine was changed, so run `site.mjs update <folder>`.
- **Use it like a student** for five minutes: one topic, one question of each type answered wrong on purpose, one drill, one flashcard, the cram sheet with "Equations only" its list questions and its comparisons, dark mode.
- The checks use a stand-in for the AI, so they need no key and cost nothing. The real AI you can only test with `shared`, and only if the user put a key in `.env`: ask it one question. Otherwise say that it was not tried with a real key.
- With `--host file`, `npm run dev` shows the finished file. Also test the file itself, the way students open it: `python <skill>/scripts/check_use.py dist/<course>.html`.
- **Most students use an iPhone.** Its floating pill and keyboard can't be seen on a computer, so ask the user to try the list at the end of phones.md on theirs.

**Done when** all commands pass and the pictures match. Nothing less counts as finished.

## 7. Hand over

`DEPLOY.md` in the site folder has the steps for each host: follow only the part for theirs. Deploy only if the user asks. After every deploy, run this in the site folder: a page can work on your computer and be broken online.

```
python <skill>/scripts/check_live.py https://the-address/
```

With `shared`, the key comes last. If your tool has a **private field for secrets** (not the chat), you may open it and pass what it gives straight to the host's secret store (piped into `npx wrangler@4 secret put AI_API_KEY`), without printing it. Otherwise the user types it in.
Then ask the real AI one question on the site, and let it mark one written answer.

Tell the user, briefly: how to put it online or where the file is, what the papers showed (what repeats),
which equations you left out, every place where you corrected something, and what you left out because it could not be proven, so they can ask the instructor.

## Changing a site later

- **A new past paper or slides:** add to `knowledge/`, `course.papers`, `questions.js`, `exams.js` and, for the real pages, `originals.js`, then do steps 5 and 6 again and deploy. Never change `course.id` or
  existing ids: saved progress depends on them.
- **A newer engine:** step 0 updates this skill, not the sites made with it. For a site: `node <skill>/scripts/site.mjs update <folder>`, then `node build.mjs --strict`, test, run the checks in step 6 and deploy.
- **A new control, page or question type:** read [design.md](references/design.md) first and build it from the parts listed there. Change `template/`, not the site, then run
  `site.mjs seal` and `site.mjs update <folder>`. Every question type needs a way to see its answer ("Fill in the answers", "Show the steps", "Show model answer"). It must move like the rest and work with an iPhone's keyboard and pill from the start: [motion.md](references/motion.md), [phones.md](references/phones.md).
- **Another host, another AI, or AI on, off or with other keys:** change `settings.json` (DEPLOY.md explains it), run `node build.mjs`, test and put it online again. A new provider needs a new key. Default models are in
  `worker/ai.js`; check the provider's current model list if one is refused.
- **From before `settings.json` existed:** `site.mjs update` makes it from `wrangler.jsonc`. Then delete `"vars"` there.

**The look** is paper grey, indigo ink, and a yellow highlighter that only ever means "asked before". All of it, with every size, colour and movement, is in [design.md](references/design.md).

To update this skill itself: step 0. If that fails, follow https://crambook.com/install.txt again. Problems and ideas: https://github.com/iammarxg/crambook/issues
