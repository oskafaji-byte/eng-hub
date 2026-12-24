// Explicit local export to a chosen sibling application, no runtime dependency.
import {build} from 'esbuild';
import {resolve,join} from 'node:path';
import {existsSync} from 'node:fs';
const target=resolve(process.argv[2]||'');
if(!existsSync(join(target,'public/js/awn-assistant.js')))throw Error('Pass the Awn application directory');
await build({entryPoints:['src/lib/companionEngine.ts'],bundle:true,format:'iife',globalName:'CompanionEngine',
  target:'es2022',outfile:join(target,'public/js/companion-engine.js')});
