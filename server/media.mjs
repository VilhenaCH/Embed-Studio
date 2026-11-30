import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { imageFormat, IMAGE_TYPES, STUDIO_FILENAME } from '../images.js';

export async function createMediaStore(dataDir) {
  const directory = join(dataDir, 'media');
  await mkdir(directory, { recursive: true, mode: 0o700 });

  function entry(filename) {
    const match = STUDIO_FILENAME.exec(filename);
    if (!match) throw Error('O arquivo do modelo precisa ser enviado ao servidor antes de publicar.');
    return { path: join(directory, filename), type: IMAGE_TYPES[match[1]] };
  }

  async function find(filename, read) {
    const asset = entry(filename);
    try {
      return await read(asset);
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }

  return {
    async put(bytes) {
      const { ext } = await imageFormat(new Blob([bytes]));
      const id = createHash('sha256').update(bytes).digest('hex');
      const filename = 'studio_' + id + '.' + ext;
      const destination = entry(filename).path;
      if (!await find(filename, async ({ path }) => stat(path))) {
        const temp = destination + '.' + randomUUID() + '.tmp';
        try {
          await writeFile(temp, bytes, { flag: 'wx', mode: 0o600 });
          await rename(temp, destination);
        } finally {
          await rm(temp, { force: true });
        }
      }
      return filename;
    },
    size(filename) {
      return find(filename, async ({ path }) => (await stat(path)).size);
    },
    get(filename) {
      return find(filename, async ({ path, type }) => ({ type, bytes: await readFile(path) }));
    },
  };
}
