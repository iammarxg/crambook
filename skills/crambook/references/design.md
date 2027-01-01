# The look

**Making a site for a course needs none of this**: the look is in the engine, and it is finished. Do not change colours, fonts, sizes, spacing or motion
for one course. Read this only when the user asks to change the interface, or when something looks wrong and you need to know what right is.
Pictures of right are in [pictures/](pictures/).

The idea: a clean sheet of paper, indigo ink, and one yellow highlighter. Quiet, so that the content is the loudest thing on the page.
What makes it feel expensive is many small things done the same way everywhere. Keep each of them.

## Colours

All are variables in `public/app/style.css`. Use the variable, never the number. Every new thing must be looked at in light and dark.

| Variable | Light | Dark | Only for |
|---|---|---|---|
| `--bg` | `#f6f7f4` | `#14161c` | the page: paper with a hint of green, not white, not cream |
| `--sheet` | `#ffffff` | `#1c1f27` | what lies on the page: questions, menus, inputs, chapters |
| `--well` | `#edeee9` | `#262a34` | sunk things: segmented control, notes, hover, code words |
| `--ink` / `--muted` | `#1c2130` / `#5b6270` | `#e8eaf0` / `#a3aab8` | text / second text |
| `--line` / `--line-strong` | `#dfe1da` / `#bfc3b9` | `#2d323d` / `#4a5162` | dividing lines / the edge of a control |
| `--pen` / `--pen-hover` | `#4338ca` / `#372eb0` | `#a9abff` / `#bfc1ff` | what can be pressed or is chosen |
| `--pen-ink` / `--pen-soft` | `#ffffff` / `#ecebfb` | `#16172e` / `#282a4b` | text on pen / a chosen or formula background |
| `--marker` | `#ffe066` | `#6e5c12` | **only** "asked on a past paper" |
| `--good` / `--good-soft` | `#0f7450` / `#e3f3ea` | `#6cd6a7` / `#17322a` | right, done, the memory trick |
| `--bad` / `--bad-soft` | `#b0342a` / `#fbe9e6` | `#ff9a8d` / `#3b2121` | wrong, "Easy to lose marks", errors |
| `--warn` / `--warn-soft` | `#8a5300` / `#fdf0d8` | `#f0c069` / `#362b16` | right answer, wrong capitals or spelling |
| `--code` / `--code-ink` | `#1b2030` / `#e6e9f2` | `#0e1015` / `#e6e9f2` | code blocks, dark in both themes |

Shadows only on things that float (menu, dialog, AI button, toolbar for selected text). Cards have a line, no shadow. No gradients.

## Type

Atkinson Hyperlegible Next for everything and Atkinson Hyperlegible Mono for code, both in `public/app/fonts/` (made for easy reading, with clearly different I, l, 1 and 0, O). Not from a CDN.

| Text | Size and weight |
|---|---|
| Body | 1.0625rem (17px), 400, line height 1.6 |
| Page title `h1` | `clamp(1.75rem, 1.35rem + 1.7vw, 2.5rem)`, 700, line height 1.12, spacing −.02em, `text-wrap: balance` |
| Section `h2` / `h3` | 1.375rem / 1.0625rem, 700 |
| The one-sentence idea `.sum` | 1.3125rem, 500 (1.1875rem on phones) |
| Formula | 1.25rem, 600 |
| Question | 1.125rem, 600 |
| Small text | .9375rem, muted. Nothing under .8125rem |

Sentence case everywhere, never all capitals or wide letter spacing. No label above a heading. Numbers that change or stand under each other have `font-variant-numeric: tabular-nums`, so
they don't wobble. Lines of text stay under about 75 characters.

## Sizes

- **Corners grow with the thing:** tick 7px, input 9px, button and dropdown 10px, answer option 11px, menu, formula and segmented control 12px, question 14px, AI button 15px, chapter and dialog 16px, flashcard 18px. Inside a rounded box, the inner corner is smaller (menu 12, its rows 8).
- **Heights:** button 42 (big 48, small 36), dropdown 42, menu row 40, option at least 50, topic row 52, icon button 40. On phones nothing to tap is under 32, and the main controls are 44.
- **Widths:** page 1240, home 968, practice, papers and cram sheet 808, a topic 720 beside a 264 list with 64 between them.
- **Space:** 8–14 between things that belong together, 28 between parts, 52 before a new section. Page padding 24, on phones 16.
- **Steps in width:** 73.75em, or 1180 (below it the AI panel lies over the page), 62.5em, or 1000 (the topic list becomes a dropdown), 47.5em, or 760 (phone: tab bar at the bottom), 23.125em, or 370 (very small). Always in `em`: a student who
  made the text larger then gets the layout for a narrower screen. In code, ask `roomy()`, never `innerWidth`. A table with three or more columns becomes cards when its own space is under 520, unless `table()` marked it as `fit`: short words and numbers.
