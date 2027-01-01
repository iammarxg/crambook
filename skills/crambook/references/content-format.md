# Content format

A course is nine data files in `public/course/` plus private source text in `knowledge/`. The sixth, `originals.js`, stays an empty list when there are no real papers to show. The seventh, `lists.js`, has the “list the…” questions for the cram sheet, and the eighth, `comparisons.js`, the “compare X and Y” questions. The ninth, `slides.js`, is written by a script and stays an empty list when the real slides are not shown.
Nothing in `public/app/` or `worker/` changes per course. After every edit run `node build.mjs`: it checks
all of the rules below and prints exactly what is wrong.

`node build.mjs --strict` also stops when the writing needs work. A line that starts with `FIX` must be fixed. A line that starts with `note` is advice: read it, then decide.
How to fill the fields well, with examples: [writing.md](writing.md).

Files in `public/course/` are public. Files in `knowledge/` are only read by the AI on the server, except when each student uses their own key (`"ai": "own"`): then they are public too.

All text fields (`q`, `options`, `why`, `steps`, `sum`, `body`, `keys`, `hook`, `terms`, `label` and so on) are HTML strings: write `&lt;p&gt;` to show a tag, and `&amp;` for `&`. **Plain text**, shown exactly as you write it: every `title`, `label` of a paper and `blurb`, the `src` of a topic, `ask`, `credit`, everything in `named`, the choices of a `match`,
the answers in a blank, `pre` and `unit`. Write `<` there, not `&lt;`, and no tags.

**Powers** are `10<sup>8</sup>` and small letters below `x<sub>1</sub>`, never `10^8`. In plain text use the signs themselves: `10⁸`, `m/s²`. In a past paper that came as a text file, set the signs right too
(`×` for `x`, `10<sup>8</sup>` for `10^8`): that is how it was printed, so the wording stays the original.

**Arabic, Hebrew and other languages that read from right to left** need no setting. The site sees it by the letters and turns text, tables, lists and
steps round; code, equations and drawings stay as they are, and the menus stay in English. Only a calculation inside such a sentence needs help: write
`الناتج <bdi>10 ÷ 5 = 2</bdi>`, because without `<bdi>` it is shown turned round. The build tells you where.

Shared helpers come from `../app/kit.js`:

| Helper | Gives |
|---|---|
| `frac(a, b)` | a stacked fraction |
| `formula(html, caption?)` | a formula on its own line, large |
| `table(['Head', …], [['cell', …], …])` | a table. On a phone, two columns and tables of short words and numbers stay a table by themselves. Others with three or more columns become one card for each row |
| `steps(['…', '…'])` | a numbered worked solution |
| `code(source, lang)` | a highlighted, copyable code block (`js html css php sql python java c text`). An iPhone shows 33 characters in a line. A line that is only a little longer looks broken there: break it where the language allows, such as inside brackets, or put its comment on the line above. Never leave code out for this |
| `bullets(['…', '…'])` | the parts of an answer, one line each, when the order does not count. With an order: `steps()` |
| `note(html)` | an aside: a correction, or a conflict between sources |
| `trap(html)` | a common way to lose marks |
| `slot(html)` | marks the part of a formula that must be calculated first, both where it is worked out and where it goes |
| `figure(svg, caption)` | a diagram. Get the SVG from `flow`, `cycle`, `tree`, `stairs`, `timeline`, `graph` or `network` in `../app/draw.js` (see “Diagrams” in writing.md). Only if none of them fits, draw your own, 400 wide with `viewBox`, `aria-label`, text of 12 or 13, and only `var(--ink)`, `var(--line)`, `var(--pen)`, `var(--pen-soft)`, `var(--sheet)`, `var(--muted)` as colours |

`<mark>…</mark>` is the highlighter. It means **"this exact thing was asked on a past paper"** and nothing else.

## course.js

