// Runs ways, foe or schools from commcap-town/tools on the C++ rules, with households, new land and tram lines. Alone they play the old JavaScript rules.
// Usage: node core/tests/tools.mjs native|wasm ways|foe|schools [what the script itself takes]. COMMCAP_PIN works as in campaign.mjs.
import { register } from 'node:module';
const [how = 'native', name = 'ways', ...rest] = process.argv.slice(2), file = new URL(`../../commcap-town/tools/${name}.mjs`, import.meta.url);
process.env.COMMCAP_CORE = how; process.argv = [process.argv[0], file.pathname, ...rest];
register('./player/hooks.mjs', import.meta.url);
await import(file.href);
