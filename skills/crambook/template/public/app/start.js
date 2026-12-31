// The first file of every page. What a phone lost comes back (copy.js) before anything reads the saved progress, and then the site starts.
import { bring } from './copy.js';

bring().catch(() => {}).then(() => import('./main.js')).catch(e => { console.error(e); dispatchEvent(new Event('error')); });          // index.html then says what to do
