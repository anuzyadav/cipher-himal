# Cipher Himal

**A 3D Himalaya drawn entirely in ciphertext. Hide a message in it, share the link, and the sun rises when the right passphrase opens it.**

### [Open the live site](https://dark-cipher-26jan.github.io/cipher-himal/)

[![A flight over mountains made of Devanagari letters. A warm light turns the letters into a readable message, then the sun rises.](docs/preview.webp)](https://dark-cipher-26jan.github.io/cipher-himal/)

## Try it

1. Write a message and choose a passphrase. The five prayer flags show how strong it is.
2. Select **Seal message**. The mountains are rewritten in your real ciphertext.
3. Send someone the link, and tell them the passphrase another way.
4. The right passphrase brings the sunrise. A wrong one shakes the mountain.

## How the mountains work

There is no 3D library, no image and no video. `src/himal.js` uses two WebGL2 passes:

1. **Terrain.** A fragment shader ray-marches ridged noise into a tiny image, only two pixels per letter across and down. That is why it can run smoothly on modest graphics hardware.
2. **Letters.** A second shader draws one letter per cell, sized and coloured by the first image.

Every Devanagari letter stands for 6 bits of the ciphertext, using an alphabet of 64 symbols. Near your pointer, the shader looks up the message instead of the ciphertext, so the mountain becomes readable.

The peaks are invented by the noise function. They are not a map of real ones.

## How the encryption works

`src/vault.js` uses the browser's built-in Web Crypto API:

| Step | Choice |
| --- | --- |
| Passphrase to key | PBKDF2, SHA-256, 600,000 rounds, random 16-byte salt |
| Encryption | AES-256-GCM, random 12-byte IV |
| Storage | None. The sealed message lives in the link, after the `#` |

Browsers do not send the part after `#` to the server. The page also has a content security policy that blocks it from connecting anywhere else.

**Limits worth knowing**

- Anyone with the link can try passphrases offline for as long as they like, so a weak passphrase is a weak lock.
- A lost passphrase cannot be recovered.
- This is a personal project and has not had an independent security audit. Do not use it where someone's safety depends on it.

## Run it yourself

There is nothing to install or build.

```sh
git clone https://github.com/dark-cipher-26jan/cipher-himal.git
cd cipher-himal
npm start        # serves http://localhost:8000 (uses Python 3)
npm test         # encryption tests (Node 20 or newer)
```

## Credits

Made in Nepal by [Anuz Yadav](https://github.com/dark-cipher-26jan). Code is under the [MIT License](LICENSE). The fonts, Yatra One and Mukta, are under the SIL Open Font License; see `fonts/`.
