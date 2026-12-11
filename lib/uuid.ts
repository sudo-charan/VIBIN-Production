import { randomUUID } from 'expo-crypto';

/** A random UUID v4, used as a client-generated id so a retried request cannot create a duplicate. */
export const newId = () => randomUUID();
