export const IMAGE_ACCEPT = 'image/png,image/jpeg,image/gif,image/webp,.png,.jpg,.jpeg,.gif,.webp';

export async function imageFormat(file) {
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const matches = (offset, signature) => signature.every((value, index) => bytes[offset + index] === value);
  if (matches(0, [137, 80, 78, 71, 13, 10, 26, 10])) return { ext: 'png', type: 'image/png' };
  if (matches(0, [255, 216, 255])) return { ext: 'jpg', type: 'image/jpeg' };
  if (matches(0, [71, 73, 70, 56]) && [55, 57].includes(bytes[4]) && bytes[5] === 97) {
    return { ext: 'gif', type: 'image/gif' };
  }
  if (matches(0, [82, 73, 70, 70]) && matches(8, [87, 69, 66, 80])) {
    return { ext: 'webp', type: 'image/webp' };
  }
  throw Error('Formato não aceito. Escolha uma imagem PNG, JPG, GIF ou WebP.');
}
