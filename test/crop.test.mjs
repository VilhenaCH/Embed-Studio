import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cropRect, outputSize } from '../crop-math.js';

test('a square crop can move to an edge without losing the selected zoom', () => {
  assert.deepEqual(cropRect(1600, 900, { aspect: 'square', zoom: 2, x: 1, y: 0 }), {
    x: 1150, y: 0, width: 450, height: 450,
  });
});

test('the original preset retains the complete photograph at the default zoom', () => {
  assert.deepEqual(cropRect(1600, 900, { aspect: 'original', zoom: 1, x: 0.5, y: 0.5 }), {
    x: 0, y: 0, width: 1600, height: 900,
  });
});

test('GIF output is scaled proportionally to fit the processing budget for every frame', () => {
  assert.deepEqual(outputSize({ width: 2000, height: 1000 }, 1000, 180_000), {
    width: 600, height: 300,
  });
});
