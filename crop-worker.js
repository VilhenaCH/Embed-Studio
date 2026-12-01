import { cropGif } from './gif-crop.js?v=2.7.0';

self.onmessage = async event => {
  const { file, rect, side, byteLimit } = event.data;
  try {
    const output = await cropGif(file, rect, {
      side, byteLimit,
      makeCanvas: (width, height) => new OffscreenCanvas(width, height),
      onProgress: (rendered, total) => self.postMessage({ rendered, total }),
    });
    self.postMessage({ output });
  } catch (error) {
    self.postMessage({ error: error.message || 'Não foi possível recortar o GIF.' });
  }
};