```js
export default {
  id: 'se301',                      // used for saved progress; never change it after launch
  code: 'SE-301', name: 'Software Economics', short: '301', exam: 'Final',
  similarity: 'high',               // high | some | none: how much past papers repeat (from the questionnaire). none when there is no past paper
  chapters: [{ id: 'risk', title: 'Risk management', blurb: 'One plain sentence.' }],
  papers: [{ id: '2023', label: 'Final 2023' }],     // oldest first
  named: [ … ],                     // optional: what the instructor named for this exam, see below
  ask: ['Three or four', 'starter questions', 'for the AI panel'],
  explainIn: 'Arabic',              // optional: adds "Explain it in …" buttons for the AI, in any language. Leave it out for none
  credit: 'Where the material comes from.'                // no names of people: the site is public
};
```

**What the instructor named.** When the instructor told the students what the exam covers (an email, a post, a slide), put it into `named`. The bar at the top then gets a dropdown beside the search, and one choice there
holds for the whole site: home page, topic list, practice, cram sheet and the table of old papers. One or two groups, the widest first. Without `named` there is no dropdown.

```js
named: [
  { id: 'list', label: 'Professor’s notes', said: 'Professor’s email', note: 'The topics the professor’s email lists for the final.',
    lines: { 'Risk analysis and exposure': ['risk-exposure', 'risk-table'], 'Cost estimation': ['cocomo'] } },
  { id: 'bold', label: 'In bold', said: 'In bold in the professor’s email', note: 'What the professor’s email has in bold.', lines: { 'COCOMO': ['cocomo'] } }
]
```

- `lines` has the instructor's **own words**, letter for letter, and the topics that belong to each. The words stand on the page of the topic, after `said`.
- **Be strict.** Students trust that the instructor wrote everything they see there. A topic belongs to a line only when the line names it, or when a slide lists it as a member of the group that the line names ("Project selection methods": the slide with that heading lists NPV). Ask "does the line name this?", never "which line does this belong to?": the second question lets everything in.
- Not enough: the same chapter, the next slide, related, useful, or needed to understand a named thing. A wide word ("project environments") brings in the page that teaches exactly that word, not everything that could fall under it. Can't prove it with a slide: leave the topic out.
- **One topic is one thing.** The filter shows whole topics. When the line says "Tangible and intangible costs" and the page also teaches sunk costs, split the page: the named part keeps its id, the rest gets a topic of its own with its questions, flashcards and lists.
- Every line needs a topic: the instructor named it, so the site must teach it. The build stops otherwise.
- `label` has at most 18 letters. Tell the user which topics are in no line.

## topics.js

```js
import { frac, formula, table, steps, note, trap } from '../app/kit.js';
export default [{
  id: 'risk-exposure',              // unique, kebab-case; it is also the link: #/learn/risk-exposure
  ch: 'risk',                       // a chapter id
  title: 'Risk exposure',
  level: 'must',                    // must | likely | extra
  sum: 'One sentence: the whole idea.',
  body: `<p>…</p>`,                 // the explanation. 80–200 words plus tables and steps. Idea, then example, then detail
  keys: ['Two to five', 'things to remember'],
  hook: 'A memory trick: a picture, a phrase, a contrast.',
  eqs: ['RE = P × C', ['C = parts × cost', 'a caption']],   // optional, see below
  first: { … },                     // optional, see “Hidden steps”
  terms: [['Risk exposure', 'Probability × cost']],   // become flashcards; 1–6 per topic, each name once; optional
  src: 'Ch 35, slides 14–16',
  drill: 'risk-exposure'            // optional, a drill id: "practise with new numbers"
}];
```

**Equations.** The cram sheet has an "Equations only" switch, for the page students want most the night before. A topic lists every
`formula()` in its `body`. When some of its equations are in a table, a list or the text instead, give the full list in `eqs`, which then
replaces the automatic one. Go through the past papers and drills, and check that every equation needed to solve them is there. Put the name first, with spaces around the equals sign (`SV = EV − PV`): with "Cover the points" on, everything after the first `=` is hidden.

