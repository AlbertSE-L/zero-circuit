import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
await build({
  absWorkingDir:fileURLToPath(new URL('../',import.meta.url)),
  entryPoints:['src/server/dev-server.ts'],outfile:'release/server.cjs',
  bundle:true,platform:'node',target:'node22',format:'cjs',minify:true,
  // Upstream uses the in-memory store; this optional boardgame.io adapter is not installed or enabled.
  external:['node-persist'],
  legalComments:'external',logLevel:'info',
});
