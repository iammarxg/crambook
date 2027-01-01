// The form of a pull request: the same parts in the same order each time, so that what is new can go straight into CHANGELOG.md. The empty one is .github/PULL_REQUEST_TEMPLATE.md.
/** The headings of CHANGELOG.md, in their order. */
export const KINDS = ['Added', 'Changed', 'Deprecated', 'Removed', 'Fixed', 'Security'];
export const PARTS = ['What is new', 'Kind', 'Why', 'Before and after', 'Tried', 'Who made this', 'Checklist'];
const EMPTY = 'https://github.com/iammarxg/crambook/blob/main/.github/PULL_REQUEST_TEMPLATE.md?plain=1', bold = s => `“${s}”`, PICTURE = /!\[|<img|user-attachments/i;
/** What is ticked in a part. */
const ticked = says => [...says.matchAll(/^\s*[-*] \[x\]\s*(.*)$/gim)].map(m => m[1].trim());

/** What is still missing, as sentences for the author. looks: does the site look different? shown: does the bot show the pictures itself? */
export function missing({ title = '', body = '', looks = false, shown = false }) {
  const text = body.replace(/<!--[\s\S]*?(?:-->|$)/g, '').replace(/\r/g, ''), found = text.split(/^## +/m).slice(1).map(p => { const [name, ...rest] = p.split('\n'); return { name: name.trim(), says: rest.join('\n').trim() }; }), ask = [];
  const says = name => found.find(p => p.name === name)?.says, has = name => says(name) !== undefined, names = found.map(p => p.name).filter(n => PARTS.includes(n));
  const t = title.trim(); if (t.length < 10 || t.length > 90 || !/\s/.test(t) || /^(feat|fix|chore|docs?|refactor|tests?|style|perf|ci|build)(\([^)]*\))?!?:|^\[|^wip\b|[.!]$/i.test(t) || /^\p{Ll}(?!\p{Lu})/u.test(t)) ask.push('The title is one plain sentence about what is new, such as “Notes beside every page”: a capital letter first, no “fix:” in front, no full stop at the end, 90 letters at most.');
  if (names.join() !== PARTS.join()) ask.push(`Use the form, with all its parts in this order: ${PARTS.map(bold).join(', ')}. [The empty form](${EMPTY}) can be copied.`);
  if (says('What is new') === '') ask.push(`Write one plain sentence under ${bold('What is new')}, as a student would say it. It goes into the list of changes.`);
  if (has('Kind') && ticked(says('Kind')).length !== 1) ask.push(`Tick one box under ${bold('Kind')}. Two fit? Then these are two pull requests.`);
  if (says('Why') === '') ask.push(`Write under ${bold('Why')} what went wrong or what was missing, and the number of the issue if there is one.`);
  const look = says('Before and after') ?? text;
  if (!shown && !PICTURE.test(look)) {
    if (looks) ask.push(`The look has changed. Add a picture of it on a computer and one on a phone under ${bold('Before and after')}.`);
    else if (has('Before and after') && !look.replace(/^\|.*$/gm, '').trim()) ask.push(`Add a picture from a computer and one from a phone under ${bold('Before and after')}, or write “Nothing looks different.”`);
  }
  if (says('Tried') === '') ask.push(`Write under ${bold('Tried')} what you did yourself, on which device and browser, and what you could not try.`);
  if (has('Who made this')) {
    const who = ticked(says('Who made this')), alone = who.some(w => /^A person\b/.test(w)), model = says('Who made this').match(/^Model:(.*)$/m)?.[1].trim();
    if (!who.length || (alone && who.length > 1)) ask.push(`Tick under ${bold('Who made this')} the AI assistant that wrote it, or that a person did it alone. An assistant ticks this itself.`);
    else if (!alone && (!model || who.some(w => /^Another\b.*:$/.test(w)))) ask.push(`Write under ${bold('Who made this')} which assistant and which model it was.`);
  }
  if (/^\s*[-*] \[ \]/m.test(says('Checklist') ?? '')) ask.push(`Tick the boxes under ${bold('Checklist')}. Does one not fit? Tick it, and say why under ${bold('Tried')}.`);
  return ask;
}
