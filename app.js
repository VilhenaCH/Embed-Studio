import { bindImagePicker, imagePicker } from './image-picker.js?v=2.7.0';
import { createFormsEditor, FORM_DRAFT_KEY } from './forms-admin.js?v=2.7.0';
import { imageControl, previewAddButton, previewMediaZone, previewTarget, previewImage, previewMarkdown, renderEmbedPreview } from './preview.js?v=2.7.0';
import {addColumnRow,addEmbedField,blankEmbed,EMBED_COLUMNS,restoreDraft,templates,fromTemplate,escapeHTML as esc,safeURL,markdown,webhookURL,payload,validate as validateCore,importPayload} from './core.js?v=2.7.0';
import {isAttachment,localFile,initializeUploads,uploadErrors,prepareRequest,attachmentURLs,uploadStudioMedia} from './uploads.js?v=2.7.0';
import { editPayload, editResponseError, getPublishedMessage, parseMessageTarget, readPublished, webhookMessageURL } from './webhook-message.js?v=2.7.0';
function validate(m){const check=validateCore(m);check.errors.push(...uploadErrors(m));return check;}
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const paths={edit:'M16 3l5 5-12 12H4v-5z M14 5l5 5',grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',link:'M10 13a5 5 0 007 0l3-3a5 5 0 00-7-7l-2 2 M14 11a5 5 0 00-7 0l-3 3a5 5 0 007 7l2-2',folder:'M3 7V4h6l3 3h9v13H3z',plus:'M12 5v14 M5 12h14',shield:'M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6z M8 12l3 3 5-6',help:'M9 9a3 3 0 116 0c0 2-3 2-3 5 M12 18h.01 M22 12a10 10 0 11-20 0 10 10 0 0120 0', 'arrow-up-right':'M6 18L18 6 M6 6h12v12','arrow-right':'M4 12h16 M14 6l6 6-6 6',layers:'M12 3L2 8l10 5 10-5z M2 12l10 5 10-5 M2 16l10 5 10-5', 'check-circle':'M9 12l2 2 5-5 M22 12a10 10 0 11-5-8',code:'M8 6l-6 6 6 6 M16 6l6 6-6 6 M14 3l-4 18',send:'M22 2L9 15 M22 2l-7 20-6-7-7-6z',bookmark:'M5 3h14v19l-7-5-7 5z',sparkles:'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z',user:'M16 7a4 4 0 11-8 0 4 4 0 018 0 M4 21v-2a8 8 0 0116 0v2',layout:'M3 3h18v18H3z M3 9h18 M9 9v12',copy:'M9 9h12v12H9z M15 9V3H3v12h6',trash:'M3 6h18 M8 6V3h8v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',lock:'M6 10h12v11H6z M8 10V6a4 4 0 018 0v4',eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7 M15 12a3 3 0 11-6 0 3 3 0 016 0',users:'M16 21v-2a6 6 0 00-12 0v2 M14 7a4 4 0 11-8 0 4 4 0 018 0 M18 4a4 4 0 010 7 M22 21v-2a6 6 0 00-4-5','plus-circle':'M12 8v8 M8 12h8 M22 12a10 10 0 11-20 0 10 10 0 0120 0',smile:'M8 14s1 3 4 3 4-3 4-3 M8 8h.01 M16 8h.01 M22 12a10 10 0 11-20 0 10 10 0 0120 0',monitor:'M2 3h20v14H2z M12 17v4 M7 21h10',smartphone:'M6 2h12v20H6z M11 18h2',bulb:'M9 18h6 M9 21h6 M8 15a7 7 0 118 0l-1 3H9z',image:'M3 3h18v18H3z M3 17l6-6 4 4 3-3 5 5 M16 7h.01',list:'M9 5h12 M9 12h12 M9 19h12 M3 5h.01 M3 12h.01 M3 19h.01',clock:'M12 6v6l4 2 M22 12a10 10 0 11-20 0 10 10 0 0120 0',x:'M6 6l12 12 M6 18L18 6',download:'M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5',up:'M6 14l6-6 6 6',down:'M6 10l6 6 6-6'};
const icon=n=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[n]||paths.grid}"/></svg>`;
function icons(){$$('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));}
const KEYS={current:'embedstudio.current.v1',hooks:'embedstudio.webhooks.v1',drafts:'embedstudio.drafts.v1'};
let storageOK=true;
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{storageOK=false;return false;}}
let message=fromTemplate(6), active=0, view='editor', hooks=read(KEYS.hooks,[]), drafts=read(KEYS.drafts,[]), toastTimer, sending=false, cooldown=0;
let editSession;
try{const saved=read(KEYS.current,null);if(saved)message=saved.format===1?restoreDraft(saved.message):importPayload(saved);}catch{/* A corrupt draft never prevents opening the editor. */}
if(!Array.isArray(hooks))hooks=[];hooks=hooks.filter(h=>typeof h?.name==='string'&&typeof h?.id==='string'&&webhookURL(h.url||''));
if(!Array.isArray(drafts))drafts=[];drafts=drafts.filter(d=>typeof d?.name==='string'&&typeof d?.id==='string'&&d.message);
const savedForm = read(FORM_DRAFT_KEY, null);
await initializeUploads([message, ...drafts.map(d => d.message), ...(savedForm?.embed ? [{ embeds: [savedForm.embed] }] : [])]);
function toast(text){clearTimeout(toastTimer);$('#toast-region').innerHTML=`<div class="toast">${esc(text)}</div>`;toastTimer=setTimeout(()=>$('#toast-region').innerHTML='',4200);}
function persist() {
  renderPublishedMode();
  if (editSession) return;
  const ok = write(KEYS.current, { format: 1, message });
  $('#save-status').innerHTML = icon(ok ? 'check-circle' : 'help') + (ok ? 'Salvo neste navegador' : 'Armazenamento indisponível');
}
function renderPreview() {
  closePreviewMenu();
  const sender = esc(message.username || 'Nome do webhook');
  const name = editSession ? '<strong>' + sender + '</strong>'
    : previewTarget('nome do remetente', '#message-username', sender, { className: 'preview-sender' });
  const avatarImage = previewImage(message.avatar_url, 'bot-avatar', 'Avatar') || '<div class="bot-avatar">' + icon('user') + '</div>';
  const avatar = editSession ? avatarImage : previewTarget('avatar do remetente', imageControl('avatar', message.avatar_url), avatarImage, { className: 'preview-avatar' });
  const avatarOptions = editSession ? '' : previewMediaZone('avatar', 'Avatar', { className: 'preview-inline-zone', hint: 'Opções do avatar do remetente' });
  const content = message.content ? previewTarget('mensagem fora do embed', '#message-content', previewMarkdown(message.content), { className: 'discord-content' })
    : '<div class="preview-message-add">' + previewAddButton('Adicionar texto da mensagem', { target: '#message-content' }) + '</div>';
  const buttons = (message.buttons || []).map((button, index) => previewTarget('texto do botão ' + (index + 1),
    '[data-button-index="' + index + '"][data-button-key="label"]', esc(button.label || 'Botão de link') + icon('arrow-up-right'), { className: 'discord-link-button' }));
  $('#message-preview').innerHTML = '<div class="discord-message">' + avatar + '<div class="discord-message-main">' +
    '<div class="bot-heading">' + name + '<span class="bot-badge">APP</span><span class="bot-time">Agora</span>' + avatarOptions + '</div>' +
    content + message.embeds.map(renderEmbedPreview).join('') +
    (buttons.length ? '<div class="discord-link-buttons">' + buttons.join('') + '</div>' : '') +
    (message.embeds.length < 10 ? previewAddButton('Adicionar outro embed', { 'new-embed': 'true' }) : '') + '</div></div>';
  updateInlinePreviewNote();
const {errors,total}=validate(message);$('#validation-card').classList.toggle('invalid',!!errors.length);$('#validation-card').innerHTML=`${icon(errors.length?'help':'check-circle')}<div>${errors.length?esc(errors[0]):'Tudo certo com sua mensagem'}<small>${errors.length?`${errors.length} ajuste(s) antes de enviar.`:'Dentro dos limites do Discord.'}</small></div><span class="count-meter">${total.toLocaleString('pt-BR')} / 6.000</span>`;
$$('[data-count]').forEach(el=>{const key=el.dataset.count;const val=key==='content'?message.content:message.embeds[active][key];el.textContent=`${val.length} / ${key==='content'?2000:key==='title'?256:4096}`;});
$('#message-preview').querySelectorAll('img').forEach(el=>el.addEventListener('error',()=>{el.hidden=true;},{once:true}));}
function field(label,path,value,placeholder='',max='',type='text'){return `<label>${label}<input data-embed="${path}" value="${esc(value)}" placeholder="${esc(placeholder)}" type="${type}" ${max?`maxlength="${max}"`:''}></label>`;}
function accordion(title,ico,content,extra=''){return `<details class="accordion" ${title==='Imagens'?'open':''}><summary>${icon(ico)}${title}${extra}</summary>${content}</details>`;}
function renderForm(){const e=message.embeds[active];$('#embed-tabs').innerHTML=message.embeds.map((b,i)=>`<button class="embed-tab ${active===i?'active':''}" role="tab" aria-selected="${active===i}" data-embed-index="${i}"><i style="background:${/^#[0-9a-f]{6}$/i.test(b.color)?b.color:'#5865f2'}"></i>Embed ${i+1}</button>`).join('');
$('#embed-form').innerHTML=`<div class="color-row"><span>Cor do destaque</span>${['#5865f2','#42a58c','#e69a38','#ed6a84','#a16ae8'].map(c=>`<button class="swatch ${e.color===c?'selected':''}" style="background:${c}" data-color="${c}" aria-label="Cor ${c}"></button>`).join('')}<input type="color" data-embed="color" value="${/^#[0-9a-f]{6}$/i.test(e.color)?e.color:'#5865f2'}" aria-label="Escolher cor"><input type="text" data-embed="color" value="${esc(e.color)}" maxlength="7" aria-label="Cor hexadecimal"></div><label>Título <span class="counter" data-count="title"></span><input data-embed="title" value="${esc(e.title)}" maxlength="256" placeholder="Dê um título à sua mensagem"></label><label for="embed-description">Descrição <span class="counter" data-count="description"></span><div class="format-toolbar"><button data-format="**" title="Negrito" aria-label="Inserir negrito"><b>B</b></button><button data-format="*" title="Itálico" aria-label="Inserir itálico"><i>I</i></button><button data-format="__" title="Sublinhado" aria-label="Inserir sublinhado"><u>U</u></button><button data-format="~~" title="Tachado" aria-label="Inserir tachado"><del>S</del></button><button data-format="link" title="Link" aria-label="Inserir link">${icon('link')}</button><button data-format="\x60" title="Código" aria-label="Inserir código">${icon('code')}</button></div><textarea id="embed-description" data-embed="description" rows="6" maxlength="4096" placeholder="Escreva sua mensagem…">${esc(e.description)}</textarea><div class="field-hint">Use Markdown para dar mais personalidade ao texto.</div></label>${field('Link do título','url',e.url,'https://seu-site.com','','url')}${accordion('Autor','user',field('Nome do autor','author.name',e.author.name,'Sua comunidade',256)+field('Link do autor','author.url',e.author.url,'https://…','','url')+imagePicker('Ícone do autor','author',e.author.icon_url))}${accordion('Campos','list',`<div id="fields-list">${e.fields.map((f,i)=>`<div class="field-card"><div class="field-card-header">Campo ${i+1}<div><button class="icon-button" data-field-up="${i}" aria-label="Mover campo ${i+1} para cima" ${i===0?'disabled':''}>${icon('up')}</button><button class="icon-button" data-field-down="${i}" aria-label="Mover campo ${i+1} para baixo" ${i===e.fields.length-1?'disabled':''}>${icon('down')}</button><button class="icon-button danger-hover" data-field-delete="${i}" aria-label="Remover campo ${i+1}">${icon('trash')}</button></div></div><label>Nome<input data-field="${i}" data-key="name" value="${esc(f.name)}" maxlength="256" placeholder="Ex.: Data do evento"></label><label>Texto<textarea data-field="${i}" data-key="value" maxlength="1024" rows="2" placeholder="As informações deste campo…">${esc(f.value)}</textarea></label><label class="checkbox"><input type="checkbox" data-field="${i}" data-key="inline" ${f.inline?'checked':''}>Mostrar lado a lado</label></div>`).join('')}</div><div class="button-add-actions"><button class="button secondary" data-action="add-field" ${e.fields.length>=25?'disabled':''}>${icon('plus')}Adicionar campo</button><button class="button secondary" data-action="add-columns" ${e.fields.length>25-EMBED_COLUMNS?'disabled':''}>${icon('plus')}Adicionar linha de 3 colunas</button></div>`,`<small>${e.fields.length} / 25</small>`)}${accordion('Imagens','image',imagePicker('Imagem principal','image',e.image.url)+imagePicker('Miniatura','thumbnail',e.thumbnail.url))}${accordion('Rodapé e data','clock',field('Texto do rodapé','footer.text',e.footer.text,'Uma assinatura para sua mensagem',2048)+imagePicker('Ícone do rodapé','footer',e.footer.icon_url)+`<label class="checkbox"><input type="checkbox" id="timestamp-toggle" ${e.timestamp?'checked':''}>Incluir data e hora</label>${e.timestamp?`<label>Data e hora (seu fuso local)<input id="timestamp-value" type="datetime-local" value="${localDate(e.timestamp)}"></label>`:''}`)}`;
$('#avatar-picker').innerHTML = imagePicker('Avatar do remetente', 'avatar', message.avatar_url, { compact: true });
$$('[data-message]').forEach(el=>el.value=message[el.dataset.message]);renderButtons();renderPreview();}
function localDate(v){const d=new Date(v);if(isNaN(d))return '';return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
function update(){persist();renderPreview();}
function redraw(){const opened=$$('#embed-form details').map(d=>d.open);renderForm();$$('#embed-form details').forEach((d,i)=>d.open=opened[i]);update();}
function openModal(title,body){$('#modal-content').innerHTML=`<div class="modal-header"><h2 id="modal-title">${esc(title)}</h2><button class="icon-button" data-action="close" aria-label="Fechar">${icon('x')}</button></div><div class="modal-body">${body}</div>`;if(!$('#modal').open)$('#modal').showModal();}
function close(){if(!sending)$('#modal').close();}
function confirmReplace(callback){openModal('Substituir a mensagem?',`<p>O conteúdo atual será substituído. Salve um rascunho se quiser guardá-lo.</p><div class="modal-actions"><button class="button secondary" data-action="close">Cancelar</button><button class="button primary" id="confirm-replace">Substituir</button></div>`);$('#confirm-replace').onclick=()=>{close();callback();};}
function chooseTemplate(i,{newMessage=false}={}){confirmReplace(()=>{if(newMessage)editSession=undefined;setEditorMessage(fromTemplate(i));active=0;renderForm();update();showView('editor');toast('Modelo aplicado. Agora é com você!');});}
function showView(name) {
  const changed = view !== name;
  view = name;
  $$('.view').forEach(element => { element.hidden = element.id !== 'view-' + name; });
  $$('.nav-item').forEach(element => {
    const selected = element.dataset.view === name;
    element.classList.toggle('active', selected);
    element.setAttribute('aria-current', selected ? 'page' : 'false');
  });
  $('#breadcrumb-current').textContent = { editor: 'Editor', templates: 'Modelos', webhooks: 'Webhooks', drafts: 'Rascunhos', forms: 'Formulários' }[name];
  if (name === 'templates') renderTemplates();
  if (name === 'webhooks') renderHooks();
  if (name === 'drafts') renderDrafts();
  if (name === 'forms') formsEditor.render();
  if (changed) window.scrollTo(0, 0);
}
function heading(title,desc,button=''){return `<div class="page-heading"><div><h1>${title}</h1><p>${desc}</p></div>${button}</div>`;}
function renderTemplates() {
  const cards = (items, offset) => '<div class="card-grid">' + items.map((template, i) =>
    '<article class="template-card"><div class="template-card-head"><h3>' + esc(template.name) + '</h3><p>' + esc(template.desc) + '</p></div>' +
    renderEmbedPreview(fromTemplate(i + offset).embeds[0]) + '<button class="button secondary" data-template="' + (i + offset) + '">Usar modelo</button></article>').join('') + '</div>';
  $('#view-templates').innerHTML = heading('Modelos de embed', 'Escolha um modelo e personalize o conteúdo no editor.') +
    '<h2 class="catalog-heading">RPG</h2>' + cards(templates.slice(6), 6) +
    '<h2 class="catalog-heading">Comunidade</h2>' + cards(templates.slice(0, 6), 0);
}
function renderHooks(){$('#webhook-count').textContent=hooks.length;$('#view-webhooks').innerHTML=heading('Webhooks','Salve a URL de cada canal para reutilizar no envio.',`<button class="button primary" data-action="new-hook">${icon('plus')}Adicionar webhook</button>`)+(hooks.length?hooks.map(h=>`<div class="list-card"><div class="destination-icon">${icon('link')}</div><div><h2>${esc(h.name)}</h2><p>discord.com/api/webhooks/••••/••••••••</p></div><button class="button secondary" data-edit-hook="${esc(h.id)}">Editar</button><button class="icon-button danger-hover" data-remove-hook="${esc(h.id)}" aria-label="Excluir ${esc(h.name)} deste navegador">${icon('trash')}</button></div>`).join(''):`<div class="empty-state">${icon('link')}<h2>Seu primeiro destino.</h2><p>Copie o webhook de um canal do Discord e salve aqui.</p><button class="button primary" data-action="new-hook">Adicionar webhook</button></div>`)+`<p class="notice">Webhooks dão acesso ao envio de mensagens no canal. Eles ficam no armazenamento local deste navegador, sem criptografia. Use em um dispositivo confiável. Limpar os dados do site também apaga seus webhooks. Não há sincronização entre dispositivos.</p>`;}
function hookModal(id){const h=hooks.find(h=>h.id===id);openModal(h?'Editar webhook':'Adicionar webhook',`<p>No Discord: configurações do canal → Integrações → Webhooks → Novo webhook → Copiar URL do webhook.</p><label>Nome para identificar<input id="hook-name" maxlength="80" placeholder="Ex.: Comunidade · avisos" value="${esc(h?.name||'')}"></label><label>URL do webhook<div class="password-row"><input id="hook-url" type="password" autocomplete="off" spellcheck="false" placeholder="https://discord.com/api/webhooks/…" value="${esc(h?.url||'')}"><button class="icon-button" data-reveal="hook-url" aria-label="Mostrar ou ocultar webhook">${icon('eye')}</button></div></label><p class="field-hint">Salvo somente neste navegador. Não compartilhe esta URL.</p><div id="modal-error" class="modal-error" role="alert"></div><div class="modal-actions"><button class="button secondary" data-action="close">Cancelar</button><button class="button primary" id="save-hook">Salvar webhook</button></div>`);$('#save-hook').onclick=()=>{const name=$('#hook-name').value.trim(),url=webhookURL($('#hook-url').value);if(!name||!url){$('#modal-error').textContent='Informe um nome e uma URL válida de webhook do Discord.';return;}const next=hooks.filter(x=>x.id!==id);next.push({id:id||crypto.randomUUID(),name,url:url.href});if(!write(KEYS.hooks,next)){$('#modal-error').textContent='Não foi possível salvar. Verifique as permissões de armazenamento do navegador.';return;}hooks=next;renderHooks();close();toast('Webhook salvo neste navegador.');};}
function renderDrafts(){$('#view-drafts').innerHTML=heading('Rascunhos','Abra uma mensagem salva neste navegador.')+(drafts.length?drafts.map(d=>`<div class="list-card"><div class="destination-icon">${icon('bookmark')}</div><div><h2>${esc(d.name)}</h2><p>${esc(new Date(d.date).toLocaleString('pt-BR'))}</p></div><button class="button secondary" data-load-draft="${esc(d.id)}">Abrir</button><button class="icon-button danger-hover" data-remove-draft="${esc(d.id)}" aria-label="Excluir rascunho ${esc(d.name)}">${icon('trash')}</button></div>`).join(''):`<div class="empty-state">${icon('folder')}<h2>Espaço para suas próximas ideias.</h2><p>Use “Salvar rascunho” no editor para guardar uma mensagem.</p><button class="button primary" data-view="editor">Voltar ao editor</button></div>`);}
function saveDraft(){openModal('Salvar rascunho',`<p>Guarde uma cópia para reutilizar quando precisar.</p><label>Nome do rascunho<input id="draft-name" maxlength="100" value="${esc(message.embeds[0].title||'Minha mensagem')}"></label><div id="modal-error" class="modal-error" role="alert"></div><div class="modal-actions"><button class="button secondary" data-action="close">Cancelar</button><button class="button primary" id="save-draft-confirm">Salvar rascunho</button></div>`);$('#save-draft-confirm').onclick=()=>{const name=$('#draft-name').value.trim();if(!name){$('#modal-error').textContent='Dê um nome ao rascunho.';return;}const next=[{id:crypto.randomUUID(),name,date:new Date().toISOString(),message:structuredClone(message)},...drafts];if(!write(KEYS.drafts,next)){$('#modal-error').textContent='Não foi possível salvar. Libere espaço ou exporte o JSON.';return;}drafts=next;close();toast('Rascunho salvo.');};}
function jsonModal(){openModal('Sua mensagem em JSON',`<p>Copie, baixe ou importe uma mensagem. Webhooks não são incluídos. Botões de link são incluídos. As imagens e GIFs locais não são incorporados ao JSON. Em outro navegador, selecione os arquivos novamente. Outros componentes não são aceitos; menções permanecem desativadas.</p><label>Conteúdo JSON<textarea class="json-area" id="json-text" spellcheck="false">${esc(JSON.stringify(payload(message),null,2))}</textarea></label><div id="modal-error" class="modal-error" role="alert"></div><div class="modal-actions"><button class="button secondary" id="copy-json">${icon('copy')}Copiar</button><button class="button secondary" id="download-json">${icon('download')}Baixar</button><button class="button primary" id="import-json">Aplicar JSON</button></div>`);$('#copy-json').onclick=async()=>{try{await navigator.clipboard.writeText($('#json-text').value);toast('JSON copiado.');}catch{$('#json-text').select();$('#modal-error').textContent='Selecione e copie o texto manualmente.';}};$('#download-json').onclick=()=>{const blob=new Blob([$('#json-text').value],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='mensagem-discord.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};$('#import-json').onclick=()=>{try{const raw=$('#json-text').value;if(raw.length>200000)throw Error('O JSON é muito grande. Use até 200 KB.');const imported=importPayload(JSON.parse(raw));confirmReplace(()=>{setEditorMessage(imported);active=0;renderForm();update();showView('editor');toast('Mensagem importada.');});}catch(e){$('#modal-error').textContent=e instanceof SyntaxError?'JSON inválido. Confira vírgulas, aspas e chaves.':e.message;}};}
function sendModal(){const check=validate(message);const avatarUpload=isAttachment(message.avatar_url);const needsKey=avatarUpload&&!formsEditor.getAdminKey();openModal('Enviar para o Discord',`<p>Escolha o destino e envie a mensagem que você montou. O envio é feito diretamente ao Discord.</p>${check.errors.length?`<div class="notice">${check.errors.map(esc).join('<br>')}</div>`:''}<label>Webhook salvo<select id="send-saved"><option value="">Usar uma URL nesta vez</option>${hooks.map(h=>`<option value="${esc(h.id)}">${esc(h.name)}</option>`).join('')}</select></label><label>URL do webhook<div class="password-row"><input id="send-url" type="password" autocomplete="off" spellcheck="false" placeholder="https://discord.com/api/webhooks/…"><button class="icon-button" data-reveal="send-url" aria-label="Mostrar ou ocultar URL">${icon('eye')}</button></div></label><details class="accordion"><summary>${icon('folder')}Enviar em tópico ou fórum</summary><label>ID do tópico existente<input id="thread-id" inputmode="numeric" placeholder="Opcional"></label><label>Ou nome de um novo tópico de fórum<input id="thread-name" maxlength="100" placeholder="Opcional"></label><p class="field-hint">Em canais de fórum, informe um dos dois. Para canais de texto, deixe vazio.</p></details><p class="field-hint">Menções não geram notificações. O remetente usa a identidade definida no editor. Se estiver vazia, usa a do webhook.</p>${avatarUpload?'<p class="field-hint">O avatar por arquivo será hospedado pelo servidor do Embed Studio. O site precisa de um endereço HTTPS público.</p>':''}${needsKey?'<label>Chave de administração<input id="send-admin-key" type="password" autocomplete="off"></label>':''}<div id="modal-error" class="modal-error" role="alert"></div><div class="modal-actions"><button class="button secondary" data-action="close">Cancelar</button><button class="button primary" id="confirm-send" ${check.errors.length?'disabled':''}>${icon('send')}Enviar agora</button></div>`);$('#send-saved').onchange=e=>{$('#send-url').value=hooks.find(h=>h.id===e.target.value)?.url||'';};$('#send-url').oninput=()=>$('#send-saved').value='';$('#confirm-send').onclick=sendMessage;}
function hasPublishedChanges() {
  return editSession && JSON.stringify(message) !== editSession.snapshot;
}

function warnAboutPendingEdit(event) {
  event.preventDefault();
  event.returnValue = '';
}

function renderPublishedMode() {
  $('#published-editor-banner').hidden = !editSession;
  $('#message-identity-fields').disabled = Boolean(editSession);
  $('#published-identity-hint').hidden = !editSession;
  $('#publish-action-label').textContent = editSession ? 'Salvar no Discord' : 'Enviar mensagem';
  $('#publish-action').disabled = Boolean(editSession?.needsReload);
  const link = $('#published-editor-link');
  link.hidden = !editSession?.target.link;
  if (link.hidden) link.removeAttribute('href');
  else link.href = editSession.target.link;
  const pending = hasPublishedChanges() && !editSession.needsReload;
  if (pending) window.addEventListener('beforeunload', warnAboutPendingEdit);
  else window.removeEventListener('beforeunload', warnAboutPendingEdit);
  if (!editSession) return;
  const status = editSession.needsReload ? 'Abra a mensagem novamente para continuar editando.'
    : pending ? 'Alterações pendentes' : 'Sem alterações pendentes';
  $('#published-editor-status').textContent = 'Mensagem ' + editSession.target.id + ' · ' + status;
  $('#save-status').innerHTML = icon('edit') + 'Edição no Discord';
}

function setEditorMessage(next) {
  if (editSession) {
    next.username = editSession.sender.username;
    next.avatar_url = editSession.sender.avatar_url;
    if (!editSession.componentsEditable) next.buttons = [];
  }
  message = next;
}

function beginPublishedEdit(post, webhook, { activeIndex = 0 } = {}) {
  const previous = editSession?.previous || { message, active };
  const sender = { username: post.message.username, avatar_url: post.message.avatar_url };
  editSession = { ...post, previous, webhook, sender, snapshot: JSON.stringify(post.message) };
  message = post.message;
  active = Math.min(activeIndex, message.embeds.length - 1);
  renderForm();
  persist();
  showView('editor');
  window.scrollTo(0, 0);
}

function exitPublishedEdit() {
  if (!editSession) return;
  const exit = () => {
    ({ message, active } = editSession.previous);
    editSession = undefined;
    renderForm();
    persist();
    showView('editor');
    $('#view-editor [data-action="open-post"]').focus();
  };
  if (hasPublishedChanges() && !editSession.needsReload) {
    openModal('Sair da edição?', '<p>Suas alterações pendentes serão descartadas.</p><div class="modal-actions">' +
      '<button class="button secondary" data-action="close">Continuar editando</button>' +
      '<button class="button primary" id="confirm-exit-post">Sair da edição</button></div>');
    $('#confirm-exit-post').onclick = () => { close(); exit(); };
  } else exit();
}

function openPublishedPost() {
  const options = hooks.map(hook => '<option value="' + esc(hook.id) + '">' + esc(hook.name) + '</option>').join('');
  openModal('Abrir mensagem enviada', '<p>Copie o link da mensagem no Discord e use o webhook que a publicou.</p>' +
    '<form id="open-post-form"><label>Link ou ID da mensagem<input id="open-post-target" maxlength="400" required value="' +
    esc(editSession?.target.link || editSession?.target.id || '') + '" placeholder="https://discord.com/channels/…"></label>' +
    '<label>Webhook salvo<select id="open-post-saved"><option value="">Usar uma URL</option>' + options + '</select></label>' +
    '<label>URL do webhook<input id="open-post-hook" type="password" autocomplete="off" required value="' + esc(editSession?.webhook || '') + '"></label>' +
    '<details class="accordion"><summary>ID do tópico (opcional)</summary><label>Informe o ID se você estiver usando o ID da mensagem de um tópico ou fórum.' +
    '<input id="open-post-thread" inputmode="numeric" value="' + esc(editSession?.target.thread || '') + '"></label></details>' +
    (hasPublishedChanges() ? '<p class="field-hint">Ao abrir, as alterações pendentes da edição atual serão descartadas.</p>' : '') +
    '<p id="open-post-error" class="modal-error" role="alert"></p><div class="modal-actions">' +
    '<button type="button" class="button secondary" data-action="close">Cancelar</button>' +
    '<button class="button primary" type="submit">Abrir no editor</button></div></form>');
  const hookInput = $('#open-post-hook');
  $('#open-post-saved').onchange = event => { hookInput.value = hooks.find(hook => hook.id === event.target.value)?.url || ''; };
  hookInput.oninput = () => { $('#open-post-saved').value = ''; };
  $('#open-post-form').onsubmit = async event => {
    event.preventDefault();
    if (sending) return;
    const button = event.submitter;
    const error = $('#open-post-error');
    const webhook = webhookURL(hookInput.value)?.href;
    let post;
    try {
      const target = parseMessageTarget($('#open-post-target').value, $('#open-post-thread').value);
      if (!webhook) throw Error('Informe uma URL válida do webhook que publicou a mensagem.');
      sending = true;
      button.disabled = true;
      button.textContent = 'Abrindo…';
      error.textContent = '';
      post = await getPublishedMessage(webhook, target, { signal: AbortSignal.timeout(20_000) });
    } catch (failure) {
      error.textContent = failure instanceof TypeError || failure.name === 'TimeoutError'
        ? 'Não foi possível consultar a mensagem. Confira a conexão e tente novamente.' : failure.message;
    } finally {
      sending = false;
      button.disabled = false;
      button.textContent = 'Abrir no editor';
    }
    if (post) {
      close();
      beginPublishedEdit(post, webhook);
      $('#published-editor-banner').scrollIntoView({ block: 'nearest' });
    }
  };
}

function openPublishedSave() {
  if (editSession.needsReload) return;
  const check = validate(message);
  const target = editSession.target;
  const link = target.link ? ' <a href="' + esc(target.link) + '" target="_blank" rel="noopener noreferrer">Ver no Discord</a>' : '';
  openModal('Salvar alterações no Discord', '<p>As mudanças serão aplicadas à mensagem ' + esc(target.id) + ' no Discord.' + link + '</p>' +
    (check.errors.length ? '<div class="notice">' + check.errors.map(esc).join('<br>') + '</div>' : '') +
    '<p id="published-save-result" class="modal-error" role="status"></p><div class="modal-actions">' +
    '<button type="button" class="button secondary" data-action="close">Fechar</button><button id="confirm-save-post" class="button primary"' +
    (check.errors.length ? ' disabled' : '') + '>Salvar alterações</button></div>');
  $('#confirm-save-post').onclick = savePublishedEdit;
}

async function savePublishedEdit() {
  if (sending || !editSession) return;
  const session = editSession;
  const result = $('#published-save-result');
  const button = $('#confirm-save-post');
  sending = true;
  result.textContent = '';
  button.disabled = true;
  button.textContent = 'Salvando…';
  const signal = AbortSignal.timeout(60_000);
  let saved = false;
  try {
    const body = prepareRequest(editPayload(message, session));
    const latest = await getPublishedMessage(session.webhook, session.target, { signal });
    if (latest.revision !== session.revision) throw Error('A mensagem foi alterada desde que você a abriu. Abra novamente antes de salvar.');
    const endpoint = webhookMessageURL(session.webhook, session.target, {
      components: session.componentsEditable,
    });
    const response = await fetch(endpoint, {
      ...body, method: 'PATCH', signal, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
    });
    if (!response.ok) throw Error(editResponseError(response.status));
    saved = true;
    try {
      const updated = readPublished(await response.json(), session.target);
      beginPublishedEdit(updated, session.webhook, { activeIndex: active });
      result.textContent = 'Alterações salvas na mesma mensagem do Discord.';
    } catch {
      session.needsReload = true;
      persist();
      result.textContent = 'Alterações salvas. Abra a mensagem novamente para continuar editando.';
    }
    result.classList.add('modal-success');
    toast('Mensagem atualizada no Discord.');
  } catch (error) {
    result.textContent = error instanceof TypeError || error.name === 'TimeoutError'
      ? 'Não foi possível confirmar a atualização. Confira a mensagem no Discord antes de tentar novamente.' : error.message;
  } finally {
    sending = false;
    button.disabled = saved;
    button.textContent = saved ? 'Alterações salvas' : 'Salvar alterações';
  }
}

function addPublishedReceipt(raw, webhook, thread) {
  if (!/^\d{16,22}$/.test(raw?.id || '')) return;
  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'button secondary';
  open.textContent = 'Editar esta mensagem';
  open.onclick = () => {
    try {
      const post = readPublished(raw, parseMessageTarget(raw.id, thread));
      close();
      beginPublishedEdit(post, webhook);
    } catch (failure) {
      $('#modal-error').textContent = failure.message;
    }
  };
  $('#confirm-send').before(open);
}

async function sendMessage() {
  if (sending) return;
  const error = $('#modal-error');
  const button = $('#confirm-send');
  if (Date.now() < cooldown) {
    error.textContent = 'Aguarde ' + Math.ceil((cooldown - Date.now()) / 1000) + ' segundos antes de enviar novamente.';
    return;
  }
  const url = webhookURL($('#send-url').value);
  const thread = $('#thread-id').value.trim();
  const threadName = $('#thread-name').value.trim();
  const issues = validate(message).errors;
  const invalid = !url ? 'Insira uma URL válida de webhook do Discord.'
    : thread && threadName ? 'Informe o ID de um tópico ou o nome de um novo tópico.'
    : thread && !/^\d{16,22}$/.test(thread) ? 'O ID do tópico deve ter de 16 a 22 dígitos.'
    : issues[0];
  if (invalid) {
    error.textContent = invalid;
    return;
  }

  const body = payload(message);
  const avatar = localFile(body.avatar_url);
  const keyInput = $('#send-admin-key');
  const adminKey = formsEditor.getAdminKey() || keyInput?.value.trim();
  if (avatar && !adminKey) {
    error.textContent = 'Informe a chave de administração para hospedar o arquivo do avatar.';
    keyInput?.focus();
    return;
  }
  if (threadName) body.thread_name = threadName;
  url.searchParams.set('wait', 'true');
  if (body.components?.length) url.searchParams.set('with_components', 'true');
  if (thread) url.searchParams.set('thread_id', thread);
  sending = true;
  button.disabled = true;
  error.textContent = '';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), attachmentURLs(message).length ? 60_000 : 20_000);
  let requestedDiscord = false;
  try {
    let avatarURL;
    if (avatar) {
      button.textContent = 'Hospedando o avatar…';
      const hosted = await uploadStudioMedia(avatar.blob, adminKey, { avatar: true, signal: controller.signal });
      avatarURL = hosted.url;
    }
    button.textContent = 'Enviando…';
    const bodyOptions = prepareRequest(body, avatarURL);
    requestedDiscord = true;
    const response = await fetch(url.href, {
      method: 'POST', ...bodyOptions, signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
    });
    if (response.status === 429) {
      const data = await response.json().catch(() => ({}));
      cooldown = Date.now() + Math.max(1000, Number(data.retry_after || 5) * 1000);
      throw Error('O Discord pediu uma pausa. Aguarde ' + Math.ceil((cooldown - Date.now()) / 1000) + ' segundos e tente novamente.');
    }
    if (!response.ok) {
      const messages = {
        400: 'O Discord recusou a mensagem. Confira os campos, as imagens e o destino.',
        401: 'O Discord recusou o acesso. Confira o webhook e as permissões do canal.',
        403: 'O Discord recusou o acesso. Confira o webhook e as permissões do canal.',
        404: 'Webhook não encontrado. Copie uma nova URL no Discord.',
        413: 'O Discord recusou o tamanho das imagens. Use arquivos menores.',
      };
      throw Error(messages[response.status] || 'O Discord retornou o erro ' + response.status + '. Confira o canal antes de tentar novamente.');
    }
    error.classList.add('modal-success');
    error.textContent = 'Mensagem enviada! Confira seu canal no Discord.';
    button.textContent = 'Mensagem enviada';
    toast('Mensagem enviada ao Discord.');
    const receipt = await response.json().catch(() => null);
    addPublishedReceipt(receipt, url.href, thread || (threadName ? receipt?.channel_id || '' : ''));
  } catch (failure) {
    if (failure.name === 'AbortError') {
      error.textContent = requestedDiscord
        ? 'A confirmação demorou demais. Confira o canal antes de tentar novamente.'
        : 'O upload do avatar demorou demais. Tente novamente.';
    } else if (failure instanceof TypeError && requestedDiscord) {
      error.textContent = 'Não foi possível confirmar o envio. Confira sua conexão e o canal antes de tentar novamente.';
    } else {
      error.textContent = failure.message;
    }
    button.disabled = false;
    button.innerHTML = icon('send') + 'Tentar novamente';
  } finally {
    clearTimeout(timeout);
    sending = false;
  }
}
function help(){openModal('Do editor para sua comunidade',`<div class="help-content"><ol><li><strong>Escolha um modelo</strong> ou comece uma mensagem em branco.</li><li><strong>Edite o embed.</strong> Personalize título, descrição, cor, autor, campos, imagens e rodapé.</li><li><strong>Crie um webhook no Discord.</strong> Nas configurações de um canal, abra Integrações → Webhooks. Você precisa ter permissão para gerenciar webhooks.</li><li><strong>Salve o destino</strong> na aba Webhooks, ou cole a URL apenas na hora de enviar.</li><li><strong>Confira e envie.</strong> O botão “Enviar agora” publica no canal ligado ao webhook.</li></ol><h3>Formatação rápida</h3><p><code>**negrito**</code> · <code>*itálico*</code> · <code>__sublinhado__</code> · <code>~~tachado~~</code> · <code>[texto](https://exemplo.com)</code></p><h3>O que fica salvo?</h3><p>O conteúdo em edição é salvo automaticamente. Rascunhos e webhooks ficam neste navegador. Não há conta, sincronização ou cópia em servidor. Exporte o JSON para levar mensagens para outro dispositivo.</p><h3>Sobre a prévia</h3><p>A aparência e o Markdown são aproximados. A renderização final depende do Discord, do tema e da largura da tela. Faça upload de PNG, JPG, GIF ou WebP para o avatar do remetente, o ícone do autor, a imagem principal, a miniatura e o ícone do rodapé. Os arquivos ficam neste navegador e só são enviados ao Discord ao publicar. A alternativa por URL precisa ser pública e acessa o servidor da imagem para montar a prévia.</p><h3>Limites</h3><p>Até 10 embeds por mensagem, 25 campos por embed e 6.000 caracteres no conjunto dos textos dos embeds. A mensagem externa aceita até 2.000 caracteres.</p></div><div class="modal-actions"><button class="button primary" data-action="close">Entendi</button></div>`);}
document.addEventListener('input',event=>{const el=event.target;if(el.dataset.message){message[el.dataset.message]=el.value;update();}if(el.dataset.embed){const keys=el.dataset.embed.split('.');if(keys.length===2)message.embeds[active][keys[0]][keys[1]]=el.value;else message.embeds[active][keys[0]]=el.value;update();}if(el.dataset.field!==undefined){message.embeds[active].fields[Number(el.dataset.field)][el.dataset.key]=el.type==='checkbox'?el.checked:el.value;update();}});
document.addEventListener('change',event=>{if(event.target.id==='timestamp-toggle'){message.embeds[active].timestamp=event.target.checked?new Date().toISOString():'';redraw();}if(event.target.id==='timestamp-value'){const d=new Date(event.target.value);message.embeds[active].timestamp=isNaN(d)?'':d.toISOString();update();}});
document.addEventListener('click',event=>{const b=event.target.closest('button');if(!b||b.disabled)return;const d=b.dataset,e=message.embeds[active];if(d.view){showView(d.view);close();}if(d.template!==undefined)chooseTemplate(+d.template);if(d.embedIndex!==undefined){active=+d.embedIndex;renderForm();}if(d.color){e.color=d.color;redraw();}if(d.mobile){$('#editor-grid').classList.toggle('show-preview',d.mobile==='preview');$$('[data-mobile]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',x===b);});}if(d.previewSize)setPreviewSize(d.previewSize);if(d.reveal){const el=document.getElementById(d.reveal);el.type=el.type==='password'?'text':'password';}if(d.fieldDelete!==undefined){e.fields.splice(+d.fieldDelete,1);redraw();}if(d.fieldUp!==undefined||d.fieldDown!==undefined){const i=+(d.fieldUp??d.fieldDown),j=i+(d.fieldUp!==undefined?-1:1);[e.fields[i],e.fields[j]]=[e.fields[j],e.fields[i]];redraw();}if(d.format){const ta=$('#embed-description'),start=ta.selectionStart,end=ta.selectionEnd,selection=ta.value.slice(start,end)||'texto',replacement=d.format==='link'?`[${selection}](https://exemplo.com)`:`${d.format}${selection}${d.format}`;if(ta.value.length-(end-start)+replacement.length>4096){toast('A descrição atingiu o limite de caracteres.');return;}ta.setRangeText(replacement,start,end,'select');e.description=ta.value;ta.focus();update();}if(d.editHook)hookModal(d.editHook);if(d.removeHook){const next=hooks.filter(h=>h.id!==d.removeHook);if(write(KEYS.hooks,next)){hooks=next;renderHooks();toast('Webhook removido deste navegador.');}else toast('Não foi possível remover do armazenamento.');}if(d.removeDraft){const next=drafts.filter(x=>x.id!==d.removeDraft);if(write(KEYS.drafts,next)){drafts=next;renderDrafts();toast('Rascunho removido.');}else toast('Não foi possível remover do armazenamento.');}if(d.loadDraft){const draft=drafts.find(x=>x.id===d.loadDraft);if(draft)confirmReplace(()=>{try{setEditorMessage(restoreDraft(draft.message));active=0;renderForm();update();showView('editor');}catch{setEditorMessage(fromTemplate(0));renderForm();toast('Não foi possível abrir este rascunho.');}});}switch(d.action){case 'close':close();break;case 'help':help();break;case 'json':jsonModal();break;case 'send':if(editSession)openPublishedSave();else sendModal();break;case 'open-post':openPublishedPost();break;case 'exit-post':exitPublishedEdit();break;case 'new-hook':hookModal();break;case 'save-draft':saveDraft();break;case 'new-message':chooseTemplate(5,{newMessage:true});break;case 'add-embed':addEmbed();break;case 'duplicate-embed':if(message.embeds.length<10){message.embeds.splice(active+1,0,structuredClone(e));active++;renderForm();update();}else toast('Você já tem 10 embeds nesta mensagem.');break;case 'remove-embed':confirmReplace(()=>{if(message.embeds.length>1){message.embeds.splice(active,1);active=Math.max(0,active-1);}else message.embeds[0]=blankEmbed();renderForm();update();});break;case 'add-field':addField(active,e.fields.length,false);break;case 'add-columns':addColumns(active);break;}});
$('#modal').addEventListener('cancel',event=>{if(sending)event.preventDefault();});
$('#quick-templates').innerHTML=templates.slice(6,10).map((t,i)=>`<button class="quick-template" data-template="${i+6}">${icon(t.icon)}${esc(t.name)}</button>`).join('');

function renderButtons(){
 let panel=$('#buttons-panel');
 if(!panel){panel=document.createElement('section');panel.id='buttons-panel';panel.className='panel buttons-panel';$('.editor-column').prepend(panel);}
  if (editSession && !editSession.componentsEditable) {
    panel.innerHTML = '<div class="panel-title"><h2>Botões e formulários</h2></div><p>Os componentes desta mensagem permanecem como estão no Discord.</p>';
    return;
  }
  const buttons=message.buttons||[];
 panel.innerHTML=`<div class="panel-title"><span class="section-icon">${icon('link')}</span><h2>Botões e formulários</h2><span class="optional-tag">${buttons.length} / 5</span></div><p class="buttons-intro">Adicione links abaixo da mensagem, incluindo links de formulários publicados.</p>${buttons.map((b,i)=>`<div class="field-card"><div class="field-card-header">Botão ${i+1}<button class="icon-button danger-hover" data-remove-button="${i}" aria-label="Remover botão ${i+1}">${icon('trash')}</button></div><label>Texto do botão<input data-button-index="${i}" data-button-key="label" maxlength="80" value="${esc(b.label)}" placeholder="Ex.: Preencher formulário"></label><label>Link de destino<input type="url" data-button-index="${i}" data-button-key="url" maxlength="512" value="${esc(b.url)}" placeholder="https://…"></label></div>`).join('')}<div class="button-add-actions"><button class="button secondary" data-add-button="link" ${buttons.length>=5?'disabled':''}>${icon('plus')}Adicionar link</button><button class="button secondary" data-add-button="form" ${buttons.length>=5?'disabled':''}>${icon('list')}Link de formulário</button></div><p class="field-hint">Na aba Formulários, você pode publicar um link e adicioná-lo à mensagem.</p>`;
}
document.addEventListener('input',event=>{
 const d=event.target.dataset;
 if(d.buttonIndex!==undefined){message.buttons[Number(d.buttonIndex)][d.buttonKey]=event.target.value;update();}
});
document.addEventListener('click',event=>{
 const b=event.target.closest('button');if(!b||b.disabled)return;
 if(b.dataset.addButton){
  message.buttons??=[];if(message.buttons.length>=5)return;
  message.buttons.push({label:b.dataset.addButton==='form'?'Preencher formulário':'Saiba mais',url:''});
  renderButtons();update();$('#buttons-panel .field-card:last-of-type input[type=url]')?.focus();
 }
 if(b.dataset.removeButton!==undefined){message.buttons.splice(Number(b.dataset.removeButton),1);renderButtons();update();}
});

bindImagePicker($('#view-editor'), {
  getTarget: slot => slot === 'avatar' ? message : message.embeds[active],
  isCurrent: (target, slot) => slot === 'avatar' ? target === message : message.embeds.includes(target),
  onChange: (target, slot, refresh) => {
    if (refresh && (slot === 'avatar' || target === message.embeds[active])) redraw();
    else update();
  },
  notify: toast,
});
function openPreviewEditor(selector, index) {
  if (index !== undefined && index !== active) {
    active = index;
    renderForm();
  }
  if ($('#editor-grid').classList.contains('show-preview')) $('[data-mobile="edit"]').click();
  const control = $('#view-editor').querySelector(selector);
  if (!control) return;
  const details = control.closest('details');
  if (details) details.open = true;
  control.focus({ preventScroll: true });
  control.scrollIntoView({ block: 'nearest' });
  return control;
}

function addField(index, position, inline, joinPrevious = false) {
  const embed = message.embeds[index];
  if (!addEmbedField(embed, position, { inline, joinPrevious })) return;
  active = index;
  redraw();
  openPreviewEditor('[data-field="' + position + '"][data-key="name"]', index);
}

function addColumns(index) {
  const position = addColumnRow(message.embeds[index]);
  if (position === undefined) return;
  active = index;
  redraw();
  setPreviewSize('desktop');
  openPreviewEditor('[data-field="' + position + '"][data-key="name"]', index);
}

function useExistingColumns(index, position) {
  const fields = message.embeds[index].fields.slice(position, position + EMBED_COLUMNS);
  if (fields.length !== EMBED_COLUMNS) return;
  for (const field of fields) field.inline = true;
  active = index;
  redraw();
  setPreviewSize('desktop');
  $('#message-preview [data-preview-embed="' + index + '"][data-preview-target=\'[data-field="' +
    position + '"][data-key="name"]\']')?.focus({ preventScroll: true });
}

function addEmbed() {
  if (message.embeds.length >= 10) {
    toast('Você já tem 10 embeds nesta mensagem.');
    return false;
  }
  message.embeds.push(blankEmbed());
  active = message.embeds.length - 1;
  renderForm();
  update();
  return true;
}

const preview = $('#message-preview');
let openZone;
let zonePinned = false;

function updateInlinePreviewNote() {
  $('#preview-inline-note').hidden = !message.embeds.some(embed =>
    embed.fields.some((field, index) => field.inline && embed.fields[index + 1]?.inline));
}

function setPreviewSize(size) {
  $('#preview-frame').classList.toggle('mobile', size === 'mobile');
  $$('[data-preview-size]').forEach(button => {
    const selected = button.dataset.previewSize === size;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  updateInlinePreviewNote();
}

setPreviewSize('desktop');

function closePreviewMenu({ restoreFocus = false } = {}) {
  if (!openZone) return;
  const trigger = openZone.querySelector('[data-preview-menu-toggle]');
  trigger.setAttribute('aria-expanded', 'false');
  openZone.querySelector('.preview-option-list').hidden = true;
  openZone = undefined;
  zonePinned = false;
  if (restoreFocus) trigger.focus();
}

function openPreviewMenu(zone, pin = false) {
  if (zone !== openZone) closePreviewMenu();
  openZone = zone;
  zonePinned = pin;
  zone.querySelector('[data-preview-menu-toggle]').setAttribute('aria-expanded', 'true');
  const menu = zone.querySelector('.preview-option-list');
  menu.hidden = false;
  menu.style.removeProperty('--preview-menu-shift');
  const bounds = menu.getBoundingClientRect();
  const leftRoom = bounds.left - 12;
  const rightRoom = document.documentElement.clientWidth - 12 - bounds.right;
  if (leftRoom < 0 || rightRoom < 0) menu.style.setProperty('--preview-menu-shift', (leftRoom < 0 ? -leftRoom : rightRoom) + 'px');
}

preview.addEventListener('pointerover', event => {
  if (event.pointerType !== 'mouse' || zonePinned || $('#preview-frame').classList.contains('hide-preview-actions')) return;
  const zone = event.target.closest('[data-preview-zone]');
  if (zone && !zone.contains(event.relatedTarget)) openPreviewMenu(zone);
});
preview.addEventListener('pointerout', event => {
  if (event.pointerType !== 'mouse' || zonePinned || !openZone) return;
  if (openZone.contains(event.target) && !openZone.contains(event.relatedTarget) && !openZone.contains(document.activeElement)) closePreviewMenu();
});
preview.addEventListener('focusout', event => {
  if (openZone?.contains(event.target) && event.relatedTarget && !openZone.contains(event.relatedTarget)) closePreviewMenu();
});

preview.addEventListener('click', event => {
  const trigger = event.target.closest('[data-preview-menu-toggle]');
  if (trigger) {
    const zone = trigger.closest('[data-preview-zone]');
    if (openZone === zone && zonePinned) closePreviewMenu();
    else {
      openPreviewMenu(zone, true);
      if (event.detail === 0) zone.querySelector('.preview-zone-option').focus();
    }
    return;
  }
  const action = event.target.closest('[data-preview-target], [data-preview-field], [data-preview-upload], [data-preview-new-embed]');
  if (!action) return;
  const { previewEmbed, previewTarget, previewField, previewPosition, previewJoin, previewUpload, previewNewEmbed } = action.dataset;
  const index = previewEmbed === undefined ? undefined : Number(previewEmbed);
  closePreviewMenu();
  if (previewField === 'columns') addColumns(index);
  else if (previewField === 'trio') useExistingColumns(index, Number(previewPosition));
  else if (previewField) addField(index, Number(previewPosition), previewField === 'inline', previewJoin === 'true');
  else if (previewUpload) openPreviewEditor('[data-image-upload="' + previewUpload + '"]', index)?.click();
  else if (previewNewEmbed) {
    if (addEmbed()) openPreviewEditor('[data-embed="title"]', active);
  } else if (previewTarget) openPreviewEditor(previewTarget, index);
});

preview.addEventListener('keydown', event => {
  if (event.key === 'Escape' && openZone) {
    event.preventDefault();
    closePreviewMenu({ restoreFocus: true });
    return;
  }
  const target = event.target.closest('[data-preview-target]:not(button)');
  if (!target || !['Enter', ' '].includes(event.key)) return;
  event.preventDefault();
  target.click();
});
document.addEventListener('click', event => {
  if (openZone && !openZone.contains(event.target)) closePreviewMenu();
});
$('#toggle-preview-actions').addEventListener('click', event => {
  closePreviewMenu();
  const hidden = $('#preview-frame').classList.toggle('hide-preview-actions');
  event.currentTarget.setAttribute('aria-pressed', String(!hidden));
});
// Register every interaction before mounting the editor.
const formsEditor = createFormsEditor($('#view-forms'), {
  getHooks: () => hooks,
  getActiveEmbed: () => message.embeds[active],
  useLink: url => {
    message.buttons ??= [];
    if (message.buttons.length >= 5) { toast('A mensagem já tem 5 botões.'); return; }
    message.buttons.push({ label: 'Preencher formulário', url });
    renderButtons();
    update();
    showView('editor');
    toast('Botão do formulário adicionado à mensagem.');
  },
  toast,
});
icons();renderHooks();renderForm();persist();
