async function request(path, method = 'GET', body) {
  const response = await fetch(`/api/tasks${path}`, {
    method,
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (response.status === 204) return;
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('The board API did not return JSON. Check your sign-in and refresh the page.');
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

export const storage = {
  label: 'Cosmos DB',
  shared: true,
  description: 'Tasks are shared through Azure Cosmos DB. Refresh to see changes from other browsers.',
  list: () => request(''),
  save: (task, id) => id ? request(`/${encodeURIComponent(id)}`, 'PUT', task) : request('', 'POST', task),
  remove: id => request(`/${encodeURIComponent(id)}`, 'DELETE'),
};
