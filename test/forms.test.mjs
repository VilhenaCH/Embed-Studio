import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { blankEmbed, payload, validate } from '../core.js';
import { prepareRequest, storeImage } from '../uploads.js';
import { createStudioServer } from '../server/studio.mjs';

const adminKey = 'local-only-administration-key-for-testing';
const hook = 'https://discord.com/api/webhooks/123456789012345678/algo-teste';
const fixture = {
  slug: 'ficha-do-rpg',
  title: 'Ficha do RPG',
  intro: 'Inscreva seu personagem.',
  questions: [
    { key: 'nome', label: 'Nome', type: 'short', required: true },
    { key: 'classe', label: 'Classe', type: 'short', required: false },
    { key: 'retrato', label: 'Retrato', type: 'image', required: true, slot: 'image' },
  ],
  embed: { ...blankEmbed(), title: 'Ficha de {{nome}}' },
  webhook: hook,
};
const png = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jDioAAAAASUVORK5CYII=', 'base64'));
let directory, server, origin, published;
const sent = [];

before(async () => {
  directory = await mkdtemp(join(tmpdir(), 'studio-forms-'));
  await start();
});

async function start(options = {}) {
  server = await createStudioServer({
    adminKey, dataDir: directory,
    ...options,
    fetchDiscord: async (url, request) => {
      sent.push({ url: String(url), request });
      return new Response('{}', { status: 200 });
    },
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
}

after(async () => {
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  if (directory) await rm(directory, { recursive: true, force: true });
});

function api(path, { method = 'GET', auth, body, foreignOrigin } = {}) {
  const headers = {};
  if (method !== 'GET') headers.Origin = foreignOrigin ?? origin;
  if (auth) headers.Authorization = `Bearer ${auth}`;
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  return fetch(origin + path, { method, headers, body });
}

test('only the administrator can publish and public links expose only questions', async () => {
  assert.equal((await api('/api/admin/forms', { method: 'POST', body: fixture })).status, 401);
  const res = await api('/api/admin/forms', { method: 'POST', auth: adminKey, body: fixture });
  assert.equal(res.status, 201);
  published = await res.json();
  assert.match(published.path, /^\/f\/ficha-do-rpg-[a-f0-9]{16}$/);
  assert.equal((await api(published.path)).status, 200);
  const result = await api('/api' + published.path);
  assert.deepEqual(await result.json(), {
    title: 'Ficha do RPG', intro: 'Inscreva seu personagem.',
    questions: fixture.questions.map(({ slot, ...question }) => question),
  });
});

test('posts mapped answers and an uploaded image as one Discord embed', async () => {
  const answers = new FormData();
  answers.set('nome', 'Ari');
  answers.set('classe', 'Barda');
  answers.set('retrato', new Blob([png], { type: 'image/png' }), 'avatar.png');
  const res = await api('/api' + published.path, { method: 'POST', body: answers });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, hook + '?wait=true');
  const form = sent[0].request.body;
  const message = JSON.parse(form.get('payload_json'));
  assert.equal(message.embeds[0].title, 'Ficha de Ari');
  assert.deepEqual(message.embeds[0].fields, [{ name: 'Classe', value: 'Barda', inline: false }]);
  assert.deepEqual(message.embeds[0].image, { url: 'attachment://resposta-0.png' });
  assert.deepEqual(message.allowed_mentions, { parse: [] });
  assert.deepEqual(new Uint8Array(await form.get('files[0]').arrayBuffer()), png);
});

test('rejects missing or invalid images and cross-origin submissions', async () => {
  const answers = new FormData();
  answers.set('nome', 'Ari');
  assert.equal((await api('/api' + published.path, { method: 'POST', body: answers })).status, 400);
  answers.set('retrato', new Blob(['dados inválidos'], { type: 'image/png' }), 'avatar.png');
  assert.equal((await api('/api' + published.path, { method: 'POST', body: answers })).status, 400);
  assert.equal((await api('/api' + published.path, {
    method: 'POST', body: answers, foreignOrigin: 'https://exemplo.test',
  })).status, 403);
  assert.equal(sent.length, 1);
});

test('updates a form without changing its public link and persists it across restarts', async () => {
  const res = await api('/api/admin/forms/' + published.id, {
    method: 'PUT', auth: adminKey, body: { ...fixture, title: 'Ficha revisada', webhook: '' },
  });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).path, published.path);
  await new Promise(resolve => server.close(resolve));
  await start();
  const publicForm = await api('/api' + published.path);
  assert.equal((await publicForm.json()).title, 'Ficha revisada');
  assert.equal((await api('/api/admin/forms/' + published.id, { method: 'DELETE', auth: adminKey })).status, 200);
  assert.equal((await api('/api' + published.path)).status, 404);
});

