const DB_NAME = 'PixelForgeStudioDB';
const DB_VERSION = 1;
let databasePromise;

function openDB() {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('Este navegador não oferece IndexedDB.'));
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Não foi possível abrir o banco local.'));
  });
  return databasePromise;
}

export async function listProjects() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const request = db.transaction('projects', 'readonly').objectStore('projects').getAll();
    request.onsuccess = () => resolve(request.result.sort((a, b) => new Date(b.lastModified) - new Date(a.lastModified)));
    request.onerror = () => reject(request.error);
  });
}
export async function getProject(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const request = db.transaction('projects', 'readonly').objectStore('projects').get(id);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}
export async function saveProject(project) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('projects', 'readwrite');
    transaction.objectStore('projects').put(project);
    transaction.oncomplete = () => resolve(project);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error('Salvamento cancelado.'));
  });
}
export async function deleteProject(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const request = db.transaction('projects', 'readwrite').objectStore('projects').delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}
