// Words for a town up the river. The rules and the screens speak of the port: this turns looms into saws and the harbour into the carters' yard.
// Only what the player reads changes. The keys, such as 'harbour' for the district and the building, stay the same everywhere.
const yard = 'carters’ yard',
  cap = 'Carters’ yard'; // in the accounts and among the firms "Harbour" is the yard, not the district
/** The first ones are whole sentences, so they come before the single words */
const WORDS = [
  [/New ones let each weaver make far more, so cloth gets cheaper, and the mill may need fewer weavers\./g, 'New ones let each worker cut far more timber, and the mill may need fewer people.'],
  [/The new looms are running\. Each weaver makes far more cloth, so the mill may need fewer of them\./g, 'The new saws are running. Each worker cuts far more timber, so the mill may need fewer of them.'],
  [/Foreign mills run newer looms than ours\./g, 'Other mills run newer saws than ours.'],
  [/The cloth on the quay costs less than our thread\./g, 'Timber brings less than it costs to cut.'],
  [/We run the looms until somebody faints\./g, 'We run the saws until somebody faints.'],
  [/The mill still weaves on old looms, which makes every piece expensive\./g, 'Cloth comes from the port, and the way makes every piece dearer.'],
  [/The mill has shrunk, and foreign sellers have raised their price\./g, 'Cloth comes from the port, and sellers there have raised their price.'],
  [/Ships report fever along the coast\./g, 'Travellers report fever down the river.'],
  [/Fever in the harbour/g, 'Fever in the town'],
  [/It came with a ship and is spreading\./g, 'It came up the river and is spreading.'],
  [/No ships, no trade, no pay for dockers\./g, 'No carts, no trade, no pay for carters.'],
  [/If you close the harbour, forty families earn nothing\./g, 'If you close the roads, forty families earn nothing.'],
  [/The harbour stays open/g, 'The roads stay open'],
  [/Close the harbour\b/g, 'Close the roads'],
  [/The harbour is closed, so no ship can land\./g, 'The roads are closed, so nothing arrives.'],
  [/The harbour is closed/g, 'The roads are closed'],
  [/They were counting the cranes this morning\./g, 'They were counting the carts this morning.'],
  [/Pledge the harbour dues/g, 'Pledge the road tolls'],
  [/The docks earn less for good\./g, 'The yard earns less for good.'],
  [/I know half of them from the docks\./g, 'I know half of them from the yard.'],
  [/(the|a) harbour will smell of fish/gi, 'the river bank will smell of fish'],
  [/They tell me the harbour is full\. My shop is not at the harbour\./g, `They tell me the ${yard} is full. My shop is not there.`],
  [/The ships bring grain for less than my seed costs\./g, 'Grain from abroad costs less than my seed.'],
  [/Its cloth can compete with the ships/g, 'Its timber sells well'],
  [/waits until a ship brings more/g, 'waits until more arrives'],
  [/A ship has brought/g, 'Boats and carts have brought'],
  [/([Tt]he) broken harbour road/g, '$1 broken main road'],
  [/([Tt]he) harbour road/g, '$1 main road'],
  [/([Hh])idden trade on the quay/g, '$1idden trade'],
  [/On the quay you can buy anything/g, 'Behind the yard you can buy anything'],
  [/Business behind the quay/g, 'Business behind the yard'],
  [/New looms for the mill/g, 'New saws for the mill'],
  [/State weaving mill/g, 'State sawmill'],
  [/Cloth mill/g, 'Sawmill'],
  [/\bWeaving mill/g, 'Sawmill'],
  [/\bweaving mill/g, 'sawmill'],
  [/Weaving families/g, 'Sawmill families'],
  [/weaving families/g, 'sawmill families'],
  [/Dock workers/g, 'Carters'],
  [/dock workers/g, 'carters'],
  [/([Tt])he harbour(?! is closed to)/g, `$1he ${yard}`],
  [/\bHarbour\b/g, 'Riverside'],
  [/\bLoom mechanic/g, 'Saw mechanic'],
  [/\bloom mechanic/g, 'saw mechanic'],
  [/\bLooms\b/g, 'Saws'],
  [/\blooms\b/g, 'saws'],
  [/\bWeaver/g, 'Sawyer'],
  [/\bweaver/g, 'sawyer'],
  [/\bDocker/g, 'Carter'],
  [/\bdocker/g, 'carter'],
];
/** names: what the players call the towns. A town called New Harbour keeps its name. */
export function inlandWords(text, names = []) {
  const own = names.filter(Boolean).sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const parts = String(text).replace(/(<span>|<h3>|>)Harbour(<\/span>|<\/h3>|<br>)/g, `$1${cap}$2`).split(new RegExp(`(<[^>]*>${own.map(n => '|' + n).join('')})`)); // the odd ones are tags and names
  return parts.map((p, i) => (i % 2 ? p : WORDS.reduce((t, [a, b]) => t.replace(a, b), p))).join('');
}
