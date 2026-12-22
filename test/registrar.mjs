// Se carga con `node --import ./test/registrar.mjs` (ver package.json → test:logica).
import { register } from 'node:module';

register('./resolver.mjs', import.meta.url);
