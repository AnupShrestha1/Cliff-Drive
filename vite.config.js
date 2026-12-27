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

/** Rapier carries its engine as text inside the script, which is a third more to download than the same engine as a file of its own. */
const engine = {
  name: 'rapier-as-a-file', apply: 'build', enforce: 'pre',
  transform(code, id) {
    if (!/rapier3d-compat[\\/]dist[\\/]rapier\.mjs$/.test(id)) return;
    let found = 0;
    const out = code.replace(/\w+\.toByteArray\("[A-Za-z0-9+/=]+"\)\.buffer/g, () => (found++, 'engineBytes(engineUrl)'));
    if (found !== 1) this.error('Rapier has changed inside: vite.config.js no longer finds its engine');
    return { code: `import engineUrl from './rapier_wasm3d_bg.wasm?url'; import { bytes as engineBytes } from ${JSON.stringify(path.resolve('src/fetched.js').replaceAll('\\', '/'))};${out}`, map: null };
  },
  // and it comes along with the script, so the first road can be worked out while the models are still on their way
  transformIndexHtml: { order: 'post', handler(html, { bundle }) {
    const file = Object.keys(bundle || {}).find((f) => f.endsWith('.wasm'));
    return file && [{ tag: 'link', attrs: { rel: 'preload', as: 'fetch', href: './' + file, crossorigin: true }, injectTo: 'head-prepend' }];
  } },
};

export default defineConfig({
  base: './',
  server: { port: 5188, strictPort: true, watch: { ignored: ['**/assets-src/**', '**/tests/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1300, assetsInlineLimit: 0 },
  plugins: [shots, engine],
});
