// Petit serveur statique sans dépendance pour tester l'app en local : node tools/serve.js [port]
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAssets } from '../server/assets.js';

const assets = createAssets(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
const port = +(process.argv[2] || process.env.PORT || 5180);

http.createServer((req, res) => {
  try {
    const { code, body, headers } = assets.get(req.url);
    res.writeHead(code, headers).end(body);
  } catch { res.writeHead(400).end('Bad request'); }
}).listen(port, () => console.log(`Tsédaka : http://localhost:${port}`));
