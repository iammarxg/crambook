# Writing guide

Read this in full before writing the first topic, and look at it again before each chapter. `content-format.md` says which
fields exist. This file says how to fill them. A complete finished course to open and copy from is in [example/course/](example/course/)
(`topics.js`, `questions.js`, `drills.js`, `exams.js`, `course.js`), with its material in `example/knowledge/`. It is small: 15 topics. Yours has more, each as good as these.

**The reader** has one to three days, may not be a native English speaker, and reads on a phone. Every sentence must earn marks.

## Where the facts come from

**Never guess.** What you can't prove from the material, a paper or the instructor's own words stays out. The build stops at sentences such as "often asked", "the favorite trick" or "usually half the marks".

1. Only from the course material. Do not add facts from memory. If an explanation needs something the slides don't say, write it in a
   `note()` that starts with "Not in the slides:".
2. Write a topic with its source text **open in front of you**. Read the slides again, write, then compare each sentence and number with them.
3. Keep the exact terms of the slides, even odd ones. The exam uses them. Explain the odd ones in simple words beside them.
4. Two sources disagree → use the one the past papers or the instructor used, and say so in a `note()`.
5. You are not sure → say so in a `note()` and in your last message to the user. Never write a guess.

## A topic, field by field

| Field | Length | What good looks like |
|---|---|---|
| `title` | 2 to 8 words, at most 64 characters | The name the exam uses. Only the first word and names have a capital. With a formula, it can hold it: `Risk exposure (RE = P × C)` |
| `sum` | 8 to 18 words, never over 28 | The whole idea in one or two short sentences, said to a friend. Not "This topic covers…" |
| `body` | 80 to 200 words, plus tables and steps | See the order below |
| `keys` | 2 to 5, each 3 to 17 words | What the student must be able to write from memory. Facts, not advice |
| `hook` | 8 to 25 words | A memory trick that only works for this topic |
| `terms` | 1 to 6 | Front: the term. Back: 3 to 12 words, one meaning |
| `src` | short | File and slides, plus past-paper question numbers: `Ch 35, slides 14–16; Final 2024 Q6.B`. Always in this form: the real slides are found by it |

**Order inside `body`:** the idea (one or two sentences, or the formula) → one concrete example, with numbers or a real situation →
the detail as a table, list, steps or diagram → what earns or loses marks. Leave out any part that has nothing to say.

**Choose the shape by the content**, not for variety:

| The content is | Use |
|---|---|
| Two or more things that get mixed up | `table()` with one row or column each, same words for the same idea |
| A calculation | `formula()`, then `steps()` with the slide's numbers, then `trap()` |
| Steps in a fixed order | `steps()`, or a `flow()` diagram for 3 to 8 short names |
| A set with no order | `<ul>` with 3 to 7 short lines, the key word in `<b>` first |
| Levels, a cycle, a split into kinds, lines over time, things joined by links | a ready-made diagram (below) |
| Who runs when, a plan with dates | a `timeline()` |
| Code | `code()`, then one line about the part that is easy to get wrong |
| A definition the exam asks for word by word | one `<p>` with exactly that sentence |

**Two columns stay a table on a phone,** and so does a table of short words and numbers, whatever its columns. Others with three or more columns become one card for each row with the headings repeated, which is good for a comparison and long for everything else. So put a step number or a small fact in the same cell:
`['1 <b>Enable</b> it', '<code>ip dhcp snooping</code>']`, not `['1', 'Enable it', '<code>…</code>']`. Two procedures side by side are two `steps()` lists, not a table with a column for each.

**Commands** that are longer than 33 characters are cut off in a `code()` block on a phone, often exactly where they differ. A few of them go in a table or a list with `<code>`, which wraps. Leave prompts such as `R1(config-if)#` out and say in words where the command belongs.

`<b>` is for the two to five words in a paragraph that carry it, and for results. A whole bold sentence helps nobody.
Say each thing once: not in a table and again in a list below it.
`<mark>` goes on the few words that answer a past-paper question, not on a summary you wrote. Paragraphs have one to three sentences, and a sentence rarely more than 20 words.

### Good and bad

