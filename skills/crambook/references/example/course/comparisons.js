// Every "compare X and Y" question the exam could ask. Shown on the cram sheet under "Comparisons".
export default [
  { topic: 'preemptive', q: 'Compare preemptive and nonpreemptive scheduling.', sides: ['Preemptive', 'Nonpreemptive'], rows: [['Can the CPU be taken away?', 'yes, at any moment', 'no, only when the process waits or ends'], ['Examples', 'round robin, SRTF', 'FCFS']] },
  { topic: 'dispatcher', q: 'What is the difference between the scheduler and the dispatcher?', sides: ['Scheduler', 'Dispatcher'], rows: [['Job', 'chooses the next process', 'gives it the CPU'], ['When', 'first', 'after the choice']] },
  { topic: 'fit', q: 'Compare first fit, best fit and worst fit.', sides: ['First fit', 'Best fit', 'Worst fit'], rows: [['Takes', 'the first hole that is big enough', 'the smallest one that is big enough', 'the largest one'], ['Has to look at', 'holes until one fits', 'all holes', 'all holes']] },
  { topic: 'fragmentation', q: 'Compare internal and external fragmentation.', sides: ['Internal', 'External'], rows: [['Where the loss is', 'inside the memory a process got', 'between the processes'], ['With paging', 'yes, in the last page', 'no'], ['What helps', 'smaller pages', 'compaction']], same: 'Memory that nobody can use.', hook: '<b>In</b>ternal is <b>in</b>side.' }
];
