import { defineConfig, mergeConfig } from 'vite';
import base from './vite.config';
// Solo para inspección local: no se usa en npm run build ni en el servidor habitual.
export default mergeConfig(base, defineConfig({
  plugins: [{ name: 'sigmov-accessibility-review', transformIndexHtml() {
    return [{ tag: 'script', attrs: { type: 'module', src: '/tests/accessibility-audit.ts' }, injectTo: 'body' }];
  } }],
}));
