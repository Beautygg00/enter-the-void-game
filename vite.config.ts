import { defineConfig } from 'vite';

const isSubpathBuild = process.env.CF_PAGES === '1' || process.env.BUILD_SUBPATH === '1';

export default defineConfig({
  base: './',
  server: {
    port: 5173,
    host: true,
  },
  build: {
    target: 'es2022',
    outDir: isSubpathBuild ? 'dist/enter-the-void' : 'dist',
    emptyOutDir: true,
  },
});