| Field | Bad | Good |
|---|---|---|
| sum | This topic covers the important concept of risk exposure and how it is calculated. | How much money a risk is worth: its probability times what it would cost. |
| sum | Reactive and proactive risk strategies are two approaches that differ in several ways. | Reactive waits for the fire. Proactive removes what could burn. |
| body, first line | Risk management plays a crucial role in modern software projects. | A risk is a problem that has not happened yet, but might, and would cause a loss. |
| example | For example, a company may have some risks. | 60 components were planned and 70% can be reused. 42 are reused, so 18 must be built. |
| keys | Remember to study the formula well. | New components = total − reused. |
| keys | There are various metrics with different purposes. | AC is only the money spent. Never multiply it by a percentage. |
| hook | Think of this as very important for the exam! | `<b>Re</b>active = <b>re</b>pair. <b>Pro</b>active = <b>pro</b>tect.` |
| hook | Remember the four strategies. | A leaking old car: sell it (terminate), fix it (treat), insure it (transfer), put up with it (tolerate). |
| term | Risk leverage: a concept in risk management. | Risk leverage: the exposure removed ÷ what the fix costs |

### Finding a hook

Go down the list and stop at the first one that works:

1. **The letters themselves** hold the answer: BCW**S** = **S**cheduled, BCW**P** = **P**erformed.
2. **An everyday scene** where each part has a place: a goalkeeper's save rate for defects caught before release.
3. **A contrast in a few words**: Dark clouds are a risk. Wet clothes are a problem.
4. **A path** for a calculation: components → build → LOC → $ → × P.
5. **A sentence from the first letters**, only for lists that are asked in order: "I Must Do Quality Online" (Initial, Managed, Defined,
   Quantitatively managed, Optimizing). Check every letter.

**It must work for a student in any country**, also one who learned English at school. Before you keep a hook, ask: would someone in Jeddah, Jakarta and Lima see it at once, without asking what a word means?

| Leave out | Why | Better |
|---|---|---|
| Local is a key under each door mat. Server-based is one reception desk. | Few people keep a key there, and the picture says nothing about the names | In a circle, the **radius** joins the centre to the edge. Here the server is the centre, and **RADIUS** joins it to every router. |
| A receptionist reads each letter out loud, and the thief listens. | An odd scene that must be learned too | A phone with full storage can't save a new contact. A switch with a full table can't save a new address, so it sends to everyone. |
| VLAN hopping is wearing a staff uniform. | Nothing in the name leads to it | Count the tags: **double**-tagging has **two** tags, for **two** switches. |

- The letters or the words of the name come first: ESA = **E**mail, WSA = **W**eb. They need no picture, and they are in the question.
- Everybody knows: a phone and its battery, a message, a group chat, a Wi-Fi password, a school, a teacher, a shop, a road, a map, football, family, food.
- Not everybody knows: door mats, receptionists, post offices, letters in envelopes, relay races, pubs, baseball, Christmas, Sunday as a free day, old telephones. No idioms and no jokes that need good English.
- One picture for each hook, and its parts named: "the class leader (**DR**) tells everyone".

If a hook would fit another topic just as well, it isn't one yet. The same if it only says the definition again: "Dispatch is the hand-over, latency is how long it takes"
adds nothing. "Changing drivers at a petrol station: the car stands still while they swap seats" does.

These fields are HTML, so bold is `<b>`, never `**`.

## Words to leave out

Say the thing itself. The build rejects: "it is important to note", "let's explore", "delve", "plays a crucial role", "in today's",
"this topic covers", "in conclusion", "comprehensive guide", "a wide range of" and similar. Also leave out history, motivation, praise and
"as we saw". No emoji. No em dashes: use a full stop, a comma or brackets.

**Signs:** `×` `÷` `−` `≈` `Σ` `→`, not `*`, `x`, `/` or a hyphen. Spaces around them: `22 × 200 × 12 = $52,800`. Ranges have an en dash and
no spaces: `3–5`. Thousands have commas, money has its sign (`$52,800`), and quotes are curly (“ ” ’).

## A complete example

This is the standard to reach for a calculation topic. In `topics.js`:

```js
{
  id: 'paging', ch: 'memory', level: 'must', title: 'Paging and address translation',
  sum: 'Split the address into a page and an offset. Swap the page for its frame, and keep the offset.',
  body: `<p>A process is cut into <b>pages</b>, and memory into <b>frames</b> of the same size. The page table says which frame holds each page.</p>