- **Icons** are drawn lines: 24 box, 1.8 line, round ends, `icon('name', size)`. No emoji, no icon library.
- **The icon of a site** is the short name of the course in white on pen, with a marker behind it. `icon.mjs` draws it for the home screen, with more room around the word for Android, which cuts a circle out of it.

## Motion

Three curves: `--ease: cubic-bezier(.2,.7,.2,1)` for everything that moves, `--follow: cubic-bezier(.22,1,.36,1)` for the light that follows the pointer, and `--turn: cubic-bezier(.3,1.35,.55,1)`, which goes a little too far and comes back, only for arrows and the switch.

| What | Moves |
|---|---|
| Dropdown arrow | turns 180° in .26s, `--turn`, both ways |
| Menu | opens: fades .13s, slides 6px and grows from .985 in .18s, from the side of its button. Same way back |
| Segmented control | the white pill slides and changes size, .26s, also down when large text puts the choices on two lines |
| Line under the menu word | slides and changes width, .28s |
| Tick | the box fills .16s while the check draws itself .24s |
| Switch | thumb slides 16px in .22s, `--turn`; track fades .2s |
| "Show steps", topic list, equations | opens to its height .28s |
| Change of tab or question | new content comes 20–24px from the side it belongs to, .22s; the box changes height .24s |
| Change of page | fades in, .22s |
| Flashcard | turns over in .5s |
| AI panel | slides in from the right .28s, the page makes room |
| Dialog | rises 10px and fades, .2s and .22s. The same way back in every browser |
| Number on a tab | makes its room and fades in, .24s |
| Words of a button | the old one leaves up, the new one comes from below, .2s. The button keeps its width |
| Results in the search | the window goes to its new height, .24s, while the light glides back to the first one |
| Message at the bottom (toast) | rises 14px, .25s |
| Dark mode | the whole page fades at once .24s while the sun turns into the moon .35s |
| Zoom on a real paper | follows the fingers; a button or a double tap takes .26s. The spot under the fingers never moves |
| Answers beside a paper | slide in .28s, and the paper makes room |
| The real slides of a topic | their panel comes in from the right while the text makes room, .28s, like the notes. On a phone it lies over the page. A slide flies to its place when it gets large |
| A slide that gets as large as the screen | grows out of its place, .28s, and goes back into it, .22s |
| Progress on the home page | grows from the left .7s |
| Pointer over the rows of a list (dropdown, menu, topic list, search, home page) | one light for the whole list glides to the row, .24s, and turns back when the pointer does. The words brighten in .2s, `--follow` |
| Hover elsewhere | colours only, .15s. Nothing lifts, grows or glows |
| Press | the button goes down 1px |

How to build them, and what never moves: [motion.md](motion.md).

## Small details that are easy to lose

- Hover styles are inside `@media (hover: hover)`, so nothing stays coloured after a tap on a phone.
- `:focus-visible` has a 2px pen line, 2px away. Everything works with the keyboard: arrows in dropdowns and segmented controls, Escape closes, letters jump to an option, Ctrl K searches.
- A mouse that moves onto a row in a dropdown or the search takes the mark with it. Scrolling the list with a finger or under a resting mouse leaves the keys in charge.
- Fields glow softly (3px, 22% pen) when active. On phones their text is `max(16px, 1rem)`, or Safari zooms in.
- Dropdowns are our own (`select()`), never the browser's. They open up when there is no room below, are as wide as they need, and have a check beside the chosen row. Never a `<select>`, checkbox or radio in the browser's own style.
- **Where more than one makes sense, more than one can be chosen**: topics, types, papers, calculations, flashcards, the cram sheet. `multi()` has a tick box before each row and stays open while the student ticks. No tick means no filter, and
  then "All topics" has the tick; ticking everything is the same. A whole chapter is one row, with a dash in its box when only some of its topics are ticked. The button says it in short: the name for one, "2 chapters", "5 topics", with all names as a tooltip.
  Only the colour of a ticked row changes, because a bolder one would make the open menu wider. Ticks of one kind add up (2023 or 2024), and kinds narrow each other (and not answered yet). Pressing beside the menu only closes it: that press must never answer
  the question behind it. `select()` stays for things where only one makes sense, such as how many questions, or an answer.
