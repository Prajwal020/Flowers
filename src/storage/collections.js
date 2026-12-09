/**
 * @fileoverview Versioned local persistence for saved gardens, custom flowers, and full personal configuration backup/restore.
 */

import { DEFAULT_PREFS, PREFS_KEY, loadPrefs, sanitizePrefs, savePrefs } from './prefs.js';
import { readJsonSafe, clearCorruptStorageReport } from './recovery.js';
import { SAVED_BOUQUETS_KEY, loadSavedBouquets } from '../bouquet/presets.js';
import { BOUQUET_SPECIES } from '../species/registry.js';
import { sanitizeCustomFlower } from '../designer/generator.js';
import { sanitizeText } from './share.js';

export const CUSTOM_FLOWERS_KEY = 'nh_custom_flowers_v1';
export const SAVED_GARDENS_KEY = 'nh_gardens_v1';
export const MAX_SAVED_CUSTOM = 16;
export const MAX_SAVED_GARDENS = 12;
export const MAX_GARDEN_PLANTS = 8;

const VALID_SPECIES_IDS = BOUQUET_SPECIES.map(s => s.id);
const SPECIES_SET = new Set(VALID_SPECIES_IDS);

export function loadCustomFlowers(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     try {
          if (!storage) return [];
          const res = readJsonSafe(CUSTOM_FLOWERS_KEY, storage, 'array');
          if (!res.ok || !res.value) return [];
          return res.value.slice(0, MAX_SAVED_CUSTOM).map(item => (item && typeof item === 'object' ? sanitizeCustomFlower(item) : null)).filter(Boolean);
     } catch (_) {
          return [];
     }
}

export function saveCustomFlower(params, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     const clean = sanitizeCustomFlower(params);
     const list = loadCustomFlowers(storage);
     const next = [clean, ...list.filter(x => x.id !== clean.id)].slice(0, MAX_SAVED_CUSTOM);
     try {
          if (storage) storage.setItem(CUSTOM_FLOWERS_KEY, JSON.stringify(next));
     } catch (_) {}
     return next;
}

export function deleteCustomFlower(id, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     const next = loadCustomFlowers(storage).filter(x => x.id !== id);
     try {
          if (storage) storage.setItem(CUSTOM_FLOWERS_KEY, JSON.stringify(next));
     } catch (_) {}
     return next;
}

export function sanitizeGardenPlant(raw) {
     if (!raw || typeof raw !== 'object') return null;
     const isCustom = raw.speciesId === 'custom' && raw.customParams;
     const spId = isCustom
          ? 'custom'
          : (typeof raw.speciesId === 'string' && SPECIES_SET.has(raw.speciesId) ? raw.speciesId : null);
     if (!spId) return null;

     return {
          uid: typeof raw.uid === 'string' && /^[a-z0-9-]{2,40}$/.test(raw.uid)
               ? raw.uid
               : `p-${Math.abs(Math.imul(Math.random() * 1e9, 2654435761))}`,
          speciesId: spId,
          customParams: isCustom ? sanitizeCustomFlower(raw.customParams) : null,
          x: Number.isFinite(Number(raw.x)) ? Math.max(-2.4, Math.min(2.4, Number(raw.x))) : 0,
          z: Number.isFinite(Number(raw.z)) ? Math.max(-1.8, Math.min(1.8, Number(raw.z))) : 0,
          scale: Number.isFinite(Number(raw.scale)) ? Math.max(0.55, Math.min(1.45, Number(raw.scale))) : 1.0,
          rotY: Number.isFinite(Number(raw.rotY)) ? Math.max(-180, Math.min(180, Math.round(Number(raw.rotY)))) : 0,
          colorIdx: Math.max(0, Math.min(3, Math.trunc(Number(raw.colorIdx) || 0)))
     };
}

export function sanitizeGardenEntry(raw) {
     if (!raw || typeof raw !== 'object' || !Array.isArray(raw.plants)) return null;
     const plants = raw.plants.map(sanitizeGardenPlant).filter(Boolean).slice(0, MAX_GARDEN_PLANTS);
     if (!plants.length) return null;
     return {
          id: typeof raw.id === 'string' && /^[a-z0-9-]{2,40}$/.test(raw.id) ? raw.id : `g-${Date.now()}`,
          name: sanitizeText(raw.name || 'Saved Garden', 36) || 'Saved Garden',
          envId: typeof raw.envId === 'string' && /^[a-z0-9-]{2,24}$/.test(raw.envId) ? raw.envId : 'moonlit',
          wind: Number.isFinite(Number(raw.wind)) ? Math.max(0, Math.min(2, Number(raw.wind))) : 1.0,
          glow: Number.isFinite(Number(raw.glow)) ? Math.max(0.5, Math.min(1.8, Number(raw.glow))) : 1.0,
          rain: Number.isFinite(Number(raw.rain)) ? Math.max(0, Math.min(1, Number(raw.rain))) : 0,
          fireflies: Number.isFinite(Number(raw.fireflies)) ? Math.max(0, Math.min(1, Number(raw.fireflies))) : 0.7,
          plants
     };
}

