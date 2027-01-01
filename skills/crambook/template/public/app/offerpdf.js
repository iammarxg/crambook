// The box that makes a PDF page by page, and then offers it: to save, to open and print, or to send from a phone. The same for the real papers (desk.js) and for all notes (allnotes.js).
import { h, fill, plural, touch, $ } from './util.js';
import { dialog, toast } from './ui.js';
import { grow } from './motion.js';
import { pdf } from './ink.js';

/** What stands in the address of a picture (data:), as bytes. */
export const bytes = url => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0));
/** work(tell) gives the pages for pdf(), or null to stop. tell(at, of) says which page is being made, and answers false when the student closed the box. */
export async function offerPdf(name, n, work, failed = 'The PDF could not be made. Try again.') {
  const state = h('p', { role: 'status' }, 'Page 1'), buttons = h('div.row.end', h('button.btn.ghost', { onclick: () => made.close() }, 'Cancel')), made = dialog('Save as PDF', h('div.confirm', h('h2', 'Making your PDF'), state, buttons)); let stopped = false; made.addEventListener('close', () => { stopped = true; });
  try {
    const pages = await work(async (at, of = n) => { state.textContent = `Page ${at} of ${of}`; await new Promise(done => setTimeout(done)); return !stopped; }); if (stopped || !pages) return;
    const file = new File(pdf(pages), `${name}.pdf`.replace(/[\\/:*?"<>|]+/g, '-'), { type: 'application/pdf' }), url = URL.createObjectURL(file); setTimeout(() => URL.revokeObjectURL(url), 600e3);
    const shares = touch() && navigator.canShare?.({ files: [file] }), size = file.size < 1e5 ? 'less than 0.1' : (file.size / 1e6).toFixed(1);
    grow($('.confirm', made), () => { $('h2', made).textContent = 'Your PDF is ready'; state.textContent = `${plural(pages.length, 'page')}, ${size} MB.`; fill(buttons, h('button.btn.ghost', { onclick: () => made.close() }, 'Close'),
      shares ? h('button.btn', { onclick: () => navigator.share({ files: [file] }).then(() => made.close()).catch(() => {}) }, 'Save or send') : [touch() ? null : h('a.btn.ghost', { href: url, target: '_blank', rel: 'noopener' }, 'Open to print'), h('a.btn.save', { href: url, download: file.name, onclick: () => setTimeout(() => made.close(), 300) }, 'Save')]); }); $('.btn:not(.ghost)', buttons).focus();
  } catch (e) { console.warn(e); made.close(); toast(failed); }
}
