import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAssets } from '../server/assets.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function copy(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tsedaka-assets-'));
  for (const f of ['index.html', 'sw.js', 'manifest.webmanifest', 'css', 'js', 'icons']) fs.cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('modifier un fichier JS, CSS ou HTML change la version', (t) => {
  const dir = copy(t), a = createAssets(dir), seen = new Set([a.version()]);
  for (const f of ['js/store.js', 'css/style.css', 'index.html']) { fs.appendFileSync(path.join(dir, f), '\n'); seen.add(a.version()); }
  assert.equal(seen.size, 4);
});

test('la version dépend du contenu, pas de la date', (t) => {
  const dir = copy(t), before = createAssets(dir).version();
  fs.utimesSync(path.join(dir, 'js/app.js'), new Date(), new Date(Date.now() + 1e6));
  assert.equal(createAssets(dir).version(), before);
});

test('toutes les adresses de la page et tous les imports portent la version', () => {
  const a = createAssets(ROOT), v = a.version();
  const html = a.get('/dons').body;
  assert.ok(html.includes(`/js/app.js?v=${v}"`) && html.includes(`/css/style.css?v=${v}"`) && html.includes(`name="app-version" content="${v}"`));
  assert.doesNotMatch(html, /"\/(css|js)\/[\w.-]+"/);
  for (const f of fs.readdirSync(path.join(ROOT, 'js'))) {
    const raw = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
    const out = String(a.get('/js/' + f).body);
    const count = (s, re) => (s.match(re) || []).length;
    assert.equal(count(out, new RegExp(`['"]\\./[\\w.-]+\\.js\\?v=${v}['"]`, 'g')), count(raw, /^(import|\}).*['"]\.\/[\w.-]+\.js['"]/gm), f);
  }
  assert.ok(a.get('/sw.js').body.includes(`const VERSION = '${v}'`));
});

test('le hors-ligne connaît tous les fichiers JS', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const f of fs.readdirSync(path.join(ROOT, 'js'))) assert.ok(sw.includes(`js/${f}`), f);
});

test('cache long pour la bonne version seulement, rien hors des fichiers publics', () => {
  const a = createAssets(ROOT), cc = (u) => a.get(u).headers['Cache-Control'];
  assert.match(cc(`/js/app.js?v=${a.version()}`), /immutable/);
  assert.equal(cc('/js/app.js?v=ancienne'), 'no-cache');
  assert.equal(cc('/'), 'no-cache');
  assert.equal(cc('/version.json'), 'no-store');
  for (const u of ['/server/server.js', '/.env', '/js/../.env', '/js/%2e%2e%2f.env', '/data/tsedaka.db']) assert.equal(a.get(u).code === 200 && !String(a.get(u).body).includes('<!doctype html>'), false, u);
});
