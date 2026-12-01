import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addEmbedField, blankEmbed, payload } from '../core.js';
import { previewFieldRows, renderEmbedPreview } from '../preview.js';

const side = { name: 'Coluna', value: 'Texto', inline: true };
const line = { name: 'Linha inteira', value: 'Texto', inline: false };

test('preview rows preserve field order and place columns before the next full-width field', () => {
  assert.deepEqual(previewFieldRows([side, side, line, side, side, side, side], 3), [
    { start: 0, end: 2, inline: true },
    { start: 2, end: 3, inline: false },
    { start: 3, end: 6, inline: true },
    { start: 6, end: 7, inline: true },
  ]);
});

test('the thumbnail leaves room for two fields per row in the preview', () => {
  assert.deepEqual(previewFieldRows([side, side, side], 2), [
    { start: 0, end: 2, inline: true },
    { start: 2, end: 3, inline: true },
  ]);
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
