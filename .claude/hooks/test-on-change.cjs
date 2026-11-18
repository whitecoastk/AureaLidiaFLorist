// PostToolUse hook: after editing scripts/ or tests/*.cjs, run the test suite.
const { spawnSync } = require('child_process');
const path = require('path');
let input = '';
process.stdin.on('data', (c) => (input += c));
process.stdin.on('end', () => {
  let file = '';
  try { file = JSON.parse(input || '{}').tool_input.file_path || ''; } catch { process.exit(0); }
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const rel = path.relative(root, path.resolve(root, file)).split(path.sep).join('/');
  if (/^(scripts|tests)\/.*\.cjs$/.test(rel)) {
    const r = spawnSync(process.execPath, ['--test', 'tests/'], { cwd: root, stdio: 'inherit' });
    process.exit(0);
  }
  process.exit(0);
});
