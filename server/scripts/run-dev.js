// Starts the API from the server folder (so .env and relative paths resolve) (no file watching: restart after code changes).
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
spawn(process.execPath, ['--env-file-if-exists=.env', '--disable-warning=ExperimentalWarning', 'src/index.js'], { cwd: root, stdio: 'inherit' })
  .on('exit', (c) => process.exit(c ?? 0));