test('the hosted editor exposes a standalone manifest, Android icons and a service worker', async () => {
  const home = await api('/');
  assert.match(await home.text(), /rel="manifest" href="\.\/manifest\.webmanifest"/);
  const manifestResponse = await api('/manifest.webmanifest');
  assert.equal(manifestResponse.status, 200);
  assert.match(manifestResponse.headers.get('content-type'), /^application\/manifest\+json/);
  const manifest = await manifestResponse.json();
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  for (const size of ['192x192', '512x512']) {
    const icon = manifest.icons.find(item => item.sizes === size && item.purpose === 'any');
    assert(icon, 'Falta o ícone de ' + size);
    const response = await api(new URL(icon.src, origin).pathname);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/png');
    const bytes = Buffer.from(await response.arrayBuffer());
    const side = Number(size.split('x')[0]);
    assert.equal(bytes.readUInt32BE(16), side);
    assert.equal(bytes.readUInt32BE(20), side);
  }
  const maskable = manifest.icons.find(icon => icon.purpose === 'maskable');
  assert(maskable, 'Falta o ícone adaptável.');
  assert.equal((await api(new URL(maskable.src, origin).pathname)).status, 200);
  const worker = await api('/sw.js');
  assert.equal(worker.status, 200);
  assert.match(worker.headers.get('content-type'), /^text\/javascript/);
});

test('all embed image slots accept local GIFs and the avatar uses a published HTTPS URL', async () => {
  const gif = Buffer.from('R0lGODlhAQABAIABAP///wAAACwAAAAAAQABAAACAkQBADs=', 'base64');
  const upload = await storeImage(new File([gif], 'retrato.gif', { type: 'image/gif' }));
  const url = upload.url;
  const message = {
    username: '', avatar_url: url, content: '', embeds: [{
      ...blankEmbed(), title: 'Ficha',
      author: { name: 'Autor', url: '', icon_url: url },
      footer: { text: 'Rodapé', icon_url: url },
      image: { url }, thumbnail: { url },
    }],
  };
  assert.deepEqual(validate(message).errors, []);
  const request = prepareRequest(payload(message), 'https://studio.example/media/avatar.gif');
  const output = JSON.parse(request.body.get('payload_json'));
  assert.equal(output.avatar_url, 'https://studio.example/media/avatar.gif');
  assert.equal(output.embeds[0].author.icon_url, url);
  assert.equal(output.embeds[0].footer.icon_url, url);
  assert.equal(output.embeds[0].image.url, url);
  assert.equal(output.embeds[0].thumbnail.url, url);
  assert.equal(output.attachments.length, 1);
  assert.equal(request.body.get('files[0]').type, 'image/gif');
  assert.deepEqual(Buffer.from(await request.body.get('files[0]').arrayBuffer()), gif);
});

test('hosted form template images survive restart and are sent with the player upload', async () => {
  const mediaHeaders = {
    Origin: origin, Authorization: 'Bearer ' + adminKey, 'Content-Type': 'application/octet-stream',
  };
  const media = await fetch(origin + '/api/admin/media', { method: 'POST', headers: mediaHeaders, body: png });
  assert.equal(media.status, 201);
  const { attachment, path } = await media.json();
  assert.match(attachment, /^attachment:\/\/studio_[a-f0-9]{64}\.png$/);
  assert.equal((await api(path)).headers.get('Content-Type'), 'image/png');

  const data = {
    ...fixture,
    slug: 'ficha-com-arte',
    embed: {
      ...fixture.embed, thumbnail: { url: attachment },
      author: { name: 'Arquivo', icon_url: attachment, url: '' },
      footer: { text: 'Registro', icon_url: attachment },
    },
  };
  const form = await api('/api/admin/forms', { method: 'POST', auth: adminKey, body: data });
  assert.equal(form.status, 201);
  const link = (await form.json()).path;
  await new Promise(resolve => server.close(resolve));
  await start();

  const answers = new FormData();
  answers.set('nome', 'Íris');
  answers.set('retrato', new Blob([png], { type: 'image/png' }), 'jogador.png');
  const response = await api('/api' + link, { method: 'POST', body: answers });
  assert.equal(response.status, 200);
  const request = sent.at(-1).request.body;
  const payload = JSON.parse(request.get('payload_json'));
  const result = payload.embeds[0];
  assert.equal(result.author.icon_url, attachment);
  assert.equal(result.footer.icon_url, attachment);
  assert.equal(result.thumbnail.url, attachment);
  assert.equal(result.image.url, 'attachment://resposta-0.png');
  assert.equal(payload.attachments.length, 2);
  assert.deepEqual(new Uint8Array(await request.get('files[1]').arrayBuffer()), png);
});

test('avatar files are published only by the administrator and returned with a public HTTPS address', async () => {
  await new Promise(resolve => server.close(resolve));
  const publicOrigin = 'https://studio.example';
  await start({ publicOrigin });
  const gif = Buffer.from('R0lGODlhAQABAIABAP///wAAACwAAAAAAQABAAACAkQBADs=', 'base64');
  const post = auth => fetch(origin + '/api/admin/media?use=avatar', {
    method: 'POST',
    headers: { Origin: publicOrigin, Authorization: 'Bearer ' + auth, 'Content-Type': 'application/octet-stream' },
    body: gif,
  });
  assert.equal((await post('incorreta')).status, 401);
  const response = await post(adminKey);
  assert.equal(response.status, 201);
  const { url, path } = await response.json();
  assert.equal(url, publicOrigin + path);
  assert.match(url, /\.gif$/);
  const downloaded = await api(path);
  assert.equal(downloaded.headers.get('Content-Type'), 'image/gif');
  assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()), gif);
});
