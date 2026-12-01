import { CosmosClient } from '@azure/cosmos';

export function getContainer(endpoint, aadCredentials) {
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' ||
      url.search || url.hash) {
    throw new Error('COSMOS_ENDPOINT must be the HTTPS Cosmos DB account endpoint.');
  }
  const database = process.env.COSMOS_DATABASE ?? 'northstar';
  const container = process.env.COSMOS_CONTAINER ?? 'tasks';
  return new CosmosClient({ endpoint: url.origin, aadCredentials }).database(database).container(container);
}

function publicTask({ id, title, notes, column }) {
  return { id, title, notes, column };
}

export function cosmosStore(container) {
  return {
    async list() {
      const { resources } = await container.items.query(
        'SELECT c.id, c.title, c.notes, c.column FROM c ORDER BY c._ts DESC',
      ).fetchAll();
      return resources;
    },
    async create(task) {
      const { resource } = await container.items.create(task);
      return publicTask(resource);
    },
    async update(id, task) {
      const { resource } = await container.item(id, id).replace({ id, ...task });
      return publicTask(resource);
    },
    async remove(id) {
      await container.item(id, id).delete();
    },
  };
}
