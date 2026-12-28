import { Himal } from './himal.js';
import { seal, open, toLinkText, fromLinkText, suggestPassphrase, strength } from './vault.js';

const $ = id => document.getElementById(id);
const GREETING = 'नमस्ते from Nepal. You found the message under the mountain. Now hide one of your own.';
const PRIVACY = 'Encrypted in your browser with AES-256. Nothing is uploaded, and a lost passphrase cannot be recovered.';
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

let himal = null;
try {
  himal = new Himal($('himal'), { still });
} catch (error) {
  // No WebGL2: the sealing and opening still work, without the view.
  console.warn(error);
  $('himal').hidden = true;
  $('intro').textContent = 'Hide a message behind a passphrase and share it as a link.';
}

function show(state) { document.body.dataset.state = state; }
function note(text, bad = false) {
  $('note').textContent = text;
  $('note').classList.toggle('bad', bad);
}
async function busy(button, label, work) {
  const before = button.textContent;
  button.textContent = label;
  button.setAttribute('aria-busy', 'true');
  try { return await work(); }
  finally { button.textContent = before; button.removeAttribute('aria-busy'); }
}
const isBusy = button => button.getAttribute('aria-busy') === 'true';

let sealed = null;
async function start() {
  sealed = fromLinkText(location.hash.slice(1));
  himal?.nightfall();
  $('message').textContent = '';
  if (sealed) {
    show('locked');
    $('intro').textContent = 'Someone sealed a message in these mountains. The right passphrase brings the sunrise.';
    note('');
    himal?.setCipher(sealed);
    himal?.setPlain('');
    $('key').value = '';
    $('key').focus({ preventScroll: true });
  } else {
    show('write');
    note(PRIVACY);
    himal?.setPlain($('text').value || GREETING);
    himal?.setCipher(await seal(GREETING.repeat(4), suggestPassphrase()));
  }
}

$('text').addEventListener('input', () => {
  const box = $('text');
  box.style.height = 'auto';
  box.style.height = Math.min(170, Math.max(50, box.scrollHeight + 3)) + 'px';
  himal?.setPlain(box.value.trim() || GREETING);
});
$('text').addEventListener('keydown', e => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('write').requestSubmit();
});

function flags() {
  const score = strength($('pass').value);
  [...$('flags').children].forEach((flag, i) => flag.classList.toggle('on', i < score));
  $('flags').setAttribute('aria-label', `Passphrase strength ${score} of 5`);
}
$('pass').addEventListener('input', flags);
$('suggest').addEventListener('click', () => { $('pass').value = suggestPassphrase(); flags(); });

$('write').addEventListener('submit', async e => {
  e.preventDefault();
  if (isBusy($('seal'))) return;
  const message = $('text').value.trim(), passphrase = $('pass').value;
  if (!message) { note('Write a message to seal.', true); return $('text').focus(); }
  if (passphrase.length < 8) { note('Use a passphrase of at least 8 characters, or choose Suggest one.', true); return $('pass').focus(); }
  await busy($('seal'), 'Sealing', async () => {
    const bytes = await seal(message, passphrase);
    himal?.setCipher(bytes);
    himal?.ripple();
    const url = new URL(location.href);
    url.hash = toLinkText(bytes);
    $('link').value = url.href;
    show('sealed');
    note('Send the link and the passphrase separately, for example the link by chat and the passphrase by phone.');
    $('sealed-title').focus({ preventScroll: true });
  });
});

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('link').value);
    note('Link copied. Share the passphrase separately.');
  } catch {
    $('link').select();
    note('Your browser blocked copying. The link is selected, so copy it yourself.', true);
  }
});
$('again').addEventListener('click', () => {
  $('text').value = $('pass').value = '';
  $('text').style.height = '';
  flags();
  start();
  $('text').focus();
});

$('unlock').addEventListener('submit', async e => {
  e.preventDefault();
  if (isBusy($('open'))) return;
  if (!$('key').value) { note('Enter the passphrase you were given.', true); return $('key').focus(); }
  await busy($('open'), 'Opening', async () => {
    const message = await open(sealed, $('key').value);
    if (message === null) {
      himal?.refuse();
      note('That passphrase does not open this message. Check the spelling, or that the whole link was copied.', true);
      return $('key').select();
    }
    $('key').value = '';
    $('message').textContent = message;
    $('message').classList.toggle('long', message.length > 110);
    himal?.setPlain(message);
    himal?.ripple();
    himal?.sunrise();
    show('opened');
    note('');
    $('message').focus({ preventScroll: true });
  });
});

addEventListener('hashchange', start);
start();

if (himal) {
  addEventListener('pointermove', e => { himal.pointer = [e.clientX, e.clientY]; });
  addEventListener('pointerdown', e => { himal.pointer = [e.clientX, e.clientY]; });
  document.documentElement.addEventListener('pointerleave', () => { himal.pointer = null; });
  Promise.all([document.fonts.load('600 40px Mukta', 'कa')]).then(() => himal.drawLetters());
  let last = performance.now();
  const loop = now => {
    himal.frame((now - last) / 1000);
    last = now;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
