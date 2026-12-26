import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

/** Development only: POST a canvas data URL to /__shot?name=x and it lands in node_modules/.shots/x.jpg */
const shots = {
  name: 'dev-shots', apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__shot', (req, res) => {
      if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
      const name = (new URL(req.url, 'http://x').searchParams.get('name') || 'shot').replace(/[^a-z0-9_-]/gi, '');
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const dir = path.resolve('node_modules/.shots');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, name + '.jpg'), Buffer.from(body.replace(/^data:image\/\w+;base64,/, ''), 'base64'));
        res.end('ok');
      });
    });
  },
};

export default defineConfig({
  base: './',
  server: { port: 5188, strictPort: true, watch: { ignored: ['**/assets-src/**', '**/tests/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0 },
  plugins: [shots],
});
