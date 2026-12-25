import { frac, formula, table, steps, note, trap, code, slot, figure } from '../app/kit.js';
import { flow, cycle, stairs, timeline } from '../app/draw.js';

export default [
/* ---------- CPU scheduling ---------- */
{
  id: 'criteria', ch: 'cpu', level: 'must', title: 'How a scheduler is judged',
  sum: 'Five numbers say how good a schedule is. Two should be high, three should be low.',
  body: `${table(['Measure', 'What it tells you', 'Want'], [
  ['CPU utilization', 'How busy the CPU is', 'High'],
  ['Throughput', 'Processes finished per second', 'High'],
  ['Turnaround time', 'From arrival to completion', 'Low'],
  ['Waiting time', 'Time spent in the ready queue', 'Low'],
  ['Response time', 'From arrival to the first reaction', 'Low']])}
${formula('Turnaround = completion − arrival<br>Waiting = turnaround − burst')}
<p><b>Example.</b> A process arrives at 2, needs the CPU for 5 ms and finishes at 12.</p>
${steps(['Turnaround = 12 − 2 = <b>10 ms</b>', 'Waiting = 10 − 5 = <b>5 ms</b>'])}
${trap('Turnaround starts at the <b>arrival</b>, not at 0. This only shows when a process arrives late.')}`,
  keys: ['High: CPU utilization and throughput.', 'Low: turnaround, waiting and response time.', 'Waiting = turnaround − burst.'],
  first: { missing: 'turnaround', spot: 'The question gives arrival, burst and completion. It does not give the <b>turnaround</b>.', from: 'With the numbers above:',
    steps: [[`${slot('Turnaround')} = completion − arrival`, '12 − 2 = 10 ms']], into: [`Waiting = ${slot('turnaround')} − burst`, '10 − 5 = 5 ms'] },
  hook: 'A restaurant wants a <b>busy</b> kitchen and <b>many</b> meals served. The guest wants a short wait, a quick hello, and to leave on time.',
  terms: [['Throughput', 'Processes finished per time unit'], ['Turnaround time', 'From arrival to completion'], ['Waiting time', 'Time in the ready queue'], ['Response time', 'From arrival to the first reaction']],
  src: 'Lecture 1, slides 2–3; Sample final Q3'
},
{
  id: 'preemptive', ch: 'cpu', level: 'likely', title: 'Preemptive and nonpreemptive',
  sum: 'A preemptive scheduler may take the CPU away. A nonpreemptive one waits until the process lets go.',
  body: `<p>The scheduler can decide at four moments. The first two happen because the process itself stops.</p>
${table(['Moment', 'The process goes', 'Used by'], [
  ['It waits for something', 'running → waiting', 'both kinds'],
  ['It ends', 'running → terminated', 'both kinds'],
  ['Its time is up', 'running → ready', 'preemptive only'],
  ['Another one becomes ready', 'waiting → ready', 'preemptive only']])}
<p><b>Example.</b> A film is being converted while you type. A preemptive system stops the conversion for a moment, so each key appears at once. A nonpreemptive one shows your text when the film is done.</p>
<p>FCFS is nonpreemptive. Round robin and SRTF are preemptive.</p>`,
  keys: ['Preemptive: the system can take the CPU away.', 'Nonpreemptive: only when the process waits or ends.', 'Round robin and SRTF are preemptive.'],
  hook: '<b>Preempt</b> means to take something first. Nonpreemptive: your friend plays until the game is over. Preemptive: a parent can take the phone at any moment.',
  terms: [['Preemptive', 'The CPU can be taken from a running process'], ['Nonpreemptive', 'A process keeps the CPU until it waits or ends']],
  src: 'Lecture 1, slides 4–5'
},
{
  id: 'dispatcher', ch: 'cpu', level: 'likely', title: 'Scheduler and dispatcher',
  sum: 'The scheduler chooses the next process. The dispatcher hands it the CPU.',
  body: `<p>After the choice is made, the dispatcher does three things in order:</p>
${figure(flow('The work of the dispatcher: switch the context, switch to user mode, jump to the program', ['Switch context', 'Switch to user mode', 'Jump into the program']), 'No useful work is done during these steps.')}
<p>The time from stopping one process to starting the next is the <b>dispatch latency</b>.</p>
<p><b>Example.</b> A switch takes 1 ms, and each process then runs for 9 ms. One tenth of the time is lost to switching.</p>`,
  keys: ['Scheduler = chooses. Dispatcher = hands over.', 'Dispatcher: context, user mode, jump.', 'Dispatch latency = stop one, start the next.'],
  hook: 'The teacher calls a name (<b>scheduler</b>). The student still has to walk to the board (<b>dispatcher</b>), and that walk costs time.',
  terms: [['Dispatcher', 'Gives the CPU to the chosen process'], ['Dispatch latency', 'Time to stop one process and start another']],
  src: 'Lecture 1, slide 6'
},
{
  id: 'fcfs', ch: 'cpu', level: 'must', title: 'First come, first served (FCFS)',
  sum: 'Processes run in the order they arrive, so one long process holds up everybody behind it.',
  body: `<p><mark>Short processes stuck behind one long process</mark> are called the <b>convoy effect</b>.</p>
<p><b>Example.</b> P1 = 18 ms, P2 = 3 ms and P3 = 6 ms all arrive at 0, in this order.</p>
${figure(timeline('FCFS schedule: P1 from 0 to 18, P2 to 21, P3 to 27', [['P1', 0, 18], ['P2', 18, 21], ['P3', 21, 27]], { unit: 'ms' }), 'Each process waits for all the ones before it.')}
${steps(['P1 starts at 0, so it waits 0', 'P2 waits for P1: 18', 'P3 waits for P1 and P2: 18 + 3 = 21', 'Average waiting = (0 + 18 + 21) ÷ 3 = <b>13 ms</b>'])}
<p>In the order P2, P3, P1 the average is (0 + 3 + 9) ÷ 3 = 4 ms. Same work, a third of the waiting.</p>
${trap('The average is divided by the number of <b>processes</b>, not by the total time. The first one counts too, with a wait of 0.')}`,
  keys: ['Runs in order of arrival, nonpreemptive.', 'Waiting = the sum of the bursts before it.', 'Convoy effect: short ones stuck behind a long one.'],
  eqs: [['Waiting = start − arrival', 'when all arrive at 0: the sum of the bursts before it'], 'Average waiting = Σ waiting ÷ number of processes'],
  hook: 'One slow truck on a narrow road, and ten fast cars behind it. That line of cars is the <b>convoy</b>.',
  terms: [['FCFS', 'Processes run in order of arrival'], ['Convoy effect', 'Short processes wait behind a long one']],
  src: 'Lecture 2, slides 1–3; Sample final Q2.1, Q3a', drill: 'fcfs'
},
{
  id: 'sjf', ch: 'cpu', level: 'must', title: 'Shortest job first (SJF)',
  sum: 'The process with the shortest burst runs next. No other order gives a lower average waiting time.',
  body: `<p><mark>SJF gives the minimum average waiting time.</mark> The problem: nobody knows the next burst for sure, so the system has to guess it from earlier ones.</p>
<p><b>Example.</b> P1 = 7 ms, P2 = 9 ms, P3 = 4 ms and P4 = 2 ms, all at 0. First sort them: P4, P3, P1, P2.</p>
${figure(timeline('SJF schedule: P4 to 2, P3 to 6, P1 to 13, P2 to 22', [['P4', 0, 2], ['P3', 2, 6], ['P1', 6, 13], ['P2', 13, 22]], { unit: 'ms' }), 'The longest process comes last, where nobody waits for it.')}
${steps(['P4 waits 0, P3 waits 2', 'P1 waits 2 + 4 = 6', 'P2 waits 2 + 4 + 7 = 13', 'Average waiting = (0 + 2 + 6 + 13) ÷ 4 = <b>5.25 ms</b>'])}
${trap('Write the sorted order first. If you keep the order of the question, you have solved FCFS.')}`,
  keys: ['Shortest burst first.', 'Lowest average waiting time of all.', 'The next burst can only be guessed.'],
  eqs: [['Waiting = start − arrival', 'sort by burst first, then add the bursts before it'], 'Average waiting = Σ waiting ÷ number of processes'],
  hook: 'At the copy machine you let the person with <b>one page</b> go first. You lose a second, they save ten minutes.',
  terms: [['SJF', 'The shortest next burst runs first']],
  src: 'Lecture 2, slides 4–6; Sample final Q1.1, Q3b', drill: 'sjf'
},
{
  id: 'srtf', ch: 'cpu', level: 'likely', title: 'Shortest remaining time first (SRTF)',
  sum: 'SRTF is SJF that may interrupt: a new process with less work left takes the CPU.',
  body: `<p>At every arrival, compare the <b>new burst</b> with the time the running process <b>still needs</b>. The smaller one runs.</p>
<p><b>Example.</b> P1 arrives at 0 and needs 8 ms. P2 arrives at 2 and needs 3 ms.</p>
${figure(timeline('SRTF schedule: P1 to 2, P2 to 5, P1 to 11', [['P1', 0, 2], ['P2', 2, 5], ['P1', 5, 11]], { unit: 'ms' }), 'P1 is cut into two parts.')}
${steps(['At 2, P1 still needs 8 − 2 = 6 ms and P2 needs 3 ms, so P2 runs', 'P2 ends at 2 + 3 = 5, and P1 goes on', 'P1 waited 5 − 2 = <b>3 ms</b>, and P2 waited <b>0 ms</b>'])}
${trap('Compare with the time that is <b>left</b> (6), not with the whole burst (8).')}`,
  keys: ['SRTF = preemptive SJF.', 'Decide again at every arrival.', 'Compare the new burst with the remaining time.'],
  hook: 'The <b>R</b> is the difference: SJ<b>F</b> asks “how long is it?”, S<b>R</b>TF asks “how much <b>r</b>emains?”.',
  terms: [['SRTF', 'Preemptive SJF: the least remaining time runs']],
  src: 'Lecture 2, slide 7'
},
{
  id: 'round-robin', ch: 'cpu', level: 'must', title: 'Round robin (RR)',
  sum: 'Everybody gets the CPU for one short time slice, then goes to the back of the queue.',
  body: `<p>The slice is the <b>time quantum</b> q. Its size decides everything:</p>
${table(['Quantum', 'What happens'], [['Very large', '<mark>Round robin becomes FCFS</mark>'], ['Very small', 'Most of the time goes to context switches'], ['Good', 'Much longer than a switch, a little longer than most bursts']])}
<p><b>Example.</b> q = 4 ms. P1 = 6, P2 = 3 and P3 = 5 ms, all at 0.</p>
${figure(timeline('Round robin with a quantum of 4: P1, P2, P3, P1, P3', [['P1', 0, 4], ['P2', 4, 7], ['P3', 7, 11], ['P1', 11, 13], ['P3', 13, 14]], { unit: 'ms' }), 'P2 needs only 3 ms, so it gives the CPU back early.')}
${steps(['P1 ends at 13 and waits 13 − 6 = 7', 'P2 ends at 7 and waits 7 − 3 = 4', 'P3 ends at 14 and waits 14 − 5 = 9', 'Average waiting = (7 + 4 + 9) ÷ 3 = <b>6.67 ms</b>'])}
${trap('A process that finishes early does <b>not</b> use up its quantum. The next one starts at once.')}`,
  keys: ['Quantum over → back of the queue.', 'Huge quantum = FCFS. Tiny quantum = only switching.', 'Waiting = completion − burst, when all arrive at 0.'],
  eqs: [['Waiting = completion − arrival − burst', 'the end of its last slice is its completion'], 'Average waiting = Σ waiting ÷ number of processes'],
  first: { missing: 'completion', spot: 'The question gives bursts and a quantum. The formula needs the <b>completion</b> of each process, and that is only in the time line.', from: 'For P1 in the example:',
    steps: [['Draw the time line, slice by slice', '0–4 P1, 4–7 P2, 7–11 P3, 11–13 P1, 13–14 P3'], [`${slot('Completion')} = end of the last slice`, 'P1 ends at 13']], into: [`Waiting = ${slot('completion')} − arrival − burst`, '13 − 0 − 6 = 7 ms'] },
  hook: 'One game controller, five friends, two minutes each. Two hours each, and it is just <b>a queue</b> again.',
  terms: [['Time quantum', 'The slice of CPU time one process gets'], ['Round robin', 'One quantum each, then back in the queue']],
  src: 'Lecture 2, slides 8–10; Sample final Q2.3', drill: 'round-robin'
},
{
  id: 'priority', ch: 'cpu', level: 'must', title: 'Priority, starvation and aging',
  sum: 'The most important process runs first. Aging makes sure that the others get a turn too.',
  body: `<p>In this course the <b>smallest</b> number is the highest priority.</p>
<p><b>Example.</b> P1 (priority 3), P2 (priority 1) and P3 (priority 2) are ready. They run in the order P2, P3, P1.</p>
<p>If important processes keep arriving, an unimportant one may never run. That is <b>starvation</b>. <mark>Aging solves starvation</mark>: the longer a process waits, the higher its priority becomes.</p>
${steps(['A process waits with priority 9', 'Every minute of waiting takes 1 off its number', 'After 8 minutes it has 9 − 8 = <b>1</b>, the highest priority, so it runs'])}`,
  keys: ['Smallest number = highest priority.', 'Starvation: a process may never run.', 'Aging: waiting raises the priority.'],
  hook: 'With <b>age</b> comes respect: <b>ag</b>ing moves the old ones to the front.',
  terms: [['Starvation', 'A low-priority process never gets the CPU'], ['Aging', 'Priority rises with waiting time']],
  src: 'Lecture 2, slides 11–12; Sample final Q1.3'
},
/* ---------- Main memory ---------- */
{
  id: 'addresses', ch: 'memory', level: 'likely', title: 'Logical and physical addresses',
  sum: 'The program uses logical addresses. The MMU turns each one into a physical address while it runs.',
  body: `${table(['Address', 'Made by', 'Seen by'], [['Logical (virtual)', 'the CPU', 'the program'], ['Physical', 'the MMU', 'the memory']])}
<p>In the simplest system two registers protect the memory. The <b>base</b> is the first address of the process, and the <b>limit</b> is its size.</p>
<p><b>Example.</b> Base 3,000 and limit 1,200. Legal addresses go from 3,000 to 4,199. An access to 4,200 is a trap to the operating system.</p>
${trap('The first address <b>outside</b> is base + limit. The last legal one is one less.')}`,
  keys: ['Logical: made by the CPU. Physical: seen by memory.', 'The MMU translates at run time.', 'Legal: base ≤ address < base + limit.'],
  hook: 'Logical is a <b>name</b> in your phone, physical is the real <b>number</b>. The phone changes one into the other at every call: that is the <b>MMU</b>.',
  terms: [['Logical address', 'Made by the CPU, also called virtual'], ['Physical address', 'The real place in memory'], ['MMU', 'Translates logical to physical at run time']],
  src: 'Lecture 3, slides 1–2'
},
{
  id: 'fit', ch: 'memory', level: 'must', title: 'First fit, best fit and worst fit',
  sum: 'Three ways to choose a free hole: the first that fits, the tightest, or the largest.',
  body: `<p><b>Example.</b> The free holes are 100, 60, 250 and 90 KB, in this order. A process needs 80 KB.</p>
${table(['Strategy', 'Takes', 'Here', 'Left over'], [
  ['First fit', 'the first hole that is big enough', '100 KB', '20 KB'],
  ['Best fit', '<mark>the smallest hole that is big enough</mark>', '90 KB', '10 KB'],
  ['Worst fit', 'the largest hole', '250 KB', '170 KB']])}
<p>First fit and best fit use the memory better than worst fit. First fit is the fastest, because it can stop searching early.</p>
${trap('Best fit is not the smallest hole. It is the smallest one that is <b>big enough</b>. Here 60 KB is smaller, but the process does not fit in it.')}`,
  keys: ['First fit: stop at the first that fits.', 'Best fit: smallest leftover.', 'Worst fit: largest leftover, and usually the worst choice.'],
  hook: 'Parking a car: <b>first</b> free space you see, the <b>tightest</b> space you still fit in, or the <b>bus</b> space.',
  terms: [['First fit', 'The first hole that is big enough'], ['Best fit', 'The smallest hole that is big enough'], ['Worst fit', 'The largest hole']],
  src: 'Lecture 3, slides 3–4; Sample final Q2.2'
},
{
  id: 'fragmentation', ch: 'memory', level: 'must', title: 'Internal and external fragmentation',
  sum: 'Internal is waste inside a block. External is free memory in pieces that are too small.',
  body: `${table(['Internal', 'External'], [['Inside the memory a process got', 'Between the processes'], ['Paging has it, in the last page', '<mark>Paging does not have it</mark>'], ['Smaller pages waste less', 'Compaction moves the pieces together']])}
${formula('Internal fragmentation = pages × page size − process size', 'pages = process size ÷ page size, rounded up')}
<p><b>Example.</b> Pages of 2,048 bytes and a process of 9,000 bytes.</p>
${steps(['Pages: 9,000 ÷ 2,048 = 4.39, rounded up to <b>5</b>', 'Memory given: 5 × 2,048 = 10,240 bytes', 'Internal fragmentation = 10,240 − 9,000 = <b>1,240 bytes</b>'])}
${trap('Round the pages <b>up</b>. Four pages hold only 8,192 bytes, so the end of the process needs a fifth.')}`,
  keys: ['Internal: unused space inside the last page.', 'External: enough free memory, but in pieces.', 'Paging: only internal. Compaction: against external.'],
  eqs: [['Pages = process size ÷ page size', 'rounded up'], 'Internal fragmentation = pages × page size − process size'],
  first: { missing: 'pages', spot: 'The question gives the process size and the page size. It does not say how many <b>pages</b> are used.', from: 'With the numbers above:',
    steps: [[`${slot('Pages')} = process size ÷ page size, rounded up`, '9,000 ÷ 2,048 = 4.39, so 5']], into: [`Internal fragmentation = ${slot('pages')} × page size − process size`, '5 × 2,048 − 9,000 = 1,240 bytes'] },
  hook: 'Eggs come in boxes of six. Buy seven, and five places <b>in</b> the second box stay empty: <b>in</b>ternal.',
  terms: [['Internal fragmentation', 'Unused space inside the given memory'], ['External fragmentation', 'Free memory in pieces that are too small'], ['Compaction', 'Moves processes together to join the free pieces']],
  src: 'Lecture 3, slides 5–6; Sample final Q1.2, Q5a', drill: 'fragmentation'
},
{
  id: 'paging', ch: 'memory', level: 'must', title: 'Paging and address translation',
  sum: 'Split the address into a page and an offset. Swap the page for its frame, and keep the offset.',
  body: `<p>A process is cut into <b>pages</b>, and memory into <b>frames</b> of the same size. The page table says which frame holds each page.</p>
${formula('<mark>Physical address = frame × page size + offset</mark>')}
<p><b>Example.</b> Pages of 1,024 bytes. Page 2 is in frame 6. Translate logical address 2,500.</p>
${steps(['Page: 2,500 ÷ 1,024 = 2.44, rounded down to <b>2</b>', 'Offset = 2,500 − 2 × 1,024 = <b>452</b>', 'The page table gives frame 6', 'Physical address = 6 × 1,024 + 452 = <b>6,596</b>'])}
${trap('Multiply the <b>frame</b>, not the page. With the page you only get the logical address back.')}`,
  keys: ['Page = address ÷ page size, rounded down.', 'Offset = what is left over.', 'Physical = frame × page size + offset.'],
  eqs: [['Page = logical address ÷ page size', 'rounded down'], 'Offset = logical address − page × page size', 'Physical address = frame × page size + offset'],
  first: { missing: 'offset', spot: 'The question gives a logical address, the page size and a frame. It does not give the <b>offset</b>.', from: 'With the numbers above:',
    steps: [['Page = logical address ÷ page size, rounded down', '2,500 ÷ 1,024 = 2.44, so 2'], [`${slot('Offset')} = logical address − page × page size`, '2,500 − 2 × 1,024 = 452']], into: [`Physical address = frame × page size + ${slot('offset')}`, '6 × 1,024 + 452 = 6,596'] },
  hook: 'Moving a book to another shelf: the <b>shelf</b> number changes (page → frame), the book is still the fifth <b>on it</b> (offset).',
  terms: [['Page', 'A block of a process'], ['Frame', 'A block of memory, as big as a page'], ['Offset', 'The place inside the page'], ['Page table', 'Says which frame holds each page']],
  src: 'Lecture 3, slides 7–9; Sample final Q5b', drill: 'paging'
},
{
  id: 'tlb', ch: 'memory', level: 'must', title: 'The TLB and effective access time',
  sum: 'The TLB remembers recent translations. A hit costs one memory access, a miss costs two.',
  body: `<p>The page table is itself in memory. Without help, each access needs two: one for the table and one for the data. The <b>TLB</b> is a small, fast cache that saves the first.</p>
${formula('<mark>EAT = h × m + (1 − h) × 2m</mark>', 'h = hit ratio, m = time of one memory access')}
<p><b>Example.</b> 80% hits, and a memory access takes 50 ns.</p>
${steps(['Hits: 0.80 × 50 = 40', 'Misses: 0.20 × 100 = 20', 'EAT = 40 + 20 = <b>60 ns</b>'])}
${trap('The misses are the <b>rest</b>: 1 − 0.80 = 0.20. And each miss costs 2 × 50 = 100 ns, not 50.')}
${note('This course ignores the time of the TLB itself. If a question gives it, add it to every access.')}`,
  keys: ['TLB = cache for page table entries.', 'Hit: m. Miss: 2m.', 'EAT = h × m + (1 − h) × 2m.'],
  hook: 'The TLB is what you know <b>by heart</b>. If the number is not in your head, you look it up first, then call: two steps.',
  terms: [['TLB', 'Small, fast cache of page table entries'], ['Hit ratio', 'Share of the accesses found in the TLB'], ['Effective access time', 'Average time of a memory access']],
  src: 'Lecture 3, slides 10–11; Sample final Q4', drill: 'tlb'
},
/* ---------- Working together ---------- */
{
  id: 'race', ch: 'together', level: 'likely', title: 'Race conditions and locks',
  sum: 'When two threads change the same data at once, the result depends on luck. A lock lets one in at a time.',
  body: `<p><code>count++</code> looks like one step, but the CPU does three: read, add, write. Two threads can both read 5 and both write 6. One of the two additions is lost.</p>
${code(`pthread_mutex_lock(&lock);
// the critical section
count++;
pthread_mutex_unlock(&lock);`, 'c')}
<p>The code between lock and unlock is the <b>critical section</b>. While one thread is inside, the others wait.</p>
${trap('Every thread that uses <code>count</code> must take the <b>same</b> lock. One that does not breaks the protection for all.')}`,
  keys: ['Race condition: the result depends on the timing.', 'Critical section: code that uses shared data.', 'A lock (mutex) lets in one thread at a time.'],
  hook: 'One toilet, one <b>key</b>: take the key, go in, bring it back. Forget to bring it back, and nobody ever gets in.',
  terms: [['Race condition', 'The result depends on who is faster'], ['Critical section', 'Code that uses shared data'], ['Mutex', 'A lock that one thread can hold']],
  src: 'Lecture 4, slides 1–3'
},
{
  id: 'deadlock', ch: 'together', level: 'must', title: 'Deadlock and its four conditions',
  sum: 'In a deadlock each process waits for something another one holds, so nothing ever moves again.',
  body: `<p>It needs <mark>all four conditions at the same time</mark>:</p>
${table(['Condition', 'Meaning', 'At a crossroads'], [
  ['<mark>Mutual exclusion</mark>', 'Only one can use the resource', 'One car per piece of road'],
  ['<mark>Hold and wait</mark>', 'It holds one and waits for another', 'Each car stands on one piece and wants the next'],
  ['<mark>No preemption</mark>', 'Nobody can take it away', 'No car can be lifted off'],
  ['<mark>Circular wait</mark>', 'They wait in a circle', 'Each car waits for the one in front']])}
${figure(cycle('Circular wait: P1 holds the printer and wants the scanner, P2 holds the scanner and wants the printer', ['P1', 'wants the scanner', 'P2', 'wants the printer'], 'circular wait'), 'P1 holds the printer and P2 holds the scanner. Neither gives up.')}
<p><b>To prevent it, break one condition.</b> If every process takes the printer before the scanner, there can be no circle.</p>`,
  keys: ['Mutual exclusion, hold and wait, no preemption, circular wait.', 'All four are needed at once.', 'Break one, and deadlock is impossible.'],
  hook: '<b>“My House Never Cleans”</b> itself: <b>M</b>utual exclusion, <b>H</b>old and wait, <b>N</b>o preemption, <b>C</b>ircular wait.',
  terms: [['Deadlock', 'Processes wait for each other for ever'], ['Hold and wait', 'Holds one resource, waits for another'], ['Circular wait', 'Each one waits for the next, in a circle']],
  src: 'Lecture 4, slides 4–7; Sample final Q1.4, Q6'
}
];
