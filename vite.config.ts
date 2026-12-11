import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),

      {
        name: 'copy-basis-transcoder',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const srcDir = path.resolve(__dirname, 'node_modules/three/examples/jsm/libs/basis');
          const distDir = path.resolve(__dirname, 'dist/basis');
          if (fs.existsSync(srcDir)) {
            fs.mkdirSync(distDir, {recursive: true});
            for (const f of ['basis_transcoder.js', 'basis_transcoder.wasm']) {
              const from = path.join(srcDir, f);
              if (fs.existsSync(from)) fs.copyFileSync(from, path.join(distDir, f));
            }
          }
        },
      },
      {
        name: 'serve-basis-transcoder-dev',
        configureServer(server) {
          const srcDir = path.resolve(__dirname, 'node_modules/three/examples/jsm/libs/basis');
          server.middlewares.use('/basis', (req, res, next) => {
            const name = (req.url || '').replace(/\?.*$/, '').replace(/^\//, '');
            if (!name || name.includes('..')) return next();
            const file = path.join(srcDir, name);
            if (!fs.existsSync(file)) return next();
            if (name.endsWith('.wasm')) res.setHeader('Content-Type', 'application/wasm');
            else if (name.endsWith('.js')) res.setHeader('Content-Type', 'application/javascript');
            fs.createReadStream(file).pipe(res);
          });
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
