// Version automatique des fichiers de l'app : chaque adresse reçoit « ?v=<empreinte> ».
// L'empreinte est calculée sur le CONTENU de tous les fichiers (la date change avec Git et Docker) :
// dès qu'un fichier JS, CSS, HTML ou une icône change, toutes les adresses changent aussi.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const PUBLIC = /^\/(index\.html|sw\.js|manifest\.webmanifest|(css|js|icons)\/[\w.-]+)$/;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
};

export function createAssets(root) {
  const list = () => ['index.html', 'sw.js', 'manifest.webmanifest',
    ...['css', 'js', 'icons'].flatMap((d) => fs.readdirSync(path.join(root, d)).sort().map((f) => `${d}/${f}`))]
    .filter((f) => PUBLIC.test('/' + f));
  let sig = '';
  let ver = '';

  function version() {
    const files = list();
    const now = files.map((f) => { const s = fs.statSync(path.join(root, f)); return `${f}:${s.size}:${s.mtimeMs}`; }).join('|');
    if (now !== sig) {
      const h = crypto.createHash('sha256');
      for (const f of files) h.update(f + '\0').update(fs.readFileSync(path.join(root, f))).update('\0');
      ver = h.digest('hex').slice(0, 12);
      sig = now;
    }
    return ver;
  }

  function transform(p, data, v) {
    if (p === '/index.html') {
      return data.toString('utf8')
        .replace(/((?:href|src)="\/(?:css|js|icons)\/[\w.-]+)"/g, `$1?v=${v}"`)
        .replace('</head>', `  <meta name="app-version" content="${v}">\n</head>`);
    }
    if (p === '/sw.js') return data.toString('utf8').replace("const VERSION = 'dev'", `const VERSION = '${v}'`);
    // Les modules s'importent entre eux : même version partout, sinon un module serait chargé deux fois.
    if (p.startsWith('/js/')) return data.toString('utf8').replace(/(\b(?:from|import)\s*\(?\s*)(['"])(\.\/[\w.-]+\.js)\2/g, `$1$2$3?v=${v}$2`);
    return data;
  }

  // Réponse pour une adresse du site : { code, body, headers }.
  function get(url) {
    const u = new URL(url, 'http://x');
    let p = decodeURIComponent(u.pathname);
    if (p === '/version.json') return { code: 200, body: JSON.stringify({ v: version() }), headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } };
    if (p === '/' || !path.extname(p)) p = '/index.html'; // adresses du site (/dons, /synthese…) → l'application
    if (!PUBLIC.test(p)) return { code: 404, body: 'Not found', headers: { 'Cache-Control': 'no-store' } };
    let body;
    const v = version();
    try { body = transform(p, fs.readFileSync(path.join(root, p)), v); } catch { return { code: 404, body: 'Not found', headers: { 'Cache-Control': 'no-store' } }; }
    // Adresse avec la bonne version : le navigateur peut la garder, elle ne changera plus jamais.
    const cache = u.searchParams.get('v') === v ? 'public, max-age=31536000, immutable' : 'no-cache';
    return { code: 200, body, headers: { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': cache } };
  }

  return { version, get };
}
