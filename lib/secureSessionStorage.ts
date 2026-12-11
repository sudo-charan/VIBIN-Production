/**
 * Supabase auth storage backed by the platform keystore (iOS Keychain / Android Keystore).
 *
 * SecureStore values are size-limited on some platforms and a Supabase session is larger
 * than that limit, so values are split across several keys.
 */

export type SecureKeyValueStore = {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
};

export type AuthStorage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

const DEFAULT_CHUNK_SIZE = 1800;

// SecureStore keys only allow letters, digits, ".", "-" and "_".
const safeKey = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');

export function createChunkedSecureStorage(store: SecureKeyValueStore, chunkSize = DEFAULT_CHUNK_SIZE): AuthStorage {
  const countKey = (key: string) => `${safeKey(key)}.count`;
  const chunkKey = (key: string, index: number) => `${safeKey(key)}.${index}`;

  const readCount = async (key: string) => {
    const raw = await store.getItemAsync(countKey(key));
    const count = raw === null ? 0 : Number(raw);
    return Number.isInteger(count) && count > 0 ? count : 0;
  };

  const removeChunks = async (key: string, from: number, to: number) => {
    for (let index = from; index < to; index += 1) await store.deleteItemAsync(chunkKey(key, index));
  };

  return {
    async getItem(key) {
      const count = await readCount(key);
      if (count === 0) return null;
      const parts: string[] = [];
      for (let index = 0; index < count; index += 1) {
        const part = await store.getItemAsync(chunkKey(key, index));
        // A missing chunk means the stored session is corrupt; treat it as signed out.
        if (part === null) return null;
        parts.push(part);
      }
      return parts.join('');
    },

    async setItem(key, value) {
      const previousCount = await readCount(key);
      const chunks = value.match(new RegExp(`[\\s\\S]{1,${chunkSize}}`, 'g')) ?? [''];
      for (let index = 0; index < chunks.length; index += 1)
        await store.setItemAsync(chunkKey(key, index), chunks[index]);
      await store.setItemAsync(countKey(key), String(chunks.length));
      await removeChunks(key, chunks.length, previousCount);
    },

    async removeItem(key) {
      const count = await readCount(key);
      await store.deleteItemAsync(countKey(key));
      await removeChunks(key, 0, count);
    },
  };
}
