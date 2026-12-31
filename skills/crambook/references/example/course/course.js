export default {
  id: 'os-example', code: 'OS-101', name: 'Operating Systems', short: '101', exam: 'Final',
  similarity: 'high',
  chapters: [
    { id: 'cpu', title: 'CPU scheduling', blurb: 'Which process gets the CPU next, and how long the others wait.' },
    { id: 'memory', title: 'Main memory', blurb: 'Where a process lives in memory, and how its addresses are translated.' },
    { id: 'together', title: 'Working together', blurb: 'What goes wrong when processes share things.' }
  ],
  papers: [{ id: 'sample', label: 'Sample final' }],
  named: [
    { id: 'list', label: 'Instructor’s notes', said: 'Instructor’s message', note: 'The topics the instructor’s message lists for the final.', lines: {
      'the scheduling algorithms (FCFS, SJF, SRTF, RR, priority)': ['fcfs', 'sjf', 'srtf', 'round-robin', 'priority'], 'fragmentation': ['fragmentation'], 'paging and the TLB': ['paging', 'tlb'], 'the four conditions of deadlock': ['deadlock'] } },
    { id: 'bold', label: 'In bold', said: 'In bold in the instructor’s message', note: 'What the instructor’s message has in bold.', lines: { 'paging and the TLB': ['paging', 'tlb'] } }
  ],
  ask: ['Why does SJF give the lowest waiting time?', 'Give me a new round robin question', 'Give me an address to translate, then check my answer', 'Quiz me on deadlock'],
  credit: 'An invented course that shows what Crambook (crambook.com) makes. The lectures and the past paper were written for this example.'
};
