/**
 * @fileoverview Bouquet arrangement metadata, 9 occasion presets, and local saved bouquet persistence.
 */

import { MAX_BOUQUET_STEMS, VALID_ARRANGEMENTS, sanitizeNote, sanitizeText } from '../storage/share.js';
import { readJsonSafe } from '../storage/recovery.js';

export const SAVED_BOUQUETS_KEY = 'nh_saved_bouquets_v1';

export const ARRANGEMENT_OPTIONS = [
     { id: 'vase', label: 'Classic Vase' },
     { id: 'crescent', label: 'Crescent Arch' },
     { id: 'wreath', label: 'Wreath' },
     { id: 'heart', label: 'Heart' },
     { id: 'minimalist', label: 'Minimalist' },
     { id: 'cascade', label: 'Cascade' },
     { id: 'wildflower', label: 'Wildflower' },
     { id: 'symmetrical', label: 'Symmetrical' }
];

export const OCCASION_PRESETS = {
     birthday: {
          id: 'birthday',
          label: 'Birthday',
          greeting: 'Wishing You a Luminous Year Ahead',
          mood: 'golden',
          arrangement: 'wildflower',
          stems: [{ id: 'sunflower', c: 0, scale: 1.05, rot: -10 }, { id: 'rose', c: 2, scale: 0.95, rot: 8 }, { id: 'dahlia', c: 0, scale: 1.0, rot: 0 }],
          defaultNote: 'May every season unfold gently for you.'
     },
     anniversary: {
          id: 'anniversary',
          label: 'Anniversary',
          greeting: 'In Celebration of Shared Seasons',
          mood: 'moonlight',
          arrangement: 'heart',
          stems: [{ id: 'rose', c: 0, scale: 1.08, rot: -8 }, { id: 'lily', c: 1, scale: 1.0, rot: 0 }, { id: 'rose', c: 0, scale: 1.08, rot: 8 }],
          defaultNote: 'Still blooming brighter with every year.'
     },
     valentine: {
          id: 'valentine',
          label: "Valentine's Day",
          greeting: 'Chosen Just for You',
          mood: 'natural',
          arrangement: 'heart',
          stems: [{ id: 'rose', c: 0, scale: 1.1, rot: -12 }, { id: 'bleeding', c: 0, scale: 1.0, rot: 0 }, { id: 'rose', c: 3, scale: 1.1, rot: 12 }],
          defaultNote: 'A quiet night garden sealed with affection.'
     },
     friendship: {
          id: 'friendship',
          label: 'Friendship',
          greeting: 'For a Treasured Kindred Spirit',
          mood: 'natural',
          arrangement: 'wildflower',
          stems: [{ id: 'sunflower', c: 0, scale: 1.0, rot: -10 }, { id: 'hydrangea', c: 0, scale: 1.0, rot: 5 }, { id: 'sakura', c: 0, scale: 0.95, rot: 12 }],
          defaultNote: 'Grateful for your light across the miles.'
     },
     congrats: {
          id: 'congrats',
          label: 'Congratulations',
          greeting: 'Warmest Congratulations',
          mood: 'golden',
          arrangement: 'symmetrical',
          stems: [{ id: 'bird', c: 0, scale: 1.05, rot: -12 }, { id: 'lily', c: 2, scale: 1.12, rot: 0 }, { id: 'passion', c: 0, scale: 1.0, rot: 12 }],
          defaultNote: 'Bravo—here is to your next bold horizon!'
     },
     thankyou: {
          id: 'thankyou',
          label: 'Thank You',
          greeting: 'With Sincere Gratitude',
          mood: 'natural',
          arrangement: 'vase',
          stems: [{ id: 'lotus', c: 0, scale: 1.02, rot: -6 }, { id: 'sakura', c: 0, scale: 1.0, rot: 6 }, { id: 'wisteria', c: 1, scale: 0.95, rot: 10 }],
          defaultNote: 'Thank you for making such a thoughtful difference.'
     },
     apology: {
          id: 'apology',
          label: 'Apology',
          greeting: 'Offered with Sincerity',
          mood: 'moonlight',
          arrangement: 'minimalist',
          stems: [{ id: 'lotus', c: 1, scale: 1.04, rot: -8 }, { id: 'hydrangea', c: 1, scale: 0.96, rot: 8 }],
          defaultNote: 'Hoping these quiet blooms help mend the distance.'
     },
     getwell: {
          id: 'getwell',
          label: 'Get Well Soon',
          greeting: 'Warm Wishes for Gentle Rest & Recovery',
          mood: 'golden',
          arrangement: 'cascade',
          stems: [{ id: 'queen', c: 0, scale: 1.0, rot: -8 }, { id: 'hydrangea', c: 1, scale: 1.0, rot: 4 }, { id: 'dandelion', c: 0, scale: 0.95, rot: 10 }],
          defaultNote: 'Sending calm strength and brighter mornings.'
     },
     justbecause: {
          id: 'justbecause',
          label: 'Just Because',
          greeting: 'A Small Nocturnal Wonder for Today',
          mood: 'nocturne',
          arrangement: 'crescent',
          stems: [{ id: 'morning', c: 0, scale: 1.0, rot: -10 }, { id: 'passion', c: 0, scale: 1.04, rot: 0 }, { id: 'fern', c: 0, scale: 0.95, rot: 10 }],
          defaultNote: 'No occasion needed—just a quiet gift under starlight.'
     }
};

export function loadSavedBouquets(validSpeciesIds, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     try {
          if (!storage) return [];
          const res = readJsonSafe(SAVED_BOUQUETS_KEY, storage, 'array');
          if (!res.ok || !res.value) return [];
          const parsed = res.value;
          const spSet = new Set(validSpeciesIds);
          return parsed.slice(0, 15).map(item => {
               if (!item || typeof item !== 'object' || !Array.isArray(item.stems)) return null;
               const stems = item.stems
                    .filter(s => s && spSet.has(s.id))
                    .slice(0, MAX_BOUQUET_STEMS)
                    .map(s => ({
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
                    arrangement: VALID_ARRANGEMENTS.includes(item.arrangement) ? item.arrangement : 'vase',
                    moodKey: typeof item.moodKey === 'string' ? item.moodKey : 'natural',
                    note: sanitizeNote(item.note || '')
               };
          }).filter(Boolean);
     } catch (_) {
          return [];
     }
}

export function saveBouquetEntry(entry, validSpeciesIds, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     const list = loadSavedBouquets(validSpeciesIds, storage);
     const clean = {
          id: String(entry.id || Date.now()),
          name: sanitizeText(entry.name || 'Saved Bouquet', 32) || 'Saved Bouquet',
          stems: entry.stems.slice(0, MAX_BOUQUET_STEMS),
          arrangement: VALID_ARRANGEMENTS.includes(entry.arrangement) ? entry.arrangement : 'vase',
          moodKey: entry.moodKey || 'natural',
          note: sanitizeNote(entry.note || '')
     };
     const next = [clean, ...list.filter(x => x.id !== clean.id)].slice(0, 15);
     try {
          if (storage) storage.setItem(SAVED_BOUQUETS_KEY, JSON.stringify(next));
     } catch (_) {}
     return next;
}

export function deleteSavedBouquet(id, validSpeciesIds, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
     const list = loadSavedBouquets(validSpeciesIds, storage).filter(x => x.id !== id);
     try {
          if (storage) storage.setItem(SAVED_BOUQUETS_KEY, JSON.stringify(list));
     } catch (_) {}
     return list;
}
