import test from 'node:test';
import assert from 'node:assert/strict';
import { createPositionPublisher } from '../src/features/trips/positionPublisher.ts';

const flush = () => new Promise(resolve => setImmediate(resolve));
function setup(overrides = {}) {
  const states = [], timers = new Map();
  let sequence = 0, sends = 0;
  const control = createPositionPublisher({
    read: () => ({ lat: -0.95, lng: -80.72, capturedAt: 100000 }), now: () => 100000,
    send: async () => { sends++; }, onState: value => states.push(value),
    scheduler: { set: callback => { const id = ++sequence; timers.set(id, callback); return id; }, clear: id => timers.delete(id) },
    ...overrides,
  });
  return { control, states, timers, sends: () => sends };
}
test('GPS reports confirmation only after the server acknowledges and schedules the next update', async () => {
  const h = setup(); await flush();
  assert.deepEqual(h.states.map(x => x.kind), ['sending', 'sent']);
  assert.equal(h.states[1].confirmedAt, 100000);
  assert.equal(h.timers.size, 1); h.control.stop(); assert.equal(h.timers.size, 0);
});
test('GPS does not transmit missing, old or invalid positions', async () => {
  for (const sample of [null, { lat: 0, lng: 0, capturedAt: 0 }, { lat: NaN, lng: 0, capturedAt: 100000 }]) {
    const h = setup({ read: () => sample }); await flush();
    assert.equal(h.sends(), 0); assert.equal(h.states[0].kind, 'waiting'); h.control.stop();
  }
});
test('GPS recovers from a network failure through explicit retry without losing feedback', async () => {
  let attempts = 0;
  const h = setup({ send: async () => { if (++attempts === 1) throw new Error('offline'); } });
  await flush(); assert.equal(h.states.at(-1).kind, 'error');
  h.control.retry(); await flush();
  assert.equal(attempts, 2); assert.equal(h.states.at(-1).kind, 'sent'); assert.equal(h.timers.size, 1); h.control.stop();
});
test('GPS prevents overlapping sends and aborts pending requests when sharing stops', async () => {
  let resolve, signal, attempts = 0;
  const h = setup({ send: (_, s) => { signal = s; attempts++; return new Promise(r => { resolve = r; }); } });
  h.control.retry(); h.control.retry(); assert.equal(attempts, 1);
  h.control.stop(); assert.equal(signal.aborted, true);
  resolve(); await flush(); assert.deepEqual(h.states.map(x => x.kind), ['sending']); assert.equal(h.timers.size, 0);
});
test('GPS stops automatic retries for expired permissions or a closed trip', async () => {
  for (const status of [401, 403, 404, 422]) {
    let attempts = 0;
    const h = setup({ send: async () => { attempts++; throw { response: { status } }; } });
    await flush(); h.control.retry(); await flush();
    assert.equal(attempts, 1); assert.equal(h.states.at(-1).kind, 'blocked'); assert.equal(h.timers.size, 0); h.control.stop();
  }
});
