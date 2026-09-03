// Persistent store for ROMs the visitor uploads.
//
// Uploaded files land in IndexedDB as Blobs so they show up in the
// library grid on the next visit instead of having to be re-picked from
// disk every time. EmulatorJS already keeps save states and SRAM in its
// own IndexedDB database; this is a separate one so clearing either does
// not clobber the other.
//
// Every method resolves to a safe empty value when IndexedDB is missing
// or blocked (private windows, storage disabled). Persistence is a
// convenience — a failure here must never stop a ROM from booting.
(function () {
  'use strict';

  const DB_NAME = 'miniplay-emulator-roms';
  const STORE = 'uploads';
  const VERSION = 1;
  // Refuse absurd files before spending quota on them. Genesis carts top
  // out around 4 MB; 32 MB leaves room for zipped multi-disc oddities.
  const MAX_BYTES = 32 * 1024 * 1024;

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('IndexedDB blocked'));
    });
    return dbPromise;
  }

  function asPromise(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function store(mode) {
    const db = await openDb();
    return db.transaction(STORE, mode).objectStore(STORE);
  }

  // Stable id so re-uploading the same file for the same console
  // replaces the old record rather than stacking duplicate cards.
  function idFor(consoleId, name) {
    return `${consoleId}::${name}`;
  }

  const RomStore = {
    // Uploads for one console, newest first. Never rejects.
    async list(consoleId) {
      try {
        const s = await store('readonly');
        const all = (await asPromise(s.getAll())) || [];
        return all
          .filter((rec) => !consoleId || rec.console === consoleId)
          .sort((a, b) => b.addedAt - a.addedAt);
      } catch (err) {
        console.warn('RomStore.list failed; uploads will not persist:', err);
        return [];
      }
    },

    // Save a File. Resolves to the stored record, or null when the write
    // failed — callers boot the game either way.
    async save(consoleId, file) {
      if (!file || file.size > MAX_BYTES) return null;
      const record = {
        id: idFor(consoleId, file.name),
        console: consoleId,
        name: file.name,
        size: file.size,
        addedAt: Date.now(),
        blob: file
      };
      try {
        const s = await store('readwrite');
        await asPromise(s.put(record));
        return record;
      } catch (err) {
        console.warn('RomStore.save failed; upload will not persist:', err);
        return null;
      }
    },

    async remove(id) {
      try {
        const s = await store('readwrite');
        await asPromise(s.delete(id));
        return true;
      } catch (err) {
        console.warn('RomStore.remove failed:', err);
        return false;
      }
    },

    // Rebuild a File from a stored record. The original filename matters:
    // libretro cores sniff the format from the suffix.
    toFile(record) {
      return new File([record.blob], record.name, {
        type: record.blob.type || 'application/octet-stream'
      });
    }
  };

  window.RomStore = RomStore;
})();
