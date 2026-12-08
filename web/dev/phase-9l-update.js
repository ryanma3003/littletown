// Isolated from the player's origin. Tests a real service-worker update and IndexedDB migration.
const get = id => document.getElementById(id);
const iframe = get('game');
const log = message => { get('events').textContent += message + '\n'; };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const game = () => iframe.contentWindow?.__littleTown;

async function until(predicate, failure) {
  const deadline = performance.now() + 20000;
  while (performance.now() < deadline) {
    if (predicate()) return;
    await wait(100);
  }
  throw new Error(failure);
}

const checks = core => {
  if (core.cmd('request state').trim() !== 'request mimi') throw new Error('Mimi request disappeared');
  if (!core.cmd('wardrobe get').includes('hat cap_red')) throw new Error('outfit disappeared');
  if (!core.cmd('progress').includes('unlock sticker bunny')) throw new Error('sticker disappeared');
  const settings = core.cmd('settings get');
  if (!settings.includes('lang id\n') || !settings.includes('reduce_motion 1\n')) throw new Error('settings disappeared');
};

function action(id, callback) {
  const button = get(id);
  button.onclick = async () => {
    button.disabled = true;
    try { await callback(); }
    catch (error) { log('Error: ' + error.message); }
    finally { button.disabled = false; }
  };
}

let oldVersion;
action('seed', async () => {
  await until(() => game()?.core && iframe.contentDocument.querySelector('.menu-play'), 'historical build did not boot');
  const fixture = await (await fetch('fixtures/phase-8-save.txt')).text();
  if (!fixture.startsWith('LTSAVE 1\n')) throw new Error('historical fixture was not served');
  const historical = game();
  if (historical.core.importSave(fixture) !== null) throw new Error('old game did not read its original save');
  oldVersion = historical.version;
  checks(historical.core);
  await historical.saveNow();
  await navigator.serviceWorker.ready;
  log('Historical save is active in ' + oldVersion);
  get('check').disabled = false;
});

action('check', async () => {
  const registration = await navigator.serviceWorker.getRegistration(new URL('../', location.href));
  if (!registration?.active) throw new Error('no active worker for the game origin');
  const changes = [];
  const watch = () => {
    const worker = registration.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => changes.push(worker.state));
  };
  registration.addEventListener('updatefound', watch);
  try {
    await registration.update();
    await until(() => registration.waiting || changes.includes('redundant'), 'update did not reach a terminal state');
  } finally {
    registration.removeEventListener('updatefound', watch);
  }
  checks(game().core);
  if (game().version !== oldVersion) throw new Error('update interrupted active gameplay');
  if (registration.waiting) {
    log('Replacement worker is waiting. The old game and its save are still active.');
    get('apply').disabled = false;
  } else log('Incomplete candidate was rejected. The old game and its save are still active.');
});

action('apply', async () => {
  await until(() => game().offline?.update?.waiting, 'the old game did not offer the update');
  await game().applyUpdate();
  await until(() => game()?.core && game().version !== oldVersion && iframe.contentDocument.querySelector('.menu-play'),
    'updated game did not reload');
  checks(game().core);
  if (!game().core.exportSave().startsWith('LTSAVE 2\n')) throw new Error('updated game did not write the new format');
  if (iframe.contentDocument.documentElement.lang !== 'id') throw new Error('saved language did not apply on first launch');
  log('Updated to ' + game().version + '. Original outfit, sticker, request, and settings survived.');
});
