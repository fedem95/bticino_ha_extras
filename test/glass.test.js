// The glass look (`style: glass`) draws the card anew, on the same call, ring
// and history as the default look. These tests hold what a merge could lose:
// the audio element, the microphone that opens only once the call is up, the
// view with no picture at rest, and the outcome of a rejected call.

import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Window } from 'happy-dom';

const window = new Window({ url: 'https://ha.example.test/' });
for (const key of ['document', 'customElements', 'HTMLElement', 'CustomEvent', 'Event', 'Node', 'MediaStream']) {
  globalThis[key] = window[key];
}
globalThis.window = window;
window.customElements.define('home-assistant', class extends window.HTMLElement {});
Object.defineProperty(globalThis, 'navigator', { value: window.navigator, configurable: true });
globalThis.history = window.history;
globalThis.Audio = class {
  play() {
    return Promise.resolve();
  }
  pause() {}
};

await import(pathToFileURL(path.resolve('src/bticino-intercom-card.js')).href);
const { BticinoCallSession, CALL_STATE } = await import(pathToFileURL(path.resolve('src/shared/webrtc.js')).href);
const { parseCallTitle, summarize } = await import(pathToFileURL(path.resolve('src/intercom-glass.js')).href);

// the card builds the real session; only the connection itself is left out
const sessions = [];
BticinoCallSession.prototype.start = async function start() {
  this.asked = [];
  this.setMic = async (on) => {
    this.asked.push(on);
    this.micActive = on;
    this.onState(this);
  };
  this.stop = () => {
    this.stopped = true;
  };
  sessions.push(this);
};

const CONFIG = {
  style: 'glass',
  show_open: false,
  ignore_ssl_warning: true,
  intercoms: [{ name: 'Esterno', camera: 'camera.front', call_home: 'camera.home', actions: [] }],
};

function makeHass() {
  const messages = [];
  const services = [];
  return {
    language: 'it',
    user: { is_admin: false },
    messages,
    services,
    states: {
      'camera.front': { attributes: { module_id: 'front', entity_picture: '/poster.jpg' } },
      'binary_sensor.front': {
        entity_id: 'binary_sensor.front',
        state: 'off',
        last_changed: '2026-12-28T10:00:00Z',
        attributes: { module_id: 'front', ringing: null },
      },
    },
    entities: {
      'camera.front': { device_id: 'home', platform: 'bticino_intercom' },
      'binary_sensor.front': { device_id: 'home', platform: 'bticino_intercom' },
    },
    devices: { home: { id: 'home', config_entries: ['entry-home'] } },
    connection: { subscribeEvents: () => Promise.resolve(() => {}) },
    callWS: async (message) => {
      messages.push(message);
      return message.type === 'media_source/browse_media' ? { children: [] } : { path: message.path };
    },
    callService: (...args) => services.push(args),
  };
}

function ring(card, hass, state = 'on') {
  hass.states = {
    ...hass.states,
    'binary_sensor.front': {
      ...hass.states['binary_sensor.front'],
      state,
      last_changed: '2026-12-28T10:01:00Z',
      attributes: { module_id: 'front', ringing: state === 'on' ? { session_id: 'call-1' } : null },
    },
  };
  card.hass = { ...hass };
}

function makeCard(hass, config = CONFIG) {
  const card = document.createElement('bticino-intercom-card');
  card.setConfig(structuredClone(config));
  card.hass = hass;
  document.body.appendChild(card);
  return card;
}

function live(session) {
  session.state = CALL_STATE.LIVE;
  session.onState(session);
}

const buttons = (card) => [...card.shadowRoot.querySelectorAll('[data-gc]')].map((b) => b.dataset.gc);
const press = (card, what) => card.shadowRoot.querySelector(`[data-gc="${what}"]`).click();

afterEach(() => {
  document.body.replaceChildren();
  sessions.length = 0;
  window.history.replaceState(null, '', '/');
});

test('the call is heard: the glass look has the audio element and a muted video', () => {
  const card = makeCard(makeHass());
  assert.ok(card.shadowRoot.getElementById('call-audio'));
  assert.ok(card.shadowRoot.getElementById('video').hasAttribute('muted'));
});

test('at rest no picture of the entrance is asked for', () => {
  const hass = makeHass();
  const card = makeCard(hass);
  card.hass = { ...hass };
  assert.ok(hass.messages.every((message) => !message.path?.startsWith('/api/camera_proxy/')));
});

test('a ring offers Answer and Reject, and Open only when it is wanted', () => {
  const hass = makeHass();
  const card = makeCard(hass);
  ring(card, hass);
  assert.deepEqual(buttons(card), ['answer', 'reject']);
  const withDoor = structuredClone(CONFIG);
  withDoor.show_open = true;
  withDoor.intercoms[0].actions = [{ entity: 'lock.front', service: 'lock.open' }];
  const other = makeCard(hass, withDoor);
  assert.deepEqual(buttons(other), ['answer', 'open', 'reject']);
  press(other, 'open');
  assert.deepEqual(hass.services[0].slice(0, 2), ['lock', 'open']);
});

