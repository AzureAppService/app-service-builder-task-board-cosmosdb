import { AzureCliCredential } from '@azure/identity';
import { getContainer } from '../cosmos.mjs';
import { demoTasks } from '../public/tasks.mjs';

const endpoint = process.env.COSMOS_ENDPOINT;
if (!endpoint) throw new Error('Set COSMOS_ENDPOINT to the dedicated test account endpoint.');
const container = getContainer(endpoint, new AzureCliCredential());
let created = 0;
for (const task of demoTasks) {
  try {
    await container.items.create(task);
    created++;
  } catch (failure) {
    if (failure.code !== 409) throw failure;
  }
}
console.log(`Created ${created} demo tasks; ${demoTasks.length - created} already existed.`);
