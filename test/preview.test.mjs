import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addEmbedField, blankEmbed, fromTemplate, importPayload, payload, restoreDraft, templates } from '../core.js';
import { characterSheetForm } from '../forms-admin.js';
import { normalizeForm, renderAnswers } from '../forms-core.js';
import { renderEmbedPreview } from '../preview.js';

test('only the editable preview offers to add fields or upload images', () => {
  const embed = blankEmbed();
  assert.match(renderEmbedPreview(embed, 0), /data-preview-upload="image"/);
  assert.match(renderEmbedPreview(embed, 0), /data-preview-add-field="0"/);
  assert.doesNotMatch(renderEmbedPreview(embed), /data-preview-(upload|add-field|zone)/);
  assert.deepEqual(payload({ embeds: [embed] }).embeds, []);
});

test('older drafts and imported messages keep separate fields and Markdown in the original order', () => {
  const fields = [
    { name: 'Nível', value: '**5**' },
    { name: 'Classe', value: '*Guardião*' },
    { name: 'Origem', value: '[Porto](https://example.com/porto)' },
  ];
  const oldFields = fields.map(field => ({ ...field, inline: true }));
  const embed = { ...blankEmbed(), fixed_columns: true, fields: oldFields };
  const restored = restoreDraft({ embeds: [embed] });
  assert.deepEqual(restored.embeds[0].fields, fields);
  assert.deepEqual(payload(restored).embeds[0].fields, fields);
  assert.deepEqual(payload({ embeds: [embed] }).embeds[0].fields, fields);
  assert.deepEqual(importPayload({ embeds: [{ fields: oldFields }] }).embeds[0].fields, fields);
  const html = renderEmbedPreview(embed, 0);
  assert.match(html, /Nível.*<strong>5<\/strong>.*Classe.*Guardião.*Origem.*Porto/);
  assert.doesNotMatch(html, /data-columns|Mostrar lado a lado|Adicionar coluna/);
});

test('the contextual action inserts one full-width field below the chosen field', () => {
  const start = { name: 'História', value: 'O primeiro capítulo' };
  const end = { name: 'Origem', value: 'Porto' };
  const embed = { ...blankEmbed(), fields: [start, end] };
  assert.match(renderEmbedPreview(embed, 0), /data-preview-add-field="1".*Adicionar campo abaixo/);
  const inserted = addEmbedField(embed, 1);
  assert.deepEqual(inserted, { name: '', value: '' });
  assert.deepEqual(embed.fields, [start, inserted, end]);
});

test('every built-in template sends full-width fields', () => {
  templates.forEach((_, index) => {
    const [sent] = payload(fromTemplate(index)).embeds;
    assert(sent?.fields?.every(field => !Object.hasOwn(field, 'inline')) ?? true);
  });
});

test('the character sheet form preserves mapped answers, older templates, and the portrait', () => {
  const form = characterSheetForm();
  form.embed.fields = form.embed.fields.map(field => ({ ...field, inline: true }));
  const answers = { nome: 'Iara', origem: 'Porto', classe: '**Guardiã**', nivel: '5', historia: 'Primeira jornada' };
  const photos = { retrato: 'attachment://iara.gif' };
  const result = renderAnswers(form, answers, photos);
  const [sent] = result.embeds;
  assert.deepEqual(sent.fields, [
    { name: 'História', value: 'Primeira jornada' },
    { name: 'Origem', value: 'Porto' },
    { name: 'Classe', value: '**Guardiã**' },
    { name: 'Nível', value: '5' },
  ]);
  assert.equal(sent.image.url, photos.retrato);
  assert.deepEqual(renderAnswers(normalizeForm(form), answers, photos), result);
});