**Hidden steps.** Exams like to give numbers that don't fit the formula yet: RE = P × C, but C must first be worked out from other numbers.
Give every topic where that can happen a `first`:

```js
first: {
  missing: 'C',                     // what the question leaves out. The cram sheet asks "C not given?"
  spot: 'The question gives components and $ per LOC. It does not give <b>C</b>.',      // how to notice it
  from: 'With the 2023 numbers:',   // optional, where the example numbers come from
  steps: [['To build = planned − reused', '55 − 33 = 22'], [`${slot('C')} = to build × cost each`, '22 × 2,400 = $52,800']],   // [how, example]
  into: [`RE = P × ${slot('C')}`, '0.40 × 52,800 = $21,120']                             // where the result goes
}
```

It becomes "Calculate this first" on the topic page, a line under the topic's equations on the cram sheet, and part of what the AI knows. A
`calc` question or a drill's result with `first: true` (or `first: 'another-topic-id'`) also gets a "What do I calculate first?" button
in practice, never in a timed paper. It shows the steps without the numbers. Don't add it when the question already gives every number.

**Equations beside a calculation.** Every `calc` question and drill has an "Equations" panel, taken from its topic. It is open in the drill
on a topic page, closed elsewhere, and never there in a timed paper. So a topic with a calculation needs its rule in `formula()` or `eqs`, even a short one (`Waiting time = start − arrival`). When a question needs equations from more than one topic, list them:
`equations: ['function-points', 'fp-cost', 'SV = EV − PV']` (topic ids and single equations). If there truly is no equation, `equations: []`.

**"Fill in the answers"** is on every question where the student types, matches or chooses several answers (`fill`, `match`, `multi`, `calc`),
everywhere but in a timed paper. It fills the gaps, marks what the student already did, and doesn't count as right. True or false and
one-choice questions show the answer after one tap, and written ones have "Show model answer". A new question type must have one of these too.

The number of marks a topic is worth is **not** written here. The site works it out from the past-paper
questions that point at the topic, so tag those carefully.

- `must`: asked on a past paper, or the instructor singled it out.
- `likely`: same shape as something asked, or a definition or list of the slides that belongs to the subject. Students see “Good to know”.
- `extra`: read once.

## questions.js

An array. Every question has `id` (unique), `type`, `topic` (a topic id), `q` (the question) and `why`
(one or two sentences: why the answer is right, or why the tempting one is wrong).
Questions from a past paper also have `paper: '2023'`, `n: 'Q8.4'`, `marks: 0.5` (the printed marks; none when the paper is `unmarked`). The `marks` of your own written questions are only used to mark them: students don't see them.

