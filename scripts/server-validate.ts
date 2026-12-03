import fs from 'node:fs'; import path from 'node:path';
const repo = process.argv[2]; const files = process.argv.slice(3);
const { validateWorkflow } = await import(path.join(repo, 'packages/workflow-compiler/src/validation/validate-workflow.ts'));
let bad = 0;
for (const f of files) {
  const r = validateWorkflow(JSON.parse(fs.readFileSync(f, 'utf8')));
  const name = path.basename(path.dirname(f)) + '/' + path.basename(f);
  if (!r.valid || r.warnings.length) { bad += r.errors.length; console.log((r.valid ? '⚠ ' : '✗ ') + name); for (const i of [...r.errors, ...r.warnings].slice(0, 12)) console.log('   ', i.code, i.path, '-', i.message.slice(0, 160)); }
  else console.log('✓ ' + name);
}
process.exit(bad ? 1 : 0);
