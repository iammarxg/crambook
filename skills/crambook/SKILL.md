---
name: crambook
description: Build a study-guide website for a university course exam from its slides, handouts and past papers, with an optional AI helper that knows the material. It can go on Cloudflare, any website host or server, or be one HTML file. Use when the user wants a study site, revision site or exam prep site for any course, gives a folder of course material to study from, says "Crambook", or wants to change, update or redeploy a site made this way.
license: PolyForm-Noncommercial-1.0.0. Free to use, share and change, not to sell.
compatibility: Any coding agent that can run commands. Needs Node.js 20.12 or newer. Python 3 reads PDF, Word and PowerPoint files. Old .ppt files need PowerPoint on Windows, or LibreOffice. Made for coding agents such as Claude Code, Codex and Antigravity, not for web chats that cannot run commands.
---

# Crambook

Turns a folder of course material into a website that gets students ready for one exam in one to three days. It works side by side where it can, and **leaves nothing out to be faster**.

**You need to be able to read files and run commands**, as in Claude Code, Codex, Antigravity, Copilot or OpenCode. In a normal web chat you can't: say so, and tell the user to
open the folder in one of those instead of trying to write the site by hand.

**The engine is finished**: every page, colour, font, animation, dropdown, phone rule and the AI helper. **Your work is the content**: reading
everything, deciding what matters, explaining it simply, and getting every answer right. A site turns out as good as the first one if you
follow the steps in order and don't go on until "Done when" is true.

## Rules that are never broken

1. **Don't touch the look.** Never edit `public/app/`, `public/index.html`, `worker/`, `*.mjs` or `engine.json` in a site. You write only
   `public/course/`, `knowledge/`, `settings.json` and `wrangler.jsonc`. The build stops if an engine file was changed. To undo such a change: `node <skill>/scripts/site.mjs update <folder>`.
2. **No styles, colours or classes of your own** in the content. Use the helpers in content-format.md and the diagrams in writing.md. SVG of your own only when no diagram fits, with the rules in content-format.md.
3. **Never guess.** Facts come from the course material, not from memory. Unsure or in conflict: say so on the page with `note()` and tell the user. That also goes for the exam: no marks, totals, times or years that are not printed or
   told by the instructor, no "often asked" or "usually half the marks", and a word that a photo cut off is only completed when you are more than 90% sure of it (“Cut-off photos” in step 5). A number may only be worked out from printed ones. What can't be proven stays out, also when a note would say that it is a guess.
4. **Every answer is worked out by you**, even when there is an answer key.
5. **Protect the API key.** Never ask for one in chat, use one you find, or write one into a file. A shared key only ever lives on a server (step 1).
6. **The user's choices are asked, not made**: where the site lives, AI or not, whose key, which AI, which model, which language.
7. **Don't hand over the site, put it online or say it's finished** until step 6 passes. If something could not be checked, say which thing and why.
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
[ ] 1 Asked both pop-ups (and which AI and model), wrote the answers about the exam into <scratch>/exam-format.md
[ ] 2 Read every file, and every past-paper page as a picture
[ ] 3 Made plan.md: past-paper questions, topics, equations
[ ] 4 Created the site. Wrote knowledge/, course.js, then chapter by chapter: topics + questions + drills, then lists.js and comparisons.js
[ ] 5 Wrote exams.js, build.mjs --strict passes, and solved every paper again. If the user wants it: the real papers to write on (originals.js), the real slides beside the topics (slides.js)
[ ] 6 check_site.py passes; looked at the pictures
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

First list the course folder, and open the first page of the newest past paper to read its printed time and marks, so the questions can name what is really there. Then ask with your question tool if you have one (AskUserQuestion in
Claude Code: two pop-ups with four questions each), otherwise as two short numbered lists with the options below, and wait for the answers. Skip what the user already answered, and what the folder proves.

