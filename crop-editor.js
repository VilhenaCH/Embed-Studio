import { clamp, cropAspects, cropRect, outputSize } from './crop-math.js?v=2.7.0';
import { FILE_LIMIT, imageFormat } from './images.js?v=2.7.0';

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function cropGifInWorker(file, rect, { side, byteLimit, onProgress, signal }) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./crop-worker.js?v=2.7.0', import.meta.url), { type: 'module' });
    function finish(error, result) {
      worker.terminate();
      signal.removeEventListener('abort', abort);
      if (error) reject(error);
      else resolve(result);
    }
    function abort() { finish(signal.reason); }
    signal.addEventListener('abort', abort, { once: true });
    worker.addEventListener('message', ({ data }) => {
      if (data.error) finish(Error(data.error));
      else if (data.output) finish(null, data.output);
      else onProgress(data.rendered, data.total);
    });
    worker.addEventListener('error', () => finish(Error('Não foi possível abrir o processador de GIF. Atualize o editor e tente novamente.')));
    worker.postMessage({ file, rect, side, byteLimit });
  });
}

async function cropMedia(file, img, rect, options) {
  options.signal.throwIfAborted();
  const { type, ext } = await imageFormat(file);
  if (ext === 'gif') {
    if (typeof Worker === 'function' && typeof OffscreenCanvas === 'function') return cropGifInWorker(file, rect, options);
    const { cropGif } = await import('./gif-crop.js?v=2.7.0');
    return cropGif(file, rect, { ...options, makeCanvas, yieldFrame: () => new Promise(requestAnimationFrame) });
  }
  if (ext === 'webp') {
    const header = new Uint8Array(await file.slice(0, 21).arrayBuffer());
    const chunk = String.fromCharCode(...header.slice(12, 16));
    if (chunk === 'VP8X' && (header[20] & 2)) throw Error('Use a versão em GIF para recortar uma animação em WebP.');
  }
  const { width, height } = outputSize(rect, options.side);
  const canvas = makeCanvas(width, height);
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(img, rect.x, rect.y, rect.width, rect.height, 0, 0, width, height);
  const result = await new Promise(resolve => canvas.toBlob(resolve, type, 0.93));
  options.signal.throwIfAborted();
  if (!result?.size) throw Error('Não foi possível gerar o recorte.');
  if (result.size > options.byteLimit) throw Error('O recorte ultrapassou o limite do campo. Aumente o zoom para reduzir a área.');
  return result;
}