${formula('<mark>Physical address = frame × page size + offset</mark>')}
<p><b>Example.</b> Pages of 1,024 bytes. Page 2 is in frame 6. Translate logical address 2,500.</p>
${steps(['Page: 2,500 ÷ 1,024 = 2.44, rounded down to <b>2</b>', 'Offset = 2,500 − 2 × 1,024 = <b>452</b>', 'The page table gives frame 6', 'Physical address = 6 × 1,024 + 452 = <b>6,596</b>'])}
${trap('Multiply the <b>frame</b>, not the page. With the page you only get the logical address back.')}`,
  keys: ['Page = address ÷ page size, rounded down.', 'Offset = what is left over.', 'Physical = frame × page size + offset.'],
  eqs: [['Page = logical address ÷ page size', 'rounded down'], 'Offset = logical address − page × page size', 'Physical address = frame × page size + offset'],
  first: { missing: 'offset', spot: 'The question gives a logical address, the page size and a frame. It does not give the <b>offset</b>.', from: 'With the numbers above:',
    steps: [['Page = logical address ÷ page size, rounded down', '2,500 ÷ 1,024 = 2.44, so 2'], [`${slot('Offset')} = logical address − page × page size`, '2,500 − 2 × 1,024 = 452']], into: [`Physical address = frame × page size + ${slot('offset')}`, '6 × 1,024 + 452 = 6,596'] },
  hook: 'Moving a book to another shelf: the <b>shelf</b> number changes (page → frame), the book is still the fifth <b>on it</b> (offset).',
  terms: [['Page', 'A block of a process'], ['Frame', 'A block of memory, as big as a page'], ['Offset', 'The place inside the page'], ['Page table', 'Says which frame holds each page']],
  src: 'Lecture 3, slides 7–9; Sample final Q5b', drill: 'paging'
}
```

And for a topic without numbers:

```js
{
  id: 'deadlock', ch: 'together', level: 'must', title: 'Deadlock and its four conditions',
  sum: 'In a deadlock each process waits for something another one holds, so nothing ever moves again.',
  body: `<p>It needs <mark>all four conditions at the same time</mark>:</p>
${table(['Condition', 'Meaning', 'At a crossroads'], [
  ['<mark>Mutual exclusion</mark>', 'Only one can use the resource', 'One car per piece of road'],
  ['<mark>Hold and wait</mark>', 'It holds one and waits for another', 'Each car stands on one piece and wants the next'],
  ['<mark>No preemption</mark>', 'Nobody can take it away', 'No car can be lifted off'],
  ['<mark>Circular wait</mark>', 'They wait in a circle', 'Each car waits for the one in front']])}
${figure(cycle('Circular wait: P1 holds the printer and wants the scanner, P2 holds the scanner and wants the printer', ['P1', 'wants the scanner', 'P2', 'wants the printer'], 'circular wait'), 'P1 holds the printer and P2 holds the scanner. Neither gives up.')}
<p><b>To prevent it, break one condition.</b> If every process takes the printer before the scanner, there can be no circle.</p>`,
  keys: ['Mutual exclusion, hold and wait, no preemption, circular wait.', 'All four are needed at once.', 'Break one, and deadlock is impossible.'],
  hook: '<b>“My House Never Cleans”</b> itself: <b>M</b>utual exclusion, <b>H</b>old and wait, <b>N</b>o preemption, <b>C</b>ircular wait.',
  terms: [['Deadlock', 'Processes wait for each other for ever'], ['Hold and wait', 'Holds one resource, waits for another'], ['Circular wait', 'Each one waits for the next, in a circle']],
  src: 'Lecture 4, slides 4–7; Sample final Q1.4, Q6'
}
```

## Questions

Per topic: every past-paper question about it, plus enough new ones for at least two on each `must` and `likely` topic (three or four is
normal). Mix the types, and use the types the past papers use most.

| Type | Use it for | Take care |
|---|---|---|
| `tf` | a common wrong belief | About half are false. A false one is wrong in one clear place, not by a trick word |
| `mcq` | telling similar things apart | 4 options. Wrong ones are real terms from the same chapter that students mix up. Same length and grammar. The right one moves between A, B, C and D |
| `multi` | "which of these are…" | Say in the question how many, if the paper does |
| `fill` | exact words, abbreviations, code | One clear answer per gap. List every other fair answer after a bar |
| `match` | 4 to 6 pairs | One extra wrong choice makes it harder in a good way |
| `calc` | any formula | Ask only what the exam asks. Clean numbers |
| `short` | "explain", "compare", "list the steps in order", "list four types" | `model` is what a full-mark answer looks like, no longer than needed (next part). `points` has one line per mark |

### Model answers