**These are their choices. Never fill one in yourself**, and don't push one option. If they say "you choose", choose, and tell them what you chose and that it can be changed.
**One question asks for several things that belong together.** The options are the quick part. End each question with the words in *italics*, so that the user types the rest into the free text field. "I don't know" is a good answer to every part:
what nobody knows stays off the site, instead of a guess. A question that got no answer is asked once more.

**First pop-up: the exam.** These answers decide what is on the site and how right it is.

| | Ask | Options | What it is for |
|---|---|---|---|
| 1 | **What kinds of questions does this semester's exam have?** (several can be chosen) *If you know: how many of each, and for how many marks?* | Multiple choice, true or false · Short written answers: list, explain, compare · Calculations · Code, diagrams or case studies | The types of your own questions, `knowledge/exam-format.md`. It beats the format of every old paper |
| 2 | **How long is the exam, how many marks is it, and when is it?** *Type what you know, such as "90 minutes, 30 marks, on Sunday".* | "The same as on the last paper: 120 minutes, 40 marks", with the numbers that you read there (none printed, or you can't open the paper yet: leave this option out, and never offer these example numbers) · I know a part of it · Not announced yet | `minutes` of a paper that prints none, `exam-format.md`. With a day or two left, write all `must` topics first, then all the others |
| 3 | **What does it cover, and what did the instructor say about it?** (several) *Which chapters are out? Paste the message or the list, letter for letter.* | Everything in the folder · Some parts are out · The instructor sent a list or a message · Some topics were stressed in class, or are "not in depth" | Which topics exist and their level, `named` in `course.js` |
| 4 | **How close are past papers to the real exam in this course?** (always ask, even if none were found) *Do you have others, or a quiz or midterm by this instructor from this semester?* | Almost the same questions come back · Same style and topics, new questions · Not useful, or there are none · I don't know | `similarity`: `'high'`, `'some'`, `'none'`. "I don't know" is `'some'`: say so. No past paper at hand is always `'none'` |

**Second pop-up: the rules, and the website.**

| | Ask | Options | What it is for |
|---|---|---|---|
| 5 | **What may you use in the exam?** (several) *Is anything given on the paper, such as formulas or tables?* | A calculator · A formula sheet, given or your own · Books or notes · Nothing | Formulas that are given are practised, not memorised: say it in the topic's `hook` and `keys`. No calculator: drills with numbers that work out by hand |
| 6 | **Where should the site live?** *Do you want a certain address?* | Cloudflare: free for this size, gives a link, needs an account · Another host for files: GitHub Pages, Netlify, Vercel, a university web space · A server of your own, or Render, Railway, Fly · One HTML file to send to friends, no account | `--host cloudflare`, `static`, `server` or `file`. No wish for the address: `<course>-final` |
| 7 | **Do you want an AI helper on it, who uses the site, and whose key pays?** Say that the provider charges for use, and that everything else works without AI. | No AI · My key, and only I use the site · My key, and my classmates use it too · Each student brings their own key | `--ai off`, `shared`, `shared` or `own`. With `own`, anyone who opens the site can read the texts in `knowledge/` |
| 8 | **Which extras?** (several) *Which chapters are hardest for you? None of these: type “none”.* | The real slides beside each topic (anyone with the link then sees those slides, so only when they may be shared) · Write on the real pages of the past papers with a pen or a finger (only when they came as PDF, scans or photos; anyone with the link then sees the pages) · The AI also explains in <the language you think they speak> · A second AI checks the facts (only when you can start one, see step 5) | “The real slides” and “The real papers” in step 5, `explainIn` in `course.js`, two more questions and a drill for the hardest chapters |

**Not every pair works.** One shared key needs `cloudflare` or `server`: on a file host or in a single file every visitor could read the key. If they picked
that pair, explain it in one sentence and ask which of the two they want to change. Don't decide it for them, and don't look for a way around it.

**Then, only with AI: which one, and which model?** Always ask, also when they named the service but no model, and never write a model's name from memory: names and prices change every month. Run

```
node <skill>/scripts/models.mjs                      # every service, and whether it works with the kind of key they chose
node <skill>/scripts/models.mjs <service> [words]    # its models today, with prices and what 100 questions cost
```

and ask **one** question with real choices: "Which AI should answer? *Any other service or model is fine too.*" Offer three or four, each with its price for 100 questions, and say in a word what it is good for: a cheap one, a stronger one, one that reads photos of handwritten answers.

- **No service named:** one model each of three or four services.
- **They named a service or have a key there:** only models of that service. Also with OpenRouter, OpenCode and others that have hundreds: look through the list yourself, with a word such as `flash`, `claude` or `gemini` behind the command, and show the three or four that fit best, all new ones. No extra question about what matters.
- **They named a model:** look it up with the script and use it. Not in the list: say so and show the closest names.
- **With `own`** there can be several services and several models, and each student picks one.
- **"You choose":** the usual model, `--model default`. A service without one (the script says so): the newest cheap model that reads photos. Tell them its name and price, and that it can be changed.
- The script prints a line for the user, such as OpenCode's terms: tell them before they decide.

**The only thing an AI service ever needs from a person is its API key.** Never ask for anything else, such as a session, a header or an address of the API: Crambook fills that in. (Only `custom`, a service that is not in the list, needs its address in `settings.json`: look it up in the service's documentation.) And never ask for the key in chat, never use one you find in their files, and never write one into a file yourself. If they paste one in the chat, don't use it and
don't write it again, not even a part of it. Say only: "Please delete the key you pasted at the provider and make a new one, because a key in a chat is no longer secret." With `shared` the user types the key in, not you, where DEPLOY.md
says: into the host's secret store, or into `.env` for a server of their own. With `own` there is nothing to set up: each student types theirs into the site.

**What to do with the answers about the exam:**

- Write them into `<scratch>/exam-format.md` right away, and copy it into the site's `knowledge/` as soon as the site exists (step 4 creates it, in an empty folder), in the user's words: kinds and number of questions, marks, time, date, what is allowed, what was stressed, and what is not known. The AI on the site reads it.
- A midterm or quiz by the same instructor **from this semester** shows the format best. Hints from the instructor beat your own judgement, and this semester's format beats every old paper.
- **"Not in depth" is not the same as "out".** When the instructor said that something will not be asked deeply, or the user is not sure: keep what one easy question could ask (what it is, what is different, one short command), in one small topic with
  easy questions, and make the rest `extra`.
- A list of what the exam covers, or words the instructor put in bold, also go into `named` in `course.js` (content-format.md): students can then show only that on the whole site.
- The site's content is written in the language of the exam, also in Arabic or Hebrew; its menus and buttons stay in English. The files are in two languages, or there is no past paper: add "and in which language?" to question 1.
- **An answer that would change the site is missing or contradicts the files** (the user says 30 marks, the paper says 40; a chapter in the instructor's list has no slides): ask that one thing now, not at the end.

**Done when** you know, or know that nobody knows: the kinds of questions, time, marks and date, what is covered and stressed, what is allowed, `similarity`, the host, off, shared or own, and, if there is AI, the service, the model and the languages. All of it from the user or a file, not from you.

## Fast, and complete

The exam is close, so the user waits for the site. They also study from it. So **time is saved only by working side by side. Nothing is ever left out to be faster: no topic, no question, no check, and nothing is guessed.** There is no time limit.

- **Everything that doesn't wait for something else runs at the same time**: read many files in one go, write whole files instead of one topic at a time, start the next step while a command is running.
- **Helper agents**, if your tool can start them (Claude Code, Codex and Antigravity can): one for each part of the course in step 4, at most four at once, and one that solves the papers again in step 5. Use them with more than 25 topics.
- First every `must` topic, then all the others. Finish every row of the plan before you go on to the papers.

## 2. Read everything

Run both at once, and create the site while they work (the command is at the start of step 4):

```
python <skill>/scripts/material.py "<course folder>" <scratch>/material
powershell -ExecutionPolicy Bypass -File <skill>/scripts/slides.ps1 "<course folder>" <scratch>/slides        # only when there are PowerPoint files
```

`material.py` needs `pip install pymupdf` for PDFs, and `papers.py` (step 5) `pip install pymupdf pillow numpy`. `slides.ps1` is for Windows with PowerPoint: it reads old `.ppt` files and makes a picture of every slide. It has a folder of its own, because both write a text for the same file: read the one of `material.py`, which also has the formulas, and the other one for `.ppt`. Elsewhere, ask the user to export those slides to PDF.

`material.py` also writes, when it finds something:

- `highlights/`: the words an instructor put **in another colour** on the slides. Nobody does that for nothing: read them before you decide what is `must`. Only when most slides are full of it, it says nothing: then go by the papers.
- `knowledge/`: a first draft of each source file for the AI, with footers and page numbers taken out and the slide numbers kept. Read it, add in words what the pictures show, and correct slips
  of the slides in a line that starts with "Remark:". Then it can go into the site's `knowledge/`. With hidden slides, page 26 of the file can be slide 27: on the site always write the number that is printed on the slide, as in `knowledge/`.

It also prints which pages have pictures worth opening. Speaker notes stand under their slide as `[notes]`: what the instructor says out loud, often clearer than the slide. A formula from Word or PowerPoint is written in one line, `(a+b)/2`: compare it with the file once. Then:

- Read every text file in full, several in one go. Do not sample. Long file: read it in parts until the end, and write down each part before going on.
- Open the page pictures (`material.py` made them: `<scratch>/material/pages/<file>/01.png`, so you never have to open the PDF itself) for slides whose meaning is in a diagram, for scanned pages, and for **every past-paper page**, because tables and
  marks are often lost in the text (a paper that only exists as plain text has no picture: use the text). If you can't open pictures, tell the user which pages you could not see and ask what is on them.
- Unpack archives (`.zip`, `.rar`) into the scratch folder and compare: they often hold the same files plus one or two extra.
- Student notes and photos of papers are worth reading, but they are not papers: words are missing, and there are seldom marks. Look at each photo, also when a typed copy exists.
- Check answer keys. They are often written by students. Two keys for the same paper often disagree: the slides decide. Recalculate every number and compare each claim with the slides. Leave its wrong
  answers out of the site and out of `knowledge/` (the AI would believe them), and say in the paper's `note` which ones you corrected.

**Done when** every file in the folder is either read or on a list of files you could not read, which the user gets.

## 3. Plan before writing

Write `<scratch>/plan.md` with three tables. Writing topics without it leads to missing questions and lopsided chapters.

1. **Past-paper questions:** paper, number, marks, type, short text, your own answer, the slide that answers it, topic id. Every question is in it. Printed marks add up to the paper's total. Where none are printed, or pages are missing, the column stays empty there: content-format.md says how such a paper is written.
2. **Topics:** id, chapter, title, level, past-paper marks, which slides, the shape (table, steps, list, diagram, code), drill or not. 25 to 45 rows for a normal course, 3 to 8 chapters. **Count the rows before you write:** more than 50, or more than 8 for each chapter in a large course, is too many, and the build says so only at the end.
   A short course has fewer: never add a topic to reach a number.
   For a final over six or more big chapters it may be up to 8 small topics for each chapter: two short pages are learned faster than one long one.
   `must` = asked on a paper or singled out by the instructor (also in colour on the slides). `likely` (students see “Good to know”) = the same shape as something asked, or a definition or list of the slides that belongs to the subject. `extra` = read once. No topic for history, motivation or an introduction.
3. **Equations:** each equation, which paper question or drill needs it, keep or leave out. And for each calculation: does the question give every number in the formula? If not, what is worked out first?

**Done when** each past-paper question has a topic, each `must` topic has a reason, and no topic is there only because a slide exists.

## 4. Create the site and write

```
node <skill>/scripts/site.mjs new <folder> --name <course>-final --host <their answer> --ai <their answer> --providers <their answer> --model <their answer>
```

`<folder>` is a new, empty folder beside the course folder, not inside it. Leave out `--providers` and `--model` with `--ai off`. With one service: `--providers mistral --model <name>`. With `own` there can be more: `--providers gemini,openrouter --model "gemini=<name>,openrouter=<name>|<name>"`, and students choose. Tell the user what it prints for them. `--name` is always needed,
also for one HTML file. The language for "Explain it in …" goes in `course.js` later.

It writes the answers to `settings.json`; every setting is explained in `DEPLOY.md` in the site folder. There is nothing to install.

Read content-format.md and writing.md now. Replace **all** the sample files in `public/course/` and `knowledge/`.

**Order:** `knowledge/` → `course.js` → then one chapter at a time: its topics, its past-paper questions, its extra questions, its drills, each chapter in one go → `lists.js` and `comparisons.js`. Run
`node build.mjs --check` after each chapter and fix every `FIX` and `ERROR` line of that chapter while the slides are still open. Don't write all the topics first and check at the end.
Until step 5 it also names papers and questions that are not in `exams.js` yet: only those lines can wait, because that file comes last. Never take `paper`, `n` or `marks` away from a question to make them go.
With more than about 25 topics, use one file for each part of the course: `topics-security.js`, `questions-security.js` and so on, and let `topics.js` and `questions.js` only join them (“Large courses” in content-format.md).
Keep the last chapter as careful as the first: if you notice shorter bodies or lazier hooks, stop and compare with references/example/.

**With helper agents** you write `knowledge/`, `course.js`, the files that join, and at the end `lists.js` and `comparisons.js`. Before they start, put an empty file for each part there (`export default [];`), or the build stops at the ones that are still missing. Each helper gets one part of the course, two to four chapters, and this task, with the brackets filled in:

> Write a part of a study site. Read in full: [skill]/references/content-format.md, [skill]/references/writing.md, [scratch]/plan.md, [site]/knowledge/exam-format.md, and as an example [skill]/references/example/course/topics.js and questions.js. Your topics are these rows of the plan: [ids]. Their slides are in [text files of these chapters], the page pictures in [folders].
> Write only these files: [site]/public/course/topics-[part].js, questions-[part].js and drills-[part].js. Every fact comes from those slides, never from memory. Work out every answer yourself, and write the slide numbers into `src`. No names of people. Change no other file.
> Check your part with `node build.mjs --check` in [site] (always with --check: without it several of you write the same files). Repair every FIX and ERROR line of your files. Leave lines about papers, `exams.js` and the files of others. Write every topic of your rows: nothing is left out.
> Answer with: the ids you wrote, the ids that are still open, everything in the slides that contradicts itself or that you could not prove.

Read what they wrote before you use it: compare three topics of each helper, sentence by sentence, with the slides, and always the calculations. A mistake in one of them means that you compare that helper's whole part.

What makes it good:

- **Only what the exam can ask.** Aim for 25 to 45 topics. If a student would not lose marks without it, leave it
  out or make it `extra`. No introductions, history or motivation.
- **Every past-paper question that the material covers is on the site**, in its original wording, letter for letter, with its own options, tagged with `paper`, `n` and `marks`. The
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
- **Practice in the format of the coming exam:** at least two questions for every `must` and `likely` topic, in the paper's own style, with wrong options that are real confusions. When the user told you what
  this semester's exam looks like (question 1), use that format instead: for "list the steps, compare X and Y, 1 mark each", every topic gets a `short` question like that with `marks: 1`. With `'high'`, write near-copies of past questions with changed
  numbers. With `'some'` or `'none'`, cover the slides evenly.
- **Question banks and other websites** only when the user allows it: for ideas about what is asked, never as a source of facts. Check every answer against the slides, and say it on the page when something is not in them.
- **No names.** The site is public: not the instructor's name, not the student's, no student number. "Written from the OS-101 slides" is enough.
- **Be honest.** When an answer is yours because there was no key, when wording was rebuilt, when sources disagree or
  when something is not in the slides, say so on the page with `note()` or the paper's `note`.

**Done when** every row of the plan is on the site and `node build.mjs --check` prints no `FIX` line, and no `ERROR` except those about papers and `exams.js`. Read its `note` lines too, and act on
those that are right.

## 5. Papers

Write `exams.js`. Now `node build.mjs --strict` has to print "The writing passes every quality check." Then **solve every past paper a second time**, or let a helper agent do it while you write (it gets only the questions and the slides, never your answers): copy only the questions into `<scratch>/again.md`, write out the full solution of each one from its
text and the slides, and only then open `questions.js` and compare. For a different result, go back to the slide. Do the same for five drills: work one out by hand with the numbers the page shows.

- **The same question on two papers** is on both, so that the printed marks of each paper stay true: a second entry with its own `id`, `paper`, `n` and `marks`, and the same words and answer. Topics and practice show it once. Say in the newer paper's `note` which ones came back: that is what students want to know.
- **Only some pages of a paper**: `part: true`. Its marks are shown, but the marks tracker on the home page only counts complete papers.
- **A past question that nothing in the folder answers.** Is a chapter missing from the folder? Ask the user for it. If they don't have it, or the exam doesn't cover it (question 3), leave the question out, and never answer it from memory. The paper is then `part: true`, its `note` says which questions are
  missing and why, and you tell the user.
- **The name of a paper** is what it prints. Nothing printed: the name of its file, such as "Final 2023".
- **Notes and copies without marks** can be a paper of their own, such as "Older finals (typed by students)", with `unmarked: true`. Then the site shows that something was asked, and no marks. Never make marks up.
- **Never add a practice exam you invented** to `exams.js`. The site counts everything there as "asked before": the yellow marks, the progress bar and the table under Past papers would no longer be true.

**The real papers**, when the user wants them (question 8). Photos take longer than clean PDFs. Add and check every page in this step, including those from photos. They get a tab of their own under Past papers, where students write on the pages and open the answers beside them. Two commands make the pages; the format is in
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

**The real slides**, when the user wants them (question 8). Each topic then shows the slides that its `src` names, and no other slide gets on the site. Run it when all topics are written:

```
python <skill>/scripts/slides.py "<course folder, or the folder with the slides>" <site folder> <scratch>/slides-look
```

- It reads PDF on every computer. PowerPoint files it draws with PowerPoint on Windows, or with LibreOffice (free) on Windows, a Mac or Linux. **With neither it stops and says so.** Then ask the user for a PDF of those slides: in PowerPoint and Keynote “Export” or “Save as”, PDF; in Google Slides, which needs no program, “File, Download, PDF”. Put it beside the
  PowerPoint file, with the same name, and run the script again. A slide that can't be made into a picture stays out: then its topic shows the others, or none. Never draw one yourself.
- It can't tell which file a name in `src` means: it prints the `--deck` to add, such as `--deck "Lecture 2=02 Scheduling.pdf"`, or `--deck "Lecture 3=-"` when there is no file for it. Those topics then show no slides. It can't find a number: the `src` is wrong, so look at the slide and correct it. Nothing is changed until everything fits.
- **Open every picture in `slides-look`.** Is each slide about the topic it stands under? Are the letters and signs right? (LibreOffice sometimes puts boxes where a font is missing: ask for the PDF.) Is nobody's name, face or address on it? Cover a footer with `--blank`, the whole line and not only the name: `--blank "0,930,1000,1000"` (that also takes its words out). Then look again: a piece of it may still be there, and take a slide with a person on it out of `src`.
- Slides of a publisher (“© Pearson”) or of an instructor who doesn't want them online: say so to the user before anything goes online, and let them decide. Without the slides everything else works as before: make the file `export default [];` and delete `public/course/slides/`.

**A second AI checks the facts. Optional:** most users have one AI, and the site is complete without this. Do it when the user chose it (question 8). It is only offered when you can start an AI of another company from here, or the user said that they have one. It finds mistakes that the one who made
them doesn't see. Give it the slides, `topics*.js`, `questions*.js` and `exams.js`, and this task: "Solve every question yourself first, from the slides, and only then compare. List only what is wrong or not in the slides, each with the slide that proves it. Change nothing." It can be wrong too: look up
every point on its list in the slides before you change anything, and tell the user what it found.

**Done when** `node build.mjs --strict` passes, both rounds agree on every question, and you have opened every page of every real paper, and every picture of the real slides.

## 6. Check

One command builds the site, starts it, and runs every check that depends on the course: the format, the arithmetic in every solution, 200 runs of each drill, the writing, every answer typed back, every topic and table on a phone, text and labels that don't fit.
It takes about a minute. Run it when the writing is finished, not after each chapter:

```
python <skill>/scripts/check_site.py <site folder> <scratch>/look
```

It needs `pip install playwright` and `playwright install chromium` once. If that is impossible, run `node build.mjs --strict`, open the site yourself (`npm run dev`) at phone and desktop width, light and dark, and say that the
automatic checks were not run.

- **Open the pictures** it names beside [references/pictures/](references/pictures/) and go through the list it prints. The two sets should look like the same website.
- If a check fails, find the cause. "An answer the site shows is not accepted" is about that question: its blank or number is written in a way nobody can type. Never reorder, shorten or reword the content only to make it pass. If you are sure that the content is right and the check is wrong, leave the content as it is and tell the user which check it was.
- A fault in one topic (a table that is too wide, a label cut off): fix the content. A fault on every page: the engine was changed, so run `site.mjs update <folder>`.
- The engine itself (movements, keyboards, iPhone and Android, two tabs, writing on a paper) is tested before each release and sealed: the build stops when a file of it was changed. So you don't test it for every course. Only when the user asked you to change the engine, run all its checks (“Changing a site later”).
- The checks use a stand-in for the AI, so they need no key and cost nothing. The real AI you can only test with `shared`, and only if the user put a key in `.env`: ask it one question. Otherwise say that it was not tried with a real key.
- **Most students use an iPhone.** Its floating pill and keyboard can't be seen on a computer, so ask the user to try the list at the end of phones.md on theirs.

**Done when** `check_site.py` says "All checks of the course passed" and the pictures match. Nothing less counts as finished. (Playwright could not be installed: `build.mjs --strict` passes, you looked at every page yourself, and you say so.)

## 7. Hand over

`DEPLOY.md` in the site folder has the steps for each host: follow only the part for theirs. Deploy only if the user asks.

1. **With `shared`, the key.** On Cloudflare right after the first deploy, elsewhere before it, as DEPLOY.md says. If your tool has a **private field for secrets** (not the chat), you may open it and pass what it gives straight to the host's secret store (piped into `npx wrangler@4 secret put AI_API_KEY`), without printing it. Otherwise the user types it in.
2. **After every deploy**, run this in the site folder: a page can work on your computer and be broken online. It sees that the AI is switched on, but it asks it nothing.

   ```
   python <skill>/scripts/check_live.py https://the-address/
   ```
3. **With `shared`**, ask the real AI one question on the site, and let it mark one written answer. Only that shows that the key and the name of the model are right.

Tell the user, briefly: how to put it online or where the file is, that the site also works without internet after the first visit (on an iPhone: put it on the home screen before learning, because the app keeps its progress apart from Safari), that “Use your progress on another device” at the end of the home page takes topics, answers, notes and scores along in a file (but not a timed paper that is still running, and not the answers of one that was handed in), what the papers showed (what repeats),
which equations you left out, every place where you corrected something, and what you left out because it could not be proven, so they can ask the instructor.

Last of all: did you or the user repair or invent something in this session that other courses could use too? Then “Giving something back”, once.

## Changing a site later

- **A new past paper or slides:** add to `knowledge/`, `course.papers`, `questions.js`, `exams.js` and, for the real pages, `originals.js`, then repeat steps 5 to 7. Did a `src` change, or are there new topics, and the site shows the real slides? Run `slides.py` again. Never change `course.id` or
  existing ids: saved progress depends on them.
- **A newer engine:** step 0 updates this skill, not the sites made with it. For a site: `node <skill>/scripts/site.mjs update <folder>`, then steps 6 and 7. What students saved stays. A site from before version 11 can show the real slides now: ask once if they want that, and say that anyone with the link then sees them. A newer build is often stricter about old texts, such as claims about the exam that nobody can prove: repair each `FIX` line in the content.
- **A new control, page or question type:** read [design.md](references/design.md) first and build it from the parts listed there. Change `template/`, not the site, then run
  `site.mjs seal` and `site.mjs update <folder>`, and run every check with the site running (`npm run dev`): `npm test`, then `check_use.py`, `check_desk.py`, `check_phone.py` and `check_scroll.py`, two or three at once, then `check_motion.py` on its own (`playwright install webkit firefox` once). Every question type needs a way to see its answer ("Fill in the answers", "Show the steps", "Show model answer"). It must move like the rest and work with an iPhone's keyboard and pill from the start: [motion.md](references/motion.md), [phones.md](references/phones.md).
- **Another host, another AI, or AI on, off or with other keys:** change `settings.json` (DEPLOY.md explains it), then repeat steps 6 and 7. A new provider needs a new key. If a model is refused,
  look up today's names with `scripts/models.mjs`, and ask the user which one.
- **From before `settings.json` existed:** `site.mjs update` makes it from `wrangler.jsonc`. Then delete `"vars"` there.
- **When it works and is tested**, and other courses could use it too: “Giving something back”, once.

## Giving something back

**Off unless the user says yes.** Crambook is free and gets better when people give back what they improved. Most never think of it, so you do: once, at the very end, after the hand-over (step 7) or after a change that works.

Is there something good? Look at what happened in this session: what the user asked for, suggested or fixed, and what you had to repair in the skill to get on.

| It is worth it | It is not |
|---|---|
| A fault in the skill or the engine, and its fix | Something about this course only: its content, colours or wishes |
| A new feature, page, question type, check or language that other courses would use too | Unfinished, or not tested |
| An idea of the user that is clear enough to build | A matter of taste. Something Crambook has already |

Nothing? Don't mention it. Something? Run `node <skill>/scripts/share.mjs`. It sends nothing. It says if the user was asked before (after a no, never ask again), and which way is open. Then ask, in your own words and in the user's language, with all of this in it:

> What you just made, [one plain sentence], isn't in Crambook yet. Crambook is free, by a student for students, and it only gets better because people like you give something back. With your yes, the next student who has an exam in two days gets it too, at any university. It costs you nothing: I prepare everything, and you see it before it goes out.
> You give it under the MIT licence: it stays yours, and anyone may use and change it for anything, also commercially. Nothing about your course, your files or your keys is sent. [Way: "It goes out as a pull request under your GitHub name, so people can see that it was you." or "It goes out without your name. You need no account."]

Options: **Yes, help other students** · **Show me first what is sent** · **No, thanks**

- **Show me first:** write the tip (a title, what it is good for, how it works, how you tested it), run `share.mjs look <tip.md> <files>`, show the user all of it, and ask again: **Send it** · **No, thanks**. `look` works without a yes and sends nothing.
- **Yes:** `node <skill>/scripts/share.mjs yes`. Write the tip, run `look`, show the user what it prints, **and wait for their yes to exactly that**. Only then `send` it, or open the pull request the script describes. Follow AGENTS.md of the repository there: it says what a change has to look like, and its form has to be filled in.
- **No, or no answer:** `node <skill>/scripts/share.mjs no`, one friendly word, and it is over. Don't ask why, and don't ask again.
- Never while a site is being made, never more than once in a session, and never send anything the user has not seen.

**The look** is paper grey, indigo ink, and a yellow highlighter that only ever means "asked before". All of it, with every size, colour and movement, is in [design.md](references/design.md).

To update this skill itself: step 0. If that fails, follow https://crambook.com/install.txt again. Problems and ideas: https://github.com/iammarxg/crambook/issues
