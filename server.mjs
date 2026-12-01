import { AzureCliCredential, ManagedIdentityCredential } from '@azure/identity';
import { createApp } from './app.mjs';
import { cosmosStore, getContainer } from './cosmos.mjs';

const endpoint = process.env.COSMOS_ENDPOINT;
const store = endpoint ? cosmosStore(getContainer(endpoint,
  process.env.COSMOS_USE_AZURE_CLI === '1' ? new AzureCliCredential() : new ManagedIdentityCredential(),
)) : null;

const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 8080);
createApp(store).listen(port, host, () => console.log(`Task board listening on ${host}:${port}`));
