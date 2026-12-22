import { steps } from '../app/kit.js';
const n = x => x.toLocaleString('en-US', { maximumFractionDigits: 2 }), round = x => Math.round(x * 100) / 100;
const sum = list => list.reduce((a, b) => a + b, 0);

/** Three processes with different bursts, all at time 0. */
const three = r => { const a = r.int(8, 15), b = r.int(2, 7); let c = r.int(2, 7); if (c === b) c = b === 7 ? 6 : b + 1; return r.pick([[a, b, c], [b, a, c], [a, c, b]]); };
const story = bursts => `Three processes arrive at time 0 in the order P1, P2, P3, with bursts of ${bursts[0]}, ${bursts[1]} and ${bursts[2]} ms.`;
/** Waiting times for an order of [name, burst], as steps. */
function waits(order) {
  const [a, b, c] = order, w = [0, a[1], a[1] + b[1]], avg = sum(w) / 3;
  return { avg: round(avg), steps: [`${a[0]} waits 0`, `${b[0]} waits for ${a[0]}: ${w[1]}`, `${c[0]} waits for both: ${a[1]} + ${b[1]} = ${w[2]}`, `Average = (0 + ${w[1]} + ${w[2]}) ÷ 3 = <b>${n(avg)} ms</b>`] };
}

export default [
{
  id: 'fcfs', topic: 'fcfs', title: 'FCFS waiting time', blurb: 'In order of arrival',
  make(r) { const bursts = three(r), x = waits(bursts.map((b, i) => ['P' + (i + 1), b])); return { q: `${story(bursts)} Find the average waiting time with FCFS.`, parts: [{ label: 'Average waiting time', answer: x.avg, unit: 'ms', tol: 0.04 }], steps: steps(x.steps) }; }
},
{
  id: 'sjf', topic: 'sjf', title: 'SJF waiting time', blurb: 'Sort first, then add',
  make(r) {
    const bursts = three(r), order = bursts.map((b, i) => ['P' + (i + 1), b]).sort((a, b) => a[1] - b[1]), x = waits(order);
    return { q: `${story(bursts)} Find the average waiting time with SJF.`, parts: [{ label: 'Average waiting time', answer: x.avg, unit: 'ms', tol: 0.04 }], steps: steps([`Sorted by burst: ${order.map(([p, b]) => `${p} (${b})`).join(', ')}`, ...x.steps]) };
  }
},
{
  id: 'round-robin', topic: 'round-robin', title: 'Round robin', blurb: 'Draw the time line, then subtract',
  make(r) {
    const q = r.int(2, 5), bursts = [r.int(3, 9), r.int(2, 8), r.int(3, 9)], left = [...bursts], end = [], line = []; let t = 0;
    while (left.some(x => x > 0)) left.forEach((x, i) => { if (x <= 0) return; const run = Math.min(q, x); line.push(`${t}–${t + run} P${i + 1}`); t += run; left[i] -= run; if (!left[i]) end[i] = t; });
    const w = end.map((e, i) => e - bursts[i]), avg = sum(w) / 3;
    return { q: `The time quantum is ${q} ms. ${story(bursts)} Find the average waiting time with round robin.`, first: true, parts: [{ label: 'Average waiting time', answer: round(avg), unit: 'ms', tol: 0.04 }],
      steps: steps([line.join(', '), ...w.map((x, i) => `P${i + 1} ends at ${end[i]} and waits ${end[i]} − ${bursts[i]} = ${x}`), `Average = (${w.join(' + ')}) ÷ 3 = <b>${n(avg)} ms</b>`]) };
  }
},
{
  id: 'fragmentation', topic: 'fragmentation', title: 'Internal fragmentation', blurb: 'Pages first, rounded up',
  make(r) {
    const page = r.pick([1024, 2048, 4096]), size = r.int(5000, 20000, 100), pages = Math.ceil(size / page), given = pages * page;
    return { q: `A process of ${n(size)} bytes runs on a system with pages of ${n(page)} bytes. How many bytes are lost to internal fragmentation?`, first: true, parts: [{ label: 'Internal fragmentation', answer: given - size, unit: 'bytes' }],
      steps: steps([`Pages: ${n(size)} ÷ ${n(page)} = ${n(size / page)}, rounded up to ${pages}`, `Memory given: ${pages} × ${n(page)} = ${n(given)}`, `Lost: ${n(given)} − ${n(size)} = <b>${n(given - size)} bytes</b>`]) };
  }
},
{
  id: 'paging', topic: 'paging', title: 'Address translation', blurb: 'Page, offset, frame',
  make(r) {
    const size = r.pick([512, 1024, 2048]), page = r.int(1, 6), offset = r.int(20, 480, 4), frame = page + r.int(2, 9), address = page * size + offset;
    return { q: `Pages have ${n(size)} bytes, and page ${page} is in frame ${frame}. Find the physical address of logical address ${n(address)}.`, first: true, parts: [{ label: 'Physical address', answer: frame * size + offset, tol: 0.4 }],
      steps: steps([`Page: ${n(address)} ÷ ${n(size)} = ${n(address / size)}, rounded down to ${page}`, `Offset = ${n(address)} − ${page} × ${n(size)} = <b>${offset}</b>`, `Physical address = ${frame} × ${n(size)} + ${offset} = <b>${n(frame * size + offset)}</b>`]) };
  }
},
{
  id: 'tlb', topic: 'tlb', title: 'Effective access time', blurb: 'One access for a hit, two for a miss',
  make(r) {
    const h = r.int(60, 95, 5), m = r.int(20, 200, 20), hit = h * m / 100, miss = (100 - h) * 2 * m / 100;
    return { q: `The hit ratio of the TLB is ${h}%, and a memory access takes ${m} ns. Find the effective access time.`, parts: [{ label: 'Effective access time', answer: round(hit + miss), unit: 'ns' }],
      steps: steps([`Hits: ${n(h / 100)} × ${m} = ${n(hit)}`, `Misses: ${n((100 - h) / 100)} × ${2 * m} = ${n(miss)}`, `EAT = ${n(hit)} + ${n(miss)} = <b>${n(hit + miss)} ns</b>`]) };
  }
}
];
