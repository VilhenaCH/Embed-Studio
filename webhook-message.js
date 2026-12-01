import { importPayload, payload, safeURL, webhookURL } from './core.js?v=2.4.0';
import { embedAttachments, imageValue, IMAGE_PROPERTIES, setImageValue } from './images.js?v=2.4.0';

const snowflake = /^\d{16,22}$/;
const messageHosts = new Set(['discord.com', 'ptb.discord.com', 'canary.discord.com', 'discordapp.com']);
const cdnHosts = new Set(['cdn.discordapp.com', 'media.discordapp.net']);
const fileFields = Object.keys(IMAGE_PROPERTIES);

export function parseMessageTarget(value, thread = '') {
  const input = value.trim();
  const topic = thread.trim();
  if (topic && !snowflake.test(topic)) throw Error('Informe um ID de tópico válido.');
  if (snowflake.test(input)) return { id: input, channel: '', thread: topic, link: '' };

  let url;
  try { url = new URL(input); } catch { throw Error('Cole o link da mensagem do Discord ou informe o ID dela.'); }
  const route = /^\/channels\/(\d{16,22}|@me)\/(\d{16,22})\/(\d{16,22})\/?$/.exec(url.pathname);
  if (!route || url.protocol !== 'https:' || !messageHosts.has(url.hostname) || url.port || url.username || url.password) {
    throw Error('Cole um link válido de mensagem do Discord.');
  }
  return {
    id: route[3], channel: route[2], thread: topic,
    link: 'https://discord.com/channels/' + route[1] + '/' + route[2] + '/' + route[3],
  };
}

export function webhookMessageURL(webhook, target, { components = false } = {}) {
  const url = webhookURL(webhook);
  if (!url) throw Error('Informe a URL do webhook que publicou essa mensagem.');
  if (url.hostname === 'discordapp.com') url.hostname = 'discord.com';
  if (!snowflake.test(target.id) || (target.thread && !snowflake.test(target.thread))) {
    throw Error('A mensagem ou o tópico tem um ID inválido.');
  }
  url.pathname += '/messages/' + target.id;
  if (target.thread) url.searchParams.set('thread_id', target.thread);
  if (components) url.searchParams.set('with_components', 'true');
  return url;
}

function attachmentId(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !cdnHosts.has(url.hostname)) return '';
    return /^\/attachments\/\d{16,22}\/(\d{16,22})\//.exec(url.pathname)?.[1] || '';
  } catch {
    return '';
  }
}

function findAttachment(files, url) {
  const id = attachmentId(url);
  if (id) return files.find(file => file.id === id);
  if (typeof url === 'string' && url.startsWith('attachment://')) {
    return files.find(file => url === 'attachment://' + file.filename);
  }
}

function attachedAssets(message, files) {
  const used = new Set();
  for (const embed of message.embeds) {
    for (const slot of fileFields) {
      const file = findAttachment(files, imageValue(embed, slot));
      if (file) used.add(file.id);
    }
  }
  return used;
}

function simpleComponents(rows) {
  return rows.length <= 1 && rows.every(row => row?.type === 1 && Array.isArray(row.components) &&
    row.components.length <= 5 && row.components.every(button => button?.type === 2 && button.style === 5 &&
      typeof button.label === 'string' && safeURL(button.url) && !button.emoji && !button.disabled && !button.custom_id));
}

