import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { webhookURL } from '../core.js';
import { MAX_PHOTO, QUESTION_LIMITS, normalizeForm, renderAnswers } from '../forms-core.js';
import { imageFormat } from '../images.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const staticFiles = new Map(Object.entries({
  '/': ['index.html', 'text/html'],
  '/index.html': ['index.html', 'text/html'],
  '/styles.css': ['styles.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript'],
  '/core.js': ['core.js', 'text/javascript'],
  '/uploads.js': ['uploads.js', 'text/javascript'],
  '/images.js': ['images.js', 'text/javascript'],
  '/forms-core.js': ['forms-core.js', 'text/javascript'],
  '/forms-admin.js': ['forms-admin.js', 'text/javascript'],
  '/form-page.js': ['form-page.js', 'text/javascript'],
  '/preview.js': ['preview.js', 'text/javascript'],
  '/rpg-models.js': ['rpg-models.js', 'text/javascript'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
  '/pwa.js': ['pwa.js', 'text/javascript'],
  '/sw.js': ['sw.js', 'text/javascript'],
  '/offline.html': ['offline.html', 'text/html'],
  '/assets/favicon.svg': ['assets/favicon.svg', 'image/svg+xml'],
  '/assets/ibm-plex-mono.ttf': ['assets/ibm-plex-mono.ttf', 'font/ttf'],
  '/assets/pwa-192.png': ['assets/pwa-192.png', 'image/png'],
  '/assets/pwa-512.png': ['assets/pwa-512.png', 'image/png'],
  '/assets/pwa-maskable-512.png': ['assets/pwa-maskable-512.png', 'image/png'],
}));
const digest = value => createHash('sha256').update(value).digest();
const photoBodyLimit = 2 * MAX_PHOTO + 128 * 1024;

function problem(status, message) {
  return Object.assign(new Error(message), { status });
}

async function readBody(req, limit) {
  let size = 0;
  let exceeded = Number(req.headers['content-length']) > limit;
  if (exceeded) req.resume();
  const chunks = [];
  if (!exceeded) {
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > limit) {
        exceeded = true;
        break;
      }
      chunks.push(chunk);
    }
  }
  if (exceeded) {
    req.resume();
    throw problem(413, 'O envio ultrapassa o limite de tamanho.');
  }
  return Buffer.concat(chunks, size);
}

async function readJson(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
    throw problem(415, 'Envie a configuração como JSON.');
  }
  const buffer = await readBody(req, 128 * 1024);
  try {
    return JSON.parse(buffer.toString('utf8'));
  } catch {
    throw problem(400, 'Configuração inválida.');
  }
}

function adminForm(record) {
  const { webhook, ...form } = record;
  return { ...form, path: '/f/' + form.slug + '-' + form.id };
}

function publicForm(record) {
  return {
    title: record.title,
    intro: record.intro,
    questions: record.questions.map(({ slot, ...question }) => question),
  };
}

async function buildSubmission(record, data) {
  const answers = Object.create(null);
  const photos = Object.create(null);
  const files = [];
  for (const question of record.questions) {
    const entries = data.getAll(question.key);
    if (entries.length > 1) throw Error('Envie apenas uma resposta para cada pergunta.');
    const value = entries[0];
    if (question.type === 'image') {
      if (value === undefined || (value instanceof Blob && !value.size)) {
        if (question.required) throw Error('Anexe uma imagem em “' + question.label + '”.');
        continue;
      }
      if (!(value instanceof Blob) || value.size > MAX_PHOTO) throw Error('Use uma imagem de até 8 MB em “' + question.label + '”.');
      const { ext, type } = await imageFormat(value);
      const filename = 'resposta-' + files.length + '.' + ext;
      files.push({ blob: value.slice(0, value.size, type), filename });
      photos[question.key] = 'attachment://' + filename;
    } else {
      const answer = typeof value === 'string' ? value.trim() : '';
      if (value instanceof Blob || answer.length > QUESTION_LIMITS[question.type]) {
        throw Error('A resposta para “' + question.label + '” está em um formato inválido ou é muito longa.');
      }
      if (!answer && question.required) throw Error('Preencha “' + question.label + '”.');
      answers[question.key] = answer;
    }
  }

  const message = renderAnswers(record, answers, photos);
  if (!files.length) return { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(message) };
  const body = new FormData();
  message.attachments = files.map(({ blob, filename }, id) => {
    body.append('files[' + id + ']', blob, filename);
    return { id, filename };
  });
  body.append('payload_json', JSON.stringify(message));
  return { body };
}

