import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Pass through NODE_OPTIONS so Vitest workers also use jsdom browser storage,
// rather than Node 26's file-backed global localStorage.
const child = spawn(process.execPath, [
  fileURLToPath(new URL('../node_modules/@angular/cli/bin/ng.js', import.meta.url)),
  'test', ...process.argv.slice(2),
], {
  stdio: 'inherit',
  env: { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --no-experimental-webstorage`.trim() },
});
child.on('error', error => { console.error(error.message); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