- When a choice changes and what is on screen still fits it, it stays: a flashcard on the table, a calculation in progress.
- Scroll bars are thin and rounded without arrows, and the topic list fades at its edge instead of having one. Phones keep their own, also those with a pen.
- The highlighter has uneven corners (`.5em .15em .45em .2em`), like a real pen stroke.
- After an answer: the right option is green, the chosen wrong one red, the others fade. The reason is always shown. Wrong text gets a line through it with the right word beside it.
- Right letters but wrong capitals count as right, with a yellow note about the capitals.
- Step numbers are in circles joined by a thin line. The part of a formula to work out first is a pen-coloured pill (`slot()`), with the same look where it is calculated and where it goes.
- The progress bar is only on the home page, under the menu. Each chapter is as wide as its marks. There is no day-by-day plan.
- A topic is ticked off wherever it is listed: every tick box on the home page and in the topic list is a real checkbox (`button.tickbox`) that ticks and unticks on click without opening the topic. "Mark as learned" at the end of a topic does the same. Never show a tick box that can't be clicked.
- "Ask AI" stays at the bottom right. Where the page makes room for the notes or the slides, it moves over with the page and shrinks to its icon (50px, its name stays for screen readers and as a tooltip). On a phone it is in the tab bar, and it hides when the keyboard is open. With `"ai": "off"` it is not there at all: put everything that needs the AI behind `ai.on`.
- **Every answer box lines up with the boxes above and below it**, on every page, on a computer and a phone, empty or answered: same left edge, same right edge. The `$` hangs before that line, the unit after it, and the right answer has its own column or goes under the box, so nothing moves a box. A list of boxes is one grid with `subgrid` (`.parts`), never a flex row each. In a table, `lineUp()` in `question.js` keeps room for signs and units in the whole column, and the last columns of two tables line up too. Only a blank inside a sentence stays where its word is missing. `look.py` checks this.
- Marks and counts are on the right and line up. Empty places say what to do next.
- Text wraps well: `balance` for titles and flashcards, `pretty` for short sentences.
- The cram sheet and the topics print cleanly, without menus, and in light colours also from dark mode (`@media print` at the end of `style.css`). A new control goes on its list of things that are not printed.
- With the high contrast of Windows, the system drops every background. What was only a background there has a line or the system's own highlight colour (`forced-colors` in `style.css`). Colour alone never says something: a wrong
  word also has a line through it, a marked question says "Correct" or "Not quite", and the question numbers say "right" or "wrong" to a screen reader.
- **Long words don't break the page.** Titles and flashcards may break a word that is wider than the screen, and flashcard words get smaller on very small phones.
- **The focus goes along.** When what had the focus is replaced, it moves to what came instead (a result is a `div` with `tabindex: '-1'`). A panel that closes gives it back to its button. Pressing Enter twice counts once.
- **Saving:** a page that is being closed has no time left to wait for a database. What must survive goes into `localStorage` at once (`desk-changes` in `desk.js` is a journal of what is not in the database yet), and `pagehide` finishes what is being typed. Another tab with the paper open picks up changes still in the journal after four seconds.
- **A phone ends the browser** when it needs the memory, and the last minutes of `localStorage` can be gone. `copy.js` keeps a second copy of this course’s progress, never an AI key. Before the page reads anything, `start.js` brings back missing or damaged entries and copies with a newer time. If storage is full, the student still sees the note and can add to it, and what has no room goes into the copy. There each tab adds only its own changes, because no tab knows all of it. A tab without the database notes what it changed, and the next one that has it puts both together.
- After a second of waiting, one quiet line says “Loading your progress”. After eight seconds the page opens without writing to the database. For each change, `saved-at` keeps what was there before the first edit. The next successful start puts the changes together with the copy.
- **Two tabs are normal.** Never write a whole list back that was read a while ago. Save only what was changed in this tab, on top of what is there now (`tick()` in `papers.js`, `applied()` in `ink.js`, `save()` in `ai.js`).
- **Marks add up exactly:** full marks for every question must give the total of the paper. Parts are given in steps that fit the question (`earned()` in `data.js`).
- **A question to the AI is never lost:** when it fails it goes back into the box, and a second click on Send is not Stop.
- **A panel over the page** makes everything behind it `inert`, Escape closes it wherever the focus is, and so does Back on Android (`backCloses()`), instead of leaving the page.
- **Nothing a student started is lost:** a timed paper with its answers and clock, also after a reload, a practice set while they look at its topic, the place where they were reading after Back or a reload, and what is done in two open tabs.
- **On a bad connection there is always a way on.** A page that did not arrive says so with "Load again" (the script in `index.html`), the site opens without waiting for a slow server, and the AI panel has "Try again".
- "Reduce motion" turns all movement off.