| type | Extra fields |
|---|---|
| `tf` | `answer: true` |
| `mcq` | `options: ['…', '…']`, at most 8, `answer: 2` (index from 0). An option that is a tag is written `&lt;p&gt;`, or nothing shows |
| `multi` | `options`, `answer: [0, 2]` |
| `fill` | `q: 'Complete the sentence.'`, `text: 'EV is also called [[BCWP]].'` `q` only says what to do: the sentence stands once, in `text`. Each `[[answer]]` is a blank; other accepted answers after a bar: `[[ACWP\|AC]]`. The first one is shown in the sentence, so it must fit there: `the [[transmission\|transmission delay]] delay`. **One line for each blank:** write `<br>` between them (`1. [[Listen]]<br>2. [[Send]]`); a line break in the file is not shown. Add `code: 'js'` when the text is code, or `code: 'text'` for commands: line breaks are kept, and every `<` outside a blank is written `&lt;`. Where capitals don’t matter, such as Cisco commands or SQL, also `capitals: false`, or the site warns about them. See “Blanks” below |
| `match` | `rows: [['prompt', 'answer'], …]`, `choices: ['…', …]` (every answer, plus distractors if wanted) |
| `calc` | `parts: [{ label: 'Risk exposure', answer: 20160, pre: '$', unit: '' }]`, `steps: steps([...])`. Optional `layout`: HTML with `{{0}}`, `{{1}}`… where the input boxes go (for "fill the table" questions). Make it with `table()`, one box in a cell and nothing beside it: `$` goes in `pre`, a unit in `unit` or in the row's name, and the site lines the boxes up. Optional `tol` on a part: how far off is still right (default: 0.5%, at least 0.01; 5% for an answer under 0.05; and exact for a whole number of addresses, bytes, pages, hosts and other things that are counted). It must be smaller than the answer, or 0 counts as right. Very small or very large: put the power of ten in the unit, `answer: 1.6, unit: '× 10⁻¹⁹ C'`. Optional `first`, see “Hidden steps”. Ask only for what the exam asks for: a box labelled “Components to build” tells the student the step they had to find |
| `short` | `model`: the model answer, `points: ['what earns a mark', …]`, `marks`. **An answer with parts has a line for each part**: `bullets(['<b>Hub</b>: …', '<b>Switch</b>: …'])`, or `steps([…])` when the order counts. See “Model answers” in writing.md |

Numbers may have a unit of their own: with `unit: 'ms'`, `0.008 s` counts and `8 seconds` does not. A sum is worked out, so `7 + 1` is 8. In a blank, an address such as `10.0.3.2` must be exact, and a short word is never a spelling mistake
for another one: `router E` is wrong for `router D`. So write down every form a marker would accept, such as `router D (3.3.3.3)` or `serial 0/1/0` beside `serial0/1/0`.

Plurals (`defect` for `defects`), British and American spelling, the ways to write a number, and one wrong letter in a word of six letters or
more are accepted by themselves; after a spelling mistake the site shows the correct word. Another word of the course is never a spelling mistake: `interval` is wrong for `internal`. In Arabic answers, vowel signs and
ال never matter, and a wrong hamza, ة or ى counts as a spelling mistake. Code must be exact. Everything else a fair marker
would accept has to be listed after a bar: other forms of the word (`[[identify|identification|identifying]]`), synonyms from the slides
(`[[probability|likelihood]]`), and the full name beside the abbreviation, unless the question asks for the abbreviation.

**Numbers** may be typed the way people write them: `1,250.5`, `1250,5`, `$3.5k`, `1.2 million`, `3/4`, `40 / 50 = 0.8`, `2.5e-3`, `2.5 × 10^-3`, `(500)` for −500, Arabic digits, with or without the unit. `80 %` is right
where 0.8 is asked, and the other way round. Don't add these after a bar, and don't put "round to…" in a question only because of the checking.

**Blanks** hold what the student types, as plain text: `[[<p>]]`, not `[[&lt;p&gt;]]`. Don't put a tag around one, as in `<b>[[EV]]</b>`. An answer may have one pair of brackets of its own (`[[arr[0]]]`), and `||` in it is the
operator, not two bars. Never open with three brackets: write `arr[ [[0]] ]`, not `arr[[[0]]]`.

Fill-in answers ignore capitals. If the letters are right but the capitals differ, the site accepts the answer
and then tells the student the correct capitals. Write each answer with the capitals the student should learn.

**A picture in a question** (`q` can hold `figure(…)`) needs a caption with every fact that is in it: names, numbers, addresses. The AI and a screen reader cannot see the picture. Read the caption again as a student: it must not give the answer away.

Order options so the right answer isn't always in the same place, and keep options about the same length.

## exams.js

```js
export default [{
  id: '2023',                       // a paper id from course.js
  title: 'Final 2023', total: 30, minutes: 120,
  note: 'Anything the student should know about this paper, such as reconstructed wording.',
  sections: [{ title: 'Question 1: true or false', marks: 7, intro: '', items: ['e23-1-1', 'e23-1-2'] }]
}];
```

