import test from 'node:test';
import assert from 'node:assert/strict';
import { seal, open, toLinkText, fromLinkText, suggestPassphrase, strength } from '../src/vault.js';

test('a message survives the trip through a link', async () => {
  const message = 'भेटौँला at the chiya pasal, 5pm 🏔️';
  const link = toLinkText(await seal(message, 'tara-mohi-kasu'));
  assert.match(link, /^[\w-]+$/);
  assert.equal(await open(fromLinkText(link), 'tara-mohi-kasu'), message);
});

test('the wrong passphrase opens nothing', async () => {
  assert.equal(await open(await seal('secret', 'right one'), 'wrong one'), null);
});

test('changing one byte is detected', async () => {
  const sealed = await seal('secret', 'right one');
  sealed[sealed.length - 1] ^= 1;
  assert.equal(await open(sealed, 'right one'), null);
});

test('the same message never seals the same way twice', async () => {
  assert.notDeepEqual(await seal('a', 'b'), await seal('a', 'b'));
});

test('text that is not a sealed message is ignored', () => {
  for (const junk of ['', 'about', '%%%', 'AAAA', toLinkText(new Uint8Array(80))]) {
    assert.equal(fromLinkText(junk), null);
  }
});

test('suggested passphrases score full marks, short ones do not', () => {
  for (let i = 0; i < 200; i++) {
    const p = suggestPassphrase();
    assert.match(p, /^([a-z]{4}-){4}[a-z]{4}$/);
    assert.equal(strength(p), 5, p);
  }
  assert.equal(strength(''), 0);
  assert.equal(strength('password'), 1);
});
