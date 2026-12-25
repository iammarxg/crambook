// Every "list the…" and "what are the types of…" question the exam could ask. Shown on the cram sheet under "List questions".
export default [
  { topic: 'preemptive', q: 'What are the two kinds of CPU schedulers?', items: [['Preemptive', 'can take the CPU away'], ['Nonpreemptive', 'waits until the process lets go']] },
  { topic: 'dispatcher', q: 'List the three steps of the dispatcher in order.', order: true, items: ['Switch the context', 'Switch to user mode', 'Jump into the program'], hook: 'Change the papers, change the rights, go.' },
  { topic: 'fit', q: 'List the three ways to choose a free hole in memory.', items: [['First fit', 'the first one that is big enough'], ['Best fit', 'the smallest one that is big enough'], ['Worst fit', 'the largest one']] },
  { topic: 'fragmentation', q: 'What are the two types of fragmentation?', items: [['Internal', 'lost inside a block that was given out'], ['External', 'free, but in pieces that are too small']] },
  { topic: 'deadlock', q: 'Name the four conditions for deadlock.', asked: ['s6'], items: [['Mutual exclusion', 'one process at a time'], ['Hold and wait', 'keeps one, waits for another'], ['No preemption', 'nobody can take it away'], ['Circular wait', 'each one waits for the next']], hook: '“<b>M</b>y <b>H</b>ouse <b>N</b>ever <b>C</b>leans” itself.' }
];