Students learn these by heart, so each word must earn a mark. **Several things asked means several lines**, with the name first and in bold. Leave out repeated words of the question, second examples and "it is also". Aim for 10 to 20 words a part and at most about 60 in all.

```js
// Bad: one block. The reader has to look for where the second answer starts
model: 'In a next-hop route, only the next-hop IP address is specified, whereas in a directly connected static route only the exit interface of the router is specified, and in a …'
// Good: "explain X and Y", "compare", "list": one line each
model: bullets(['<b>Next-hop route</b>: only the next-hop IP address.', '<b>Directly connected route</b>: only the exit interface.', '<b>Fully specified route</b>: both.'])
// Good: "list the steps", "explain how X works": numbered
model: steps(['<b>Listen</b>: is the channel free?', 'Send <b>RTS</b>.', 'Receive <b>CTS</b>.', 'Send the data.'])
// Good: more than the question needs
model: bullets([…]) + '<p>Also right: an out-of-band management network.</p>'
```

A comparison of three or more points is easiest in a `table()`: one row for each point. An answer that is one definition stays one or two sentences.

**`why`** has 4 to 28 words and says why the answer is right **or** why the tempting one is wrong. For a calculation, name the result of the usual mistake:

- Bad: "Correct, this is the definition." Good: "In starvation a process may never run. In a convoy it runs, only late."
- Bad: "Use the formula." Good: "If you got 100, you gave a miss only one memory access. It needs two."

Past-paper questions keep their wording, mistakes included. Explain a mistake in `why`; don't repair the question.

```js
{ id: 'srtf-case', type: 'mcq', topic: 'srtf', q: 'P1 has run for 5 of its 9 ms when P2 arrives with a burst of 6 ms. What does SRTF do?',
  options: ['P2 runs, because 6 is less than 9', 'P1 goes on, because it has only 4 ms left', 'They take turns until both are done', 'P2 runs, because it is newer'], answer: 1,
  why: 'Compare with the time that is left: 9 − 5 = 4, and 4 is less than 6.' },
{ id: 'pri-fill', type: 'fill', topic: 'priority', q: 'Write the two terms.', text: 'A process that never gets the CPU suffers from [[starvation]]. The cure is [[aging|ageing]].', why: 'Starvation is the problem, aging is the solution.' },
{ id: 's5a', type: 'calc', topic: 'fragmentation', paper: 'sample', n: 'Q5a', marks: 2, first: true,
  q: 'A process of 10,000 bytes runs on a system with pages of 4,096 bytes. How many bytes are lost to internal fragmentation?',
  parts: [{ label: 'Internal fragmentation', answer: 2288, unit: 'bytes' }],
  steps: steps(['Pages: 10,000 ÷ 4,096 = 2.44, rounded up to 3', 'Memory given: 3 × 4,096 = 12,288', 'Lost: 12,288 − 10,000 = <b>2,288 bytes</b>']),
  why: 'If you got 1,808, you found the part of the last page that is used, not the part that is lost.' }
```

## Worked steps

One calculation per line, in the order a marker wants to see it: name = numbers = result. Results in `<b>`, with their unit. Write the numbers in,
not only the letters. The last line is the answer. The build works every line out again and stops at a wrong one, so
show a rounded result as it is: `5,050 ÷ 1,024 = 4.93, rounded down to <b>4</b>`. Show **every** number that has to be worked out, also the easy ones: not "P3 waits 14" but "P3 waits for P1 and P2: 10 + 4 = 14".

## Drills

One drill for each formula. The story is the exam's story with new numbers.

```js
{
  id: 'paging', topic: 'paging', title: 'Address translation', blurb: 'Page, offset, frame',
  make(r) {
    const size = r.pick([512, 1024, 2048]), page = r.int(1, 6), offset = r.int(20, 480, 4), frame = page + r.int(2, 9), address = page * size + offset;
    return { q: `Pages have ${n(size)} bytes, and page ${page} is in frame ${frame}. Find the physical address of logical address ${n(address)}.`, first: true, parts: [{ label: 'Physical address', answer: frame * size + offset, tol: 0.4 }],
      steps: steps([`Page: ${n(address)} ÷ ${n(size)} = ${n(address / size)}, rounded down to ${page}`, `Offset = ${n(address)} − ${page} × ${n(size)} = <b>${offset}</b>`, `Physical address = ${frame} × ${n(size)} + ${offset} = <b>${n(frame * size + offset)}</b>`]) };
  }
}
```