**Only what is printed.** Marks, totals and minutes are copied from the paper, never chosen:

| The paper | Write | The site then |
|---|---|---|
| is complete | `total`, `marks`, `minutes` | counts it in the marks tracker on the home page |
| is only partly there, such as three photographed pages | `part: true`, and the `total` of what is there. No `minutes`: the printed time is for the whole paper | shows its marks, but doesn't count them in the tracker |
| has no printed marks, such as questions that students remembered | `unmarked: true`, no `total`, no `minutes`, no `marks` in sections and questions | shows a ✓ for "asked" and no marks |
| has a mark that can't be read, but the printed totals leave only one number | that number | the same. Say in the paper's `note` that it was worked out |
| gives one mark for two things from two topics | one question, whole, in the topic it asks about most | shows the mark that is printed. Half of it would be a mark that nobody printed |
| shows no time | no `minutes` | has no clock for it. The time of this semester's exam may be used if the user knows it: say so in the `note` |

The marks of the items in a section must add up to the section, and the sections to `total`. Every question belongs to one paper. **The same question came on two papers:** write it once for each, with the same words and the same answer, such as `{ ...old, id: 'wait-2024', paper: '2024', n: 'Q3', marks: 4 }`. The site knows that they are the same: each paper is complete, the marks count for both, and topics and practice show it once. Only real papers belong here: everything in this file counts as "asked before" on the whole site.

## lists.js: "list the types of X"

Exams love questions that want a list: "What are the types of X?", "List the steps of Y in order", "Give three advantages of Z". Collect **every** one the material allows, also those that are a question already. They are shown on the cram sheet under “List questions”,
sorted by chapter, and students can cover the answers.

```js
export default [
  { topic: 'deadlock', q: 'Name the four conditions for deadlock.',        // a whole question, the way the exam asks it. HTML
    items: [['Mutual exclusion', 'one process at a time'], ['Hold and wait', 'keeps one, waits for another'], …],         // [name, a few words], or only 'the name'
    asked: ['s6'],                  // optional: ids of past-paper questions that asked it. Shows the yellow tag
    hook: '“<b>M</b>y <b>H</b>ouse <b>N</b>ever <b>C</b>leans” itself.' },                                     // optional: a trick for exactly this list
  { topic: 'dispatcher', q: 'List the three steps of the dispatcher in order.', order: true, items: ['Switch the context', 'Switch to user mode', 'Jump into the program'] },
  { topic: 'criteria', q: 'List three goals of a scheduler.', any: 3, items: […] }       // five are there, and any three are enough
];
```

Go through every topic and ask: is there a table of kinds, a row of steps, a set of reasons, parts, advantages, commands or conditions in it? Two to nine items each, the exact names of the slides, at most about 12 words after the name. A list that must be in order gets `order: true`.
An empty list hides the tab.

## comparisons.js: "compare X and Y"

The other favourite of exams: "Compare X and Y", "What is the difference between X and Y?". Collect **every** pair or group that a student can mix up. They are tables on the cram sheet under “Comparisons”, and students can cover the answers.

```js
export default [{
  topic: 'fragmentation', q: 'Compare internal and external fragmentation.',       // a whole question. HTML
  sides: ['Internal', 'External'],                                                 // two to four things. Two stay side by side on a phone
  rows: [['Where the loss is', 'inside the memory a process got', 'between the processes'],          // what the row is about, then one text for each side
    ['With paging', 'yes, in the last page', 'no']],
  same: 'Memory that nobody can use.',                                             // optional: what they have in common
  asked: ['s6'],                                                                   // optional: ids of past-paper questions that asked it
  hook: '<b>In</b>ternal is <b>in</b>side.'                                        // optional: how to keep them apart
}];
```

