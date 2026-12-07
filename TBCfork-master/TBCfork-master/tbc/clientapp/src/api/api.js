const BASE_BOTS = '/api/bots';
const BASE_CONTAINERS = '/api/containers';

export async function listBots() { const r = await fetch(BASE_BOTS); if (!r.ok) throw new Error(r.statusText); return r.json(); }
export async function getBot(id) { const r = await fetch(`${BASE_BOTS}/${id}`); if (!r.ok) throw new Error(r.statusText); return r.json(); }
export async function createBot(data) { const r = await fetch(BASE_BOTS, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); if (!r.ok) { const e = await r.json(); throw new Error(e.error || r.statusText); } return r.json(); }
export async function updateBot(id, data) { const r = await fetch(`${BASE_BOTS}/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); if (!r.ok) { const e = await r.json(); throw new Error(e.error || r.statusText); } return r.json(); }
export async function deleteBot(id) { const r = await fetch(`${BASE_BOTS}/${id}`, { method: 'DELETE' }); if (!r.ok) { const e = await r.json(); throw new Error(e.error || r.statusText); } }
export async function startBot(id) { const r = await fetch(`${BASE_BOTS}/${id}/start`, { method: 'POST' }); if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || r.statusText); } if (r.status === 204) return; return r.json(); }
export async function stopBot(id) { const r = await fetch(`${BASE_BOTS}/${id}/stop`, { method: 'POST' }); if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || r.statusText); } if (r.status === 204) return; return r.json(); }
export async function rebuildBot(id, data) { const r = await fetch(`${BASE_BOTS}/${id}/rebuild`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || r.statusText); } return r.json(); }

export async function getContainers() { const r = await fetch(BASE_CONTAINERS); if (!r.ok) throw new Error('Failed to fetch containers'); return r.json(); }

export async function listSchemas(botId) { const r = await fetch(`/api/bots/${botId}/schemas`); if (!r.ok) throw new Error(r.statusText); return r.json(); }
export async function getSchema(botId, schemaId) { const r = await fetch(`/api/bots/${botId}/schemas/${schemaId}`); if (!r.ok) throw new Error(r.statusText); return r.json(); }
export async function postSchema(botId, schema) { const r = await fetch(`/api/bots/${botId}/schemas`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(schema) }); if (!r.ok) { const e = await r.json(); throw new Error(e.error || r.statusText); } return r.json(); }