## The desk

A real paper to write on (`desk.js`, with the drawing itself in `ink.js`). It covers the whole screen, because writing needs room, and it is the only place without the site's own bar. The page is always white, also in dark mode: it is paper.

- **The bar:** back, title and page on the left, the tools in the middle, answers and more on the right. On a phone the tools lie at the bottom, where the thumb is. Colours and thickness are always seen on a wide screen, and behind one round button on a narrow one.
- **Tools:** hand, pen, highlighter, eraser, type. They are one `segmented()`, so the pill slides. Pen colours: `#1c2130`, `#2344c8`, `#c8281e`, `#0b7a4b`. Highlighter: `#ffe14d`, `#a6efb0`, `#ffb6da`, `#a6daff`, multiplied onto the paper. This yellow is the student's own and means nothing.
- **Nothing to learn first:** a pen writes the moment it touches, whatever is chosen. A finger scrolls at first and writes after a tool is chosen. The mouse writes at once.
- **Every change can be taken back**, also clearing a page. Nothing asks "are you sure" except clearing the whole paper.
- The line follows the pen on a canvas. When the pen is lifted it becomes an SVG path, so it stays sharp at any zoom. Never keep it as pixels.
- Answers stand beside the paper (on a phone they come from below), one closed box for each question. “Got it” and “Missed it” count like any other answer.

## The notes

A panel beside the page to type and draw on while reading (`notepad.js`; the place it slides into, shared with Ask AI and the slides, is `side.js`: only one of them is open, and the line that is being read stays where it is). Each topic has its own note, all other pages share one (“General notes”).

- **Its button is a tab at the right edge**, where the panel comes from: 22px with only the pen, 35px with the word from 80em on, where there is room beside the page. What can be pressed is 36px wide. A dot says that this page has a note. It never lies on text.
- **The page makes room** from 47.5em on, earlier than for Ask AI, because notes are written while reading. Below that the panel covers the page, which is `inert` then. Its left edge can be dragged, also with the arrow keys.
- **One sheet for both:** the text is a `textarea`, the drawing an SVG on top of it with the same size and zoom. The words never wrap differently once something is drawn (`wrap`), or a circle would end up around another word.
- The four pen colours are variables of their own, so a note written in light mode can be read in dark mode.
- **Text is saved in `localStorage`, drawings in the database** (`kept.js`): one page of handwriting can be 300 KB. Every line has a name, and only lines that came or went are written, so two tabs don't undo each other.
- The cursor stays in sight above the keyboard and at every zoom (`follow()`).
- **All notes as one PDF**, with the printer button beside the close button (`allnotes.js`): the general note first, then in the order of the course. Each line breaks where it breaks on the sheet, so a circle stays around its word. A page ends between two lines, and in a drawing only when that is taller than a page. The pages are pictures with their words behind them, in every language, so they can be searched and copied. `offerPdf()` makes the box for it, the same as for a real paper.

## The real slides

Only when the person who made the site allowed them (`slides.js` in the course). `slides.js` in `app/` shows them, `viewer.js` makes one as large as the screen.

- **For a short look, like the notes:** a tab at the edge, under the one of the notes, is always in reach, however far the student has scrolled. It is only there on a topic that has slides. The source line under the title (“Lecture 2, slides 1–3”) is a button for it, too. Nothing is loaded before it is pressed.
- **Only as long as somebody looks:** the X, Esc, the page beside it on a small screen, or Back on Android put it away, and it is closed again at the next topic and after a reload.
- **All slides of the topic, one below the other**, each with its name, so one look is enough. A press makes one as large as the screen. There: a swipe or the arrows for the next one, two fingers, a double tap, Ctrl and the wheel, `+`, `-` and `0`.
- The slide keeps its own colours, also in dark mode: it is paper.
- Its words (`words`) are its description for a screen reader. They also stand there, as text, as long as the picture can't be loaded, and the search finds them: a word that is only on a slide leads to that slide (`#/learn/topic/lecture-2/03`).
- On paper the slides are printed after the text, two in a row, when the panel is open.

## The filter

Only when the instructor named what the exam covers (`named` in `course.js`). One `select()` beside the search, and its choice holds for every page, after a reload and in other tabs (`filter.js`). It is quiet while it shows everything and has the colour of the pen when it hides something.
A practice set that was begun stays as it is.

## The progress on another device

One quiet line at the end of the home page opens the box (`move.js`). There is no account and no server: everything a student did goes into one file, which is saved, or sent from a phone.

