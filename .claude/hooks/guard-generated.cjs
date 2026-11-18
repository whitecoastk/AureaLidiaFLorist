// PreToolUse hook: blocks hand-edits to files that scripts/build.cjs regenerates.
const fs = require('fs');
const path = require('path');
const GENERATED = ['catalogo.js', 'deploy-manifest.json', 'data/build-state.json'];
let input = '';
process.stdin.on('data', (c) => (input += c));
process.stdin.on('end', () => {
  let data = {};
  try { data = JSON.parse(input || '{}'); } catch { process.exit(0); }
  const file = (data.tool_input && (data.tool_input.file_path || '')) || '';
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const rel = path.relative(root, path.resolve(root, file)).split(path.sep).join('/');
  if (GENERATED.includes(rel)) {
    process.stderr.write(`"${rel}" lo genera scripts/build.cjs. Edita la fuente y ejecuta "npm run build" en lugar de editar este archivo.\n`);
    process.exit(2);
  }
  process.exit(0);
});
