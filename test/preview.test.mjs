import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blankEmbed, payload } from '../core.js';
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
