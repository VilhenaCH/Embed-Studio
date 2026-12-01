import { escapeHTML as esc } from './core.js?v=2.8.0';
import { openCropEditor } from './crop-editor.js?v=2.8.0';
import { attachmentName, IMAGE_ACCEPT, imageValue, isAttachment, setImageValue, STUDIO_FILENAME } from './images.js?v=2.8.0';
import { previewImage } from './preview.js?v=2.8.0';
import { localFile, storeImage } from './uploads.js?v=2.8.0';

export function imagePicker(label, slot, url, { compact = false } = {}) {
  const attached = isAttachment(url);
  const file = localFile(url);
  const hosted = attached && STUDIO_FILENAME.test(attachmentName(url));
  const filename = file?.name || (hosted ? 'Arquivo publicado' : 'Selecione o arquivo novamente');
  return '<div class="image-picker' + (compact ? ' image-picker-compact' : '') + '" data-image-picker="' + slot + '">' +
    '<h3>' + esc(label) + '</h3>' + (attached ? '<div class="selected-image" data-selected-file>' +
      previewImage(url, 'upload-thumb', label) + '<div><strong>' + esc(filename) + '</strong>' +
      (file ? '<small>' + (file.blob.size / 1024 / 1024).toFixed(2) + ' MB</small>' : '') + '</div>' +
      '<div class="media-file-actions">' + (file || hosted ? '<button type="button" class="button secondary compact" data-crop-image="' +
        slot + '">Ajustar recorte</button>' : '') +
      '<button type="button" class="button secondary compact" data-remove-image="' + slot + '" aria-label="Remover ' +
      esc(label) + '">Remover</button></div></div>' : '') +
    '<label class="upload-label">' + (attached ? 'Trocar imagem ou GIF' : 'Enviar imagem ou GIF') + ' <span class="image-limit">até 10 MB</span>' +
    '<input type="file" data-image-upload="' + slot + '" aria-label="Enviar imagem ou GIF para ' + esc(label) + '" accept="' + IMAGE_ACCEPT + '"></label>' +
    '<label>Ou cole uma URL<input type="url" data-image-url="' + slot + '" aria-label="URL de ' + esc(label) +
    '" placeholder="https://…/imagem.gif" value="' + esc(attached ? '' : url) + '"></label>' +
    '<p class="upload-feedback" role="status"></p></div>';
}

export function bindImagePicker(root, { getTarget, isCurrent, onChange, notify }) {
  root.addEventListener('input', event => {
    const input = event.target;
    const slot = input.dataset.imageUrl;
    if (!slot) return;
    const target = getTarget(slot);
    setImageValue(target, slot, input.value);
    const selected = input.closest('[data-image-picker]').querySelector('[data-selected-file]');
    if (selected) selected.hidden = true;
    onChange(target, slot, false);
  });

  root.addEventListener('change', async event => {
    const input = event.target;
    const slot = input.dataset.imageUpload;
    const file = input.files?.[0];
    if (!slot || !file) return;
    const target = getTarget(slot);
    const previous = imageValue(target, slot);
    const status = input.closest('[data-image-picker]').querySelector('.upload-feedback');
    input.disabled = true;
    status.textContent = 'Preparando arquivo…';
    try {
      const result = await storeImage(file);
      if (!isCurrent(target, slot) || previous !== imageValue(target, slot)) return;
      setImageValue(target, slot, result.url);
      onChange(target, slot, true);
      notify(result.saved ? 'Arquivo adicionado.' : 'Arquivo adicionado para esta sessão. O navegador não conseguiu guardar uma cópia.');
    } catch (error) {
      status.textContent = error.message;
      notify(error.message);
    } finally {
      input.disabled = false;
      input.value = '';
    }
  });

  root.addEventListener('click', async event => {
    const button = event.target.closest('[data-remove-image], [data-crop-image]');
    if (!button) return;
    const slot = button.dataset.cropImage || button.dataset.removeImage;
    const target = getTarget(slot);
    if (button.dataset.removeImage) {
      setImageValue(target, slot, '');
      onChange(target, slot, true);
      root.querySelector('[data-image-upload="' + slot + '"]')?.focus();
      return;
    }
    const previous = imageValue(target, slot);
    const entry = localFile(previous);
    const storedName = attachmentName(previous);
    button.disabled = true;
    try {
      let original = entry?.original || entry?.blob;
      const name = entry?.originalName || entry?.name || storedName;
      if (!original && STUDIO_FILENAME.test(storedName)) {
        const response = await fetch('./media/' + storedName);
        if (!response.ok) throw Error('Não foi possível abrir o arquivo publicado.');
        original = await response.blob();
      }
      if (!original) throw Error('Selecione o arquivo novamente para recortá-lo.');
      const result = await openCropEditor(original, {
        name, crop: entry?.crop, allowRestore: Boolean(entry?.original),
        aspect: slot === 'image' ? 'wide' : 'square', side: slot === 'image' ? 1500 : 512,
      });
      if (!result || !isCurrent(target, slot) || previous !== imageValue(target, slot)) return;
      const image = result.restore
        ? await storeImage(new File([original], name, { type: original.type }))
        : await storeImage(result.file, { original, originalName: name, crop: result.crop });
      if (!isCurrent(target, slot) || previous !== imageValue(target, slot)) return;
      setImageValue(target, slot, image.url);
      onChange(target, slot, true);
      root.querySelector('[data-crop-image="' + slot + '"]')?.focus();
      notify(result.restore ? 'Arquivo original restaurado.' : 'Recorte aplicado.');
    } catch (error) {
      notify(error.message);
    } finally {
      button.disabled = false;
      if (button.isConnected) button.focus();
    }
  });
}
