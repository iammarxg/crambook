// The forms for issues and pull requests ask the same things in the same words, and know the same AI assistants.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const at = f => readFileSync(new URL('../.github/' + f, import.meta.url), 'utf8').replace(/\r/g, ''), forms = readdirSync(new URL('../.github/ISSUE_TEMPLATE/', import.meta.url)).filter(f => f !== 'config.yml');
test('every issue ends with who wrote it, and the boxes to tick before it is sent', () => {
  assert.deepEqual(forms.sort(), ['fault.yml', 'idea.yml', 'question.yml']); const ends = forms.map(f => at('ISSUE_TEMPLATE/' + f).split('    id: who\n')[1]);
  for (const [i, end] of ends.entries()) { assert.ok(end, forms[i]); assert.equal(end, ends[0], forms[i] + ' ends differently'); }
  assert.match(at('ISSUE_TEMPLATE/config.yml'), /blank_issues_enabled: false/);
});
test('issues and pull requests know the same AI assistants', () => {
  const asked = at('ISSUE_TEMPLATE/fault.yml').match(/Who wrote this[\s\S]*?options:\n((?: {8}- .*\n)+)/)[1].match(/(?<=- ).+/g), boxes = at('PULL_REQUEST_TEMPLATE.md').match(/## Who made this[\s\S]*?(?=\n## )/)[0].match(/(?<=- \[ \] ).+/g).map(b => b.replace(/:$/, ''));
  assert.ok(asked.length > 5); assert.deepEqual(asked, boxes);
});
