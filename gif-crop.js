import { applyPalette, decompressFrame, GIFEncoder, parseGIF, quantize } from './assets/gif-codecs.js?v=2.7.0';
import { outputSize } from './crop-math.js?v=2.7.0';

const MAX_SOURCE_PIXELS = 125_000_000;
const MAX_OUTPUT_PIXELS = 36_000_000;

function readLoop(frames) {
  const extension = frames.find(frame => ['NETSCAPE2.0', 'ANIMEXTS1.0'].includes(frame.application?.id));
  const bytes = extension?.application?.blocks;
  return bytes?.length >= 3 && bytes[0] === 1 ? bytes[1] + bytes[2] * 256 : -1;
}

function makeEncoder(width, height, repeat) {
  const encoder = GIFEncoder();
  return {
    add(rgba, delay) {
      // Every encoded frame is already composited. Reserve a transparent color
      // and clear to it before displaying the next frame.
      const format = 'rgba4444';
      const palette = [[0, 0, 0, 0], ...quantize(rgba, 255, {
        format, oneBitAlpha: true, clearAlphaThreshold: 127,
      }).filter(color => color[3] === 255)];
      const indices = applyPalette(rgba, palette, format);
      for (let index = 0; index < indices.length; index += 1) {
        if (rgba[index * 4 + 3] < 128) indices[index] = 0;
      }
      encoder.writeFrame(indices, width, height, { palette, delay, repeat, transparent: true, transparentIndex: 0, dispose: 2 });
    },
    finish() {
      encoder.finish();
      return new Blob([encoder.bytesView()], { type: 'image/gif' });
    },
  };
}

async function renderNative(buffer, frameCount, onFrame) {
  const decoder = new ImageDecoder({ data: buffer, type: 'image/gif', preferAnimation: true });
  try {
    await decoder.completed;
    await decoder.tracks.ready;
    if (decoder.tracks.selectedTrack?.frameCount !== frameCount) throw Error('Contagem de quadros divergente.');
    for (let index = 0; index < frameCount; index += 1) {
      const { image } = await decoder.decode({ frameIndex: index });
      try { await onFrame(image, index); }
      finally { image.close(); }
    }
  } finally {
    decoder.close();
  }
}

async function renderPatches(parsed, frames, makeCanvas, onFrame) {
  const { width, height, backgroundColorIndex } = parsed.lsd;
  const scene = makeCanvas(width, height);
  const context = scene.getContext('2d', { willReadFrequently: true });
  const patch = makeCanvas(1, 1);
  const background = parsed.gct?.[backgroundColorIndex];
  const fillBackground = (area, transparent) => {
    const { left, top, width, height } = area;
    context.clearRect(left, top, width, height);
    if (background && !transparent) {
      context.fillStyle = 'rgb(' + background.join(',') + ')';
      context.fillRect(left, top, width, height);
    }
  };
  fillBackground({ left: 0, top: 0, width, height }, frames[0].gce?.extras.transparentColorGiven);
  for (const [index, frame] of frames.entries()) {
    const { dims, patch: pixels, transparentIndex, disposalType } = decompressFrame(frame, parsed.gct, true);
    const previous = disposalType === 3 ? context.getImageData(dims.left, dims.top, dims.width, dims.height) : null;
    patch.width = dims.width;
    patch.height = dims.height;
    patch.getContext('2d').putImageData(new ImageData(pixels, dims.width, dims.height), 0, 0);
    context.drawImage(patch, dims.left, dims.top);
    await onFrame(scene, index);
    if (disposalType === 2) fillBackground(dims, transparentIndex !== undefined);
    if (previous) context.putImageData(previous, dims.left, dims.top);
  }
}

export async function cropGif(file, rect, { makeCanvas, side, byteLimit, onProgress, signal, yieldFrame }) {
  const buffer = await file.arrayBuffer();
  const parsed = parseGIF(buffer);
  const frames = parsed.frames.filter(frame => frame.image);
  const { width: sourceWidth, height: sourceHeight } = parsed.lsd;
  if (!frames.length || !sourceWidth || !sourceHeight) throw Error('Não foi possível ler os quadros do GIF.');
  const patchSizes = frames.map(({ image: { descriptor } }) => descriptor.width * descriptor.height);
  if (patchSizes.some(size => size <= 0 || size > 16_000_000) || patchSizes.reduce((sum, size) => sum + size, 0) > MAX_SOURCE_PIXELS ||
      sourceWidth * sourceHeight > 16_000_000 ||
      sourceWidth * sourceHeight * frames.length > MAX_SOURCE_PIXELS) {
    throw Error('O GIF é grande demais para recortar neste editor. Use uma versão menor.');
  }
  const { width, height } = outputSize(rect, Math.min(side, 1024), MAX_OUTPUT_PIXELS / frames.length);
  const canvas = makeCanvas(width, height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.imageSmoothingQuality = 'high';
  const repeat = readLoop(parsed.frames);
  let output = makeEncoder(width, height, repeat);
  const onFrame = async (image, index) => {
    signal?.throwIfAborted();
    context.clearRect(0, 0, width, height);
    context.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, width, height);
    const delay = frames[index].gce?.delay;
    output.add(context.getImageData(0, 0, width, height).data, delay === undefined ? 100 : delay * 10);
    if (index % 4 === 0 || index + 1 === frames.length) {
      onProgress?.(index + 1, frames.length);
      await yieldFrame?.();
    }
  };
  if (typeof ImageDecoder === 'function' && await ImageDecoder.isTypeSupported('image/gif')) {
    try {
      await renderNative(buffer, frames.length, onFrame);
    } catch {
      signal?.throwIfAborted();
      output = makeEncoder(width, height, repeat);
      await renderPatches(parsed, frames, makeCanvas, onFrame);
    }
  } else {
    await renderPatches(parsed, frames, makeCanvas, onFrame);
  }
  const result = output.finish();
  if (result.size > byteLimit) throw Error('O GIF recortado ultrapassou o limite do campo. Aumente o zoom para reduzir a área.');
  return result;
}
