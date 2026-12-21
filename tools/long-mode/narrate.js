const RK = require('path').join(__dirname, '..', '..');
const src = require('fs').readFileSync(RK + '/server.js', 'utf8');
const m = src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/); const LD = eval('(' + m[1] + ')');
for (const [k, v] of Object.entries(LD)) if (process.env[k] === undefined) process.env[k] = v;
global.__v5 = {}; global.__rc = { dish: 0, faceup: 0, blind: 0 }; global.__sn = { self: 0, aimed: 0 };
const E = require(RK + '/game/engine'), A = require(RK + '/game/actions');
const P = +process.argv[2] || 4;
const g = E.newGame(['Ana', 'Ben', 'Cara', 'Dev', 'Eli', 'Fay'].slice(0, P).map((n, i) => ({ id: 'p' + i, name: n, bot: true })));
console.log('Recipes:', g._recipes.map(r => r.map(i => E.INGREDIENTS[i]).join('+')).join(' | '));
for (const p of g.players) if (p._sig) console.log(p.name, 'signature:', p._sig.map(i => E.INGREDIENTS[i]).join('+'));
let gu = 0, last = 0;
while (!g.over && gu++ < 2000) { A.startTurn(g); if (g.over) break; A.botTurn(g); if (g.over) break; A.endTurn(g); }
const log = (g.log || []).map(x => typeof x === 'string' ? x : (x.t || x.text || JSON.stringify(x)));
console.log(log.join('\n'));
