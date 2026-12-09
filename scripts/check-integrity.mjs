import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

let passed = 0;
let failed = 0;
function assert(cond, msg) {
     if (cond) passed++;
     else {
          failed++;
          console.error('FAIL:', msg);
     }
}

const walkFiles = (dir, out = []) => {
     for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
          if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === 'playwright-report' || ent.name === 'test-results') continue;
          const p = path.join(dir, ent.name);
          if (ent.isDirectory()) walkFiles(p, out);
          else out.push(p);
     }
     return out;
};

const allFiles = walkFiles('.').filter(f => /\.(html|js|mjs|css)$/i.test(f));

for (const f of allFiles) {
     const src = fs.readFileSync(f, 'utf8');
     if (!f.includes('tests') && !f.includes('scripts')) {
          assert(!src.includes('innerHTML'), `${f} contains no innerHTML`);
     }
     if (f.endsWith('.html')) {
          for (const m of src.matchAll(/(?:href|src)="([^"#?]+)"/g)) {
               const t = m[1];
               if (/^(https?:|mailto:|data:)/.test(t)) continue;
               assert(fs.existsSync(t), `${f} local ref exists: ${t}`);
          }
          const scripts = [...src.matchAll(/<script(?:[^>]*)>([\s\S]*?)<\/script>/g)];
          scripts.forEach((m, idx) => {
               if (m[0].includes('src=')) return;
               const code = m[1];
               if (m[0].includes('application/ld+json')) {
                    try { JSON.parse(code); passed++; }
                    catch (e) { failed++; console.error(`JSON-LD FAIL ${f}#ld${idx}:`, e.message); }
                    return;
               }
               if (m[0].includes('type="module"')) {
                    const stripped = code.replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?/gm, '');
                    try { new vm.Script(stripped, { filename: `${f}#mod${idx}` }); passed++; }
                    catch (e) { failed++; console.error(`Syntax FAIL ${f}#mod${idx}:`, e.message); }
               } else {
                    try { new vm.Script(code, { filename: `${f}#script${idx}` }); passed++; }
                    catch (e) { failed++; console.error(`Syntax FAIL ${f}#script${idx}:`, e.message); }
               }
          });
     }
}

console.log(`Integrity check: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