export function readPublished(raw, target) {
  if (!raw || raw.id !== target.id || !Array.isArray(raw.embeds)) throw Error('O Discord não retornou os dados desta mensagem.');
  if (Number(raw.flags) & (1 << 15)) throw Error('Esta mensagem usa Components V2. Abra um embed tradicional para editar aqui.');

  const attachments = Array.isArray(raw.attachments) ? raw.attachments.filter(file => snowflake.test(file?.id ?? '')) : [];
  const embeds = structuredClone(raw.embeds.filter(embed => embed && (!embed.type || embed.type === 'rich')));
  for (const embed of embeds) {
    for (const slot of fileFields) {
      const section = embed[slot];
      if (!section) continue;
      const original = imageValue(embed, slot);
      const proxy = section.proxy_url || section.proxy_icon_url;
      const file = findAttachment(attachments, original) || findAttachment(attachments, proxy);
      if (file && safeURL(file.url)) setImageValue(embed, slot, file.url);
    }
  }

  const rows = Array.isArray(raw.components) ? raw.components : [];
  const componentsEditable = simpleComponents(rows);
  let message;
  try {
    message = importPayload({ content: raw.content || '', embeds, ...(componentsEditable ? { components: rows } : {}) });
  } catch (error) {
    throw Error('Não foi possível abrir a mensagem no editor. ' + error.message);
  }
  const author = raw.author;
  message.username = typeof author?.username === 'string' ? author.username : '';
  const avatar = typeof author?.avatar === 'string' && /^(a_)?[a-f0-9]{32}$/i.test(author.avatar) ? author.avatar : '';
  if (avatar && snowflake.test(author.id ?? '')) {
    message.avatar_url = 'https://cdn.discordapp.com/avatars/' + author.id + '/' + avatar + (avatar.startsWith('a_') ? '.gif' : '.png');
  }
  const guild = raw.guild_id;
  const channel = raw.channel_id;
  const link = target.link || (snowflake.test(guild ?? '') && snowflake.test(channel ?? '')
    ? 'https://discord.com/channels/' + guild + '/' + channel + '/' + raw.id : '');
  return {
    target: { ...target, link }, message, attachments, componentsEditable,
    embedAttachmentIds: attachedAssets(message, attachments), revision: raw.edited_timestamp ?? null,
  };
}

export function editPayload(message, published) {
  const { embeds, components } = payload(message);
  const inUse = attachedAssets({ embeds }, published.attachments);
  const attachments = published.attachments.filter(file =>
    !published.embedAttachmentIds.has(file.id) || inUse.has(file.id)).map(({ id }) => ({ id }));
  if (attachments.length + embedAttachments(embeds).length > 10) throw Error('A mensagem editada pode ter até 10 anexos.');

  for (const embed of embeds) {
    for (const slot of fileFields) {
      const file = findAttachment(published.attachments, imageValue(embed, slot));
      if (!file?.url || attachmentId(file.url) !== file.id) continue;
      const permanent = new URL(file.url);
      permanent.search = '';
      permanent.hash = '';
      setImageValue(embed, slot, permanent.href);
    }
  }
  return {
    content: message.content, embeds, allowed_mentions: { parse: [] }, attachments,
    ...(published.componentsEditable ? { components: components || [] } : {}),
  };
}

export function editResponseError(status) {
  if (status === 401 || status === 403) return 'O Discord recusou o acesso. Use a URL do webhook que publicou essa mensagem.';
  if (status === 404) return 'Mensagem não encontrada. Confira o link ou ID, o webhook original e o ID do tópico, se houver.';
  if (status === 429) return 'O Discord pediu uma pausa. Aguarde um pouco antes de tentar novamente.';
  if (status === 413) return 'O Discord recusou o tamanho dos arquivos. Use imagens menores.';
  if (status === 400) return 'O Discord recusou a solicitação. Confira a mensagem, os anexos e o tópico.';
  return 'O Discord retornou o erro ' + status + '.';
}

export async function getPublishedMessage(webhook, target, { signal, fetcher = fetch } = {}) {
  const get = current => fetcher(webhookMessageURL(webhook, current), {
    signal, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
  });
  let response = await get(target);
  if (!target.thread && target.channel && [400, 404].includes(response.status)) {
    await response.body?.cancel().catch(() => {});
    target = { ...target, thread: target.channel };
    response = await get(target);
  }
  if (!response.ok) throw Error(editResponseError(response.status));
  return readPublished(await response.json(), target);
}
