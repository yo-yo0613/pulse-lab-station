import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'vite';

const vendorDir = resolve(process.cwd(), 'extension/vendor');
mkdirSync(vendorDir, { recursive: true });

// 1. 使用專案現有的 Vite 將 whisperRunner.js + @huggingface/transformers + onnxruntime-web
//    打包為單一無裸模組依賴的本地 IIFE 檔案，符合 Chrome Manifest V3 本地腳本安全規定。
await build({
  configFile: false,
  logLevel: 'info',
  build: {
    outDir: vendorDir,
    emptyOutDir: false,
    minify: true,
    lib: {
      entry: resolve(process.cwd(), 'extension/whisperRunner.js'),
      formats: ['es'],
      fileName: () => 'whisperRunner.bundle.js',
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});

// 2. 複製 ONNX Runtime Web 全部 WASM 變體（jsep / asyncify / jspi / threaded）至 extension/vendor/
const filesToCopy = [
  ['node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.mjs'],
  ['node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm', 'ort-wasm-simd-threaded.jsep.wasm'],
  ['node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.mjs'],
  ['node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm', 'ort-wasm-simd-threaded.asyncify.wasm'],
  ['node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jspi.mjs', 'ort-wasm-simd-threaded.jspi.mjs'],
  ['node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jspi.wasm', 'ort-wasm-simd-threaded.jspi.wasm'],
  ['node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.mjs'],
  ['node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.wasm'],
];

for (const [srcRel, dstName] of filesToCopy) {
  const src = resolve(process.cwd(), srcRel);
  const dst = resolve(vendorDir, dstName);
  if (!existsSync(src)) {
    throw new Error(`Missing required vendor file: ${src}`);
  }
  copyFileSync(src, dst);
}

console.log(`[sync-extension-vendor] Built whisperRunner.bundle.js and copied ${filesToCopy.length} WASM assets.`);
