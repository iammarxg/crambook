# Motion

Read this before changing anything in `public/app/`, and before adding any control or page.

**The rule: nothing on screen jumps.** When something moves, resizes, appears or goes away because the student did
something, they see it happen, in 150 to 300 ms. The same kind of control moves the same way on every page.

What moves today, how far and how long: the table under "Motion" in [design.md](design.md). A new control copies the row it is most like, with the same time and curve.

## The usual cause of a jump

The element was built again. A new element has no old place, so it cannot slide from there. (The practice tabs once
jumped for this reason while the same control on the cram sheet slid: each tab loaded the whole page again.)

- **Keep the element and change it.** Toggle a class or attribute. Do not call `replaceChildren` on something that
  contains the control being used.
- **A page with tabs or steps gets `update(parts)`** (see `practice.js` and `learn.js`). When only the part after the
  page name in the address changes, `main.js` calls it instead of building the page again. Return `true`, or `'top'`
  to read from the top again. Set tabs with `tabs.set(value)`, so Back and Forward move the pill too.

## What to use

From `app/motion.js`. They respect "reduce motion", and cope with being interrupted.

| What changes | Use |
|---|---|
| New content takes the place of old | `enter(el, { x })`: `x` is `20` when going forward, `-20` going back, `{ y: 8 }` when there is no direction |
| A box gets taller or shorter (an answer, more questions) | `grow(box, change)`, so what is below slides down |
| Things move because the layout changed | `glide([els], change)`. What is hidden by it fades out where it was |
| A box gets narrower or wider with the layout | `stretch(el, change)` |
| A link or button gets other words that can't be known before | `relabel(el, change)`. Without old words, at the first drawing, it only puts them in |
| A number changes | `roll(el, value)` |
| The pointer goes over the rows of a list | `follow(list, 'li')`: one light for all rows, never a `:hover` background that goes on and off in each. Its colour and corners: `.your-list::after` in `style.css`. When keys move a mark too, as in the search, call `light(list, row)` where the mark moves |
| Something that takes up space opens or closes | `show(el, true)` and `show(el, false)`, not `el.hidden` |
| A number beside a word comes, changes or goes | `tally(el, value)`, so its neighbours make room smoothly |
| The words of a button change | both in one `span.either`, and the class `second` on the button. It always has the width of the longer one |
| The whole page changes its look | `together(change)`. It switches off every other animation while it runs, so give a control that should still move its own `view-transition-name`, like the sun and moon |

And in `style.css`:

- Menus, dialogs and floating bars fade and move **both ways**. Closed, they are `display: none`, with
  `transition: ..., display .2s allow-discrete` and `@starting-style`. `display: none` without that makes them vanish at once.
- **Every browser closes differently.** Firefox cannot fade to `display: none` at all: a new pop-up needs a line in the `-moz-appearance` block of `style.css`. Safari and Firefox take a closing `<dialog>` away at once: `ui.js` holds every
  `dialog.box` until it has moved out. `check_motion.py` also closes a window and a menu in those two.
- Arrows turn with `var(--turn)`, back as well as forward. Selected states fade (`background-color`, `color`).
- A transition belongs on the element's normal rule, not only on the rule for its "on" state. Otherwise it only
  works in one direction.
- Two quick clicks end in the last state, without an error or a stuck class. `show()`, `grow()` and `together()` do this already. With `element.animate()` of your own, cancel the old one first.
- **Chosen words never get bolder where they can wrap or push something.** Colour and background say it, or `-webkit-text-stroke`, which keeps their width.
- Do not remove a control to turn it off. Dim it and set `inert`, so its neighbours stay where they are.

## What not to do

No movement that the student did not cause, no fading in on scroll, no bouncing cards, nothing over 300 ms except the
flashcard turning. Nothing may animate when the page first loads: `first_look` in `check_use.py` watches the first frames.

## Check it

With `npm run dev` running in the site folder:

```
python <skill>/scripts/check_motion.py
```

It uses every control in a real browser, records each frame and lists what jumped, with the reason: *was rebuilt*,
*popped in*, *jumped*, *vanished at once*. It must end with "N of N movements are smooth". **Added a control? Add a line for it in the
script.** Then look at it yourself as well: smooth is not the same as good.
