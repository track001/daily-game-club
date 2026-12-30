import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {mkdirSync,copyFileSync} from 'node:fs';
import {resolve} from 'node:path';
// Self-host OCR assets: screenshots never need to leave the browser.
const dir=resolve('public/ocr-v6');
mkdirSync(dir,{recursive:true});
for(const [src,name] of [
 ['node_modules/tesseract.js/dist/worker.min.js','worker.min.js'],
 ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js','core.wasm.js'],
 ['node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz','eng.traineddata.gz']
])copyFileSync(resolve(src),resolve(dir,name));
export default defineConfig({base:'/daily-game-club/',plugins:[react()]});