- **A row is one difference** that earns marks: two to five rows, the most important first. Something that is true for all sides goes in `same`, never in a row.
- **Cells are a few words**, at most 14, and answer the same question for each side: "the AP" and "the client", not "the AP" and "must know the SSID".
- Every `short` question that starts with "Compare" and every table in a topic that sets things against each other belongs here too.
- An empty list hides the tab.

## originals.js: the real papers

The pages of a paper as pictures, for students to write on. Only when the user wants them. Not to be confused with `exams.js`, which has the same questions as text.

```js
export default [{
  id: 'final-2023',                 // also the link: #/papers/originals/final-2023. Never change it: what students wrote is saved under it
  title: 'Final 2023',              // no names of people
  paper: '2023',                    // optional: the paper in course.js it belongs to. Its page then gets a “Write on the real paper” button
  note: 'Page 4 was photographed at an angle.',          // optional, HTML: what is missing or was changed
  pages: [
    { file: '2023/01.webp', size: [1600, 2263], items: ['e23-1-1', 'e23-1-2'] },          // items: the questions on this page, in their order
    { file: '2023/02.webp', size: [1600, 2263], items: [['e24-6', 'Q3'], 'e23-3'] }       // [id, 'Q3']: the question came back on a newer paper, and here it has another number. [id, ''] shows no number
  ]
}];
```

`scripts/papers.py make` writes the pictures to `public/course/papers/<id>/` and prints the lines for `pages`; you add the title, the note and the `items`. Newest paper first. For photos, write the corners of each sheet to a file first, in thousandths
of the picture, as on the grid of `papers.py look`:

```json
{ "1": [[60, 80], [940, 70], [960, 930], [40, 950]],
  "2": { "top": [[60, 80], [500, 60], [940, 70]], "bottom": [[40, 950], [500, 970], [960, 930]], "blank": [[0, 600, 90, 760]] } }
```

- A sheet that bends needs three to five points along its top and bottom edge. Read them off a printed line when the edge itself is hidden, and move it up or down by the same distance everywhere.
- `--grey` for a paper printed in black: takes yellow light and shadows out. `blank` makes a thumb or a name white, in thousandths of the finished page.
- `"write": [[880, 30, "resolve conflicts"]]` puts words that the photo cut off on the finished page, in blue: left edge and middle of the line in thousandths, then the words. A fourth number is the size of the letters, in thousandths of the width (24 if there is none).
  `"room": 150` makes the page wider on the right first, by thousandths of its width, and the positions count on the wider page. Only words you are more than 90% sure of (step 5 of SKILL.md), and no marks such as "[cut off]" for the others.
- Then open every page. Text that still climbs or falls: correct the points and run it again. A page that nobody can read stays out.
- About 0.1 MB for each page. With `--host file` they go into the one file, so 30 pages make it 4 MB larger.

What a student writes is saved in their own browser and nowhere else. It is not part of the site, so you can put a new version online without losing it.

## slides.js: the real slides

The slides of a topic as pictures, beside its text. Only when the user wants them: everybody with the link can see them. **You don't write this file.** `scripts/slides.py` makes it, and the pictures in `public/course/slides/`, from the `src` of the topics:

```js
src: 'Ch 2, slides 4–5, 19; Ch 6, slide 210; Final 2023 Q3'          // these four slides are shown with the topic. What has no slide number is only text
```

- Write the name of the file or chapter, a comma, `slide` or `slides` (or `page`, `pages`), and the numbers. The same name everywhere: `Ch 2`, not once `Ch 2` and once `Chapter 2`. A semicolon before the next source.
- **The number is the one printed on the slide**, as in `knowledge/`. With hidden slides it is not the page of the PDF.
- Name the slides that teach the topic, mostly one to six. Not the title slide, and not the outline of the lecture.
- You only write `words` by hand, for a slide that is nothing but a picture: what it shows, in a sentence or two. It is read to students who can't see it, shown while the picture can't be loaded, and found by the search. Running the script again keeps it.
- Changed a `src`? Run the script again. The build tells you when the slides and `src` don't fit together any more.
- About 0.06 MB for each slide, 12 MB for 200. Nothing of it is loaded before a student opens the slides for the first time. From then on the site loads the others quietly, so they are all there without internet. With `--host file` they go into the one file: 200 slides make it about 10 MB larger.

