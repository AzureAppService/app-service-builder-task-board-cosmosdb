import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../app.mjs';

async function serve(t, store) {
  const server = createApp(store).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}/api`;
}

test('health is live before the named connection is configured', async t => {
  const api = await serve(t, null);
  assert.equal((await fetch(`${api}/health`)).status, 200);
  const unconfigured = await fetch(`${api}/tasks`);
  assert.equal(unconfigured.status, 503);
  assert.match((await unconfigured.json()).error, /not configured/);
});

test('creates, moves, lists and deletes shared data through the prefixed API', async t => {
  const entries = new Map();
  const api = await serve(t, {
    list: () => Array.from(entries.values()),
    create(task) { entries.set(task.id, task); return task; },
    update(id, task) {
      if (!entries.has(id)) throw Object.assign(new Error('Missing'), { code: 404 });
      const saved = { id, ...task };
      entries.set(id, saved);
      return saved;
    },
    remove: id => entries.delete(id),
  });
  const tasks = `${api}/tasks`;
  const send = (url, method, data) => fetch(url, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  assert.equal((await send(tasks, 'POST', { title: '' })).status, 400);
  const created = await send(tasks, 'POST', { title: '  Test card  ', notes: '', column: 'todo' });
  assert.equal(created.status, 201);
  const card = await created.json();
  assert.equal(card.title, 'Test card');
  const item = `${tasks}/${card.id}`;
  assert.equal((await send(item, 'PUT', { ...card, column: 'done' })).status, 200);
  const listing = await fetch(tasks);
  assert.equal(listing.headers.get('cache-control'), 'no-store');
  assert.equal((await listing.json())[0].column, 'done');
  assert.equal((await fetch(item, { method: 'DELETE' })).status, 204);
  assert.equal((await send(item, 'PUT', { ...card, column: 'done' })).status, 404);
  assert.deepEqual(await (await fetch(tasks)).json(), []);
});
