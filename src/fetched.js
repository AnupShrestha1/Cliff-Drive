/** Web hosts now and then refuse a file for a moment, and one missing file would stop the whole game: ask again, a little later each time. */
export async function again(get, url) {
  for (const wait of [500, 1500, 4000]) {
    try { return await get(url); } catch { await new Promise((ok) => setTimeout(ok, wait)); }
  }
  try { return await get(url); } catch { throw Object.assign(new Error(`Could not load ${url}`), { missing: true }); }
}

/** A whole file as bytes. The build has the physics engine come this way (vite.config.js). */
export const bytes = (url) => again(async (u) => { const r = await fetch(u, { priority: 'high' }); if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }, url);
