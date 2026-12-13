export const uid = (prefix = 'id') => `${prefix}_${crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)}`;
export const clone = value => structuredClone(value);
export const formatDate = value => {
  if (!value) return 'Agora';
  const date = new Date(value);
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};
export const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
export const getExtension = name => name.includes('.') ? name.split('.').pop().toLowerCase() : '';
export function walkFiles(folder, callback, pathParts = []) {
  for (const item of folder.children || []) {
    const itemPath = [...pathParts, item.name];
    callback(item, itemPath, folder);
    if (item.type === 'folder') walkFiles(item, callback, itemPath);
  }
}
export function findNode(root, id) {
  if (!root) return null;
  if (root.id === id) return root;
  for (const child of root.children || []) {
    const found = child.type === 'folder' ? findNode(child, id) : (child.id === id ? child : null);
    if (found) return found;
  }
  return null;
}
export function findParent(root, id) {
  for (const child of root.children || []) {
    if (child.id === id) return root;
    if (child.type === 'folder') {
      const found = findParent(child, id);
      if (found) return found;
    }
  }
  return null;
}
export function makeProject(name) {
  const now = new Date().toISOString();
  const rootId = uid('folder');
  return {
    id: uid('project'), name: name.trim(), gameType: 'Platformer', createdAt: now, lastModified: now,
    settings: { mapWidth: 2400, mapHeight: 640, gridSize: 32, background: { type: 'color', color: '#182332', modelId: null, fit: 'cover' } },
    models: [], scene: { name: 'Level1', instances: [] },
    files: { id: rootId, name: '/', type: 'folder', children: [
      { id: uid('folder'), name: 'Scenes', type: 'folder', children: [{ id: uid('file'), name: 'Level1.scene', type: 'file', extension: 'scene', content: '{\n  "name": "Level1",\n  "instances": []\n}' }] },
      { id: uid('folder'), name: 'Models', type: 'folder', children: [] },
      { id: uid('folder'), name: 'Functions', type: 'folder', children: [] },
      { id: uid('folder'), name: 'Assets', type: 'folder', children: [] }
    ] }
  };
}
export function walkPath(root, id, parts = []) {
  if (root.id === id) return parts;
  for (const child of root.children || []) {
    const found = walkPath(child, id, [...parts, child.name]);
    if (found) return found;
  }
  return null;
}