export function openCropEditor(file, {
  aspect = 'square', side = 1500, byteLimit = FILE_LIMIT, name = file.name || 'imagem',
  crop, allowRestore = false,
} = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'crop-dialog';
  dialog.setAttribute('aria-labelledby', 'crop-title');
  dialog.innerHTML = '<div class="modal-header"><h2 id="crop-title">Enquadrar imagem ou GIF</h2>' +
    '<button type="button" class="button secondary compact" data-close>Fechar</button></div>' +
    '<div class="modal-body crop-body"><div class="crop-stage"><div class="crop-viewport">' +
    '<img id="crop-source" alt="Prévia do enquadramento"><span class="crop-guides" aria-hidden="true"></span></div></div>' +
    '<div class="crop-controls"><label>Proporção do quadro<select data-aspect></select></label>' +
    '<label>Zoom <output data-zoom-label></output><input type="range" data-zoom min="1" max="4" step="0.05" value="1"></label>' +
    '<label>Posição horizontal<input type="range" data-x min="0" max="100" step="1" value="50"></label>' +
    '<label>Posição vertical<input type="range" data-y min="0" max="100" step="1" value="50"></label></div>' +
    '<p class="field-hint">Arraste a imagem dentro do quadro ou use os controles de posição.</p>' +
    '<p class="form-status" data-status role="status">Carregando imagem…</p>' +
    '<div class="modal-actions">' +
    (allowRestore ? '<button type="button" class="button secondary" data-restore>Restaurar original</button>' : '') +
    '<button type="button" class="button secondary" data-reset>Centralizar</button>' +
    '<button type="button" class="button primary" data-apply disabled>Aplicar recorte</button></div></div>';
  document.body.append(dialog);
  const $ = selector => dialog.querySelector(selector);
  const img = $('#crop-source');
  const viewport = $('.crop-viewport');
  const status = $('[data-status]');
  const apply = $('[data-apply]');
  const ratio = $('[data-aspect]');
  const zoom = $('[data-zoom]');
  const horizontal = $('[data-x]');
  const vertical = $('[data-y]');
  const inputs = [ratio, zoom, horizontal, vertical, $('[data-reset]'), $('[data-restore]')].filter(Boolean);
  const controller = new AbortController();
  const previewURL = URL.createObjectURL(file);
  let drag;
  let result;
  for (const [key, { label }] of Object.entries(cropAspects)) ratio.add(new Option(label, key));
  ratio.value = crop?.aspect || aspect;
  zoom.value = crop?.zoom || 1;
  horizontal.value = 100 * (crop?.x ?? 0.5);
  vertical.value = 100 * (crop?.y ?? 0.5);

  const settings = () => ({ aspect: ratio.value, zoom: Number(zoom.value), x: horizontal.value / 100, y: vertical.value / 100 });
  const rectangle = () => cropRect(img.naturalWidth, img.naturalHeight, settings());
  function refresh() {
    $('[data-zoom-label]').textContent = Math.round(zoom.value * 100) + '%';
    if (!img.naturalWidth || !img.naturalHeight) return;
    const rect = rectangle();
    const aspectRatio = rect.width / rect.height;
    const stageHeight = Math.min(310, window.innerHeight * 0.38);
    viewport.style.width = 'min(100%, ' + Math.min(560, stageHeight * aspectRatio) + 'px)';
    viewport.style.aspectRatio = String(aspectRatio);
    img.style.width = (img.naturalWidth / rect.width * 100) + '%';
    img.style.left = (-rect.x / rect.width * 100) + '%';
    img.style.top = (-rect.y / rect.height * 100) + '%';
    horizontal.disabled = img.naturalWidth - rect.width < 0.01;
    vertical.disabled = img.naturalHeight - rect.height < 0.01;
  }

  for (const input of [ratio, zoom, horizontal, vertical]) input.addEventListener('input', refresh);
  $('[data-reset]').onclick = () => { horizontal.value = 50; vertical.value = 50; refresh(); };
  if (allowRestore) $('[data-restore]').onclick = () => { result = { restore: true }; dialog.close(); };
  $('[data-close]').onclick = () => dialog.close();
  viewport.addEventListener('pointerdown', event => {
    if (!img.naturalWidth || controller.signal.aborted || apply.disabled) return;
    const rect = rectangle();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, rect };
    viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const { rect, x, y } = drag;
    const area = viewport.getBoundingClientRect();
    const nextX = rect.x - ((event.clientX - x) / area.width) * rect.width;
    const nextY = rect.y - ((event.clientY - y) / area.height) * rect.height;
    if (!horizontal.disabled) horizontal.value = clamp(nextX / (img.naturalWidth - rect.width), 0, 1) * 100;
    if (!vertical.disabled) vertical.value = clamp(nextY / (img.naturalHeight - rect.height), 0, 1) * 100;
    refresh();
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) viewport.addEventListener(event, () => { drag = undefined; });

  apply.onclick = async () => {
    apply.disabled = true;
    inputs.forEach(input => { input.disabled = true; });
    status.textContent = 'Preparando recorte…';
    try {
      const current = settings();
      const blob = await cropMedia(file, img, rectangle(), {
        side, byteLimit, signal: controller.signal,
        onProgress: (rendered, total) => { status.textContent = 'Processando quadros do GIF · ' + rendered + ' / ' + total; },
      });
      if (controller.signal.aborted) return;
      const { ext } = await imageFormat(blob);
      if (controller.signal.aborted) return;
      result = { file: new File([blob], name.replace(/\.[^.]+$/, '') + '-recorte.' + ext, { type: blob.type }), crop: current };
      dialog.close();
    } catch (error) {
      if (controller.signal.aborted) return;
      status.textContent = error.message;
      inputs.forEach(input => { input.disabled = false; });
      apply.disabled = false;
      refresh();
    }
  };

  return new Promise(resolve => {
    dialog.addEventListener('close', () => {
      controller.abort();
      URL.revokeObjectURL(previewURL);
      dialog.remove();
      resolve(result);
    }, { once: true });
    img.src = previewURL;
    img.decode().then(() => {
      if (!dialog.open) return;
      refresh();
      status.textContent = '';
      apply.disabled = false;
    }).catch(() => {
      if (dialog.open) status.textContent = 'Não foi possível visualizar este arquivo.';
    });
    dialog.showModal();
    refresh();
  });
}
