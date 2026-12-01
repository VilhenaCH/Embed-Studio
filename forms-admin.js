import { addColumnRow, addEmbedField, blankEmbed, EMBED_COLUMNS, escapeHTML as esc } from './core.js?v=2.7.0';
import { IMAGE_SLOTS, MAX_QUESTIONS, normalizeForm, renderAnswers } from './forms-core.js?v=2.7.0';
import { bindImagePicker, imagePicker } from './image-picker.js?v=2.7.0';
import { attachmentName, embedAttachments, imageValue, IMAGE_PROPERTIES, setImageValue, STUDIO_FILENAME } from './images.js?v=2.7.0';
import { renderEmbedPreview } from './preview.js?v=2.7.0';
import { localFile, uploadStudioMedia } from './uploads.js?v=2.7.0';

export const FORM_DRAFT_KEY = 'embedstudio.form.draft.v1';
const slugFrom = title => title.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48).replace(/-$/, '');

export function characterSheetForm() {
  return {
    title: 'Ficha de personagem',
    slug: 'ficha-de-personagem',
    intro: 'Apresente seu personagem à mesa e anexe um retrato.',
    questions: [
      { key: 'nome', label: 'Nome do personagem', type: 'short', required: true },
      { key: 'origem', label: 'Origem', type: 'short', required: true },
      { key: 'classe', label: 'Classe', type: 'short', required: false },
      { key: 'nivel', label: 'Nível', type: 'short', required: false },
      { key: 'historia', label: 'História', type: 'long', required: false },
      { key: 'retrato', label: 'Retrato', type: 'image', required: false, slot: 'image' },
    ],
    embed: {
      ...blankEmbed(), title: 'Ficha de {{nome}}', color: '#a782dc',
      fields: [
        { name: 'História', value: '{{historia}}', inline: false },
        { name: 'Origem', value: '{{origem}}', inline: true },
        { name: 'Classe', value: '{{classe}}', inline: true },
        { name: 'Nível', value: '{{nivel}}', inline: true },
      ],
    },
  };
}

function blankForm() {
  return {
    title: '', intro: '', slug: '',
    questions: [{ key: 'resposta', label: '', type: 'short', required: true }],
    embed: { ...blankEmbed(), title: 'Resposta ao formulário' },
  };
}

function storedDraft() {
  try {
    const parsed = JSON.parse(localStorage.getItem(FORM_DRAFT_KEY));
    if (Array.isArray(parsed?.questions) && Array.isArray(parsed?.embed?.fields)) return parsed;
  } catch { /* The builder is available without local storage. */ }
  return characterSheetForm();
}

