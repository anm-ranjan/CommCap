// Every cause -> effect stated in the concept plan. + raises, - lowers. Run: node dependencies.mjs
const text = `
schools budget + education | health budget + health | upkeep budget + infrastructure | research budget + technology
defence budget + military | pension budget + living standards | energy budget + energy supply | farm budget + food supply | expansion budget + influence abroad
education + technology | education + policy voting | education - births | education + emigration | education + skilled workers
press freedom + policy voting | press freedom - corruption | press freedom + scandals | corruption - living standards | scandals - support
policy voting - propaganda effect | propaganda effect + support | living standards + support | support + time in office
technology + output | technology + military | technology - weaver jobs | weaver jobs + living standards | skilled workers + output | infrastructure + output | energy supply + output | health + output
output + tax income | output + living standards | output + pollution | output + exports | output + living expectations | living expectations - support
tax income + schools budget | tax income + health budget | tax income + upkeep budget | tax income + research budget | tax income + defence budget | tax income + pension budget
overspending + debt | tax income - overspending | pension budget + overspending | defence budget + overspending | debt + interest | interest + overspending | interest - schools budget | interest - upkeep budget
infrastructure - accidents | accidents - support | accidents - output | pollution + warming | warming + disasters | disasters - infrastructure | disasters - food supply | pollution - health
exports + foreign money | foreign money + imports | imports + living standards | imports - mill jobs | mill jobs + living standards | tariffs - imports | tariffs - reputation | tariffs + mill jobs
reputation + exports | reputation + emigration | reputation + immigration | immigration + skilled workers | immigration + housing pressure | housing pressure - living standards | housing pressure - births | housing pressure + nationalism | nationalism - reputation
emigration - skilled workers | emigration + foreign money | living standards - emigration | births + workforce | health + old people | old people + pension budget | workforce + output
hostile neighbour + defence budget | military + neighbour's army | neighbour's army + hostile neighbour | war - reputation | war + debt | war - infrastructure | military + war outcome
monopoly - living standards | competition law - monopoly | tariffs + monopoly | corporate tax + tax income | printing money + inflation | inflation - living standards | weak currency + exports | weak currency + inflation | weak currency + debt
influence abroad + territories | living standards + territories | reputation + territories | favours + support | favours + scandals | religion buildings + living standards | tourism + foreign money
resources + output | output - resources | food supply + living standards | parent's record + support`;
const E = text.split(/[\n|]/).map(s => s.trim()).filter(Boolean).map(s => { const m = s.match(/^(.*?) ([+-]) (.*)$/); return [m[1], m[3], m[2] === '+' ? 1 : -1]; });
const nodes = [...new Set(E.flatMap(e => [e[0], e[1]]))], out = {}; nodes.forEach(n => (out[n] = E.filter(e => e[0] === n)));
console.log(nodes.length, 'quantities,', E.length, 'links');
console.log('never caused by anything:', nodes.filter(n => !E.some(e => e[1] === n)).join(', '));
console.log('never matter for anything:', nodes.filter(n => !out[n].length).join(', '));
let R = 0, B = 0; const inR = {}, inB = {}, short = [];
const walk = (s, n, path, sign) => { for (const [, b, g] of out[n]) { if (b === s) { const k = sign * g; (k > 0 ? R++ : B++); path.forEach(x => ((k > 0 ? inR : inB)[x] = ((k > 0 ? inR : inB)[x] || 0) + 1)); if (k > 0 && path.length <= 5) short.push(path.concat(s).join(' > ')); } else if (nodes.indexOf(b) > nodes.indexOf(s) && !path.includes(b) && path.length < 9) walk(s, b, path.concat(b), sign * g); } };
nodes.forEach(n => walk(n, n, [n], 1));
console.log('loops up to 9 steps: self-reinforcing', R, ', self-correcting', B);
console.log('short reinforcing loops:\n ' + short.join('\n '));
