# Lectures 1 to 4

## Lecture 1, slide 2: Goals of scheduling
CPU utilization, throughput (processes finished per time unit), turnaround time, waiting time, response time. Maximize the first two, minimize the last three.

## Lecture 1, slide 3: Times
Turnaround = completion − arrival. Waiting = turnaround − burst. Response = first reaction − arrival. Example: arrival 2, burst 5, completion 12.

## Lecture 1, slide 4: When the scheduler decides
1 running to waiting, 2 terminates, 3 running to ready, 4 waiting to ready.

## Lecture 1, slide 5: Two kinds
Only at 1 and 2: nonpreemptive (FCFS, SJF). Also at 3 and 4: preemptive (round robin, SRTF).

## Lecture 1, slide 6: Dispatcher
Gives the CPU to the chosen process: context switch, switch to user mode, jump to the place in the program. Dispatch latency: time to stop one process and start another.

## Lecture 2, slides 1–3: FCFS
Order of arrival. P1 = 18, P2 = 3, P3 = 6. Average waiting 13 ms. In the order P2, P3, P1: 4 ms. Convoy effect.

## Lecture 2, slides 4–6: SJF
Shortest next burst first. Minimum average waiting time. P1 = 7, P2 = 9, P3 = 4, P4 = 2 gives 5.25 ms. The next burst is predicted from earlier bursts with exponential averaging.

## Lecture 2, slide 7: SRTF
Preemptive SJF. At each arrival compare the new burst with the remaining time.

## Lecture 2, slides 8–10: Round robin
Time quantum q, then back to the end of the queue. Large q: FCFS. Small q: too many context switches. Example q = 4, bursts 6, 3, 5: average waiting 6.67 ms.

## Lecture 2, slides 11–12: Priority
Smallest number = highest priority. Starvation, solved by aging.

## Lecture 3, slides 1–2: Addresses
Logical address made by the CPU, physical address seen by memory, MMU translates at run time. Base and limit registers: base <= address < base + limit, else trap.

## Lecture 3, slides 3–4: Holes
First fit, best fit, worst fit. First and best fit use memory better than worst fit; first fit is fastest.

## Lecture 3, slides 5–6: Fragmentation
External: enough free memory, not in one piece. Internal: unused part of the given memory. Compaction reduces external fragmentation.

## Lecture 3, slides 7–9: Paging
Pages and frames have the same size. The page table maps page to frame. Page = address ÷ page size, offset = rest. Physical = frame × page size + offset.

## Lecture 3, slides 10–11: TLB
Cache of page table entries. EAT = h × m + (1 − h) × 2m. The time of the TLB is ignored.

## Lecture 4, slides 1–3: Shared data
Race condition, critical section, mutex: pthread_mutex_lock, pthread_mutex_unlock.

## Lecture 4, slides 4–7: Deadlock
Mutual exclusion, hold and wait, no preemption, circular wait, all at once. Prevention: break one, for example with a fixed order of resources.
