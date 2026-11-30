export const cropAspects = {
  original: { label: 'Original' },
  square: { label: 'Quadrado · 1:1', ratio: 1 },
  wide: { label: 'Paisagem · 16:9', ratio: 16 / 9 },
  classic: { label: 'Clássico · 4:3', ratio: 4 / 3 },
  portrait: { label: 'Retrato · 3:4', ratio: 3 / 4 },
  story: { label: 'Vertical · 9:16', ratio: 9 / 16 },
};
export const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

export function cropRect(sourceWidth, sourceHeight, settings) {
  const ratio = cropAspects[settings.aspect]?.ratio || sourceWidth / sourceHeight;
  const zoom = clamp(settings.zoom, 1, 4);
  const width = Math.min(sourceWidth, sourceHeight * ratio) / zoom;
  const height = Math.min(sourceHeight, sourceWidth / ratio) / zoom;
  return {
    x: (sourceWidth - width) * clamp(settings.x, 0, 1),
    y: (sourceHeight - height) * clamp(settings.y, 0, 1),
    width,
    height,
  };
}

export function outputSize(rect, maxSide, maxPixels = Infinity) {
  const scale = Math.min(1, maxSide / Math.max(rect.width, rect.height),
    Math.sqrt(maxPixels / (rect.width * rect.height)));
  return { width: Math.max(1, Math.round(rect.width * scale)), height: Math.max(1, Math.round(rect.height * scale)) };
}
