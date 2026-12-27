import { defineConfig, mergeConfig } from 'vite';
import base from './vite.config';
export default mergeConfig(base, defineConfig({ server: { port: 3207, host: '127.0.0.1', strictPort: true, proxy: { '/api': 'http://127.0.0.1:3199' } } }));
