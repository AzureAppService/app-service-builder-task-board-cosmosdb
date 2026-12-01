import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { taskFields } from './public/tasks.mjs';

export function createApp(store) {
  const app = express();
  app.disable('x-powered-by');
  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/api/tasks', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!store) return res.status(503).json({ error: 'Cosmos DB is not configured. Follow Connect after deployment in the README.' });
    if (['POST', 'PUT'].includes(req.method) && !req.is('application/json')) {
      return res.status(415).json({ error: 'Send task data as application/json.' });
    }
    next();
  }, express.json({ limit: '4kb' }));

  app.get('/api/tasks', async (_req, res) => res.json(await store.list()));
  app.post('/api/tasks', async (req, res) => {
    const task = validatedTask(req, res);
    if (task) res.status(201).json(await store.create({ id: randomUUID(), ...task }));
  });
  const taskRoute = '/api/tasks/:id';
  app.param('id', (_req, res, next, id) => {
    if (!/^[a-z0-9-]{1,64}$/.test(id)) return res.status(400).json({ error: 'Invalid task ID.' });
    next();
  });
  app.put(taskRoute, async (req, res) => {
    const task = validatedTask(req, res);
    if (task) res.json(await store.update(req.params.id, task));
  });
  app.delete(taskRoute, async (req, res) => {
    await store.remove(req.params.id);
    res.sendStatus(204);
  });
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found.' }));
  app.use(express.static(fileURLToPath(new URL('./public/', import.meta.url))));
  app.use((failure, _req, res, _next) => {
    if (failure.code === 404) return res.status(404).json({ error: 'This task no longer exists. Refresh the board.' });
    if (failure.status === 400) return res.status(400).json({ error: 'Malformed request.' });
    if (failure.status === 413) return res.status(413).json({ error: 'Task data is too large.' });
    console.error('Task board request failed', { code: failure.code, activityId: failure.activityId });
    res.status(503).json({ error: 'Could not reach the shared board. Check its connection and try again.' });
  });
  return app;
}

function validatedTask(req, res) {
  try {
    return taskFields(req.body);
  } catch (failure) {
    if (!(failure instanceof TypeError)) throw failure;
    res.status(400).json({ error: failure.message });
  }
}
