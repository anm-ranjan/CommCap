import { who } from './people.js';
import { family, FACE } from './stories.js';
import * as Rules from './rules.js';
import * as Core from './core.js';

const R = { ...Rules, ...Core };
const shapes = { themba: 1, palesa: 0, baraka: 2, ines: 0, tomas: 2, nandi: 0, rosa: 2, karel: 1, amara: 2, davi: 0, jonah: 1, yara: 0, lindi: 1, kito: 2, marta: 0, thandi: 0, emil: 2, mila: 1, milo: 1, clara: 0, hanne: 2 };
const ages = new WeakMap();

// The core replaces the household objects each week, but keeps the game object.
function appearanceAge(S, h) {
  if (!ages.has(S)) ages.set(S, new Map());
  const seen = ages.get(S);
  if (!seen.has(h.id)) {
    const n = h.id * 31;
    seen.set(h.id, h.group === 'tomas' ? 66 + n % 17 :
      h.kids.length ? Math.max(...h.kids) + 22 + n % 17 : 20 + n % 41);
  }
  return seen.get(h.id);
}

export function faceOf(S, h, trust = h.trust) {
  const speaker = h.speaks && who(S, h.group), name = speaker?.k;
  const [skin, hair, style, clothes] = name ? FACE[name] : family(h).face;
  const relative = (h.with || h.guest) && S.households.list.find(p => p.id === (h.with || h.guest));
  const shared = relative?.speaks ? shapes[who(S, relative.group).k] : (h.with || h.id) % 3;
  const pain = R.lives(S).get(h.id)?.pain ?? 0;
  return { id: name || 'family-' + h.id, skin, hair, style, clothes,
    mood: trust >= 62 ? 3 : trust >= 50 ? 2 : trust >= 38 ? 1 : 0,
    worry: Math.max(0, Math.min(1, (pain - 50) / 100)),
    shape: name ? shapes[name] : shared,
    age: name ? (R.person(name)?.age ?? speaker.age) : appearanceAge(S, h) };
}