## drills.js

Calculation questions with new numbers every time. `r` gives random numbers: `r.int(min, max, step)`, `r.pick([...])`.
Choose ranges that give clean answers, and make the worked steps use the same numbers. `pre` and `unit` are one short sign or word: a long one, such as `255.255.255.`, pushes the box off a small phone. Put it in the label:
`Subnet mask 255.255.255.?`. Students can tick several drills and get them mixed, so the question must say by itself what is asked. An answer that is a name can be a number too: `{ label: 'DR', pre: 'R', answer: 3 }` for R3, with `equations: []`.

```js
export default [{
  id: 'risk-exposure', topic: 'risk-exposure', title: 'Risk exposure', blurb: 'P × cost, with reused components',
  make(r) {
    const n = r.int(40, 80, 5) …
    return { q: `…`, parts: [{ label: 'Risk exposure', answer: re, pre: '$' }], steps: steps([...]) };
  }
}];
```

## Large courses

With more than about 25 topics, split the files by part of the course. `topics.js` and `questions.js` only join them, in the order of the chapters:

```js
import security from './topics-security.js';
import routing from './topics-routing.js';
export default [...security, ...routing];
```

Old exam questions stay with their topic, tagged with their paper. Short builders keep a long list readable. Put them in a file of their own, such as `make.js`:

```js
import { steps } from '../app/kit.js';
export const mcq = (id, topic, q, options, answer, why, x = {}) => ({ id, type: Array.isArray(answer) ? 'multi' : 'mcq', topic, q, options, answer, why, ...x });
export const open = (id, topic, q, model, points, why, x = {}) => ({ id, type: 'short', topic, q, model, points, marks: 1, why, ...x });
export const calc = (id, topic, q, parts, s, why, x = {}) => ({ id, type: 'calc', topic, q, parts, steps: steps(s), why, ...x });
export const p25 = (n, marks) => ({ paper: '2025', n: 'Q' + n, marks });
export const older = n => ({ paper: 'older', n: 'Q' + n, marks: undefined });          // a paper that is unmarked: takes the marks of open() away again
// in questions-security.js: mcq('e25-15', 'port-security', 'Which …?', ['…', '…', '…'], 1, 'Because …', p25(15, 0.5))
```

Drawings that are used by a topic and by a question go in `figures.js`.

## knowledge/*.md

The course material as plain text: slides, handouts, past papers. One file per source, starting with `# Title`.
Keep slide numbers so the AI can cite them, as headings: a line "Slide 14: Risk" becomes `## Slide 14: Risk`. Remove repeated footers and copyright lines, and
write out in words what important pictures and tables show. The topics, questions and answers are added
automatically by the build, so don't copy them here.

**Only right answers.** The AI believes what is written here. When an answer key has mistakes, correct them in the file or leave the key out.
Equations you left out on purpose go in `not-on-past-papers.md`, one line for each, so the AI doesn't quiz on them.

**`exam-format.md`** says what this semester's exam looks like, in the user's words. The AI then writes and marks its questions like that. Copy this, one line for each, and write "not known" instead of leaving one out:

```md
# This semester's exam

What the student said about it. When it differs from an old paper, this counts.

- Kinds of questions: 16 open questions (list, compare, explain) and about 20 multiple choice.
- Time and marks: 90 minutes, 30 marks. One mark for each open question.
- Covered: chapters 2, 4, 5, 6, 7 and 9. Out: chapter 3.
- Stressed by the instructor: "particularly the PERT and Critical Path Method calculations". Not in depth: IPv6.
- Allowed: a calculator. Formulas are not given.
- Not known: how many calculations there are.
```
