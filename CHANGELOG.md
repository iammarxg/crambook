# What is new in Crambook

The build reads this file. A new version starts with `## <number> (<date>)` and has one short line for each thing a user would notice. When the skill is used, the agent tells
the user about these lines, so write them in plain words.

Since version 10 the lines stand under these headings, always in this order: **Added**, **Changed**, **Deprecated**, **Removed**, **Fixed**, **Security**. Leave out a heading that has no lines. Whoever made it is named with a link, and so is the pull request or issue: `By [@name](https://github.com/name) in [#12](https://github.com/iammarxg/crambook/pull/12).`
A line that everybody must know before they update, such as a new licence, begins with `**Important:**`.

## 11 (2027-01-01)

### Added

- The real slides beside each topic, if you allow it: on a computer the slide stays in sight while you read, on a phone it lies in the text, and a press makes it as large as the screen. They come from a PDF or PowerPoint file, the search finds their words, and they are there without internet. Everybody with the link can see them, so the agent asks you first. By [@iammarxg](https://github.com/iammarxg) in [#19](https://github.com/iammarxg/crambook/pull/19).
- All your notes as one PDF, typed and drawn, to print or to keep. The printer button is at the top of the notes. By [@iammarxg](https://github.com/iammarxg) in [#20](https://github.com/iammarxg/crambook/pull/20).
- Your progress on another device, in one file and without an account: save it at the end of the home page, and open it there. Both devices are put together, and nothing is overwritten. By [@iammarxg](https://github.com/iammarxg) in [#21](https://github.com/iammarxg/crambook/pull/21).
- Helping is easier: the bot shows pictures of what a pull request changes, there are short forms for pull requests and issues, and each release has the skill in it. By [@iammarxg](https://github.com/iammarxg) in [#3](https://github.com/iammarxg/crambook/pull/3), [#4](https://github.com/iammarxg/crambook/pull/4), [#5](https://github.com/iammarxg/crambook/pull/5), [#6](https://github.com/iammarxg/crambook/pull/6), [#7](https://github.com/iammarxg/crambook/pull/7), [#8](https://github.com/iammarxg/crambook/pull/8), [#13](https://github.com/iammarxg/crambook/pull/13), [#15](https://github.com/iammarxg/crambook/pull/15), [#16](https://github.com/iammarxg/crambook/pull/16), [#17](https://github.com/iammarxg/crambook/pull/17).

### Fixed

- With a full storage, your last changes are kept, and a topic that you took back stays taken back, also with two tabs open. By [@iammarxg](https://github.com/iammarxg) in [#9](https://github.com/iammarxg/crambook/pull/9).
- Zooming with two fingers on a real paper rubs nothing out while the eraser is chosen. By [@iammarxg](https://github.com/iammarxg) in [#10](https://github.com/iammarxg/crambook/pull/10).
- A hand that trembles can hold the pen still at the end of a line, and the line becomes straight. By [@iammarxg](https://github.com/iammarxg) in [#11](https://github.com/iammarxg/crambook/pull/11).
- In a dropdown or the search, the marked row follows the mouse in every browser. By [@iammarxg](https://github.com/iammarxg) in [#12](https://github.com/iammarxg/crambook/pull/12).

## 10 (2027-01-01)

### Added

- Notes: every topic has a sheet beside it to type and draw on, with a pen, a finger or the mouse. It opens with a tab at the edge, on phones and computers, and what you write stays in your browser. By [@farefive](https://github.com/farefive) in [#1](https://github.com/iammarxg/crambook/pull/1).
- The site works without internet. After the first visit every page, the practice and the real papers open without a connection, and the site can be put on the home screen like an app. Only Ask AI needs internet.
- Better questions before it starts, in two short pop-ups: what kinds of questions the exam has, how long it is, what it covers and what the instructor stressed, how close old papers are, and what is allowed.
- 13 more AI services, 21 in all: also Kimi, Z.ai, Qwen, MiniMax, Cohere, Hugging Face, Together, Fireworks, DeepInfra, Cerebras, Vercel and OpenCode. You always choose the model yourself, from today's list with prices, and a site can offer several. All an AI service ever needs is its API key.
- Show only what the instructor named: when they told the students what the exam covers, a dropdown beside the search, such as “Professor’s notes”, shows only that, on the whole site.
- Give something back: when you or your agent made something better, it asks once if other students may have it too. It is off until you say yes, and you see everything before it is sent. No account is needed.
- Words that a photo cut off can be put back on a real paper in blue, but only when they are certain. Answers in green ink can be taken off as well as blue and red.
- Everybody can help: pull requests are checked by themselves on computers and phones, and a bot says what is still to fix. How it works is in CONTRIBUTING.md.

### Changed

- **Important:** Crambook has a new licence, PolyForm Noncommercial: free to use, share and change, not to sell. Versions 1 to 9 stay under the MIT licence.
- Making a site is much faster: the agent asks everything at once, and reads, writes and checks side by side. Nothing is left out to be faster. In a trial, a course with 343 slides and six old exams took 16 minutes.
- Crambook never guesses about the exam. Marks, times and years need a printed source or the instructor's words, and the build stops at claims that nobody can prove. Only complete papers count in the progress bar.
- Answers are marked more fairly: units with and without a space, also in Arabic, percent, mixed fractions and sums are read the way people write them. An address or a number of bytes must be exact.
- A question that came on two papers is on both, so each paper keeps its printed marks. Topics and practice show it once.
- Slides are read more completely: speaker notes, tables, equations from Word and PowerPoint, and Arabic words in the right direction.
- The label "Likely" is now "Good to know", because nobody knows what will be asked, and "How would the exam ask this?" is "Show an example question".

### Removed

- Made-up values: a paper without a known time no longer gets 120 minutes, and your own practice questions no longer show marks.

### Fixed

- On a phone, Next and Previous always begin at the top of the topic, also in Safari and while the keyboard is open.
- Nothing you began is lost: progress, notes and even a paper with a running clock are still there when a phone closed the browser to save memory, in a second tab, and after a failed question to the AI.
- Tables stay readable on a phone, on a zoomed page and with large letters.
- Back on Android closes what is open instead of leaving the page.
- In a dropdown or the search, the keys stay on their row while the mouse rests on the list.

## 9 (2026-12-25)

- The cram sheet has a third tab, "Comparisons": every "compare X and Y" question as a small table, one difference in each row. Cover the answers to test yourself. On a phone, two things stay side by side.
- Sites made before get the tab when their comparisons are written.

## 8 (2026-12-25)

- The cram sheet has a new tab, "List questions": every "list the types of…" and "list the steps of…" question with its answer, by chapter. Cover the answers to test yourself. Sites made before get the tab when their lists are written.
- Model answers are easier to read: when a question asks for several things, each has its own line, and the AI writes its answers like that too.
- Crambook now keeps model answers short, and stops when several answers are packed into one paragraph.
- Memory tricks work for students in every country: letters and everyday things, no post offices or door mats.

## 7 (2026-12-25)

- A paper that was handed in is still there after a reload, with all answers and marks. Photos of answers survive a reload too.
- Writing on a real paper is saved at once, also when the tab is closed the next moment. Two tabs with the same paper no longer undo each other's work.
- Full marks on every question now give exactly the marks of the paper, never more.
- Fairer marking: a wrong IP address, a wrong unit or "Router E" instead of "Router D" no longer counts as right. "0.008 s" is right where 8 ms is asked, and sums such as "(3 + 4) / 2" are worked out.
- On a phone you always see what you type on a paper, also when it lies on its side. A tap with two fingers takes back, also when one finger lifts a little earlier.
- On iPads, the pen tools are as large as they should be.
- Ask AI: a question that failed goes back into the box, a double click no longer stops the answer, and a chat shared with friends can be found again after a reload.
- In Safari, a paper no longer comes back empty after you left it while typing. Typed words are in the right place in a PDF saved there, the eraser takes them with one quick move, and long answers are printed completely.
- Crambook has its own address now: crambook.com, with the example site on demo.crambook.com. The old addresses lead there.
- With only a keyboard, nothing behind the AI panel can be reached any more.

## 6 (2026-12-24)

- The check of a site that is online also works with real papers when each student uses their own AI key.

## 5 (2026-12-24)

- Students can write on the real past papers: with an Apple Pencil, S Pen or any other pen, a finger, the mouse, a touchpad or the keyboard. The papers have a tab of their own under Past papers.
- Pen, highlighter, eraser and typing, with undo. Two fingers zoom, a hand on the glass does nothing, and what is written stays in the browser, also after a reload.
- The answers to the questions on a page open beside it, and the paper with the writing on it can be saved as a PDF.
- A script makes the pages from a PDF, scans or phone photos: it straightens them, takes the shadows out, and removes typed answers and handwriting.
- Crambook knows what to do when the instructor said that something will not be asked in depth.
- The light that glides after your pointer is now also in the topic list, in the search results and on the home page.
- While you type in the search, its window changes height smoothly.

## 4 (2026-12-24)

- In every dropdown and menu, one light glides after your pointer, instead of each row lighting up by itself.
- The last small jumps are gone: when the AI panel opens, when you tick a topic on the home page, on "Mark as learned" and "What do I calculate first?", and in the topic list.
- On a phone, the number of your mistakes sits in the corner of its tab, so the tabs stay on one line.

## 3 (2026-12-24)

- Windows and menus now close as smoothly in Safari and Firefox as in Chrome.
- In Safari, a dropdown that was opened with the mouse also listens to the arrow keys and Escape.
- Nothing is pushed aside any more when "Write new ones with AI" is switched on, or when the number on the Mistakes tab appears.

## 2 (2026-12-24)

- Crambook looks for a newer version each time you use it, tells you what is new, and updates itself if you say yes.

## 1 (2026-12-23)

- The first public version.
