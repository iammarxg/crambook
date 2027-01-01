# Phones and scroll bars

Read this before changing the top bar, tab bar, AI panel, pop-ups, text boxes or anything fixed to an edge. Most students
open the site on an iPhone, where Safari (iOS 26 and 27) floats an **address pill** over the bottom of the page all the
time. While typing, the keyboard, the pill and Safari's ˄ ˅ ✓ bar cover well over half the screen.

## The floating pill

Safari paints the area behind its clock and its pill with a colour it takes from the page. It ignores `theme-color`. Apple
does not document the rules; these were measured on real iPhones up to iOS 27.2:

- **`html` and `body` both have a background colour.** Without one the area turns white, in dark mode too.
- **Bars that belong to an edge touch it, are full width and are solid**: `.top` and `.tabbar` on phones. Safari then carries
  their colour on behind the clock and the pill, so it looks like one surface. A see-through bar gets a blurred strip.
- **A panel that covers the page has a head in the colour of the page** (`--bg`), or there is a strip of another colour behind the clock.
- **Something closed is `display: none`**, not only faded or moved away. iOS 27 keeps the colour of a dark backdrop that
  faded out. To still animate it, use `transition: ..., display .25s allow-discrete` with `@starting-style`, like `.scrim`.
- **Labels stay clear of the pill** with `var(--low)`: the safe area and a little more. Never move the tab bar up by a measured
  gap: the numbers are wrong while the page bounces, and the bar gets stuck half way up the screen.
- **Ask AI is always at the bottom right**: a floating button on a computer, the last button of the tab bar on a phone.
- The height of the tab bar is `var(--tabs)`. Anything that sits above it uses that, and pop-ups use `floor()`.
- **A panel beside the page can always scroll, if only by one pixel** (`.deck-list::before`). Safari ignores `overscroll-behavior` where nothing can scroll, and a swipe in the panel then moves the page behind it. Only an iPad shows that.
- Heights use `svh` or `dvh`, never `vh`: on an iPhone `100vh` is taller than what can be seen.

## The keyboard

In Safari the keyboard does not make the page shorter. A box fixed to the bottom ends up behind it, and no CSS unit knows.
`app/keyboard.js` measures what can be seen. While a text box is in use and the keyboard is up, `html` has the class `keyboard`, with:

| Variable | Meaning |
|---|---|
| `--seen` | height of the part that can be seen |
| `--seen-top` | how far Safari moved it down |
| `--covered` | what is hidden at the bottom: keyboard, pill and ˄ ˅ ✓ bar |

- A new panel or pop-up with a text box needs a `.keyboard` rule beside the others in `style.css`. Give a full-screen panel **padding**,
  not a smaller height, or the page shows through behind the pill.
- Do not put `interactive-widget` in the viewport tag. It only works from iOS 27.3, and there it behaves differently and leaves an empty band
  under the box. Without it every phone does the same thing.
- **A phone on its side** has less than 100 pixels left above the keyboard. Under 150, `html` also has the class `squeezed`: bars and headers go, only the box and its Send button stay. Never give up the button that closes a panel for more room than that.
- **A box can be made while the keyboard is still coming up.** Bring it into sight when the size has changed, not only when it is made or after a fixed time.
- A computer has no such keyboard: a window that gets lower while someone types is not one. `keyboard.js` only believes it on a touch screen.
- Text boxes are at least 16px, or Safari zooms in. Never open the keyboard unasked on a phone: check `touch()` before `focus()`.

## The rest

- On its side, a phone has a notch or the Dynamic Island at the left or right. Use `var(--left)` and `var(--right)` for the sides of anything full width.
- `:hover` goes inside `@media (hover: hover)`. On a phone it stays on after a tap and looks like a chosen answer.
- Things to tap are at least 32px high, and 44px for the main controls. Extra padding with the same negative margin does it without moving anything.
- **Small and large at once.** The narrowest phone is a folding one, 280 wide when shut, and many people make the text larger. So sizes are in `rem`, widths in `@media` in `em`, a row of buttons may wrap, and a long
  word breaks instead of sticking out. An input is `max(16px, 1rem)`: it grows with the text and never gets under what Safari zooms in on.

## What only a real Safari on a phone does

Measured in the simulators of Xcode (iOS 18.3) in December 2026. No test browser on a computer shows any of it. In January 2027 the whole site was tried again in iOS 27.3, on the iPhone SE, 13 Pro Max, 16 and 17 Pro Max and on an iPad.

- **`scrollBy()` on a box moves twice as far.** Set `scrollTop` instead. Otherwise the text that is brought into sight flies past, and correcting it makes the page flicker.
- **A tap makes no click when the page changes under it.** An answer that is written piece by piece blocks Stop and Close. While a finger is on the panel, and 350 ms after, `writer()` in `ai.js` doesn't draw.
- **It scrolls by itself** when the keyboard comes and after each letter, often too far. Look again after its scroll events, but only for a moment, so that a finger can still move the paper.
- **`getBoundingClientRect()` begins at what can be seen**, so `visualViewport.offsetTop` must not be added to it. `seenFrom()` in `keyboard.js` is right on every phone.
- **`innerHeight` changes while the keyboard is coming up.** Measure something that is fixed to both edges.
- **A page that was left is frozen, not closed.** An open database transaction in it blocks the next page. Close the database in `pagehide` (`leave()` in `copy.js`). Use `onClose()` to save the last words. It puts `leave()` last again each time. In Chrome, capture alone does not put a listener first on the window.
- The first letter after a line break has two boxes in `getClientRects()`: the last one is right.

