import { restoreDraft, validate, payload } from './core.js?v=2.1.0';

export const MAX_PHOTO = 8 * 1024 * 1024;
export const MAX_QUESTIONS = 20;
export const QUESTION_LIMITS = { short: 160, long: 800 };
export const IMAGE_SLOTS = { image: 'Imagem principal', thumbnail: 'Miniatura' };
const keyPattern = /^[a-z][a-z0-9_]{0,29}$/;
const tokenPattern = /\{\{\s*([^{}]+?)\s*\}\}/g;

function text(value, limit) {
  if (typeof value !== 'string' || value.length > limit) throw Error('Há um campo com tamanho ou formato inválido.');
  return value.trim();
}

export function renderAnswers(form, answers, photoURLs = {}) {
  const embed = structuredClone(form.embed);
  const known = new Set(form.questions.filter(question => question.type !== 'image').map(question => question.key));
  const used = new Set();
  const replace = value => value.replace(tokenPattern, (_, key) => {
    if (!known.has(key)) throw Error('Variável sem pergunta de texto: {{' + key + '}}.');
    used.add(key);
    return Object.hasOwn(answers, key) ? answers[key] || '—' : '—';
  });
  embed.title = replace(embed.title);
  embed.description = replace(embed.description);
  embed.author.name = replace(embed.author.name);
  embed.footer.text = replace(embed.footer.text);
  embed.fields = embed.fields.map(field => ({ ...field, name: replace(field.name), value: replace(field.value) }));
  for (const question of form.questions) {
    if (question.type === 'image') {
      if (Object.hasOwn(photoURLs, question.key)) embed[question.slot].url = photoURLs[question.key];
    } else if (!used.has(question.key)) {
      embed.fields.push({ name: question.label, value: answers[question.key] || '—', inline: false });
    }
  }
  const message = { username: '', avatar_url: '', content: '', embeds: [embed] };
  const check = validate(message);
  if (check.errors.length) throw Error(check.errors[0]);
  return payload(message);
}

export function normalizeForm(raw) {
  if (!raw || typeof raw !== 'object') throw Error('Configuração de formulário inválida.');
  const title = text(raw.title, 100);
  const slug = text(raw.slug, 48);
  const intro = text(raw.intro || '', 600);
  if (!title) throw Error('Dê um título ao formulário.');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw Error('O endereço aceita letras minúsculas, números e hífens.');
  if (!Array.isArray(raw.questions) || !raw.questions.length || raw.questions.length > MAX_QUESTIONS) {
    throw Error('Adicione entre 1 e 20 perguntas.');
  }

  const keys = new Set();
  const slots = new Set();
  const questions = raw.questions.map(question => {
    if (!question || typeof question !== 'object') throw Error('Pergunta inválida.');
    const { type, slot } = question;
    const key = text(question.key, 30);
    const label = text(question.label, 120);
    if (!keyPattern.test(key) || keys.has(key)) throw Error('Use uma chave única por pergunta, começando por uma letra minúscula.');
    if (!label || (type !== 'image' && !Object.hasOwn(QUESTION_LIMITS, type))) throw Error('Preencha o enunciado e o tipo de cada pergunta.');
    keys.add(key);
    const item = { key, label, type, required: question.required === true };
    if (type === 'image') {
      if (!Object.hasOwn(IMAGE_SLOTS, slot) || slots.has(slot)) throw Error('Use no máximo uma pergunta de foto para cada posição do embed.');
      item.slot = slot;
      slots.add(slot);
    }
    return item;
  });

  if (!raw.embed || !Array.isArray(raw.embed.fields) || raw.embed.fields.length > 25) throw Error('Modelo de embed inválido.');
  const embed = restoreDraft({ embeds: [raw.embed] }).embeds[0];
  for (const slot of Object.keys(IMAGE_SLOTS)) {
    if (embed[slot].url.startsWith('attachment://')) {
      if (!slots.has(slot)) throw Error('Para usar uma imagem local neste modelo, configure uma pergunta de foto para a posição ou use uma URL pública.');
      embed[slot].url = '';
    }
  }
  const form = { title, slug, intro, questions, embed };
  const examples = Object.fromEntries(questions.map(question => [question.key, 'Resposta']));
  const photos = Object.fromEntries(questions.filter(question => question.type === 'image')
    .map(question => [question.key, 'attachment://exemplo.png']));
  const requiredPhotos = Object.fromEntries(questions.filter(question => question.type === 'image' && question.required)
    .map(question => [question.key, photos[question.key]]));
  renderAnswers(form, examples, photos);
  renderAnswers(form, examples, requiredPhotos);
  return form;
}
