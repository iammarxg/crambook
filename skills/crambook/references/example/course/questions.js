import { steps, bullets } from '../app/kit.js';

const tf = (id, topic, q, answer, why, x = {}) => ({ id, type: 'tf', topic, q, answer, why, ...x });
const mcq = (id, topic, q, options, answer, why, x = {}) => ({ id, type: 'mcq', topic, q, options, answer, why, ...x });
const fill = (id, topic, q, text, why, x = {}) => ({ id, type: 'fill', topic, q, text, why, ...x });
const match = (id, topic, q, rows, choices, why, x = {}) => ({ id, type: 'match', topic, q, rows, choices, why, ...x });
const calc = (id, topic, q, parts, s, why, x = {}) => ({ id, type: 'calc', topic, q, parts, steps: steps(s), why, ...x });
const p = (n, marks) => ({ paper: 'sample', n, marks });

export default [
/* ---------- the sample final, in its own words ---------- */
tf('s1-1', 'sjf', 'SJF gives the minimum average waiting time.', true, 'Short processes leave the queue early, so fewer others wait behind each one.', p('Q1.1', 1)),
tf('s1-2', 'fragmentation', 'Paging suffers from external fragmentation.', false, 'Any free frame fits any page, so no piece is too small. Paging has internal fragmentation, in the last page.', p('Q1.2', 1)),
tf('s1-3', 'priority', 'Aging is a solution to starvation.', true, 'The priority rises while a process waits, so every process runs in the end.', p('Q1.3', 1)),
tf('s1-4', 'deadlock', 'Breaking one of the four conditions is enough to prevent deadlock.', true, 'A deadlock needs all four at the same time.', p('Q1.4', 1)),
mcq('s2-1', 'fcfs', 'Short processes waiting behind one long process is called:', ['Aging', 'Convoy effect', 'Starvation', 'Dispatch latency'], 1, 'In starvation a process may never run. In a convoy it runs, only late.', p('Q2.1', 1)),
mcq('s2-2', 'fit', 'Which strategy picks the smallest hole that is big enough?', ['First fit', 'Worst fit', 'Best fit', 'Next fit'], 2, 'Best = the tightest fit, with the smallest leftover.', p('Q2.2', 1)),
mcq('s2-3', 'round-robin', 'With a very large time quantum, round robin behaves like:', ['SJF', 'FCFS', 'Priority scheduling', 'SRTF'], 1, 'Every process finishes in its first slice, so they simply run in order of arrival.', p('Q2.3', 1)),
calc('s3a', 'fcfs', 'Three processes arrive at time 0 in the order P1, P2, P3, with bursts of 10, 4 and 6 ms. Find the average waiting time with FCFS.', [{ label: 'Average waiting time', answer: 8, unit: 'ms' }],
  ['P1 waits 0', 'P2 waits for P1: 10', 'P3 waits for P1 and P2: 10 + 4 = 14', 'Average = (0 + 10 + 14) ÷ 3 = <b>8 ms</b>'], 'If you got 12, you divided by the two that wait. P1 counts too, with 0.', p('Q3a', 3)),
calc('s3b', 'sjf', 'Three processes arrive at time 0 in the order P1, P2, P3, with bursts of 10, 4 and 6 ms. Find the average waiting time with SJF.', [{ label: 'Average waiting time', answer: 4.67, unit: 'ms', tol: 0.04 }],
  ['Sorted by burst: P2 (4), P3 (6), P1 (10)', 'P2 waits 0, P3 waits 4', 'P1 waits 4 + 6 = 10', 'Average = (0 + 4 + 10) ÷ 3 = <b>4.67 ms</b>'], 'If you got 8, you kept the order of the question. That is FCFS.', p('Q3b', 3)),
calc('s4', 'tlb', 'The hit ratio of the TLB is 90%, and a memory access takes 100 ns. Find the effective access time.', [{ label: 'Effective access time', answer: 110, unit: 'ns' }],
  ['Hits: 0.90 × 100 = 90', 'Misses: 0.10 × 200 = 20', 'EAT = 90 + 20 = <b>110 ns</b>'], 'If you got 100, you gave a miss only one memory access. It needs two.', p('Q4', 3)),
calc('s5a', 'fragmentation', 'A process of 10,000 bytes runs on a system with pages of 4,096 bytes. How many bytes are lost to internal fragmentation?', [{ label: 'Internal fragmentation', answer: 2288, unit: 'bytes' }],
  ['Pages: 10,000 ÷ 4,096 = 2.44, rounded up to 3', 'Memory given: 3 × 4,096 = 12,288', 'Lost: 12,288 − 10,000 = <b>2,288 bytes</b>'], 'If you got 1,808, you found the part of the last page that is used, not the part that is lost.', { first: true, ...p('Q5a', 2) }),
calc('s5b', 'paging', 'In the same system, page 2 is in frame 7. What is the physical address of logical address 8,200?', [{ label: 'Physical address', answer: 28680 }],
  ['Page: 8,200 ÷ 4,096 = 2.002, rounded down to 2', 'Offset = 8,200 − 2 × 4,096 = <b>8</b>', 'Physical address = 7 × 4,096 + 8 = <b>28,680</b>'], 'If you got 8,200 again, you multiplied by the page (2) and not by the frame (7).', { first: true, ...p('Q5b', 3) }),
{ id: 's6', type: 'short', topic: 'deadlock', q: 'Name the four conditions for deadlock and explain each one in a sentence.', ...p('Q6', 4),
  model: bullets(['<b>Mutual exclusion</b>: only one process can use the resource at a time.', '<b>Hold and wait</b>: a process keeps what it has while it waits for more.', '<b>No preemption</b>: a resource cannot be taken away by force.', '<b>Circular wait</b>: each process waits for one that the next process holds, in a circle.']),
  points: ['Mutual exclusion, explained', 'Hold and wait, explained', 'No preemption, explained', 'Circular wait, explained'], why: 'The question asks for two things, the name and a sentence, so give both for each condition.' },

/* ---------- more in the same style ---------- */
calc('c-wait', 'criteria', 'A process arrives at 3 ms, has a burst of 6 ms and completes at 17 ms. Find its waiting time.', [{ label: 'Waiting time', answer: 8, unit: 'ms' }],
  ['Turnaround = 17 − 3 = <b>14 ms</b>', 'Waiting = 14 − 6 = <b>8 ms</b>'], 'If you got 11, you started at 0 and forgot that it arrived at 3.', { first: true }),
{ id: 'c-low', type: 'multi', topic: 'criteria', q: 'Which of these should be as low as possible? (choose two)', options: ['Throughput', 'Waiting time', 'CPU utilization', 'Response time'], answer: [1, 3], why: 'Throughput and CPU utilization are the two that should be high.' },
tf('c-response', 'criteria', 'Response time ends when the process is completed.', false, 'It ends at the first reaction. The time until completion is the turnaround.'),
mcq('pre-which', 'preemptive', 'Which algorithm is nonpreemptive?', ['Round robin', 'SRTF', 'FCFS', 'Every one of them can interrupt'], 2, 'Under FCFS a process keeps the CPU until it waits or ends.'),
tf('pre-ready', 'preemptive', 'A nonpreemptive scheduler can stop a process when its time is up.', false, 'Taking the CPU away is exactly what a nonpreemptive scheduler cannot do.'),
mcq('dis-not', 'dispatcher', 'Which of these is not done by the dispatcher?', ['Switching the context', 'Switching to user mode', 'Jumping into the program', 'Choosing the next process'], 3, 'Choosing is the work of the scheduler.'),
fill('dis-fill', 'dispatcher', 'Complete the sentence.', 'The time to stop one process and start another is the dispatch [[latency]].', 'Latency means delay. No useful work is done in this time.'),
fill('fcfs-fill', 'fcfs', 'Complete the sentences.', 'FCFS runs processes in the order of their [[arrival|arriving]]. Short ones stuck behind a long one are the [[convoy|convoy effect]] effect.', 'Think of a line of cars behind one slow lorry.'),
mcq('sjf-problem', 'sjf', 'What is the main problem of SJF?', ['It needs a time quantum', 'The next burst is not known', 'It only works with two processes', 'It has the highest waiting time'], 1, 'The next burst can only be guessed from earlier ones.'),
mcq('sjf-first', 'sjf', 'Bursts are P1 = 8, P2 = 3, P3 = 5 and P4 = 4 ms, all at time 0. When does P3 start under SJF?', ['At 7 ms', 'At 11 ms', 'At 3 ms', 'At 12 ms'], 0, 'Sorted: P2 (3), P4 (4), then P3. It starts at 3 + 4 = 7.'),
tf('srtf-same', 'srtf', 'SRTF is the preemptive version of SJF.', true, 'Both choose the shortest work. Only SRTF may interrupt the running process.'),
mcq('srtf-case', 'srtf', 'P1 has run for 5 of its 9 ms when P2 arrives with a burst of 6 ms. What does SRTF do?', ['P2 runs, because 6 is less than 9', 'P1 goes on, because it has only 4 ms left', 'They take turns until both are done', 'P2 runs, because it is newer'], 1, 'Compare with the time that is left: 9 − 5 = 4, and 4 is less than 6.'),
calc('rr-calc', 'round-robin', 'The time quantum is 3 ms. P1 = 5 ms and P2 = 4 ms arrive at 0, in this order. Find the average waiting time.', [{ label: 'Average waiting time', answer: 4, unit: 'ms' }],
  ['0–3 P1, 3–6 P2, 6–8 P1, 8–9 P2', 'P1 ends at 8 and waits 8 − 5 = 3', 'P2 ends at 9 and waits 9 − 4 = 5', 'Average = (3 + 5) ÷ 2 = <b>4 ms</b>'], 'A process waits each time it is in the queue, not only before its first slice.', { first: true }),
tf('rr-early', 'round-robin', 'A process that ends before its quantum is over keeps the CPU until the quantum ends.', false, 'The next process starts at once, so no time is lost.'),
mcq('pri-high', 'priority', 'Four processes are ready with priorities 4, 2, 7 and 5. Which one runs first in this course?', ['The one with 7', 'The one with 4', 'The one with 5', 'The one with 2'], 3, 'The smallest number is the highest priority.'),
fill('pri-fill', 'priority', 'Write the two terms.', 'A process that never gets the CPU suffers from [[starvation]]. The cure is [[aging|ageing]].', 'Starvation is the problem, aging is the solution.'),
mcq('addr-limit', 'addresses', 'The base is 5,000 and the limit is 800. Which address causes a trap?', ['5,000', '5,799', '5,800', '5,400'], 2, 'Legal addresses are below base + limit = 5,800. The last legal one is 5,799.'),
match('addr-match', 'addresses', 'Match each part with its job.', [['Made by the CPU', 'Logical address'], ['Seen by the memory', 'Physical address'], ['Translates at run time', 'MMU'], ['The size of the process', 'Limit register']], ['Logical address', 'Physical address', 'MMU', 'Limit register', 'Base register'], 'The base register holds where the process starts, so it is the one left over.'),
mcq('fit-worst', 'fit', 'The holes are 40, 120, 70 and 200 KB, in this order. A process needs 65 KB. Where does first fit put it?', ['In the 120 KB hole', 'In the 70 KB hole', 'In the 200 KB hole', 'In the 40 KB hole'], 0, '40 is too small, and 120 is the first that fits. Best fit would take 70.'),
match('fit-match', 'fit', 'Match each strategy with what it takes.', [['The first hole that is big enough', 'First fit'], ['The smallest hole that is big enough', 'Best fit'], ['The largest hole', 'Worst fit']], ['First fit', 'Best fit', 'Worst fit'], 'Best and worst are about the leftover: smallest and largest.'),
mcq('frag-cure', 'fragmentation', 'What does compaction help against?', ['Internal fragmentation', 'External fragmentation', 'Starvation', 'Race conditions'], 1, 'It moves the processes together, so the free pieces become one.'),
fill('page-fill', 'paging', 'Complete the formula.', 'Physical address = [[frame|frame number]] × page size + [[offset]]', 'The page is replaced by its frame. The offset stays as it is.'),
calc('page-calc', 'paging', 'Pages have 512 bytes, and page 3 is in frame 10. Translate logical address 1,700.', [{ label: 'Physical address', answer: 5284 }],
  ['Page: 1,700 ÷ 512 = 3.32, rounded down to 3', 'Offset = 1,700 − 3 × 512 = <b>164</b>', 'Physical address = 10 × 512 + 164 = <b>5,284</b>'], 'If you got 1,700 again, you used the page number and not the frame.', { first: true }),
tf('tlb-miss', 'tlb', 'After a TLB miss, one memory access is enough.', false, 'It takes two: one for the page table, one for the data.'),
mcq('tlb-what', 'tlb', 'What does the TLB store?', ['The most used data', 'Recent page table entries', 'The free frames', 'The ready queue'], 1, 'It is a cache for translations, not for data.'),
{ id: 'race-code', type: 'fill', topic: 'race', q: 'Fill in the two calls that protect the critical section.', code: 'c', text: '[[pthread_mutex_lock]](&lock);\ncount++;\n[[pthread_mutex_unlock]](&lock);', why: 'Lock before the shared data is touched, unlock straight after.' },
mcq('race-lost', 'race', 'Two threads each run count++ once, without a lock. count starts at 5. What can it be at the end?', ['Only 7', '6 or 7', 'Only 6', '5 or 6'], 1, 'If both read 5, both write 6. If one finishes first, it is 7.'),
match('dead-match', 'deadlock', 'Which condition is it?', [['Each one keeps its tool and asks for another', 'Hold and wait'], ['A printer serves one job at a time', 'Mutual exclusion'], ['The system cannot take a file back', 'No preemption'], ['A waits for B, B waits for C, C waits for A', 'Circular wait']], ['Mutual exclusion', 'Hold and wait', 'No preemption', 'Circular wait', 'Starvation'], 'Starvation is not one of the four. A starving process waits for its turn, not for another process.'),
{ id: 'dead-prevent', type: 'short', topic: 'deadlock', q: 'Two programs deadlock because each needs the printer and the scanner. Suggest one way to prevent it and say which condition it breaks.', marks: 2, model: bullets(['<b>Rule</b>: every program asks for the printer first and the scanner second.', '<b>It breaks</b> circular wait: nobody holds the scanner while waiting for the printer.']), points: ['A rule that works, such as a fixed order or taking both at once', 'Names the condition it breaks'], why: 'Taking both at once is also right. That breaks hold and wait.' }
];
