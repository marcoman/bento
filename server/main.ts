import http from 'node:http';
import { createProductionHandler } from './app';
import { getDataDir } from './dataDir';
import { getLogDir } from './logDir';

const port = Number(process.env.BENTO_PORT || '8788');
const host = (process.env.BENTO_HOST || '0.0.0.0').trim() || '0.0.0.0';

if (!Number.isInteger(port) || port <= 0 || port > 65535) {
  console.error(`Invalid BENTO_PORT: ${process.env.BENTO_PORT}`);
  process.exit(1);
}

const server = http.createServer(createProductionHandler());
server.listen(port, host, () => {
  console.log(`bento listening on http://${host}:${port}/`);
  console.log(`data ${getDataDir()}`);
  console.log(`logs ${getLogDir()}`);
});
