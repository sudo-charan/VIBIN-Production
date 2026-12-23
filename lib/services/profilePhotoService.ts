import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

const PROFILE_PHOTO_DIMENSION = 512;
const MAX_UPLOAD_BYTES = 1_000_000;
const MAX_BASE64_PHOTO_LENGTH = Math.ceil(MAX_UPLOAD_BYTES / 3) * 4;

/** Stores a compact photo as a durable local data URI rather than a temporary picker URI. */
export async function persistProfilePhoto(uri: string) {
  const context = await ImageManipulator.manipulate(uri, {
    maxWidth: PROFILE_PHOTO_DIMENSION,
    maxHeight: PROFILE_PHOTO_DIMENSION,
  });
  const image = await context.renderAsync();
  const result = await image.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.72,
    base64: true,
  });

  if (!result.base64) throw new Error('Could not save this photo. Choose another image and try again.');
  if (result.base64.length > MAX_BASE64_PHOTO_LENGTH) {
    throw new Error('This photo is too large to store on this device. Choose a smaller image.');
  }

  const dataUri = `data:image/jpeg;base64,${result.base64}`;
  // Apply the same JPEG and byte limit before accepting the picker result.
  decodeJpegDataUri(dataUri);
  return dataUri;
}

/** Avatars are private to their owner until VIBIN's profile visibility policy is approved. */
const AVATAR_BUCKET = 'vibin-avatars';
export function decodeJpegDataUri(value: string): Uint8Array {
  const prefix = 'data:image/jpeg;base64,';
  if (!value.startsWith(prefix)) throw new Error('Only processed JPEG profile photos may be uploaded.');
  const encoded = value.slice(prefix.length);
  if (!encoded || encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) {
    throw new Error('The profile photo data is invalid.');
  }
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const length = (encoded.length / 4) * 3 - (encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0);
  if (length > MAX_UPLOAD_BYTES) throw new Error('Profile photo exceeds the 1 MB upload limit.');
  const result = new Uint8Array(length);
  let offset = 0;
  for (let index = 0; index < encoded.length; index += 4) {
    const block = encoded.slice(index, index + 4);
    const a = alphabet.indexOf(block[0]);
    const b = alphabet.indexOf(block[1]);
    const c = block[2] === '=' ? 0 : alphabet.indexOf(block[2]);
    const d = block[3] === '=' ? 0 : alphabet.indexOf(block[3]);
    if (a < 0 || b < 0 || c < 0 || d < 0) throw new Error('The profile photo data is invalid.');
    if (offset < length) result[offset++] = (a << 2) | (b >> 4);
    if (offset < length) result[offset++] = ((b & 15) << 4) | (c >> 2);
    if (offset < length) result[offset++] = ((c & 3) << 6) | d;
  }
  if (result.length < 4 || result[0] !== 0xff || result[1] !== 0xd8 || result[result.length - 2] !== 0xff || result[result.length - 1] !== 0xd9) {
    throw new Error('Profile photo is not a valid JPEG.');
  }
  return result;
}

/** No secret/service key is ever used on the phone. The bucket's RLS is owner-only. */
export async function uploadPrivateAvatar(
  userId: string,
  dataUri: string,
  client: import('@supabase/supabase-js').SupabaseClient,
): Promise<string> {
  const path = `${userId}/avatar.jpg`;
  const content = decodeJpegDataUri(dataUri);
  // React Native Supabase Storage uploads need an ArrayBuffer, not a Blob or typed-array body.
  const payload = new ArrayBuffer(content.byteLength);
  new Uint8Array(payload).set(content);
  const uploaded = await client.storage.from(AVATAR_BUCKET).upload(path, payload, {
    contentType: 'image/jpeg',
    upsert: true,
    cacheControl: '60',
  });
  if (uploaded.error) throw new Error('Could not upload profile photo securely.');
  const linked = await client.from('profiles').update({ avatar_path: path }).eq('id', userId).select('id').maybeSingle();
  if (linked.error || linked.data?.id !== userId) throw new Error('Photo was uploaded but could not be linked to your account.');
  return getPrivateAvatarUrl(path, client);
}

export async function getPrivateAvatarUrl(
  path: string,
  client: import('@supabase/supabase-js').SupabaseClient,
): Promise<string> {
  const signed = await client.storage.from(AVATAR_BUCKET).createSignedUrl(path, 60 * 60);
  if (signed.error || !signed.data?.signedUrl) throw new Error('Could not open your private profile photo.');
  return signed.data.signedUrl;
}

export async function removePrivateAvatar(
  userId: string,
  client: import('@supabase/supabase-js').SupabaseClient,
): Promise<void> {
  const updated = await client.from('profiles').update({ avatar_path: null }).eq('id', userId).select('id').maybeSingle();
  if (updated.error || updated.data?.id !== userId) throw new Error('Could not remove your profile photo.');
  const removed = await client.storage.from(AVATAR_BUCKET).remove([`${userId}/avatar.jpg`]);
  if (removed.error) throw new Error('Photo was unlinked, but storage cleanup needs to be retried.');
}