export function loadSavedGardens(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     try {
          if (!storage) return [];
          const res = readJsonSafe(SAVED_GARDENS_KEY, storage, 'array');
          if (!res.ok || !res.value) return [];
          return res.value.slice(0, MAX_SAVED_GARDENS).map(sanitizeGardenEntry).filter(Boolean);
     } catch (_) {
          return [];
     }
}

export function saveGardenEntry(entry, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     const clean = sanitizeGardenEntry(entry);
     if (!clean) return loadSavedGardens(storage);
     const list = loadSavedGardens(storage);
     const next = [clean, ...list.filter(x => x.id !== clean.id)].slice(0, MAX_SAVED_GARDENS);
     try {
          if (storage) storage.setItem(SAVED_GARDENS_KEY, JSON.stringify(next));
     } catch (_) {}
     return next;
}

export function deleteGardenEntry(id, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     const next = loadSavedGardens(storage).filter(x => x.id !== id);
     try {
          if (storage) storage.setItem(SAVED_GARDENS_KEY, JSON.stringify(next));
     } catch (_) {}
     return next;
}

/**
 * Exports all local Nocturne Herbarium preferences and saved collections as a bounded JSON bundle.
 */
export function exportAllUserData(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     return {
          schema: 'nocturne-herbarium-backup',
          v: 1,
          exportedAt: new Date().toISOString(),
          prefs: loadPrefs(storage),
          savedBouquets: loadSavedBouquets(VALID_SPECIES_IDS, storage),
          customFlowers: loadCustomFlowers(storage),
          savedGardens: loadSavedGardens(storage)
     };
}

/**
 * Strictly validates and imports a user configuration bundle JSON string into local storage.
 */
export function importAllUserData(rawJson, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     if (typeof rawJson !== 'string' || rawJson.length > 350000) {
          return { ok: false, error: 'Configuration file missing or exceeds safe 350 KB limit.' };
     }
     let parsed;
     try {
          parsed = JSON.parse(rawJson);
     } catch (_) {
          return { ok: false, error: 'Invalid JSON syntax.' };
     }
     if (!parsed || typeof parsed !== 'object' || parsed.schema !== 'nocturne-herbarium-backup') {
          return { ok: false, error: 'Unrecognized backup format (expected nocturne-herbarium-backup).' };
     }

     const prefs = sanitizePrefs(parsed.prefs || DEFAULT_PREFS);
     savePrefs(prefs, storage);

     const customFlowers = Array.isArray(parsed.customFlowers)
          ? parsed.customFlowers.slice(0, MAX_SAVED_CUSTOM).map(sanitizeCustomFlower)
          : [];
     const savedGardens = Array.isArray(parsed.savedGardens)
          ? parsed.savedGardens.slice(0, MAX_SAVED_GARDENS).map(sanitizeGardenEntry).filter(Boolean)
          : [];

     const validSp = new Set(VALID_SPECIES_IDS);
     const savedBouquets = Array.isArray(parsed.savedBouquets)
          ? parsed.savedBouquets.slice(0, 15).map(item => {
               if (!item || typeof item !== 'object' || !Array.isArray(item.stems)) return null;
               const stems = item.stems.filter(s => s && validSp.has(s.id)).slice(0, 5).map(s => ({
                    id: s.id,
                    c: Math.max(0, Math.min(3, Math.trunc(Number(s.c) || 0))),
                    scale: Number.isFinite(s.scale) ? Math.max(0.75, Math.min(1.3, s.scale)) : 1.0,
                    rot: Number.isFinite(s.rot) ? Math.max(-45, Math.min(45, s.rot)) : 0
               }));
               if (!stems.length) return null;
               return {
                    id: String(item.id || Date.now()),
                    name: sanitizeText(item.name || 'Saved Bouquet', 32) || 'Saved Bouquet',
                    stems,
                    arrangement: typeof item.arrangement === 'string' ? item.arrangement : 'vase',
                    moodKey: typeof item.moodKey === 'string' ? item.moodKey : 'natural',
                    note: sanitizeText(item.note || '', 140)
               };
          }).filter(Boolean)
          : [];

     try {
          if (storage) {
               storage.setItem(CUSTOM_FLOWERS_KEY, JSON.stringify(customFlowers));
               storage.setItem(SAVED_GARDENS_KEY, JSON.stringify(savedGardens));
               storage.setItem(SAVED_BOUQUETS_KEY, JSON.stringify(savedBouquets));
          }
     } catch (_) {
          return { ok: false, error: 'Storage quota exceeded while importing backup.' };
     }

     return {
          ok: true,
          counts: {
               favorites: prefs.favorites.length,
               customFlowers: customFlowers.length,
               savedGardens: savedGardens.length,
               savedBouquets: savedBouquets.length
          }
     };
}

export function resetUserPreferences(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     savePrefs({ ...DEFAULT_PREFS, favorites: [] }, storage);
     return loadPrefs(storage);
}

export function deleteAllLocalData(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     try {
          if (!storage) return false;
          storage.removeItem(PREFS_KEY);
          storage.removeItem(SAVED_BOUQUETS_KEY);
          storage.removeItem(CUSTOM_FLOWERS_KEY);
          storage.removeItem(SAVED_GARDENS_KEY);
          clearCorruptStorageReport();
          return true;
     } catch (_) {
          return false;
     }
}
