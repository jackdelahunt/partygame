// Player selfies. The phone shrinks each one to a small square JPEG before sending it. They are
// kept in memory only, so they're gone when the server stops.
import { GameError } from './game.js';

const MAX_BYTES = 200_000;
/** The biggest request that can carry a photo: base64 adds a third, plus the other fields. */
export const MAX_PHOTO_REQUEST = 280_000;

/** Turns a "data:image/jpeg;base64,..." string from a phone into bytes. Null means no photo. */
export function parsePhoto(dataUrl) {
  if (dataUrl == null || dataUrl === '') return null;
  const m = typeof dataUrl === 'string' && dataUrl.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/);
  const bytes = m && Buffer.from(m[1], 'base64');
  // Every JPEG starts with these three bytes.
  if (!bytes || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) throw new GameError("That photo couldn't be read");
  if (bytes.length > MAX_BYTES) throw new GameError('That photo is too big');
  return bytes;
}
