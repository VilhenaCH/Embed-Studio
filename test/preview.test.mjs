import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addColumnRow, addEmbedField, blankEmbed, fromTemplate, importPayload, payload, restoreDraft, templates } from '../core.js';
import { characterSheetForm } from '../forms-admin.js';
import { normalizeForm, renderAnswers } from '../forms-core.js';
import { previewFieldRows, renderEmbedPreview } from '../preview.js';

const side = { name: 'Coluna', value: 'Texto', inline: true };
const line = { name: 'Linha inteira', value: 'Texto', inline: false };

test('preview rows preserve field order and place columns before the next full-width field', () => {
  assert.deepEqual(previewFieldRows([side, side, line, side, side, side, side]), [
    { start: 0, end: 2, inline: true },
    { start: 2, end: 3, inline: false },
    { start: 3, end: 6, inline: true },
    { start: 6, end: 7, inline: true },
  ]);
});

test('adding a row keeps three new fields together after existing fields', () => {
  const embed = { ...blankEmbed(), fields: [line, side, side, side, side] };
  const first = addColumnRow(embed);
  assert.equal(first, 4);
  assert.deepEqual(embed.fields.slice(first, first + 3), Array.from({ length: 3 }, () => ({ name: '', value: '', inline: true })));
  assert.equal(embed.fields.at(-1), side);
  assert.deepEqual(previewFieldRows(embed.fields).map(row => row.end - row.start), [1, 3, 3, 1]);
  const full = { fields: Array.from({ length: 23 }, () => ({ ...side })) };
  assert.equal(addColumnRow(full), undefined);
  assert.equal(full.fields.length, 23);
});

test('the example character sheet shows three native columns between its wide field and main image', () => {
  const index = templates.findIndex(template => template.name === 'Ficha de personagem');
  const [embed] = fromTemplate(index).embeds;
  embed.thumbnail.url = 'https://example.com/portrait.png';
  embed.image.url = 'https://example.com/sheet.png';
  const html = renderEmbedPreview(embed);
  assert.match(html, /embed-thumbnail.*Vínculo.*data-columns="3".*Origem.*Classe.*Nível.*embed-image/);
});

test('only an editable preview renders contextual actions for missing content', () => {
  const embed = blankEmbed();
  assert.match(renderEmbedPreview(embed, 0), /data-preview-upload="image"/);
  assert.match(renderEmbedPreview(embed, 0), /data-preview-field="inline"/);
  assert.doesNotMatch(renderEmbedPreview(embed), /data-preview-(upload|field|zone)/);
  assert.deepEqual(payload({ embeds: [embed] }).embeds, []);
});

test('adding a column next to an isolated field sends both of them as inline', () => {
  const embed = { ...blankEmbed(), fields: [{ ...line }] };
  assert.match(renderEmbedPreview(embed, 0), /data-preview-field="inline" data-preview-position="1" data-preview-join="true"/);
  const field = addEmbedField(embed, 1, { inline: true, joinPrevious: true });
  Object.assign(field, { name: 'Coluna nova', value: 'Ao lado' });
  assert.deepEqual(payload({ embeds: [embed] }).embeds[0].fields.map(item => item.inline), [true, true]);
});

test('a row with room for only one slot leaves the full-width separator intact', () => {
  const embed = { ...blankEmbed(), fields: [{ ...side }, { ...side }, { ...line }] };
  const options = renderEmbedPreview(embed, 0).split('id="preview-options-0-row-2"')[1];
  assert.doesNotMatch(options, /data-preview-join/);
  assert.match(options, /Adicionar campo em colunas abaixo/);
});

test('saved compact drafts send their original independent fields and Markdown', () => {
  const embed = { ...blankEmbed(), fixed_columns: true, fields: [
    { name: 'História', value: 'O início da jornada', inline: false },
    { name: 'Nível', value: '**5**', inline: true },
    { name: 'Classe', value: '*Guardião*', inline: true },
    { name: 'Origem', value: '[Porto](https://example.com/porto)', inline: true },
  ] };
  const restored = restoreDraft({ embeds: [embed] });
  assert.equal(Object.hasOwn(restored.embeds[0], 'fixed_columns'), false);
  const sent = payload(restored);
  assert.deepEqual(sent.embeds[0].fields, embed.fields);
  assert.deepEqual(importPayload(sent).embeds[0].fields, embed.fields);
});

test('the character sheet form sends three native fields and the uploaded portrait', () => {
  const form = normalizeForm(characterSheetForm());
  const answers = { nome: 'Iara', origem: 'Porto', classe: '**Guardiã**', nivel: '5', historia: 'Primeira jornada' };
  const [sent] = renderAnswers(form, answers, { retrato: 'attachment://iara.gif' }).embeds;
  assert.deepEqual(sent.fields, [
    { name: 'História', value: 'Primeira jornada', inline: false },
    { name: 'Origem', value: 'Porto', inline: true },
    { name: 'Classe', value: '**Guardiã**', inline: true },
    { name: 'Nível', value: '5', inline: true },
  ]);
  assert.equal(sent.image.url, 'attachment://iara.gif');
});
