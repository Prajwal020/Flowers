import path from 'node:path';
import { spawn } from 'node:child_process';
import { createStaticServer } from './dev-server.mjs';

const srv = createStaticServer(process.cwd());
const pwCli = path.resolve('node_modules/@playwright/test/cli.js');

srv.listen(0, '127.0.0.1', () => {
     const { port } = srv.address();
     const baseURL = `http://127.0.0.1:${port}`;
     const args = [pwCli, 'test', ...process.argv.slice(2)];
     const child = spawn(process.execPath, args, {
          stdio: 'inherit',
          env: { ...process.env, E2E_BASE_URL: baseURL }
     });
     const cleanup = code => {
          srv.closeAllConnections?.();
          srv.close(() => process.exit(code ?? 1));
          setTimeout(() => process.exit(code ?? 1), 300).unref();
     };
     child.on('exit', code => cleanup(code));
     child.on('error', err => {
          console.error(err);
          cleanup(1);
     });
});