## What only a real Chrome on Android does

Seen in the emulator with Android 17 in January 2027:

- **It ends the browser in the background** when it needs the memory, and what `localStorage` took can be gone, even after a minute. The database has it at once: `copy.js` keeps a second copy there. Tabs take turns reading it at startup. If it takes longer than eight seconds, the page opens and the next visit picks up the changes. To try it: change something, go to the home screen, `adb shell am kill com.android.chrome`, open the site again.
- **A phone with a pen has a fine pointer** (`any-pointer: fine`), but its main pointer is the finger. Ask for `(pointer: fine)`, or it gets the scroll bars of a computer.
- **Sizes have fractions.** `clientHeight` is rounded up, and a sheet that is a quarter of a pixel too tall gets a scroll bar.
- **Only the middle two thirds of an icon are shown**, in a circle. `icon-maskable.png` has more room around the word.
- Back closes what is open (`backCloses()`), and leaves the page only when nothing is.

## The desk: pens, fingers and a resting hand

`desk.js` handles every touch on a real paper itself. The rules, each of them learned the hard way by writing apps:

- **`touch-action: none`** on the paper, and `touchstart` and `touchmove` are cancelled there. Without the second, an iPad turns handwriting into text (Scribble), shows a magnifier or loses the start of quick strokes. Only while typing are they let through, or the keyboard doesn't open.
- **Once a pen was seen, fingers never write**, until the student asks for it. A hand on the glass comes as one or more touches, before or after the pen: a pen that lands ends whatever they were doing, and for half a second after it nothing they do counts.
- **A second finger means zoom.** The line that the first one had begun is thrown away.
- Two-finger tap: undo. Three: redo. Double tap with the hand: closer, and back.
- The side button (`buttons` 2) and the other end of a pen (32) erase. The Apple Pencil's double tap and squeeze don't reach a website.
- `getCoalescedEvents()` has the points between two frames, and `getPredictedEvents()` the next ones: the first makes curves round, the second makes the line catch up with the pen. Both are missing in some browsers.
- While zooming, the pages are only scaled (`transform`); they are laid out again once the fingers lift, to exactly what was seen.
- Typed text is 16px and scaled, or Safari zooms in when it is tapped.
- A Mac's touchpad sends `gesturechange` in Safari, and the wheel with `ctrlKey` in every other browser.

`check_desk.py` does all of this with made-up events. **Try it once with a real pen:** write a sentence with your hand on the glass, zoom in and write small, erase, turn the tablet, reload.

## Scroll bars

- **Never the browser's own bar**, which on Windows is thick, with arrow buttons. The rules at the top of `style.css` cover everything. Do not
  write `scrollbar-width: thin` or `scrollbar-color` on an element: in Chrome and Edge that brings the system bar back.
- **None on a phone.** The rules ask for `(pointer: fine)`, not `any-pointer`: a phone with a pen has a fine pointer too, and showed bars that took up room.
- **Lists beside or above the text show no bar**: they fade at the edge while there is more (`.side`).
- **No bar for a few pixels.** Make it fit. Measure a pop-up (`scrollHeight`) instead of guessing from the number of rows.
- A short page does not scroll, and no page has empty space at its end. A closed menu is `display: none`: hidden any other way it still makes the
  page longer and wider.

## Check it

With `npm run dev` running in the site folder. They can run at the same time:

```
python <skill>/scripts/check_desk.py        # writing on a real paper: finger, pen, hand on the glass, mouse, touchpad
python <skill>/scripts/check_phone.py       # nine screen sizes from 280 to 852 wide, large text, the pill, the keyboard, the notch, in Chrome's and Safari's engines
python <skill>/scripts/check_scroll.py      # every page and pop-up, with scroll bars switched on (test browsers hide them)
```

Add a folder as the second argument, after the address, to get pictures. **Added a panel or text box? Add it to `typing` in `check_phone.py`.**
**Real browsers find what these don't.** If the computer has the Android emulator (`emulator -list-avds`), open the site in its Chrome with Google's own keyboard: `adb reverse tcp:8787 tcp:8787`, then http://127.0.0.1:8787. `adb shell wm size 1600x2560` and `wm density 320` make a tablet of it (`wm size reset` afterwards). On a Mac with Xcode, the iPhone and
iPad simulators have the real Safari. Type a question and a text on a paper there, upright and on the side.

Only a real iPhone shows the real pill and keyboard, so ask the user to try this once after deploying: scroll a topic, open and close
Ask AI, type a question, answer a calculation, switch dark mode. New iOS versions change these rules, so look them up again when something looks off.
