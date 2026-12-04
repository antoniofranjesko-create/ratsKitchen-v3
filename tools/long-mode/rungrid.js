// Run many grid.js settings in parallel. Spec file lines: LABEL|ENV=VAL ENV=VAL
// Usage: node tools/long-mode/rungrid.js spec.txt [games] > results.jsonl
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os');
const [spec, games = '400'] = process.argv.slice(2);
const jobs = fs.readFileSync(spec, 'utf8').split('\n').filter(l => l.trim()).map(l => { const [label, envs = ''] = l.split('|'); const env = { ...process.env, LABEL: label.trim() }; for (const kv of envs.trim().split(/\s+/).filter(Boolean)) { const i = kv.indexOf('='); env[kv.slice(0, i)] = kv.slice(i + 1); } return env; });
let i = 0, live = 0; const par = os.cpus().length;
const next = () => { while (live < par && i < jobs.length) { const env = jobs[i++]; live++; const c = spawn('node', [__dirname + '/grid.js', games], { env }); let o = ''; c.stdout.on('data', d => o += d); c.stderr.on('data', d => process.stderr.write(d)); c.on('close', () => { process.stdout.write(o); live--; next(); }); } };
next();
