export const IMAGE_ACCEPT = 'image/png,image/jpeg,image/gif,image/webp,.png,.jpg,.jpeg,.gif,.webp';
export const FILE_LIMIT = 10 * 1024 * 1024;
export const TOTAL_LIMIT = 25 * 1024 * 1024;
export const IMAGE_PROPERTIES = { image: 'url', thumbnail: 'url', author: 'icon_url', footer: 'icon_url' };
export const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
export const STUDIO_FILENAME = /^studio_[a-f0-9]{64}\.(png|jpg|gif|webp)$/;
export const isAttachment = url => /^attachment:\/\/[a-zA-Z0-9_-]+\.(?:png|jpg|jpeg|gif|webp)$/.test(url || '');
export const attachmentName = url => (url || '').slice('attachment://'.length);

export function imageValue(target, slot) {
  return slot === 'avatar' ? target.avatar_url : target[slot]?.[IMAGE_PROPERTIES[slot]];
}

export function setImageValue(target, slot, value) {
  if (slot === 'avatar') target.avatar_url = value;
  else target[slot][IMAGE_PROPERTIES[slot]] = value;
}

export function embedAttachments(embeds) {
  return [...new Set((embeds || []).flatMap(embed => Object.keys(IMAGE_PROPERTIES)
    .map(slot => imageValue(embed, slot))).filter(isAttachment))];
}

export function discordRequest(payload, files) {
  if (!files.length) return { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) };
  const form = new FormData();
  const attachments = files.map(({ blob, filename }, id) => {
    form.append('files[' + id + ']', blob, filename);
    return { id, filename };
  });
  form.append('payload_json', JSON.stringify({ ...payload, attachments: [...(payload.attachments || []), ...attachments] }));
  return { body: form };
}

export async function imageFormat(file) {
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const matches = (offset, signature) => signature.every((value, index) => bytes[offset + index] === value);
  if (matches(0, [137, 80, 78, 71, 13, 10, 26, 10])) return { ext: 'png', type: 'image/png' };
  if (matches(0, [255, 216, 255])) return { ext: 'jpg', type: 'image/jpeg' };
  if (matches(0, [71, 73, 70, 56]) && [55, 57].includes(bytes[4]) && bytes[5] === 97) {
    return { ext: 'gif', type: 'image/gif' };
  }
  if (matches(0, [82, 73, 70, 70]) && matches(8, [87, 69, 66, 80])) {
    return { ext: 'webp', type: 'image/webp' };
  }
  throw Error('Formato não aceito. Escolha uma imagem PNG, JPG, GIF ou WebP.');
}