test('answering opens the microphone once the call is up, never before, and only once', () => {
  const hass = makeHass();
  const card = makeCard(hass);
  ring(card, hass);
  press(card, 'answer');
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].entityId, 'camera.front');
  assert.equal(sessions[0].autoMic, false);
  assert.deepEqual(sessions[0].asked, []);
  live(sessions[0]);
  assert.deepEqual(sessions[0].asked, [true]);
  assert.deepEqual(buttons(card), ['mic', 'hangup']);
  press(card, 'mic');
  live(sessions[0]);
  assert.deepEqual(sessions[0].asked, [true, false], 'turned off by hand, it stays off');
});

test('watching stays silent until Talk', () => {
  const card = makeCard(makeHass());
  card.shadowRoot.getElementById('call-pill').click();
  live(sessions[0]);
  assert.deepEqual(sessions[0].asked, []);
  assert.deepEqual(buttons(card), ['talk', 'hangup']);
  press(card, 'talk');
  assert.deepEqual(sessions[0].asked, [true]);
});

// A phone starts sound only while it handles a tap, and the sound of the
// entrance comes seconds after the tap that asked for it.
function watchWithSound(answers) {
  const card = makeCard(makeHass());
  const audio = card.shadowRoot.getElementById('call-audio');
  const plays = [];
  audio.play = () => {
    plays.push(audio.srcObject ? 'call' : 'empty');
    const error = Object.assign(new Error('refused'), { name: answers[plays.length - 1] });
    return error.name ? Promise.reject(error) : Promise.resolve();
  };
  const notices = [];
  card.addEventListener('hass-notification', (event) => notices.push(event.detail.message));
  card.shadowRoot.getElementById('call-pill').click();
  const during = [...plays];
  sessions[0].stream = new MediaStream([{ kind: 'audio' }]);
  live(sessions[0]);
  return { card, audio, plays, notices, during };
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

test('the tap that opens the view allows the sound that comes later', async () => {
  const { audio, plays, notices, during } = watchWithSound([]);
  assert.deepEqual(during, ['empty'], 'the player is asked to play while the tap is handled');
  await settled();
  assert.deepEqual(plays, ['empty', 'call']);
  assert.equal(audio.muted, false);
  assert.deepEqual(notices, []);
});

test('a refused sound is told, and the next tap starts it', async () => {
  const { card, plays, notices } = watchWithSound([null, 'NotAllowedError']);
  await settled();
  assert.deepEqual(notices, ['Tocca il video per sentire l’audio.']);
  card.shadowRoot.getElementById('video-area').click();
  assert.deepEqual(plays, ['empty', 'call', 'call']);
  card.shadowRoot.getElementById('video-area').click();
  assert.equal(plays.length, 3, 'only the first tap starts it');
});

test('a sound interrupted by a new stream asks for no tap, and neither does a view that is closed', async () => {
  const aborted = watchWithSound([null, 'AbortError']);
  await settled();
  assert.deepEqual(aborted.notices, []);
  press(aborted.card, 'hangup');
  sessions.length = 0;
  const refused = watchWithSound([null, 'NotAllowedError']);
  await settled();
  press(refused.card, 'hangup');
  refused.card.shadowRoot.getElementById('video-area').click();
  assert.equal(refused.card._soundTap, null);
});

test('after a call with the microphone, watching is silent again', () => {
  const hass = makeHass();
  const card = makeCard(hass);
  ring(card, hass);
  press(card, 'answer');
  live(sessions[0]);
  assert.equal(card._micActive, true);
  press(card, 'hangup');
  ring(card, hass, 'off');
  card.shadowRoot.getElementById('call-pill').click();
  live(sessions[1]);
  assert.deepEqual(sessions[1].asked, []);
  assert.deepEqual(buttons(card), ['talk', 'hangup']);
});

test('a ring during a live view is answered on a new connection, with the microphone', () => {
  const hass = makeHass();
  const card = makeCard(hass);
  card.shadowRoot.getElementById('call-pill').click();
  live(sessions[0]);
  ring(card, hass);
  assert.deepEqual(buttons(card), ['answer', 'reject']);
  press(card, 'answer');
  assert.equal(sessions[0].stopped, true);
  assert.equal(sessions.length, 2);
  live(sessions[1]);
  assert.deepEqual(sessions[1].asked, [true]);
});

test('the notification link answers with the microphone, ring already drawn or not', async () => {
  for (const drawn of [true, false]) {
    window.history.replaceState(null, '', '/?answer=camera.front');
    const hass = makeHass();
    const card = makeCard(hass);
    if (drawn) ring(card, hass);
    await new Promise((resolve) => setTimeout(resolve, 550));
    assert.equal(sessions.length, 1);
    live(sessions[0]);
    assert.deepEqual(sessions[0].asked, [true]);
    assert.equal(window.location.search, '');
    card.remove();
    card._detach();
    sessions.length = 0;
  }
});

test('Reject names the ring on screen', () => {
  const hass = makeHass();
  const card = makeCard(hass);
  ring(card, hass);
  press(card, 'reject');
  assert.deepEqual(hass.services[0], [
    'bticino_intercom',
    'reject_call',
    { entry_id: 'entry-home', session_id: 'call-1' },
  ]);
  assert.deepEqual(buttons(card), []);
});

test('a ring that ends while watching gives the buttons of the view back', () => {
  const hass = makeHass();
  const card = makeCard(hass);
  card.shadowRoot.getElementById('call-pill').click();
  live(sessions[0]);
  ring(card, hass);
  ring(card, hass, 'off');
  assert.deepEqual(buttons(card), ['talk', 'hangup']);
  assert.notEqual(sessions[0].stopped, true);
});

test('moved on the page during a call, the card keeps the call and draws it again', () => {
  const hass = makeHass();
  const card = makeCard(hass);
  ring(card, hass);
  press(card, 'answer');
  live(sessions[0]);
  card.remove();
  document.body.appendChild(card);
  assert.equal(sessions.length, 1);
  assert.notEqual(sessions[0].stopped, true);
  assert.equal(card.shadowRoot.getElementById('video').srcObject, sessions[0].stream);
  assert.ok(card.shadowRoot.querySelector('ha-card.expanded'));
  assert.deepEqual(buttons(card), ['mic', 'hangup']);
});

test('a call that ends on the device brings the card back to rest', () => {
  const hass = makeHass();
  const card = makeCard(hass);
  ring(card, hass);
  press(card, 'answer');
  live(sessions[0]);
  ring(card, hass, 'off');
  sessions[0].onEnded('call_over');
  assert.equal(card._playing, false);
  assert.deepEqual(buttons(card), []);
  assert.equal(card.shadowRoot.querySelector('ha-card.expanded'), null);
});

test('a rejected call is not listed as missed', () => {
  const now = new Date('2026-12-28T12:00:00');
  const calls = ['rejected', 'accepted_call', 'missed_call'].map((type) =>
    parseCallTitle(`2026-12-28 10:43:12 — Esterno (${type})`),
  );
  assert.deepEqual(
    calls.map((call) => call.outcome),
    ['rejected', 'answered', 'missed'],
  );
  assert.equal(summarize(calls, now).missedToday, 1);
});

test('the visitor shows while it rings, also when the photo comes after the ring', async () => {
  const photo = '/api/bticino_intercom/image/entry-home/call-1/snapshot';
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const hass = makeHass();
  const card = makeCard(hass);
  let rung = 0;
  card._playRingtone = () => {
    rung += 1;
  };
  ring(card, hass);
  await settle();
  assert.equal(card.shadowRoot.querySelector('.ring-snapshot img'), null);
  const sensor = hass.states['binary_sensor.front'];
  sensor.attributes = { module_id: 'front', ringing: { session_id: 'call-1', snapshot_url: photo } };
  card.hass = { ...hass, states: { ...hass.states, 'binary_sensor.front': { ...sensor } } };
  await settle();
  assert.equal(card.shadowRoot.querySelector('.ring-snapshot img')?.getAttribute('src'), photo);
  assert.deepEqual(buttons(card), ['answer', 'reject']);
  assert.equal(rung, 1, 'the photo does not ring again');
});

// The ring carries the cloud's address of the photo. Home Assistant signs only
// the path of an address, so a signed cloud address is a page that is not there.
async function ringWithCloudPhoto(ringing) {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const hass = makeHass();
  hass.callWS = async (message) => {
    hass.messages.push(message);
    if (message.type === 'media_source/browse_media') return { children: [] };
    const url = new window.URL(message.path, 'https://ha.example.test');
    return { path: `${url.pathname}?authSig=signed` };
  };
  const card = makeCard(hass);
  card._playRingtone = () => {};
  ring(card, hass);
  const sensor = hass.states['binary_sensor.front'];
  sensor.attributes = { module_id: 'front', ringing: { session_id: 'call-1', ...ringing } };
  card.hass = { ...hass, states: { ...hass.states, 'binary_sensor.front': { ...sensor } } };
  await settle();
  const photo = () => card.shadowRoot.querySelector('.ring-snapshot img');
  return { photo, src: () => photo()?.getAttribute('src') };
}
const CLOUD_PHOTO = 'https://cloud.example.test/production/abc?sig=xyz';

test('a stored photo comes from the camera of the entrance, and from the cloud if that fails', async () => {
  const { photo, src } = await ringWithCloudPhoto({ snapshot_url: CLOUD_PHOTO, stored: true });
  assert.equal(src(), '/api/camera_proxy/camera.front?authSig=signed');
  photo().onerror();
  assert.equal(src(), CLOUD_PHOTO);
  photo().onerror();
  assert.equal(photo(), null, 'no broken image, and no endless retries');
});

test('a photo that is not stored comes straight from the cloud, unsigned', async () => {
  const { src } = await ringWithCloudPhoto({ snapshot_url: CLOUD_PHOTO, stored: false });
  assert.equal(src(), CLOUD_PHOTO);
});
