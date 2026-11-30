#!/usr/bin/env node
// rom-1g1r.js - READ-ONLY one-game-one-ROM report for a folder of No-Intro-named zips.
// Usage: node rom-1g1r.js --src <folder> --out <report folder> [--ext .zip | --ext .z64,.v64]
// Writes keep.csv, drop.csv, summary.txt. Never moves, copies or deletes ROMs.
const fs = require('fs'), path = require('path');
const a = process.argv.slice(2), arg = (k, d) => { const i = a.indexOf(k); return i < 0 ? d : a[i + 1]; };
const src = arg('--src'), out = arg('--out'), exts = arg('--ext', '.zip').toLowerCase().split(',').map(x => x.trim());
if (!src || !out) { console.error('need --src <folder> --out <folder>'); process.exit(1); }
const REG = ['USA', 'World', 'Europe', 'Japan'];
const REGIONS = new Set(['USA','Europe','Japan','World','Australia','Brazil','Korea','China','Spain','France','Germany','Italy','Netherlands','Sweden','Denmark','Norway','Finland','Russia','Asia','Taiwan','Canada','UK','Hong Kong','Scandinavia','Greece','Poland']);
const LANG = /^(En|Ja|Fr|De|Es|It|Nl|Sv|Da|No|Fi|Pt|Zh|Ko|Ru|Pl|El|Ca)([,+](En|Ja|Fr|De|Es|It|Nl|Sv|Da|No|Fi|Pt|Zh|Ko|Ru|Pl|El|Ca))*$/;
const PRE = /^(Beta|Proto|Demo|Sample|Kiosk|Promo)/;
const VAR = /^(Unl|Virtual Console|Aftermarket|Pirate|Possible|Not for Resale|Rumble Version|Switch Online|Nintendo Switch|Alt|Evercade|Digital|Web|Bugfix|Multicart Rip|.*Collection)/i;
const pad = a => a.slice(0, 6).concat(Array(6).fill(0)).slice(0, 6).map(x => String(x).padStart(6, '0')).join('.');
function parse(n) {
  const tags = [...n.matchAll(/\(([^)]*)\)/g)].map(m => m[1]);
  let base = n.replace(/\s*\([^)]*\)/g, '').trim().toLowerCase();
  let regions = [], bad = 0, rev = pad([0]), langs = '', ident = [];
  for (const t of tags) {
    const p = t.split(',').map(s => s.trim());
    if (p.every(x => REGIONS.has(x))) regions.push(...p);
    else if (LANG.test(t)) langs = t;
    else if (/^Rev [0-9A-Za-z]+$/.test(t)) rev = pad([/^\d+$/.test(t.slice(4)) ? +t.slice(4) : t.slice(4).toUpperCase().charCodeAt(0) - 64]);
    else if (/^[vV][\d.]+$/.test(t)) rev = pad(t.slice(1).split('.').map(x => +x || 0));
    else if (/^\d{4}-\d\d-\d\d$/.test(t)) { if (rev === pad([0])) rev = pad(t.split('-').map(Number)); }
    else if (PRE.test(t)) { bad = Math.max(bad, 2); const m = t.match(/ (\d+)$/); if (m) rev = pad([+m[1]]); }
    else if (VAR.test(t)) bad = Math.max(bad, 1);
    else ident.push(t.toLowerCase());   // unknown tag = part of the game's identity (e.g. "(Racing)")
  }
  if (ident.length) base += ' (' + ident.join(') (') + ')';
  const rp = regions.length ? Math.min(...regions.map(r => REG.includes(r) ? REG.indexOf(r) : 4)) : 5;
  const noEn = (!langs || langs.includes('En')) ? 0 : 1;
  return { base, score: [bad, noEn, rp], rev, regions: regions.join(', ') };
}
const cmp = (x, y) => { for (let i = 0; i < x.score.length; i++) if (x.score[i] !== y.score[i]) return x.score[i] - y.score[i]; if (x.rev !== y.rev) return x.rev < y.rev ? 1 : -1; const er = f => { const e = f.slice(f.lastIndexOf('.')).toLowerCase(); return e === '.z64' ? 0 : e === '.n64' ? 1 : e === '.v64' ? 2 : 3; }; if (er(x.file) !== er(y.file)) return er(x.file) - er(y.file); return x.name < y.name ? -1 : 1; };
const extOf = f => exts.find(e => f.toLowerCase().endsWith(e));
const files = fs.readdirSync(src).filter(f => extOf(f));
const groups = new Map();
for (const f of files) { const name = f.slice(0, -extOf(f).length), p = parse(name); (groups.get(p.base) || groups.set(p.base, []).get(p.base)).push({ file: f, name, ...p }); }
fs.mkdirSync(out, { recursive: true });
const q = s => '"' + s.replace(/"/g, '""') + '"';
const keep = ['File,Regions,GroupSize'], drop = ['File,Regions,Because the kept copy is'];
let nk = 0, nd = 0, multi = 0;
for (const l of groups.values()) {
  l.sort(cmp); nk++; keep.push([q(l[0].file), q(l[0].regions), l.length].join(','));
  if (l.length > 1) multi++;
  for (const x of l.slice(1)) { nd++; drop.push([q(x.file), q(x.regions), q(l[0].file)].join(',')); }
}
fs.writeFileSync(path.join(out, 'keep.csv'), keep.join('\n'));
fs.writeFileSync(path.join(out, 'drop.csv'), drop.join('\n'));
const s = `Files scanned: ${files.length}\nGames (groups): ${nk}\nKeep: ${nk}\nDrop (duplicates): ${nd}\nGroups with more than one copy: ${multi}\nNothing was moved or deleted.\n`;
fs.writeFileSync(path.join(out, 'summary.txt'), s); console.log(s);
