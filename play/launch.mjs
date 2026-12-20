import { controlHint, detectControls, supportsGraphics, trackDownload, waitForArt } from './controls.mjs?v=922ac4af5fde873298ce';

const canvas = document.querySelector('#game');
const start = document.querySelector('#start');
const status = document.querySelector('#status');
const fullscreen = document.querySelector('#fullscreen');
const frame = document.querySelector('#frame');
const hint = document.querySelector('#hint');
const intro = document.querySelector('#intro');
const loading = document.querySelector('#loading');

function chooseControls() {
  const controls = detectControls(window);
  document.documentElement.dataset.controls = controls;
  // Bevy reads this value when it constructs the shared game plugin.
  canvas.dataset.controls = controls;
  const help = controlHint(controls, window.innerWidth, window.innerHeight);
  hint.textContent = help;
  canvas.setAttribute('aria-label', 'Gilts and Goblins. ' + help);
}
chooseControls();

if (document.fullscreenEnabled && frame.requestFullscreen) {
  fullscreen.hidden = false;
  fullscreen.addEventListener('click', async () => {
    try {
      await frame.requestFullscreen();
      if (!intro.isConnected) canvas.focus();
    } catch {
      fullscreen.textContent = 'Try full screen again';
    }
  });
}
canvas.addEventListener('contextmenu', event => event.preventDefault());

let starting = false;
function rotated() {
  if (!starting && !start.disabled && intro.isConnected) chooseControls();
}
window.addEventListener('resize', rotated);
start.addEventListener('click', async () => {
  // Winit can only attach one runtime to this canvas. A failed runtime
  // needs a fresh page, unlike a failed network request before init.
  if (starting) return location.reload();
  chooseControls();
  if (!supportsGraphics(document)) {
    hint.textContent = 'Try enabling hardware acceleration or using another browser.';
    start.textContent = 'Check again';
    const link = document.createElement('a');
    // The downloadable web ZIP can be served without the landing page.
    link.href = new URL('#downloads', document.querySelector('#home').href);
    link.textContent = 'Download the game';
    status.replaceChildren('WebGL 2 is unavailable. ', link);
    return;
  }
  start.disabled = true;
  start.textContent = 'Loading the kingdom…';
  loading.hidden = false;
  loading.setAttribute('aria-label', 'Downloading the game engine');
  loading.removeAttribute('value');
  status.textContent = 'The first visit downloads the game and its artwork.';
  try {
    const metadata = await fetch('./build.json', {cache: 'no-store'});
    if (!metadata.ok) throw new Error('Build metadata is unavailable');
    const {cache_key: key, wasm_bytes: bytes} = await metadata.json();
    if (!/^[a-f0-9]{20}$/.test(key)) throw new Error('Invalid build metadata');
    const [{default: init}, response] = await Promise.all([
      import(`./game.js?v=${key}`), fetch(`./game_bg.wasm?v=${key}`),
    ]);
    const binary = trackDownload(response, bytes, percent => {
      if (percent < 100) {
        loading.value = percent;
        start.textContent = `Game engine · ${percent}%`;
      } else {
        loading.removeAttribute('value');
        start.textContent = 'Opening the gates…';
      }
    });
    starting = true;
    await init({module_or_path: binary});
    // The renderer starts on a later frame. Avoid flashing bare text or an
    // empty canvas on a slow first visit. Older builds have no ready marker.
    if (bytes) {
      loading.removeAttribute('value');
      loading.setAttribute('aria-label', 'Preparing Aster Pass');
      start.textContent = 'Preparing Aster Pass…';
      status.textContent = 'Loading artwork and sound…';
      let reported = -Infinity;
      await waitForArt(canvas, {
        onFiles(count) {
          const now = performance.now();
          if (now - reported < 750) return;
          reported = now;
          status.textContent = `Artwork and sound · ${count} ${count === 1 ? 'file' : 'files'} loaded`;
        }
      });
    }
    window.removeEventListener('resize', rotated);
    intro.dispatchEvent(new Event('enter-game'));
    intro.remove();
    canvas.focus();
  } catch (error) {
    console.error(error);
    loading.hidden = true;
    status.textContent = canvas.dataset.ready === 'failed'
      ? 'Some artwork could not load. Check your connection and try again.'
      : 'The game could not load. Check your connection or try a browser with hardware acceleration.';
    start.textContent = 'Try again';
    start.disabled = false;
  }
});
