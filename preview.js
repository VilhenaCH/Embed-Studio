import { EMBED_COLUMNS, escapeHTML as esc, safeURL, markdown } from './core.js?v=2.7.0';
import { localPreview } from './uploads.js?v=2.7.0';
import { attachmentName, isAttachment, STUDIO_FILENAME } from './images.js?v=2.7.0';

export function previewFieldRows(fields) {
  const rows = [];
  for (const [position, field] of fields.entries()) {
    const previous = rows.at(-1);
    if (field.inline && previous?.inline && previous.end - previous.start < EMBED_COLUMNS) {
      previous.end = position + 1;
    } else {
      rows.push({ start: position, end: position + 1, inline: Boolean(field.inline) });
    }
  }
  return rows;
}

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
  const plain = text => markdown(text).replace(/<a\b[^>]*>(.*?)<\/a>/gs, '<span class="embed-link">$1</span>');
  const text = String(value ?? '');
  let rendered = '';
  let start = 0;
  for (const match of text.matchAll(/(?:^|\n)\x60{3}[^\n\x60]*\n([\s\S]*?)\n\x60{3}(?=\n|$)/g)) {
    rendered += plain(text.slice(start, match.index));
    rendered += '<pre class="embed-code-block"><code>' + esc(match[1]) + '</code></pre>';
    start = match.index + match[0].length;
  }
  return rendered + plain(text.slice(start));
}

function actionAttributes(data) {
  return Object.entries(data).map(([key, value]) => ' data-preview-' + key + '="' + esc(value) + '"').join('');
}

const addIcon = '<span class="preview-plus" aria-hidden="true"></span>';

export function previewAddButton(label, data, index) {
  return '<button type="button" class="preview-add-button"' + actionAttributes({ ...data, ...(index === undefined ? {} : { embed: index }) }) +
    '>' + addIcon + '<span>' + esc(label) + '</span></button>';
}

function previewZone(id, label, actions, { index, className = '', body = '', hint = '' } = {}) {
  const menu = 'preview-options-' + (index ?? 'message') + '-' + id;
  return '<div class="preview-zone ' + className + '" data-preview-zone>' + body +
    '<div class="preview-zone-tools"><button type="button" class="preview-zone-trigger" data-preview-menu-toggle aria-expanded="false" aria-controls="' +
    menu + '"' + (hint ? ' aria-label="' + esc(hint) + '"' : '') + '>' + addIcon + '<span>' + esc(label) +
    '</span></button><div id="' + menu + '" class="preview-option-list" role="group" aria-label="' + esc(hint || label) + '" hidden>' +
    actions.map(({ label, data }) => '<button type="button" class="preview-zone-option"' +
      actionAttributes({ ...data, ...(index === undefined ? {} : { embed: index }) }) + '>' + esc(label) + '</button>').join('') +
    '</div></div></div>';
}

export function previewMediaZone(slot, label, options) {
  return previewZone(slot, label, [
    { label: 'Enviar imagem ou GIF', data: { upload: slot } },
    { label: 'Colar uma URL', data: { target: '[data-image-url="' + slot + '"]' } },
  ], options);
}

