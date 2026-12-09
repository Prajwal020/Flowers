/**
 * @fileoverview Non-destructive JSON parsing and corrupted-storage snapshot preservation.
 * Ensures unparseable `localStorage` entries are never silently destroyed before the user can back them up.
 */

const corruptedEntries = new Map(); // storageKey -> { key, raw, reason, recordedAt }

/**
 * Records a corrupted raw storage string without overwriting or discarding it from memory.
 * @param {string} key
 * @param {string} raw
 * @param {string} [reason]
 */
export function reportCorruptStorage(key, raw, reason = 'Unparseable localStorage JSON') {
     if (!key || typeof raw !== 'string') return;
     corruptedEntries.set(key, {
          key,
          raw: raw.slice(0, 262144),
          reason,
          recordedAt: new Date().toISOString()
     });
}

export function clearCorruptStorageReport(key) {
     if (key) corruptedEntries.delete(key);
     else corruptedEntries.clear();
}

export function getCorruptStorageReports() {
     return [...corruptedEntries.values()];
}

export function hasCorruptStorage() {
     return corruptedEntries.size > 0;
}

const KNOWN_STORAGE_SCHEMAS = [
     ['nh_prefs_v1', 'object'],
     ['nh_bouquets_v1', 'array'],
     ['nh_custom_flowers_v1', 'array'],
     ['nh_gardens_v1', 'array']
];

/**
 * Scans all versioned storage keys on startup so unparseable data in any key raises recovery UI cleanly.
 */
export function scanAllLocalStorageHealth(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     if (!storage) return false;
     for (const [key, expected] of KNOWN_STORAGE_SCHEMAS) {
          readJsonSafe(key, storage, expected);
     }
     return hasCorruptStorage();
}

/**
 * Reads and parses JSON from `storage.getItem(key)` while recording unparseable payloads instead of losing them.
 * @param {string} key
 * @param {Storage | null} storage
 * @param {'object'|'array'} expectedType
 */
export function readJsonSafe(key, storage, expectedType = 'array') {
     if (!storage) return { ok: true, value: null };
     const raw = storage.getItem(key);
     if (!raw) {
          clearCorruptStorageReport(key);
          return { ok: true, value: null };
     }
     try {
          const parsed = JSON.parse(raw);
          const validShape = expectedType === 'array'
               ? Array.isArray(parsed)
               : Boolean(parsed && typeof parsed === 'object' && !Array.isArray(parsed));
          if (!validShape) {
               reportCorruptStorage(key, raw, `Expected JSON ${expectedType}`);
               return { ok: false, value: null };
          }
          clearCorruptStorageReport(key);
          return { ok: true, value: parsed };
     } catch (_) {
          reportCorruptStorage(key, raw, 'Malformed JSON syntax');
          return { ok: false, value: null };
     }
}

/**
 * Produces a downloadable JSON bundle containing all recorded unparseable raw storage entries.
 */
export function exportCorruptedRawBundle() {
     return {
          schema: 'nocturne-herbarium-corrupt-backup',
          v: 1,
          exportedAt: new Date().toISOString(),
          entries: getCorruptStorageReports()
     };
}
