import { IMAGE_ACCEPT, imageFormat } from './images.js?v=2.1.0';
import { MAX_PHOTO, QUESTION_LIMITS } from './forms-core.js?v=2.1.0';

const endpoint = '/api' + location.pathname;
const $ = selector => document.querySelector(selector);
const form = $('#public-form');
const dialog = $('#public-dialog');
const status = $('#submission-status');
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
  const hint = document.createElement('small');
  hint.textContent = 'PNG, JPG, GIF ou WebP · até 8 MB.';
  const image = document.createElement('img');
  image.className = 'response-photo';
  image.alt = 'Prévia da foto selecionada';
  image.hidden = true;
  label.append(hint, image);
  let previewURL = '';
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (previewURL) URL.revokeObjectURL(previewURL);
    image.removeAttribute('src');
    image.hidden = true;
    input.setCustomValidity('');
    if (!file) return;
    try {
      if (!file.size || file.size > MAX_PHOTO) throw Error('Escolha uma imagem de até 8 MB.');
      await imageFormat(file);
      if (input.files[0] !== file) return;
      previewURL = URL.createObjectURL(file);
      image.src = previewURL;
      image.hidden = false;
    } catch (error) {
      if (input.files[0] !== file) return;
      input.setCustomValidity(error.message);
      input.reportValidity();
    }
  });
  return label;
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
    const response = await fetch(endpoint, { method: 'POST', body: new FormData(form) });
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
