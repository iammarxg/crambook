import { frac, formula, table, steps, trap, code, slot } from '../app/kit.js';
export default [
  { id: 'speed', ch: 'basics', title: 'Average speed', level: 'must', sum: 'Average speed is the whole distance divided by the whole time.',
    body: `<p>Take the <mark>total distance</mark> and divide it by the total time, including any stops.</p>${formula(`Speed = ${frac('distance', 'time')}`, 'km ÷ hours = km/h')}${steps(['A car covers 150 km in 3 hours.', 'Speed = 150 ÷ 3 = <b>50 km/h</b>.'])}${trap('Averaging two speeds is wrong unless both took the same time.')}`,
    keys: ['Speed = <b>distance ÷ time</b>.', 'Stops count as time.'], first: { missing: 'Time', spot: 'The question gives two times of day, not the <b>time</b> the trip took.', steps: [[`${slot('Time')} = arrival − departure`, '13:00 − 10:00 = 3 hours']], into: [`Speed = ${frac('distance', slot('time'))}`, '150 ÷ 3 = 50 km/h'] },
    hook: 'Cover the letter you want in the D over S T triangle.', terms: [['Average speed', 'Total distance ÷ total time']], src: 'Slides 1–4', drill: 'speed' },
  { id: 'names', ch: 'basics', title: 'Names in code', level: 'likely', sum: 'JavaScript treats capital and small letters as different.',
    body: `<p>The method below only works with a capital E and I.</p>${code("const el = document.getElementById('title');", 'js')}${table(['Written', 'Works?'], [['getElementById', 'Yes'], ['getelementbyid', 'No']])}`,
    keys: ['Names in code are <b>case-sensitive</b>.'], hook: 'camelCase has humps: each new word starts with a capital.', terms: [['camelCase', 'Each word after the first starts with a capital']], src: 'Slide 5' }
];
