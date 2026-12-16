import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const [template,excel,geo,comparables,intelligence,master]=await Promise.all(
  ['index.html','node_modules/exceljs/dist/exceljs.min.js','map-tools.js','comparables.js','intelligence.js','master.js'].map(file=>readFile(file,'utf8'))
);
const ux=await readFile('ux.js','utf8'), styles=await readFile('ux.css','utf8');
const html=template.replace('/* UX_STYLES */',()=>styles).replace('/* UX_MODULE */',()=>ux).replace('/* EXCEL_LIB */',()=>excel.replace(/<\/script/gi,'<\\/script')+'\n')
  .replace('/* PHASE_MODULES */',()=>geo+'\n'+comparables+'\n'+intelligence+'\n'+master);
await mkdir('dist/server', { recursive: true });
await build({
  stdin: {
    contents: 'import {createWorker} from "./worker.mjs"; export default createWorker(' + JSON.stringify(html) + ');',
    resolveDir: process.cwd()
  },
  outfile: 'dist/server/index.js',
  bundle: true,
  minify: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022'
});
await writeFile('dist/index.html', html);
console.log('Built dist/index.html and dist/server/index.js');
