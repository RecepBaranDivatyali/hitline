const PACK_LOADERS = {
  'world-hits': () => import('../shared/catalog/world-hits.json'),
  'turkish-hits': () => import('../shared/catalog/turkish-hits.json'),
  'turkish-rap-oldschool': () => import('../shared/catalog/turkish-rap-oldschool.json'),
  'turkish-rap-newschool': () => import('../shared/catalog/turkish-rap-newschool.json'),
  'rock-metal': () => import('../shared/catalog/rock-metal.json'),
  'cinema-tv': () => import('../shared/catalog/cinema-tv.json'),
  'electronic-club': () => import('../shared/catalog/electronic-club.json'),
  'turkish-arabesk': () => import('../shared/catalog/turkish-arabesk.json'),
};

const catalogCache = {};
const pendingLoads = {};

export function getCachedPackCatalog(packId = 'world-hits') {
  const key = PACK_LOADERS[packId] ? packId : 'world-hits';
  return catalogCache[key] || null;
}

export async function loadPackCatalog(packId = 'world-hits') {
  const key = PACK_LOADERS[packId] ? packId : 'world-hits';
  if (catalogCache[key]) {
    return catalogCache[key];
  }
  if (!pendingLoads[key]) {
    pendingLoads[key] = PACK_LOADERS[key]()
      .then((mod) => {
        const list = Array.isArray(mod?.default) ? mod.default : [];
        catalogCache[key] = list;
        return list;
      })
      .finally(() => {
        delete pendingLoads[key];
      });
  }
  return pendingLoads[key];
}
