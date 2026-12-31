import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {mkdirSync,copyFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {buildSync} from 'esbuild';
// Self-host OCR assets: screenshots never need to leave the browser.
const dir=resolve('public/ocr-v6');
mkdirSync(dir,{recursive:true});
for(const [src,name] of [
 ['node_modules/tesseract.js/dist/worker.min.js','worker.min.js'],
 ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js','core.wasm.js'],
 ['node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz','eng.traineddata.gz']
])copyFileSync(resolve(src),resolve(dir,name));
// Only the admin audit screen requests this optional, static dataset.
const geo=resolve('public/geo');
mkdirSync(geo,{recursive:true});
copyFileSync(resolve(process.env.DGC_GEO_DATA||'node_modules/dbip-city-lite/dbip-city-lite.mmdb.gz'),resolve(geo,'dbip-city-lite.mmdb.gz'));
buildSync({entryPoints:['src/geo-worker.js'],bundle:true,platform:'browser',format:'iife',define:{'import.meta.env.BASE_URL':JSON.stringify('/daily-game-club/')},outfile:resolve(geo,'geo-worker.js'),minify:true});
export default defineConfig({base:'/daily-game-club/',plugins:[react()]});
