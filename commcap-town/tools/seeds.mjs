// Lists start numbers whose first draw passes every check. Usage: node tools/seeds.mjs > js/seeds.js
import { makeTown } from '../js/town.js'; import { inspect } from '../js/check.js';
const o = []; for (let s = 1; o.length < 30; s++) { try { const t = makeTown(s, () => { throw 0; }); if (!inspect(t).length) o.push(s); } catch {} }
console.log('// Towns that pass at the first draw, so a new game starts at once on a phone.\nexport const SEEDS = [' + o.join(', ') + '];');
