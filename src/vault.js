// Everything secret happens in this file, in the visitor's browser.
// Layout of a sealed message: version (1) | salt (16) | iv (12) | AES-256-GCM ciphertext + tag
const VERSION = 1;
const ITERATIONS = 600_000;
const HEADER = 1 + 16 + 12;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

async function deriveKey(passphrase, salt) {
  const material = await crypto.subtle.importKey(
    'raw', encoder.encode(passphrase.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Encrypts text and returns the sealed bytes. */
export async function seal(message, passphrase) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(message));
  const sealed = new Uint8Array(HEADER + body.byteLength);
  sealed[0] = VERSION;
  sealed.set(salt, 1);
  sealed.set(iv, 17);
  sealed.set(new Uint8Array(body), HEADER);
  return sealed;
}

/** Returns the message, or null when the passphrase is wrong or the bytes were altered. */
export async function open(sealed, passphrase) {
  const key = await deriveKey(passphrase, sealed.slice(1, 17));
  try {
    return decoder.decode(await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: sealed.slice(17, HEADER) }, key, sealed.slice(HEADER)));
  } catch {
    return null;
  }
}

export function toLinkText(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

/** Parses the part of a link after "#". Returns null if it is not a sealed message. */
export function fromLinkText(text) {
  try {
    const bytes = Uint8Array.from(
      atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
    return bytes[0] === VERSION && bytes.length >= HEADER + 16 ? bytes : null;
  } catch {
    return null;
  }
}

/** Ten random syllables at 6 bits each: 60 bits, and still possible to say out loud. */
export function suggestPassphrase() {
  const consonants = 'bcdghjklmnprstvy';
  const vowels = 'aiou';
  const r = crypto.getRandomValues(new Uint8Array(10));
  let out = '';
  r.forEach((n, i) => {
    if (i && i % 2 === 0) out += '-';
    out += consonants[n & 15] + vowels[(n >> 4) & 3];
  });
  return out;
}

/** A rough 0 to 5 score. It counts size and variety; it cannot spot a famous quote. */
export function strength(p) {
  if (!p) return 0;
  let bitsPerChar = 0;
  if (/[a-z]/.test(p)) bitsPerChar += 2.6;
  if (/[A-Z]/.test(p)) bitsPerChar += 0.7;
  if (/\d/.test(p)) bitsPerChar += 0.5;
  if (/[^A-Za-z0-9]/.test(p)) bitsPerChar += 0.6;
  const unique = new Set(p).size;
  const bits = Math.min(p.length, unique * 2.5) * bitsPerChar;
  return [1, 28, 40, 52, 64].filter(limit => bits >= limit).length;
}
