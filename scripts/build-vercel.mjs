import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const outFile = path.resolve(process.cwd(), 'api/_server.js');
fs.mkdirSync(path.dirname(outFile), { recursive: true });

await build({
  entryPoints: ['server.ts'],
  outfile: outFile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  packages: 'external',
  external: ['vite'],
  logLevel: 'info',
});

console.log(`Bundled Vercel serverless API -> ${path.relative(process.cwd(), outFile)}`);
