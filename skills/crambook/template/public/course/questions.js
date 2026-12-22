import { steps, table } from '../app/kit.js';
export default [
  { id: 's-tf', type: 'tf', topic: 'speed', paper: '2024', n: 'Q1', marks: 1, q: 'Stops are left out of average speed.', answer: false, why: 'Average speed uses all the time, stops included.' },
  { id: 's-mcq', type: 'mcq', topic: 'speed', paper: '2024', n: 'Q2', marks: 1, q: '100 km in 2 hours is:', options: ['200 km/h', '50 km/h', '102 km/h'], answer: 1, why: '100 ÷ 2 = 50.' },
  { id: 's-multi', type: 'multi', topic: 'speed', q: 'Which two do you need for average speed?', options: ['Total distance', 'Colour', 'Total time', 'Weight'], answer: [0, 2], why: 'Distance and time are the only inputs.' },
  { id: 's-fill', type: 'fill', topic: 'names', q: 'Complete the code.', code: 'js', text: "document.[[getElementById]]('title');", why: 'It finds one element by its id.' },
  { id: 's-match', type: 'match', topic: 'names', q: 'Match each name to its style.', rows: [['myName', 'camelCase'], ['my_name', 'snake_case']], choices: ['camelCase', 'snake_case', 'kebab-case'], why: 'Humps, or underscores.' },
  { id: 's-calc', type: 'calc', topic: 'speed', paper: '2024', n: 'Q3', marks: 2, q: 'Fill in the table.', layout: table(['Trip', 'Speed'], [['120 km in 2 h', '{{0}}'], ['90 km in 3 h', '{{1}}']]), parts: [{ label: 'First trip', answer: 60, unit: 'km/h' }, { label: 'Second trip', answer: 30, unit: 'km/h' }], steps: steps(['120 ÷ 2 = 60', '90 ÷ 3 = 30']) },
  { id: 's-hidden', type: 'calc', topic: 'speed', first: true, q: 'A bus leaves at 09:00, arrives at 13:00 and covers 240 km. Find its average speed.', parts: [{ label: 'Average speed', answer: 60, unit: 'km/h' }], steps: steps(['Time = 13 − 9 = 4 hours', '240 ÷ 4 = <b>60 km/h</b>']) },
  { id: 's-short', type: 'short', topic: 'names', paper: '2024', n: 'Q4', marks: 2, q: 'Why does <code>getelementbyid</code> fail?', model: 'Names in JavaScript are case-sensitive, so this is a different name that does not exist.', points: ['Says names are case-sensitive', 'Says the method is therefore not found'] }
];
