import { createChunkedSecureStorage, type SecureKeyValueStore } from '@/lib/secureSessionStorage';

const memoryStore = () => {
  const data = new Map<string, string>();
  const store: SecureKeyValueStore = {
    getItemAsync: async (key) => data.get(key) ?? null,
    setItemAsync: async (key, value) => {
      data.set(key, value);
    },
    deleteItemAsync: async (key) => {
      data.delete(key);
    },
  };
  return { data, store };
};

describe('createChunkedSecureStorage', () => {
  it('round-trips values larger than one chunk', async () => {
    const { data, store } = memoryStore();
    const storage = createChunkedSecureStorage(store, 10);
    const value = JSON.stringify({ token: 'x'.repeat(95) });
    await storage.setItem('sb-auth-token', value);
    expect(await storage.getItem('sb-auth-token')).toBe(value);
    expect(data.size).toBeGreaterThan(2);
  });

  it('only uses keys SecureStore accepts', async () => {
    const { data, store } = memoryStore();
    await createChunkedSecureStorage(store).setItem('sb:project/auth token', 'v');
    for (const key of data.keys()) expect(key).toMatch(/^[A-Za-z0-9._-]+$/);
  });

  it('drops stale chunks when a value shrinks', async () => {
    const { data, store } = memoryStore();
    const storage = createChunkedSecureStorage(store, 5);
    await storage.setItem('k', 'a'.repeat(20));
    await storage.setItem('k', 'short');
    expect(await storage.getItem('k')).toBe('short');
    expect([...data.keys()].sort()).toEqual(['k.0', 'k.count']);
  });

  it('treats a missing chunk as signed out and removes everything on removeItem', async () => {
    const { data, store } = memoryStore();
    const storage = createChunkedSecureStorage(store, 5);
    await storage.setItem('k', 'a'.repeat(20));
    data.delete('k.2');
    expect(await storage.getItem('k')).toBeNull();
    await storage.removeItem('k');
    expect(data.size).toBe(0);
    expect(await storage.getItem('missing')).toBeNull();
  });
});