function renderFieldRows(embed, index, renderTarget) {
  const fields = embed.fields || [];
  const columns = EMBED_COLUMNS;
  const editable = index !== undefined;
  const canAdd = index !== undefined && fields.length < 25;
  const rows = previewFieldRows(fields);
  const actions = (position, columnLabel = 'Adicionar coluna', joinPrevious = false) => [
    { label: columnLabel, data: { field: 'inline', position, ...(joinPrevious ? { join: 'true' } : {}) } },
    { label: 'Adicionar texto em linha inteira', data: { field: 'block', position } },
  ];
  if (!rows.length) return canAdd ? previewZone('fields-empty', 'Adicionar texto', actions(0), {
    index, className: 'preview-field-empty', hint: 'Adicionar texto ou coluna',
  }) : '';
  const rendered = rows.map(({ start, end, inline }, rowIndex) => {
    const cells = fields.slice(start, end).map((field, offset) => {
      const position = start + offset;
      const selector = '[data-field="' + position + '"]';
      return '<div class="embed-field ' + (field.inline ? 'inline' : '') + '">' +
        renderTarget('nome do campo ' + (position + 1), selector + '[data-key="name"]', esc(field.name || 'Nome do campo'), 'embed-field-name') +
        renderTarget('texto do campo ' + (position + 1), selector + '[data-key="value"]', previewMarkdown(field.value || 'Texto do campo'), 'embed-field-value') + '</div>';
    }).join('');
    const row = '<div class="embed-field-row" data-columns="' + (end - start) + '">' + cells + '</div>';
    if (!editable) return row;
    const previous = rows[rowIndex - 1];
    const occupied = previous?.inline ? (previous.end - previous.start) % columns : 0;
    const joinPrevious = !inline && occupied + 2 <= columns;
    let columnLabel = 'Adicionar coluna';
    if (!inline && !joinPrevious) columnLabel = 'Adicionar campo em colunas abaixo';
    else if (inline && end - start === columns) columnLabel = 'Nova linha de colunas';
    const options = canAdd ? actions(end, columnLabel, joinPrevious) : [];
    if (!occupied && end - start !== columns && start + columns <= fields.length) {
      options.push({ label: 'Colocar este e os próximos 2 em colunas', data: { field: 'trio', position: start } });
    }
    return options.length ? previewZone('row-' + start, 'Opções da linha', options, {
      index, className: 'preview-field-zone', body: row, hint: 'Opções da linha a partir do campo ' + (start + 1),
    }) : row;
  });
  return '<div class="embed-fields">' + rendered.join('') + '</div>';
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
  const addText = (label, key) => editable ? previewAddButton(label, { target: control(key) }, index) : '';
  const thumbnail = previewImage(embed.thumbnail?.url, 'embed-thumbnail', 'Miniatura');
  const mainImage = previewImage(embed.image?.url, 'embed-image', 'Imagem do embed');
  const thumbnailBody = thumbnail ? target('miniatura', imageControl('thumbnail', embed.thumbnail.url), thumbnail, '') : '';
  const mainBody = mainImage ? target('imagem principal', imageControl('image', embed.image.url), mainImage, '') : '';
  const thumbnailPanel = editable ? previewMediaZone('thumbnail', 'Miniatura', {
    index, className: 'preview-thumbnail-zone', body: thumbnailBody, hint: 'Opções da miniatura',
  }) : thumbnail && '<div class="embed-thumbnail-target">' + thumbnailBody + '</div>';
  const imagePanel = editable ? previewMediaZone('image', mainImage ? 'Trocar imagem ou GIF' : 'Adicionar imagem ou GIF', {
    index, className: 'preview-image-zone' + (mainImage ? '' : ' preview-image-empty'), body: mainBody,
  }) : mainImage && '<div class="embed-image-target">' + mainBody + '</div>';
  const authorIcon = previewImage(embed.author?.icon_url, 'embed-icon', 'Ícone do autor');
  const authorImage = authorIcon ? target('ícone do autor', imageControl('author', embed.author.icon_url), authorIcon) : '';
  const authorOptions = editable ? previewMediaZone('author', 'Ícone', {
    index, className: 'preview-inline-zone', hint: 'Opções do ícone do autor',
  }) : '';
  const authorName = embed.author?.name ? textTarget('nome do autor', 'author.name', linked(embed.author.name, embed.author.url))
    : addText('Adicionar autor', 'author.name');
  const author = authorName ? '<div class="embed-author' + (embed.author?.name ? '' : ' preview-empty-part') +
    '">' + authorImage + authorName + authorOptions + '</div>' : '';
  const title = embed.title ? textTarget('título', 'title', linked(embed.title, embed.url), 'embed-title') : addText('Adicionar título', 'title');
  const description = embed.description ? textTarget('descrição', 'description', previewMarkdown(embed.description), 'embed-description')
    : addText('Adicionar descrição', 'description');
  const fields = renderFieldRows(embed, index, target);
  const footerIcon = previewImage(embed.footer?.icon_url, 'embed-icon', 'Ícone do rodapé');
  const time = embed.timestamp && !Number.isNaN(Date.parse(embed.timestamp))
    ? target('data e hora', '#timestamp-value', esc(new Date(embed.timestamp).toLocaleString('pt-BR')), 'embed-time')
    : editable ? previewAddButton('Incluir data', { target: '#timestamp-toggle' }, index) : '';
  const footerImage = footerIcon ? target('ícone do rodapé', imageControl('footer', embed.footer.icon_url), footerIcon) : '';
  const footerText = embed.footer?.text ? textTarget('rodapé', 'footer.text', esc(embed.footer.text)) : addText('Adicionar rodapé', 'footer.text');
  const footerOptions = editable ? previewMediaZone('footer', 'Ícone', {
    index, className: 'preview-inline-zone', hint: 'Opções do ícone do rodapé',
  }) : '';
  const footer = footerText || time ? '<div class="embed-footer' + (embed.footer?.text || embed.timestamp ? '' : ' preview-empty-part') +
    '">' + footerImage + footerText + footerOptions + time + '</div>' : '';
  const empty = !title && !description && !author && !fields && !footer && !imagePanel && !thumbnailPanel;
  const colorEdit = editable ? target('cor do destaque', 'input[type="color"][data-embed="color"]', '', 'preview-color') : '';
  const columnOptions = editable && (embed.fields?.length || 0) <= 25 - EMBED_COLUMNS
    ? '<div class="preview-column-options">' + previewAddButton('Adicionar linha de 3 colunas', { field: 'columns' }, index) + '</div>'
    : '';
  return '<article class="discord-embed' + (editable ? ' preview-editable' : '') + '" style="--embed-color:' + color + '">' +
    colorEdit + thumbnailPanel + author + title + description + fields + columnOptions + imagePanel + footer +
    (empty ? '<div class="embed-empty">Embed vazio</div>' : '') + '</article>';
}
