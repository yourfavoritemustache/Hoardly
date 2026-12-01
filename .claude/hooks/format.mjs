// PostToolUse hook: formats the file an Edit/Write just touched, so `npm run check` never fails on style alone.
import { spawnSync } from 'node:child_process';

let input = '';
for await (const chunk of process.stdin) input += chunk;
const file = JSON.parse(input).tool_input?.file_path;
if (file) {
  spawnSync(process.execPath, ['node_modules/prettier/bin/prettier.cjs', '--write', '--ignore-unknown', file], {
    stdio: 'ignore',
  });
}
