import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';

const ROOT = process.cwd();
const EXT_DIR = path.resolve(ROOT, 'extension');

const TARGETS = [
  {
    entry: path.resolve(ROOT, 'src/shared/subtitleConfig.ts'),
    outFile: 'subtitleConfig.js',
    globalName: 'ShysSubtitleConfig',
    sourceLabel: 'src/shared/subtitleConfig.ts',
  },
  {
    entry: path.resolve(ROOT, 'src/shared/subtitleRenderer.ts'),
    outFile: 'subtitleRenderer.js',
    globalName: 'ShysSubtitleRenderer',
    sourceLabel: 'src/shared/subtitleRenderer.ts',
  },
];

async function bundleTarget(target) {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      sourcemap: false,
      emptyOutDir: false,
      lib: {
        entry: target.entry,
        name: target.globalName,
        formats: ['iife'],
        fileName: () => target.outFile,
      },
      rollupOptions: {
        output: {
          exports: 'named',
          extend: false,
        },
      },
    },
  });

  const outputs = Array.isArray(result) ? result : [result];
  const chunk = outputs[0]?.output?.find((item) => item.type === 'chunk');
  if (!chunk || !chunk.code) {
    throw new Error(`Failed to generate IIFE bundle for ${target.sourceLabel}`);
  }

  const header = [
    `/* AUTO-GENERATED FROM ${target.sourceLabel} — DO NOT EDIT DIRECTLY */`,
    `/* Run \`npm run sync:ext-core\` after modifying src/shared/ */`,
    '',
  ].join('\n');

  const footer = [
    '',
    `(function (g) {`,
    `  if (typeof ${target.globalName} !== 'undefined') {`,
    `    var api = ${target.globalName}.default || ${target.globalName};`,
    `    g.${target.globalName} = api;`,
    `    if (typeof module !== 'undefined' && module.exports) module.exports = api;`,
    `  }`,
    `})(typeof globalThis !== 'undefined' ? globalThis : window);`,
    '',
  ].join('\n');

  const finalCode = `${header}${chunk.code.trim()}\n${footer}`;
  const outPath = path.resolve(EXT_DIR, target.outFile);
  fs.writeFileSync(outPath, finalCode, 'utf8');
  console.log(`[sync:ext-core] Generated ${path.relative(ROOT, outPath)} (${finalCode.length} bytes)`);
}

async function main() {
  for (const target of TARGETS) {
    await bundleTarget(target);
  }
}

main().catch((err) => {
  console.error('[sync:ext-core] Failed:', err);
  process.exit(1);
});
