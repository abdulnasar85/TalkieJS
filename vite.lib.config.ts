import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Next.js only treats a module as a Client Component when the "use client"
 * directive is present in the built file. Our React entry uses hooks, so we
 * prepend the directive to the React bundles.
 */
function useClientDirective(): Plugin {
  return {
    name: 'talkiejs-use-client',
    generateBundle(_options, bundle) {
      for (const [fileName, output] of Object.entries(bundle)) {
        if (output.type === 'chunk' && /^react\.(js|cjs)$/.test(fileName)) {
          output.code = `'use client';\n${output.code}`;
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [useClientDirective()],
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    sourcemap: true,
    target: 'es2022',
    lib: {
      entry: {
        index: resolve(import.meta.dirname, 'src/index.ts'),
        react: resolve(import.meta.dirname, 'src/react/index.tsx'),
      },
      formats: ['es', 'cjs'],
      fileName: (format, entryName) =>
        `${entryName}.${format === 'es' ? 'js' : 'cjs'}`,
    },
    rollupOptions: {
      external: [
        'react',
        'react-dom',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
      ],
      output: {
        exports: 'named',
      },
    },
  },
});
