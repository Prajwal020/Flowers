/**
 * @fileoverview Secure URL-fragment serialization and strict validation for bouquets and digital gifts.
 */

export const MAX_NOTE_LENGTH = 140;
export const MAX_NAME_LENGTH = 40;
export const MAX_BOUQUET_STEMS = 5;
export const VALID_ARRANGEMENTS = [
     'vase', 'crescent', 'wreath', 'heart', 'minimalist', 'cascade', 'wildflower', 'symmetrical'
];
export const VALID_OCCASIONS = [
     'birthday', 'anniversary', 'valentine', 'friendship', 'congrats', 'thankyou', 'apology', 'getwell', 'justbecause'
];

/**
 * Strips control characters, trims whitespace, and bounds text length safely.
 */
export function sanitizeText(raw, maxLen = MAX_NOTE_LENGTH) {
     if (typeof raw !== 'string') return '';
     return raw.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

export const sanitizeNote = raw => sanitizeText(raw, MAX_NOTE_LENGTH);

function encodeStemToken(st) {
     const c = Math.max(0, Math.min(3, Math.trunc(Number(st.c) || 0)));
     const scalePct = Math.round((Number.isFinite(st.scale) ? st.scale : 1.0) * 100);
     const rotDeg = Math.round(Number.isFinite(st.rot) ? st.rot : 0);
     if (scalePct === 100 && rotDeg === 0) return `${st.id}:${c}`;
     return `${st.id}:${c}:${scalePct}:${rotDeg}`;
}

/**
 * Encodes bouquet and optional gift metadata as a URL fragment (`#v=2&...`).
 */
export function encodeBouquetShare({
     stems, arrangement, moodKey, note,
     gift = false, to = '', from = '', occasion = '', fx = true
}) {
     const params = new URLSearchParams();
     params.set('v', '2');
     params.set('picks', (stems || []).slice(0, MAX_BOUQUET_STEMS).map(encodeStemToken).join(','));
     params.set('arr', VALID_ARRANGEMENTS.includes(arrangement) ? arrangement : 'vase');
     params.set('mood', moodKey || 'natural');
     const cleanNote = sanitizeNote(note || '');
     if (cleanNote) params.set('note', cleanNote);
     if (gift) {
          params.set('gift', '1');
          const cleanTo = sanitizeText(to, MAX_NAME_LENGTH);
          const cleanFrom = sanitizeText(from, MAX_NAME_LENGTH);
          if (cleanTo) params.set('to', cleanTo);
          if (cleanFrom) params.set('from', cleanFrom);
          if (occasion && VALID_OCCASIONS.includes(occasion)) params.set('occ', occasion);
          if (fx === false) params.set('fx', '0');
     }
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
     if (src.length > 1600) {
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
          if (v || params.has('arr') || params.has('mood') || params.has('note') || params.has('gift')) {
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

          const sRaw = parts[2] !== undefined ? Number(parts[2]) : 100;
          const scale = Number.isFinite(sRaw) ? Math.max(75, Math.min(130, Math.round(sRaw))) / 100 : 1.0;

          const rRaw = parts[3] !== undefined ? Number(parts[3]) : 0;
          const rot = Number.isFinite(rRaw) ? Math.max(-45, Math.min(45, Math.round(rRaw))) : 0;

          parsed.push({ id, c, scale, rot });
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
     const gift = params.get('gift') === '1';
     const to = sanitizeText(params.get('to') || '', MAX_NAME_LENGTH);
     const from = sanitizeText(params.get('from') || '', MAX_NAME_LENGTH);
     const occRaw = params.get('occ');
     const occasion = occRaw && VALID_OCCASIONS.includes(occRaw) ? occRaw : '';
     const fx = params.get('fx') !== '0';

     return { ok: true, stems: parsed, arr: validArr, mood: validMood, note, gift, to, from, occasion, fx, warnings };
}
