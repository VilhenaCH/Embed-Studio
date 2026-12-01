import { FILE_LIMIT, TOTAL_LIMIT, attachmentName, discordRequest, embedAttachments, imageFormat, isAttachment } from './images.js?v=2.5.0';

export { isAttachment };

// Local binary storage, separate from the small JSON drafts in localStorage.
const files = new Map();
const previews = new Map();
let database = null;
export function localFile(url) { return isAttachment(url) ? files.get(attachmentName(url)) : undefined; }
export function localPreview(url) {
  const entry = localFile(url);
  if (!entry) return '';
  if (!previews.has(entry.filename)) previews.set(entry.filename, URL.createObjectURL(entry.blob));
  return previews.get(entry.filename);
}
export function attachmentURLs(message) {
  const urls = embedAttachments(message.embeds);
  if (isAttachment(message.avatar_url) && !urls.includes(message.avatar_url)) urls.push(message.avatar_url);
  return urls;
}
export async function initializeUploads(messages) {
  try {
    database = await new Promise((resolve, reject) => {
      const request = indexedDB.open('embedstudio.images.v1', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('images', {keyPath: 'filename'});
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Armazenamento ocupado.'));
    });
    database.onversionchange = () => { database.close(); database = null; };
    const stored = await new Promise((resolve, reject) => {
      const request = database.transaction('images').objectStore('images').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const used = new Set(messages.flatMap(attachmentURLs).map(attachmentName));
    const transaction = database.transaction('images', 'readwrite');
    for (const entry of stored) {
      if (used.has(entry.filename) && entry.blob instanceof Blob) { entry.saved = true; files.set(entry.filename, entry); }
      else transaction.objectStore('images').delete(entry.filename);
    }
    transaction.onerror = () => {}; // Cleanup failure must not block the editor.
  } catch { database = null; }
}
export async function storeImage(file, { original, originalName, crop } = {}) {
  if (!file.size) throw Error('Selecione uma imagem que não esteja vazia.');
  if (file.size > FILE_LIMIT) throw Error('Use uma imagem de até 10 MB.');
  const { ext, type } = await imageFormat(file);
  const filename = `imagem_${crypto.randomUUID()}.${ext}`;
  const entry = {filename, name:file.name, blob:file.slice(0,file.size,type)};
  if (original && crop) Object.assign(entry, { original, originalName, crop });
  files.set(filename, entry);
  let saved = false;
  if (database) {
    try {
      await new Promise((resolve, reject) => {
        const transaction = database.transaction('images', 'readwrite');
        transaction.objectStore('images').put(entry);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
      saved = true;
    } catch { /* Keep it available for sending in this tab. */ }
  }
  entry.saved = saved;
  return {url:`attachment://${filename}`, saved};
}
export function uploadErrors(message) {
  const urls = embedAttachments(message.embeds), errors = [];
  if (isAttachment(message.avatar_url) && !localFile(message.avatar_url)) errors.push('Selecione novamente o arquivo do avatar.');
  if (urls.length > 10) errors.push('Use até 10 arquivos de imagem diferentes por mensagem.');
  let size = 0;
  for (const url of urls) {
    const entry = localFile(url);
    if (!entry) errors.push('Uma imagem local está indisponível. Selecione o arquivo novamente na área correspondente.');
    else { size += entry.blob.size; if (entry.blob.size > FILE_LIMIT) errors.push('Uma imagem ultrapassa 10 MB.'); }
  }
  if (size > TOTAL_LIMIT) errors.push('As imagens somadas ultrapassam o limite de 25 MB do editor.');
  return [...new Set(errors)];
}
export function prepareRequest(payload, avatarURL) {
  const errors = uploadErrors(payload);
  if (errors.length) throw Error(errors[0]);
  if (isAttachment(payload.avatar_url)) {
    if (!/^https:\/\//i.test(avatarURL || '')) throw Error('O avatar enviado por arquivo precisa de um endereço HTTPS público.');
    payload = { ...payload, avatar_url: avatarURL };
  }
  return discordRequest(payload, embedAttachments(payload.embeds).map(localFile));
}

export async function uploadStudioMedia(blob, key, { avatar = false, signal } = {}) {
  if (!key) throw Error('Informe a chave de administração do servidor para hospedar o arquivo.');
  const endpoint = './api/admin/media' + (avatar ? '?use=avatar' : '');
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/octet-stream' },
      body: blob,
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw Error('Não foi possível enviar o arquivo ao servidor do Embed Studio.');
  }
  const result = await response.json().catch(() => null);
  if (!result) throw Error('Abra o editor pelo servidor do Embed Studio para hospedar este arquivo.');
  if (!response.ok) throw Error(result.error);
  return result;
}
