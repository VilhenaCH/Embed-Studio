import { IMAGE_ACCEPT, imageFormat } from './images.js?v=2.4.0';
import { MAX_PHOTO, QUESTION_LIMITS } from './forms-core.js?v=2.4.0';
import { openCropEditor } from './crop-editor.js?v=2.4.0';

const endpoint = '/api' + location.pathname;
const $ = selector => document.querySelector(selector);
const form = $('#public-form');
const dialog = $('#public-dialog');
const status = $('#submission-status');
const adjusted = new Map();
let busy = false;

function field(question) {
  const label = document.createElement('label');
  label.className = 'public-question';
  label.textContent = question.label + (question.required ? ' *' : ' (opcional)');
  const input = document.createElement(question.type === 'long' ? 'textarea' : 'input');
  input.name = question.key;
  input.required = question.required;
  label.append(input);
  if (question.type !== 'image') {
    input.maxLength = QUESTION_LIMITS[question.type];
    if (question.type === 'long') input.rows = 4;
    return label;
  }

  input.type = 'file';
  input.accept = IMAGE_ACCEPT;
  const group = document.createElement('div');
  group.className = 'public-question public-image';
  label.className = '';
  const hint = document.createElement('small');
  hint.textContent = 'PNG, JPG, GIF ou WebP · até 8 MB.';
  const image = document.createElement('img');
  image.className = 'response-photo';
  image.alt = 'Prévia da foto selecionada';
  image.hidden = true;
  const cropButton = document.createElement('button');
  cropButton.type = 'button';
  cropButton.className = 'button secondary compact';
  cropButton.textContent = 'Ajustar recorte';
  cropButton.hidden = true;
  group.append(label, hint, cropButton, image);
  let previewURL = '';
  function preview(file) {
    if (previewURL) URL.revokeObjectURL(previewURL);
    previewURL = file ? URL.createObjectURL(file) : '';
    if (previewURL) image.src = previewURL;
    else image.removeAttribute('src');
    image.hidden = !file;
    cropButton.hidden = !file;
  }
  input.addEventListener('change', async () => {
    const file = input.files[0];
    adjusted.delete(question.key);
    preview(null);
    input.setCustomValidity('');
    if (!file) return;
    try {
      if (!file.size || file.size > MAX_PHOTO) throw Error('Escolha uma imagem de até 8 MB.');
      await imageFormat(file);
      if (input.files[0] !== file) return;
      preview(file);
    } catch (error) {
      if (input.files[0] !== file) return;
      input.setCustomValidity(error.message);
      input.reportValidity();
    }
  });
  cropButton.addEventListener('click', async () => {
    const file = input.files[0];
    if (!file) return;
    const previous = adjusted.get(question.key);
    const result = await openCropEditor(file, { byteLimit: MAX_PHOTO, crop: previous?.crop, allowRestore: Boolean(previous) });
    if (!result || input.files[0] !== file) return;
    if (result.restore) adjusted.delete(question.key);
    else adjusted.set(question.key, result);
    preview(adjusted.get(question.key)?.file || file);
    cropButton.focus();
  });
  return group;
}

$('#open-form').onclick = () => dialog.showModal();
$('#close-form').onclick = () => { if (!busy) dialog.close(); };
dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  busy = true;
  const button = form.querySelector('button[type=submit]');
  button.disabled = true;
  status.className = '';
  status.textContent = 'Enviando respostas…';
  try {
    const body = new FormData(form);
    for (const [key, { file }] of adjusted) body.set(key, file, file.name);
    const response = await fetch(endpoint, { method: 'POST', body });
    const result = await response.json();
    if (!response.ok || !result.ok) throw Error(result.error || 'Falha no envio.');
    status.textContent = 'Respostas enviadas ao Discord.';
    status.className = 'success-text';
    $('#public-questions').hidden = true;
    button.hidden = true;
    $('#open-form').hidden = true;
    $('#public-status').textContent = status.textContent;
    status.focus();
  } catch (error) {
    status.textContent = error instanceof TypeError ? 'Não foi possível confirmar o envio. Confira com a moderação antes de repetir.' : error.message;
    status.className = 'error-text';
    status.focus();
    button.disabled = false;
  } finally {
    busy = false;
  }
});

try {
  const response = await fetch(endpoint);
  const config = await response.json();
  if (!response.ok) throw Error(config.error);
  document.title = config.title + ' · Embed Studio';
  $('#public-title').textContent = config.title;
  $('#public-status').textContent = config.title;
  $('#public-intro').textContent = config.intro;
  $('#public-intro').hidden = !config.intro;
  $('#public-questions').append(...config.questions.map(field));
  $('#open-form').hidden = false;
  dialog.showModal();
} catch {
  $('#public-status').textContent = 'Este formulário está indisponível.';
}
