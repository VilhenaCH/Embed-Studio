import { resolve } from 'node:path';
import { createStudioServer } from './studio.mjs';

const { STUDIO_ADMIN_KEY = '', STUDIO_DATA_DIR, PUBLIC_ORIGIN, HOST = '127.0.0.1', PORT = '8787' } = process.env;
if (STUDIO_ADMIN_KEY && STUDIO_ADMIN_KEY.length < 24) {
  throw Error('Use uma STUDIO_ADMIN_KEY com pelo menos 24 caracteres.');
}
if (PUBLIC_ORIGIN && !/^https:\/\//.test(PUBLIC_ORIGIN) && !/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(PUBLIC_ORIGIN)) {
  throw Error('Use o endereço HTTPS público do site em PUBLIC_ORIGIN.');
}

const server = await createStudioServer({
  adminKey: STUDIO_ADMIN_KEY,
  dataDir: resolve(STUDIO_DATA_DIR || 'data'),
  publicOrigin: PUBLIC_ORIGIN,
});
server.listen(Number(PORT), HOST, () => {
  console.log('Embed Studio: ' + (PUBLIC_ORIGIN || 'http://' + HOST + ':' + PORT));
});