export async function createStudioServer({ adminKey = '', dataDir, publicOrigin = '', fetchDiscord = fetch }) {
  const publicBase = publicOrigin ? new URL(publicOrigin).origin : '';
  const keyDigest = digest('Bearer ' + adminKey);
  await mkdir(dataDir, { recursive: true, mode: 0o700 });
  const db = join(dataDir, 'forms.json');
  let records = [];
  try {
    records = JSON.parse(await readFile(db, 'utf8'));
    if (!Array.isArray(records)) throw Error('Arquivo de formulários inválido.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  let pending = Promise.resolve();

  function mutate(change) {
    const operation = pending.then(async () => {
      const next = records.slice();
      const result = change(next);
      await writeFile(db + '.tmp', JSON.stringify(next), { mode: 0o600 });
      await rename(db + '.tmp', db);
      records = next;
      return result;
    });
    pending = operation.catch(() => {});
    return operation;
  }

  const attempts = new Map();
  let activeSubmissions = 0;

  function admission(id) {
    const now = Date.now();
    for (const [key, bucket] of attempts) {
      if (bucket.until <= now) attempts.delete(key);
    }
    const bucket = attempts.get(id) || { count: 0, until: now + 60_000 };
    if (bucket.count >= 20 || activeSubmissions >= 6) throw problem(429, 'Muitos envios agora. Aguarde um minuto e tente novamente.');
    bucket.count += 1;
    attempts.set(id, bucket);
  }

  async function submit(req, record) {
    const contentType = req.headers['content-type'] || '';
    if (!/^multipart\/form-data\s*;/i.test(contentType)) throw problem(415, 'O formulário precisa ser enviado pela página do site.');
    admission(record.id);
    activeSubmissions += 1;
    try {
      const bytes = await readBody(req, photoBodyLimit);
      let request;
      try {
        const data = await new Response(bytes, { headers: { 'Content-Type': contentType } }).formData();
        request = await buildSubmission(record, data);
      } catch (error) {
        throw problem(400, error instanceof TypeError ? 'O envio do formulário está inválido. Reabra o link e tente novamente.' : error.message);
      }
      const url = webhookURL(record.webhook);
      if (!url) throw problem(503, 'O destino deste formulário está indisponível.');
      url.searchParams.set('wait', 'true');
      let response;
      try {
        response = await fetchDiscord(url, {
          ...request, method: 'POST', redirect: 'error', signal: AbortSignal.timeout(25_000),
        });
      } catch {
        throw problem(502, 'O Discord não confirmou o envio. Confira com a moderação antes de repetir.');
      }
      await response.body?.cancel().catch(() => {});
      if (response.status === 429) throw problem(429, 'O Discord pediu uma pausa. Aguarde um minuto e tente novamente.');
      if (!response.ok) throw problem(502, 'O Discord recusou a publicação. Avise a moderação deste formulário.');
    } finally {
      activeSubmissions -= 1;
    }
  }

  return createServer({ requestTimeout: 60_000, headersTimeout: 15_000 }, async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cache-Control', 'no-store');
    const json = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body));
    };
    try {
      const pathname = new URL(req.url, 'http://localhost').pathname;
      const method = req.method;
      if (method !== 'GET' && method !== 'HEAD') {
        const origin = publicBase || 'http://' + req.headers.host;
        if (req.headers.origin !== origin) throw problem(403, 'Abra o site pelo endereço configurado para usar os formulários.');
      }
      const manage = /^\/api\/admin\/forms(?:\/([a-f0-9]{16}))?$/.exec(pathname);
      if (manage) {
        if (!adminKey) throw problem(503, 'Configure STUDIO_ADMIN_KEY no servidor para publicar formulários.');
        if (!timingSafeEqual(digest(req.headers.authorization || ''), keyDigest)) throw problem(401, 'Chave de administração inválida.');
        const id = manage[1];
        if (method === 'GET' && !id) return json(200, { forms: records.map(adminForm), publicOrigin: publicBase });
        if (method === 'DELETE' && id) {
          await mutate(next => {
            const index = next.findIndex(record => record.id === id);
            if (index < 0) throw problem(404, 'Formulário não encontrado.');
            next.splice(index, 1);
          });
          return json(200, { ok: true });
        }
        if ((method === 'POST' && !id) || (method === 'PUT' && id)) {
          const input = await readJson(req);
          let form;
          try { form = normalizeForm(input); } catch (error) { throw problem(400, error.message); }
          const destination = input.webhook ? webhookURL(input.webhook) : null;
          if (input.webhook && !destination) throw problem(400, 'Selecione um webhook válido do Discord.');
          const saved = await mutate(next => {
            const index = id ? next.findIndex(record => record.id === id) : -1;
            if (id && index < 0) throw problem(404, 'Formulário não encontrado.');
            const existing = next[index];
            const webhook = destination?.href || existing?.webhook;
            if (!webhook) throw problem(400, 'Escolha o webhook que receberá as respostas.');
            if (!id && next.length >= 100) throw problem(409, 'Remova um formulário antigo antes de publicar outro.');
            const record = { ...form, id: id || randomBytes(8).toString('hex'), slug: existing?.slug || form.slug, webhook };
            if (existing) next[index] = record;
            else next.unshift(record);
            return adminForm(record);
          });
          return json(id ? 200 : 201, saved);
        }
        throw problem(405, 'Método indisponível.');
      }
      const publicRoute = /^\/(api\/)?f\/([a-z0-9-]{1,48})-([a-f0-9]{16})$/.exec(pathname);
      const record = publicRoute && records.find(item => item.id === publicRoute[3] && item.slug === publicRoute[2]);
      if (publicRoute?.[1]) {
        if (!record) throw problem(404, 'Este formulário está indisponível.');
        if (method === 'GET') return json(200, publicForm(record));
        if (method === 'POST') {
          await submit(req, record);
          return json(200, { ok: true });
        }
        throw problem(405, 'Método indisponível.');
      }
      const asset = publicRoute ? ['form-page.html', 'text/html'] : staticFiles.get(pathname);
      if (!asset || !['GET', 'HEAD'].includes(method)) throw problem(404, 'Página não encontrada.');
      const [file, type] = asset;
      const content = await readFile(join(root, file));
      const contentType = type.startsWith('text/') || type === 'application/manifest+json' ? type + '; charset=utf-8' : type;
      res.writeHead(publicRoute && !record ? 404 : 200, { 'Content-Type': contentType });
      res.end(method === 'HEAD' ? undefined : content);
    } catch (error) {
      if (!res.destroyed && !res.headersSent) {
        if (!error.status) console.error('Falha interna no Embed Studio:', error.code || error.name);
        json(error.status || 500, error.status ? { error: error.message } : { error: 'Erro no servidor do Embed Studio.' });
      }
    }
  });
}
