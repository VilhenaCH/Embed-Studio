import { escapeHTML as esc, safeURL, markdown } from './core.js?v=2.2.0';
import { localPreview } from './uploads.js?v=2.2.0';
import { attachmentName, isAttachment, STUDIO_FILENAME } from './images.js?v=2.2.0';

export function imageControl(slot, url) {
  return (isAttachment(url) ? '[data-image-upload="' : '[data-image-url="') + slot + '"]';
}

export function previewTarget(label, selector, content, { index, className = '' } = {}) {
  return '<div class="preview-target ' + className + '" role="button" tabindex="0" title="Editar ' + esc(label) +
    '" aria-label="Editar ' + esc(label) + '" data-preview-target="' + esc(selector) + '"' +
    (index === undefined ? '' : ' data-preview-embed="' + index + '"') + '>' + content + '</div>';
}

export function previewImage(url, className, alt) {
  const hosted = isAttachment(url) && STUDIO_FILENAME.test(attachmentName(url)) ? './media/' + attachmentName(url) : '';
  const src = localPreview(url) || safeURL(url) || hosted;
  return src ? '<img class="' + className + '" src="' + esc(src) + '" alt="' + esc(alt) + '" referrerpolicy="no-referrer">' : '';
}

export function previewMarkdown(value) {
  return markdown(value).replace(/<a\b[^>]*>(.*?)<\/a>/gs, '<span class="embed-link">$1</span>');
}

export function renderEmbedPreview(embed, index) {
  const editable = index !== undefined;
  const target = (label, selector, content, className = '') => editable
    ? previewTarget(label, selector, content, { index, className })
    : '<div class="' + className + '">' + content + '</div>';
  const control = key => '[data-embed="' + key + '"]';
  const textTarget = (label, key, content, className) => target(label, control(key), content, className);
  const color = /^#[0-9a-f]{6}$/i.test(embed.color) ? embed.color : '#5865f2';
  const linked = (text, url) => url ? '<span class="embed-link">' + esc(text) + '</span>' : esc(text);
  const media = (slot, label, className) => {
    const image = previewImage(embed[slot]?.url, className, label);
    return image ? target(label, imageControl(slot, embed[slot]?.url), image, className + '-target') : '';
  };
  const authorIcon = previewImage(embed.author?.icon_url, 'embed-icon', 'Ícone do autor');
  const author = embed.author?.name ? '<div class="embed-author">' +
    (authorIcon ? target('ícone do autor', imageControl('author', embed.author.icon_url), authorIcon) : '') +
    textTarget('nome do autor', 'author.name', linked(embed.author.name, embed.author.url)) + '</div>' : '';
  const title = embed.title ? textTarget('título', 'title', linked(embed.title, embed.url), 'embed-title') : '';
  const description = embed.description ? textTarget('descrição', 'description', previewMarkdown(embed.description), 'embed-description') : '';
  const fields = embed.fields?.length ? '<div class="embed-fields">' + embed.fields.map((field, position) => {
    const selector = '[data-field="' + position + '"]';
    return '<div class="embed-field ' + (field.inline ? 'inline' : '') + '">' +
      target('nome do campo ' + (position + 1), selector + '[data-key="name"]', esc(field.name || 'Nome do campo'), 'embed-field-name') +
      target('texto do campo ' + (position + 1), selector + '[data-key="value"]', previewMarkdown(field.value || 'Texto do campo'), 'embed-field-value') + '</div>';
  }).join('') + '</div>' : '';
  const footerIcon = previewImage(embed.footer?.icon_url, 'embed-icon', 'Ícone do rodapé');
  const time = embed.timestamp && !Number.isNaN(Date.parse(embed.timestamp))
    ? target('data e hora', '#timestamp-value', esc(new Date(embed.timestamp).toLocaleString('pt-BR')), 'embed-time') : '';
  const footer = embed.footer?.text || time ? '<div class="embed-footer">' +
    (footerIcon ? target('ícone do rodapé', imageControl('footer', embed.footer.icon_url), footerIcon) : '') +
    (embed.footer?.text ? textTarget('rodapé', 'footer.text', esc(embed.footer.text)) : '') + time + '</div>' : '';
  const empty = !title && !description && !author && !fields && !footer && !embed.image?.url && !embed.thumbnail?.url;
  const colorEdit = editable ? target('cor do destaque', 'input[type="color"][data-embed="color"]', '', 'preview-color') : '';
  return '<article class="discord-embed" style="--embed-color:' + color + '">' + colorEdit +
    media('thumbnail', 'miniatura', 'embed-thumbnail') + author + title + description +
    (empty ? textTarget('título', 'title', 'Adicionar título', 'embed-empty') : '') +
    fields + media('image', 'imagem principal', 'embed-image') + footer + '</article>';
}
