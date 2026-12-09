import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const MIME = {
     '.html': 'text/html; charset=utf-8',
     '.js': 'application/javascript; charset=utf-8',
     '.mjs': 'application/javascript; charset=utf-8',
     '.css': 'text/css; charset=utf-8',
     '.json': 'application/json; charset=utf-8',
     '.svg': 'image/svg+xml',
     '.png': 'image/png',
     '.ico': 'image/x-icon',
     '.webmanifest': 'application/manifest+json; charset=utf-8',
     '.xml': 'application/xml; charset=utf-8',
     '.txt': 'text/plain; charset=utf-8'
};

export function createStaticServer(root = process.cwd()) {
     const resolvedRoot = path.resolve(root);
     return http.createServer((req, res) => {
          const urlPath = (req.url || '/').split('?')[0].split('#')[0];
          const rel = decodeURIComponent(urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, ''));
          const abs = path.resolve(resolvedRoot, rel);
          if (!abs.startsWith(resolvedRoot)) {
               res.writeHead(403);
               res.end('Forbidden');
               return;
          }
          fs.readFile(abs, (err, data) => {
               if (err) {
                    res.writeHead(err.code === 'ENOENT' ? 404 : 500);
                    res.end(err.code === 'ENOENT' ? 'Not Found' : 'Server Error');
                    return;
               }
               const ext = path.extname(abs).toLowerCase();
               res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
               res.end(data);
          });
     });
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('dev-server.mjs')) {
     const port = Number(process.env.PORT || 4173);
     const srv = createStaticServer(process.cwd());
     const shutdown = () => {
          srv.closeAllConnections?.();
          srv.close(() => process.exit(0));
          setTimeout(() => process.exit(0), 200).unref();
     };
     process.on('SIGINT', shutdown);
     process.on('SIGTERM', shutdown);
     srv.listen(port, '127.0.0.1', () => {
          console.log(`Nocturne Herbarium serving at http://127.0.0.1:${port}/`);
     });
}
