/**
 * @fileoverview Secure URL-fragment serialization and strict validation for shared bouquets.
 */

export const MAX_NOTE_LENGTH = 64;
export const MAX_BOUQUET_STEMS = 5;
export const VALID_ARRANGEMENTS = ['vase', 'crescent', 'wreath'];

/**
 * Strips control characters, trims whitespace, and bounds note length to prevent oversized payloads.
 */
export function sanitizeNote(raw) {
     if (typeof raw !== 'string') return '';
     return raw.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, MAX_NOTE_LENGTH);
}

/**
 * Encodes bouquet configuration as a URL fragment (`#v=2&...`) so gift notes avoid server request queries.
 */
export function encodeBouquetShare({ stems, arrangement, moodKey, note }) {
     const params = new URLSearchParams();
     params.set('v', '2');
     params.set('picks', (stems || []).slice(0, MAX_BOUQUET_STEMS).map(s => `${s.id}:${s.c || 0}`).join(','));
     params.set('arr', VALID_ARRANGEMENTS.includes(arrangement) ? arrangement : 'vase');
     params.set('mood', moodKey || 'natural');
     const cleanNote = sanitizeNote(note || '');
     if (cleanNote) params.set('note', cleanNote);
     return `#${params.toString()}`;
}

/**
 * Decodes `#v=2&...` fragments (or legacy `?picks=...` query strings) with strict schema validation.
 */
export function decodeBouquetShare(rawHash, rawSearch, validSpeciesIds, validMoodKeys, variantCount = 4) {
     const warnings = [];
     const src = rawHash && rawHash.length > 1
          ? rawHash.slice(1)
          : (rawSearch && rawSearch.length > 1 ? rawSearch.slice(1) : '');
     if (!src) return { ok: false, stems: [], warnings };
     if (src.length > 1024) {
          warnings.push('Shared link was unusually long and could not be decoded.');
          return { ok: false, stems: [], warnings };
     }

     const params = new URLSearchParams(src);
     const v = params.get('v');
     if (v && v !== '1' && v !== '2') {
          warnings.push('Shared link used an unrecognized format version; ignored invalid parts.');
     }

     const rawPicks = params.get('picks');
     if (!rawPicks) {
          if (v || params.has('arr') || params.has('mood') || params.has('note')) {
               warnings.push('Shared link contained no valid stems.');
          }
          return { ok: false, stems: [], warnings };
     }

     const speciesSet = new Set(validSpeciesIds);
     const moodSet = new Set(validMoodKeys);
     const rawTokens = rawPicks.split(',').filter(Boolean);
     const parsed = [];
     let extraTrimmed = false;

     for (const tok of rawTokens.slice(0, 12)) {
          const parts = tok.split(':');
          const id = parts[0];
          if (!speciesSet.has(id)) {
               warnings.push('Unknown species in shared link skipped.');
               continue;
          }
          if (parsed.length >= MAX_BOUQUET_STEMS) {
               extraTrimmed = true;
               break;
          }
          const cRaw = parts[1] !== undefined ? Number(parts[1]) : 0;
          const c = Number.isFinite(cRaw) ? Math.max(0, Math.min(variantCount - 1, Math.trunc(cRaw))) : 0;
          parsed.push({ id, c });
     }

     if (extraTrimmed || rawTokens.length > 12) {
          warnings.push(`Shared link had more than ${MAX_BOUQUET_STEMS} valid stems; extra stems trimmed.`);
     }
     if (!parsed.length) {
          warnings.push('Shared bouquet link was malformed or unsupported.');
          return { ok: false, stems: [], warnings };
     }

     const arr = params.get('arr');
     const validArr = arr && VALID_ARRANGEMENTS.includes(arr) ? arr : null;
     if (arr && !validArr) warnings.push('Unknown arrangement style ignored.');

     const mood = params.get('mood');
     const validMood = mood && moodSet.has(mood) ? mood : null;
     if (mood && !validMood) warnings.push('Unknown palette mood ignored.');

     const note = sanitizeNote(params.get('note') || '');
     return { ok: true, stems: parsed, arr: validArr, mood: validMood, note, warnings };
}