`n` is a short function at the top of the file: `const n = x => x.toLocaleString('en-US', { maximumFractionDigits: 2 });` For money: `const usd = x => (x < 0 ? '−$' : '$') + n(Math.abs(x));`
Choose steps for `r.int(from, to, step)` that give whole numbers or at most two decimals, and make sure no result can be a division by zero.

## Diagrams

Draw only what a picture explains better than words: usually two to six in a whole course. **Do not write SVG by hand** when one of these fits. These fit their own
text, work in dark mode and on phones, and look like the rest. For every topic ask: are there steps, a cycle, kinds, levels, a schedule or a curve in it? A course with none at all is rare:

```js
import { flow, cycle, tree, stairs, timeline, graph, network } from '../app/draw.js';          // the first argument is a sentence for people who can't see the picture

figure(flow('The six steps of process improvement', ['Assessment', 'Gap analysis', ['Training', true], 'Selection', 'Installation', 'Evaluation']), 'Training comes before you choose tools.')   // 2–8, true = stands out
figure(cycle('A sprint goes round', ['Plan', 'Build', 'Review', 'Improve'], 'Two weeks'))                                         // 3–6, a word in the middle
figure(tree('Kinds of risk', 'Software risks', [['Project', ['schedule', 'budget']], ['Technical', ['design', 'testing']], ['Business', ['market']]]))   // 2–4 kinds
figure(stairs('The CMMI levels', [['Initial', 'chaos, depends on heroes'], ['Managed', 'each project is planned'], ['Defined', 'one way for everybody']]))   // 3–6, lowest first
figure(timeline('FCFS with three processes', [['P1', 0, 24], ['P2', 24, 27], ['P3', 27, 30]], { unit: 'ms' }), 'P2 and P3 wait behind the long P1.')   // 2–12 of [name, from, to]: one row, or a row for each when they overlap (a project plan)
figure(graph('Earned value over time', { y: 'cost', today: 0.5, lines: [
  { name: 'PV (planned)', points: [[0, 0], [0.3, 0.2], [0.5, 0.5], [1, 0.95]] }, { name: 'EV (earned)', main: true, points: [[0, 0], [0.5, 0.35]] }, { name: 'AC (spent)', dashed: true, points: [[0, 0], [0.5, 0.7]] }] }))   // x and y from 0 to 1
figure(network('R1 and R3 are both joined to R2', { R1: [60, 90, 'R1', '10.0.1.0/24'], R2: [200, 20], R3: [340, 90, 'R3', '10.0.3.0/24', true] }, [['R1', 'R2', 'cost 10'], ['R2', 'R3', 'cost 1'], ['R1', 'R3', 'cost 30', { dashed: true }]]), 'R1–R2 costs 10, R2–R3 costs 1, R1–R3 costs 30.')
    // routers, a graph with costs, states of a machine (with { arrow: true }): 2–16 of name: [x, y, text?, line below?, stands out?], x from 0 to 400. The text of a link finds its own place
```

Labels have one to three words. The caption says what to notice, not what the picture is. For a `network()` it also holds the facts, because the AI cannot see the picture. Add a "how to read it" sentence only when it's needed.

## Other kinds of course

- **Programming:** each topic shows the smallest code that works, then the line that is easy to get wrong. `fill` with `code: 'js'` for gaps in code,
  `short` for "write a function". Run every piece of code before it goes on the site.
- **Theory with lists and definitions:** the exact definition, a table against its neighbour, and a hook for every list that is asked in order. More `match` and `fill`.
- **Mathematics and physics:** the formula with each letter and its unit, when to use it, when not to, one full example. A drill for every formula.
- **Not in English:** write in the language of the exam. The menus and buttons stay in English. Arabic and Hebrew: see “Powers” in [content-format.md](content-format.md) and the paragraph after it.
- **Law, medicine, safety:** quote the source exactly and give the slide. No simplifying that changes the meaning.

## Before going to the next chapter

- [ ] I compared every number and definition with the slide it came from.
- [ ] Someone who missed the lecture could answer the past-paper questions from these pages alone.
- [ ] Each hook would be wrong on any other topic, and a student in any country gets it at once.
- [ ] Every answer with several parts has a line for each part.
- [ ] Every list, set of types and row of steps of this chapter is in `lists.js`, and every pair that gets mixed up is in `comparisons.js`.
- [ ] I read each `sum` aloud, and it sounds like a person.
- [ ] `node build.mjs --check` shows no `FIX` and no `ERROR` line for this chapter, except about papers that are not in `exams.js` yet.