export function createFormsEditor(root, { getHooks, getActiveEmbed, useLink, toast }) {
  let draft = storedDraft();
  let adminKey = '';
  let forms = [];
  let publicOrigin = '';
  let busy = false;
  let destination = '';
  let destinationURL = '';
  const $ = selector => root.querySelector(selector);

  function persist() {
    try { localStorage.setItem(FORM_DRAFT_KEY, JSON.stringify(draft)); }
    catch { /* Draft can still be submitted in this tab. */ }
  }

  async function request(path = '', method = 'GET', input) {
    const options = { method, headers: { Authorization: 'Bearer ' + adminKey } };
    if (input) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(input);
    }
    let response;
    try { response = await fetch('./api/admin/forms' + path, options); }
    catch { throw Error('Não foi possível acessar o servidor de formulários.'); }
    const result = await response.json().catch(() => null);
    if (!result) throw Error('Abra o editor pelo servidor do Embed Studio para publicar formulários.');
    if (!response.ok) throw Error(result.error);
    return result;
  }

  function link(path) { return new URL(path, publicOrigin || location.origin).href; }

  function questionCard(question, index) {
    const p = ' data-q="' + index + '" data-prop=';
    const opt = (type, label) => '<option value="' + type + '"' + (question.type === type ? ' selected' : '') + '>' + label + '</option>';
    const slots = Object.entries(IMAGE_SLOTS).map(([slot, label]) => '<option value="' + slot + '"' +
      (question.slot === slot ? ' selected' : '') + '>' + label + '</option>').join('');
    return '<fieldset class="form-question-card"><legend>Pergunta ' + (index + 1) + '</legend>' +
      '<div class="form-grid"><label>Pergunta<input' + p + '"label" maxlength="120" value="' + esc(question.label) + '" required></label>' +
      '<label>Tipo<select' + p + '"type">' + opt('short', 'Texto curto') + opt('long', 'Texto longo') + opt('image', 'Foto') + '</select></label></div>' +
      '<div class="form-grid"><label>Chave da pergunta<input' + p + '"key" maxlength="30" pattern="[a-z][a-z0-9_]{0,29}" value="' + esc(question.key) + '" required></label>' +
      (question.type === 'image' ? '<label>Posição no embed<select' + p + '"slot">' + slots + '</select></label>' : '') + '</div>' +
      '<div class="forms-actions question-actions"><label class="checkbox"><input type="checkbox"' + p + '"required"' +
      (question.required ? ' checked' : '') + '>Resposta obrigatória</label>' +
      '<button type="button" class="button secondary compact" data-form-remove-question="' + index + '"' +
      (draft.questions.length <= 1 ? ' disabled' : '') + '>Remover</button></div></fieldset>';
  }

  function fieldCard(field, index) {
    const p = ' data-template-field="' + index + '" data-template-prop=';
    return '<div class="form-question-card"><div class="form-grid"><label>Nome do campo<input' + p +
      '"name" maxlength="256" value="' + esc(field.name) + '" required></label><label>Valor do campo<input' + p +
      '"value" maxlength="1024" value="' + esc(field.value) + '" required></label></div>' +
      '<div class="forms-actions question-actions"><label class="checkbox"><input type="checkbox"' + p +
      '"inline"' + (field.inline ? ' checked' : '') + '>Mostrar lado a lado</label>' +
      '<button type="button" class="button secondary compact" data-form-remove-field="' + index + '">Remover campo</button></div></div>';
  }

  function refreshPreview() {
    const container = $('#form-answer-preview');
    if (!container) return;
    const example = { ...draft, title: draft.title || 'Formulário', slug: draft.slug || 'formulario' };
    try {
      const form = normalizeForm(example);
      const answers = Object.fromEntries(form.questions.filter(question => question.type !== 'image')
        .map(question => [question.key, '[' + question.label + ']']));
      const output = renderAnswers(form, answers);
      const embed = { ...output.embeds[0], color: form.embed.color };
      const photos = form.questions.filter(question => question.type === 'image');
      container.innerHTML = renderEmbedPreview(embed) + (photos.length
        ? '<p class="field-hint">' + photos.map(question => esc(question.label) + ' → ' + IMAGE_SLOTS[question.slot]).join(' · ') + '</p>' : '');
    } catch (error) {
      container.textContent = error.message;
    }
  }

  function render() {
    const embed = draft.embed;
    const hooks = getHooks();
    if (destination && destination !== 'manual' && !hooks.some(hook => hook.id === destination)) destination = '';
    const options = hooks.map(hook => '<option value="' + esc(hook.id) + '"' + (hook.id === destination ? ' selected' : '') + '>' + esc(hook.name) + '</option>').join('');
    const currentLink = draft.path ? link(draft.path) : '';
    root.innerHTML = '<div class="page-heading"><div><h1>Formulários</h1><p>Crie um link para os jogadores enviarem respostas e fotos ao Discord.</p></div></div>' +
      '<div class="forms-grid"><div class="forms-column">' +
      '<form id="form-builder"><section class="panel"><div class="panel-title"><h2>Dados do formulário</h2></div>' +
      '<div class="forms-actions"><button type="button" class="button secondary compact" data-form-action="new">Novo em branco</button>' +
      '<button type="button" class="button secondary compact" data-form-action="example">Usar exemplo de ficha</button></div>' +
      '<div class="form-grid"><label>Título do formulário<input data-form-meta="title" maxlength="100" value="' + esc(draft.title) + '" required></label>' +
      '<label>Nome no link<input data-form-meta="slug" maxlength="48" value="' + esc(draft.slug) + '"' +
      (draft.id ? ' readonly' : '') + ' pattern="[a-z0-9]+([\\-][a-z0-9]+)*" placeholder="ficha-da-campanha" required></label></div>' +
      '<label>Instruções para os jogadores<textarea data-form-meta="intro" maxlength="600" rows="2">' + esc(draft.intro) + '</textarea></label></section>' +
      '<section class="panel"><div class="panel-title"><h2>Perguntas</h2><span class="optional-tag">' + draft.questions.length + ' / ' + MAX_QUESTIONS + '</span></div>' +
      '<div id="form-question-list">' + draft.questions.map(questionCard).join('') + '</div>' +
      '<button type="button" class="button secondary" data-form-action="add-question"' + (draft.questions.length >= MAX_QUESTIONS ? ' disabled' : '') + '>Adicionar pergunta</button></section>' +
      '<section class="panel"><div class="panel-title"><h2>Modelo do embed de resposta</h2></div>' +
      '<button type="button" class="button secondary compact" data-form-action="use-embed">Copiar embed selecionado no editor</button>' +
      '<p class="field-hint form-variables">Use <code>{{chave}}</code> para inserir uma resposta. Para exibir três respostas lado a lado, coloque cada variável em um campo da mesma linha de colunas. Respostas sem variável aparecem abaixo.</p>' +
      '<div class="form-grid"><label>Título do embed<input data-template-meta="title" value="' + esc(embed.title) + '" maxlength="256"></label>' +
      '<label>Cor do destaque<input data-template-meta="color" type="color" value="' + esc(embed.color) + '"></label></div>' +
      '<label>Descrição do embed<textarea data-template-meta="description" rows="4" maxlength="4096">' + esc(embed.description) + '</textarea></label>' +
      '<div class="form-grid"><label>Nome do autor<input data-template-meta="author.name" value="' + esc(embed.author.name) + '" maxlength="256"></label>' +
      '<label>Rodapé<input data-template-meta="footer.text" value="' + esc(embed.footer.text) + '" maxlength="2048"></label></div>' +
      '<div class="form-grid template-image-grid">' + imagePicker('Imagem principal', 'image', embed.image.url) +
      imagePicker('Miniatura', 'thumbnail', embed.thumbnail.url) + imagePicker('Ícone do autor', 'author', embed.author.icon_url) +
      imagePicker('Ícone do rodapé', 'footer', embed.footer.icon_url) + '</div>' +
      draft.embed.fields.map(fieldCard).join('') +
      '<div class="button-add-actions"><button type="button" class="button secondary" data-form-action="add-field"' +
      (embed.fields.length >= 25 ? ' disabled' : '') + '>Adicionar campo</button>' +
      '<button type="button" class="button secondary" data-form-action="add-columns"' +
      (embed.fields.length > 25 - EMBED_COLUMNS ? ' disabled' : '') + '>Adicionar linha de 3 colunas</button></div></section>' +
      '<section class="panel"><div class="panel-title"><h2>Destino e publicação</h2></div>' +
      '<label>Webhook de destino<select id="form-destination"><option value="">' + (draft.id ? 'Manter o webhook publicado' : 'Escolher webhook') + '</option>' +
      options + '<option value="manual"' + (destination === 'manual' ? ' selected' : '') + '>Colar uma URL</option></select></label>' +
      '<label id="form-manual-label"' + (destination === 'manual' ? '' : ' hidden') + '>URL do webhook<input id="form-manual-hook" type="password" autocomplete="off" value="' + esc(destinationURL) + '"></label>' +
      '<button class="button primary" type="submit">' + (draft.id ? 'Salvar alterações' : 'Publicar formulário') + '</button>' +
      '<p class="form-status" id="form-publish-status" role="status"></p></section></form></div>' +
      '<aside class="forms-column"><section class="panel"><div class="panel-title"><h2>Administração</h2></div>' +
      (adminKey ? '<button type="button" class="button secondary" data-form-action="disconnect">Desconectar</button>' :
        '<label>Chave de administração<input id="forms-key" type="password" autocomplete="off"></label><button type="button" class="button secondary" data-form-action="connect">Conectar</button>') +
      '<p class="form-status" id="form-connect-status" role="status"></p></section>' +
      (currentLink ? '<section class="panel"><div class="panel-title"><h2>Link do formulário</h2></div>' +
        '<label>Endereço para compartilhar<input id="published-form-link" readonly value="' + esc(currentLink) + '"></label>' +
        '<div class="forms-actions"><button type="button" class="button secondary" data-form-action="copy">Copiar link</button>' +
        '<a class="button secondary" href="' + esc(currentLink) + '" target="_blank" rel="noopener noreferrer">Abrir formulário</a>' +
        '<button type="button" class="button secondary" data-form-action="use-link">Adicionar botão à mensagem</button></div></section>' : '') +
      '<section class="panel"><div class="panel-title"><h2>Prévia da resposta</h2></div><div id="form-answer-preview" class="answer-preview"></div></section>' +
      '<section class="panel"><div class="panel-title"><h2>Formulários publicados</h2></div>' +
      (forms.length ? forms.map(form => '<div class="published-item"><strong>' + esc(form.title) + '</strong><div class="forms-actions">' +
        '<button type="button" class="button secondary compact" data-form-edit="' + form.id + '">Editar</button>' +
        '<button type="button" class="button secondary compact" data-form-delete="' + form.id + '">Despublicar</button></div></div>').join('') :
        '<p>' + (adminKey ? 'Nenhum formulário publicado.' : 'Conecte-se para ver seus formulários publicados.') + '</p>') + '</section></aside></div>';
    refreshPreview();
  }

  function reset(form) {
    draft = structuredClone(form);
    destination = '';
    destinationURL = '';
    persist();
    render();
  }

  root.addEventListener('input', event => {
    const element = event.target;
    const data = element.dataset;
    const value = element.type === 'checkbox' ? element.checked : element.value;
    if (data.formMeta) {
      if (data.formMeta === 'title' && !draft.id && (!draft.slug || draft.slug === slugFrom(draft.title))) {
        draft.slug = slugFrom(value);
        $('[data-form-meta=slug]').value = draft.slug;
      }
      draft[data.formMeta] = value;
    } else if (data.q !== undefined) {
      draft.questions[Number(data.q)][data.prop] = value;
      if (data.prop === 'type') {
        const question = draft.questions[Number(data.q)];
        question.slot = value === 'image'
          ? Object.keys(IMAGE_SLOTS).find(slot => !draft.questions.some(other => other !== question && other.slot === slot)) || 'image'
          : undefined;
        render();
        $('[data-q="' + data.q + '"][data-prop=type]')?.focus();
      }
    } else if (data.templateMeta) {
      const [key, sub] = data.templateMeta.split('.');
      if (sub) draft.embed[key][sub] = value;
      else draft.embed[key] = value;
    } else if (data.templateField !== undefined) {
      draft.embed.fields[Number(data.templateField)][data.templateProp] = value;
    } else if (element.id === 'form-destination') {
      destination = value;
      $('#form-manual-label').hidden = value !== 'manual';
      return;
    } else if (element.id === 'form-manual-hook') {
      destinationURL = value;
      return;
    } else return;
    persist();
    refreshPreview();
  });

  bindImagePicker(root, {
    getTarget: () => draft.embed,
    isCurrent: target => target === draft.embed,
    onChange: (_, slot, refresh) => {
      persist();
      if (refresh) render();
      else refreshPreview();
    },
    notify: toast,
  });

  async function publishImages(embed) {
    const uploads = embedAttachments([embed]).filter(url => !STUDIO_FILENAME.test(attachmentName(url)));
    const media = new Map();
    for (const url of uploads) {
      const image = localFile(url);
      if (!image) throw Error('Uma imagem do modelo está indisponível. Selecione o arquivo novamente.');
      const uploaded = await uploadStudioMedia(image.blob, adminKey);
      media.set(url, uploaded.attachment);
    }
    for (const slot of Object.keys(IMAGE_PROPERTIES)) {
      const hosted = media.get(imageValue(embed, slot));
      if (hosted) setImageValue(embed, slot, hosted);
    }
  }

  root.addEventListener('submit', async event => {
    if (event.target.id !== 'form-builder') return;
    event.preventDefault();
    if (busy) return;
    const status = $('#form-publish-status');
    const button = event.submitter;
    if (!adminKey) {
      status.textContent = 'Conecte-se com a chave de administração para publicar.';
      $('#forms-key')?.focus();
      return;
    }
    busy = true;
    button.disabled = true;
    status.textContent = 'Salvando formulário…';
    try {
      const normalized = normalizeForm(draft);
      const webhook = destination === 'manual' ? destinationURL : getHooks().find(hook => hook.id === destination)?.url || '';
      if (!draft.id && !webhook) throw Error('Escolha o webhook que receberá as respostas.');
      await publishImages(normalized.embed);
      const saved = await request(draft.id ? '/' + draft.id : '', draft.id ? 'PUT' : 'POST', { ...normalized, webhook });
      forms = [saved, ...forms.filter(form => form.id !== saved.id)];
      reset(saved);
      $('#form-publish-status').textContent = 'Formulário publicado. O link está pronto para compartilhar.';
      $('#published-form-link')?.focus();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
      button.disabled = false;
    }
  });

  root.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button || busy) return;
    const data = button.dataset;
    if (data.formRemoveQuestion !== undefined) draft.questions.splice(Number(data.formRemoveQuestion), 1);
    else if (data.formRemoveField !== undefined) draft.embed.fields.splice(Number(data.formRemoveField), 1);
    else if (data.formEdit) {
      const selected = forms.find(form => form.id === data.formEdit);
      if (selected) reset(selected);
      return;
    } else if (data.formDelete) {
      if (!confirm('Despublicar este formulário? O link deixará de aceitar respostas.')) return;
      busy = true;
      try {
        await request('/' + data.formDelete, 'DELETE');
        forms = forms.filter(form => form.id !== data.formDelete);
        if (draft.id === data.formDelete) {
          delete draft.id;
          delete draft.path;
          persist();
        }
        render();
        toast('Formulário despublicado.');
      } catch (error) { toast(error.message); }
      finally { busy = false; }
      return;
    } else {
      switch (data.formAction) {
        case 'new': reset(blankForm()); return;
        case 'example': reset(characterSheetForm()); return;
        case 'use-embed': draft.embed = structuredClone(getActiveEmbed()); break;
        case 'add-question': {
          if (draft.questions.length >= MAX_QUESTIONS) return;
          let number = draft.questions.length + 1;
          while (draft.questions.some(question => question.key === 'pergunta_' + number)) number += 1;
          draft.questions.push({ key: 'pergunta_' + number, label: '', type: 'short', required: true });
          persist();
          render();
          $('[data-q="' + (draft.questions.length - 1) + '"][data-prop=label]')?.focus();
          return;
        }
        case 'add-field':
        case 'add-columns': {
          const position = data.formAction === 'add-columns' ? addColumnRow(draft.embed) : draft.embed.fields.length;
          if (position === undefined || (data.formAction === 'add-field' && !addEmbedField(draft.embed, position))) return;
          persist();
          render();
          $('[data-template-field="' + position + '"][data-template-prop=name]')?.focus();
          return;
        }
        case 'connect': {
          adminKey = $('#forms-key').value.trim();
          if (!adminKey) { $('#form-connect-status').textContent = 'Informe a chave de administração.'; return; }
          busy = true;
          try {
            const result = await request();
            forms = result.forms;
            publicOrigin = result.publicOrigin;
            render();
            $('#form-connect-status').textContent = 'Conectado.';
          } catch (error) {
            adminKey = '';
            $('#form-connect-status').textContent = error.message;
          } finally { busy = false; }
          return;
        }
        case 'disconnect': adminKey = ''; forms = []; render(); return;
        case 'copy':
          try { await navigator.clipboard.writeText(link(draft.path)); toast('Link copiado.'); }
          catch { $('#published-form-link').select(); toast('Selecione o link para copiá-lo.'); }
          return;
        case 'use-link': useLink(link(draft.path)); return;
        default: return;
      }
    }
    persist();
    render();
  });

  return { render, getAdminKey: () => adminKey };
}