- In it: topics, answers, mistakes, flashcards, the score of each timed paper, notes with their drawings, the writing on the real papers, AI chats. Not in it: an AI key, rooms shared with friends, settings such as the zoom, and the answers of a timed paper, whether it is still running or was handed in: that one is looked through, or finished, on the device where it was sat.
- **Both devices are put together** (`united()` in `merge.js`), never overwritten. The same file a second time changes nothing, and a file that goes back makes both devices the same. A drawing always stays around its words (`onepad.js`): it goes along with the line it was drawn on, and a note keeps the width and the size of the letters it was begun with. Where that is too wide for its box, it is shown a little smaller. Two notes that are not the same one, or that can't be put together in that way, stand below each other.
- A file can come from anybody. `open()` takes out only what belongs there, and no text from it becomes HTML. Anything new that is saved has to be added there, in `gather()` and in `put()`.

## Without internet

`build.mjs` writes `public/sw.js` (from `app/sw.js`), the manifest and the icons (`icon.mjs`), and `app/offline.js` starts it. Each build has a number from the content of all files. **A page is never put together from two versions:** it asks the internet first, takes every file from the device when the number is the same, and every file from the internet when it isn't.
Anything new that the page loads later must be in `public/app/` or `public/course/`, or it is missing without internet. The real slides come last, a few at a time while the page is seen (`more()` in `sw.js`), and only after a student has opened one: a course can have 15 MB of them. A new version takes over those that are still the same. Nothing may be kept that a student wrote or an AI answered. It says so in one quiet line at the end of the home page, and nothing ever asks to be installed.

## Words on buttons

Say what happens, in plain words and sentence case: "Check answer", "Show the steps", "Fill in the answers", "New set". The same thing has the same name everywhere. Never "Submit", "OK", "Oops!",
"Awesome!" or an exclamation mark. An error says what went wrong and what to do.

## Making a new control

Use what exists first. All of it is in `public/app/ui.js`, with the keyboard, motion and phone work already done:

```js
h('button.btn', { onclick }, 'New set')            // also .btn.ghost (second choice), .btn.big, .btn.small. One filled button per group
h('button.icon-btn', { 'aria-label': 'Close' }, icon('x'))
field('How many', select({ label: 'How many', value, options: [{ value, label, group, hint }], onchange }))          // exactly one value
field('Type', multi({ label: 'Type', all: 'All types', noun: 'type', value: [], options: [{ value, label, group }], onchange }))    // any number of values, with tick boxes
topicPicker({ value: [], onchange, has: t => true })        // in practice.js: whole chapters first, then every topic. The same wherever topics are chosen
menuButton(button, () => [{ label, icon, run, hint, on, remove }])
segmented({ label, value, options: [{ value, label, count }], onchange })          // two to five choices, seen at once
toggle('Equations only', on, onchange)               // works at once, no Save button
disclosure(h('span', 'Equations'), content, { open })
dialog(title, content)     confirmBox(title, text, 'Delete')     toast('Copied')
```

When something new is really needed, copy this pattern:

```css
.thing { padding: 14px 18px; border: 1px solid var(--line); border-radius: 12px; background: var(--sheet); transition: border-color .15s, background-color .15s; }
.thing[aria-pressed='true'] { border-color: var(--pen); background: var(--pen-soft); }
@media (hover: hover) { .thing:hover { border-color: var(--pen); } }
/* something that opens: gone when closed, moves both ways */
.pop { display: none; opacity: 0; transform: translateY(-6px); transition: opacity .13s, transform .18s var(--ease), display .18s allow-discrete; }
.pop.open { display: block; opacity: 1; transform: none; }
@starting-style { .pop.open { opacity: 0; transform: translateY(-6px); } }
```

Say which side with `margin-inline-start`, `padding-inline-end` or `inset-inline-start`, never with left and right, and put course text on the page through `turn()` (a block) or
`rtl()` (a small piece) from util.js. Then it also works for a course in Arabic.

Then check: light and dark, phone and desktop, keyboard only, a very long label, nothing inside it, and on the iPhone list in [phones.md](phones.md). Add it to `check_motion.py`, and to `check_use.py` what a hurried student could do with it:
press it twice, leave in the middle, go back, reload, lose the connection.

## Never

Gradients, glass, glowing or coloured shadows, a second accent colour, yellow for anything but past papers, cards inside cards, big rounded pills for everything, all-capital labels, emoji, stock pictures, confetti, streaks and points,
things that move by themselves or on scroll, skeleton loaders, pop-ups the student didn't ask for, another font.
