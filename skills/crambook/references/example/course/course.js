export default {
  id: 'os-example', code: 'OS-101', name: 'Operating Systems', short: '101', exam: 'Final',
  similarity: 'high',
  chapters: [
    { id: 'cpu', title: 'CPU scheduling', blurb: 'Which process gets the CPU next, and how long the others wait.' },
    { id: 'memory', title: 'Main memory', blurb: 'Where a process lives in memory, and how its addresses are translated.' },
    { id: 'together', title: 'Working together', blurb: 'What goes wrong when processes share things.' }
  ],
  papers: [{ id: 'sample', label: 'Sample final' }],
  ask: ['Why does SJF give the lowest waiting time?', 'Give me a new round robin question', 'Give me an address to translate, then check my answer', 'Quiz me on deadlock'],
  credit: 'An invented course that shows what Crambook (crambook.jeddah.dev) makes. The lectures and the past paper were written for this example.'
};
