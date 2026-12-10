/**
 * @fileoverview Shared WebGL initialization fallback preview registry and XSS-safe DOM component.
 */

import { SPECIES_CATALOG } from '../species/registry.js';

const BASE_NOTICE = 'This browser can’t show the interactive 3D scene.';
const PREVIEW_SHOWN_NOTICE = `${BASE_NOTICE} You’re viewing a still preview.`;
const PREVIEW_UNAVAILABLE_NOTICE = `${BASE_NOTICE} Preview image is unavailable.`;

const SPECIMEN_ALT = Object.freeze({
     'lily-bloom': 'Still preview of a fully bloomed Stargazer Lily procedural 3D model with crimson-spotted pink petals, pale margins, and golden pollen against a dark night backdrop.',
     'spider-lily': 'Still preview of a Red Spider Lily umbel procedural 3D model with ruffled vermilion tepals and sweeping curved stamens glowing against darkness.',
     lotus: 'Still preview of a Sacred Lotus procedural 3D model with blush-white cupped petal tiers resting above floating pads and concentric water ripples.',
     dandelion: 'Still preview of a Dandelion Clock procedural 3D model transformed into a glowing spherical white parachute seed head against night shadows.',
     wisteria: 'Still preview of a Wisteria Cascade procedural 3D model hanging in five violet-to-lilac floral racemes from a dark overarching vine.',
     sakura: 'Still preview of a Sakura Branch procedural 3D model displaying notched pink cherry blossoms with golden stamen crowns along gnarled bark.',
     passionflower: 'Still preview of a Passionflower procedural 3D model showing white radial tepals, banded indigo-and-azure corona filaments, and coiling tendrils.',
     dahlia: 'Still preview of a Dahlia Mandala procedural 3D model arranged in crimson-to-blush golden-angle spiral layers.',
     'morning-glory': 'Still preview of a Morning Glory vine procedural 3D model bearing star-throated sky-blue and sapphire trumpet blossoms.',
     sunflower: 'Still preview of a Sunflower procedural 3D model featuring golden ray petals framing a tightly packed dark-amber Fibonacci disc.',
     'bird-of-paradise': 'Still preview of a Bird of Paradise procedural 3D model with blazing orange upright spear-sepals and cobalt tongues emerging from a horizontal spathe.',
     'bleeding-heart': 'Still preview of a Bleeding Heart procedural 3D model arching with dangling rose-pink cordate lockets and white inner teardrops.',
     'queen-of-the-night': 'Still preview of a Queen of the Night procedural 3D model opening moon-white translucent petals within golden starburst rays.',
     hydrangea: 'Still preview of a Hydrangea Cloud procedural 3D model forming a domed cluster shading smoothly from cobalt blue to soft blush rose.',
     'venus-flytrap': 'Still preview of a Venus Flytrap procedural 3D model displaying three crimson-lined snap traps edged with interlocking marginal teeth.',
     'velvet-rose': 'Still preview of a Velvet Rose procedural 3D model spiraling outward in deep crimson and rose petals atop a thorny stem.',
     'fern-fungi': 'Still preview of a Fern and Night Fungi procedural 3D model showing unfurling green fronds beside glowing cyan Mycena mushroom caps.'
});

const SPECIES_ENTRIES = Object.fromEntries(
     SPECIES_CATALOG.map(sp => [
          sp.id,
          Object.freeze({
               id: sp.id,
               image: `assets/previews/${sp.id}.webp`,
               alt: SPECIMEN_ALT[sp.id] || `Still preview of a fully bloomed ${sp.name} (${sp.latin}) procedural botanical model.`,
               heading: sp.name,
               latin: sp.latin,
               description: sp.desc,
               examplePreview: false,
               exitHref: 'index.html',
               exitLabel: 'Back to Gallery'
          })
     ])
);

const SCENE_ENTRIES = Object.freeze({
     garden: Object.freeze({
          id: 'garden',
          image: 'assets/previews/garden.webp',
          alt: 'Example still preview of a multi-species Moonlit Garden bed glowing against darkness with nocturnal foliage and floating mist.',
          heading: 'My Botanical Garden',
          latin: 'Personal Nocturnal Sanctuary',
          description: 'Plant, reposition, and arrange up to eight procedural botanical specimens across seven nocturnal garden themes.',
          examplePreview: true,
          exampleLabel: 'Example preview — this static still shows a sample Moonlit Garden rather than your saved or shared layout.',
          exitHref: 'index.html',
          exitLabel: 'Back to Gallery'
     }),
     bouquet: Object.freeze({
          id: 'bouquet',
          image: 'assets/previews/bouquet.webp',
          alt: 'Example still preview of a nocturnal floral bouquet combining Velvet Rose, Stargazer Lily, Sakura, and Wisteria stems.',
          heading: 'Bouquet Studio & Digital Gift',
          latin: 'Multi-Stem Arrangement',
          description: 'Compose bespoke multi-stem floral bouquets across spatial arrangements and seal private link dedications.',
          examplePreview: true,
          exampleLabel: 'Example preview — this static still shows a representative bouquet rather than your custom arrangement or personalized gift.',
          exitHref: 'index.html',
          exitLabel: 'Back to Gallery'
     }),
     'custom-flower': Object.freeze({
          id: 'custom-flower',
          image: 'assets/previews/custom-flower.webp',
          alt: 'Example still preview of a parametric custom flower sculpted with glowing layered petals and golden-angle spiral symmetry.',
          heading: 'Custom Flower Studio',
          latin: 'Parametric Procedural Bloom',
          description: 'Craft custom botanical geometry with curvature polynomials, Fibonacci phyllotaxis, Fourier edge ruffles, and custom hues.',
          examplePreview: true,
          exampleLabel: 'Example preview — this static still shows a sample studio flower rather than your live parameter sliders.',
          exitHref: 'index.html',
          exitLabel: 'Back to Gallery'
     }),
     ambient: Object.freeze({
          id: 'ambient',
          image: 'assets/previews/ambient.webp',
          alt: 'Example still preview of the Ambient Display Mode showcasing a luminous nocturnal bloom against starlit twilight mist.',
          heading: 'Ambient Display Mode',
          latin: 'Browser Showcase Canvas',
          description: 'Distraction-free fullscreen botanical showcase cycling through 17 living procedural blooms and atmospheric themes.',
          examplePreview: true,
          exampleLabel: 'Example preview — this static still shows a sample showcase scene rather than the live cycling Ambient display.',
          exitHref: 'index.html',
          exitLabel: 'Back to Gallery'
     })
});

export const FALLBACK_PREVIEWS = Object.freeze({
     ...SPECIES_ENTRIES,
     ...SCENE_ENTRIES
});

const ID_ALIASES = Object.freeze({
     lily: 'lily-bloom',
     'sacred-lotus': 'lotus',
     designer: 'custom-flower',
     ...Object.fromEntries(SPECIES_CATALOG.map(sp => [sp.bouquetId, sp.id]))
});

/**
 * Resolves any specimen slug, bouquet ID, filename, or scene key to its canonical preview ID.
 */
export function resolveFallbackId(rawId, pathname = '') {
     const raw = String(rawId || '').trim().toLowerCase();
     if (raw && FALLBACK_PREVIEWS[raw]) return raw;
     if (raw && ID_ALIASES[raw] && FALLBACK_PREVIEWS[ID_ALIASES[raw]]) return ID_ALIASES[raw];
     const file = String(pathname || '').split('/').pop().split('?')[0].split('#')[0].toLowerCase();
     if (file) {
          const sp = SPECIES_CATALOG.find(item => item.file.toLowerCase() === file);
          if (sp && FALLBACK_PREVIEWS[sp.id]) return sp.id;
     }
     return raw || 'lily-bloom';
}

/**
 * Returns the registered preview definition for a page or mode, or a safe generic metadata fallback.
 */
export function getFallbackPreviewEntry(rawId, pathname = '') {
     const id = resolveFallbackId(rawId, pathname);
     if (FALLBACK_PREVIEWS[id]) return FALLBACK_PREVIEWS[id];
     return Object.freeze({
          id,
          image: '',
          alt: '',
          heading: String(rawId || 'Nocturne Herbarium'),
          latin: '',
          description: 'Interactive procedural botanical experience in Nocturne Herbarium.',
          examplePreview: false,
          exitHref: 'index.html',
          exitLabel: 'Back to Gallery'
     });
}

function el(tag, className, text) {
     const node = document.createElement(tag);
     if (className) node.className = className;
     if (text !== undefined && text !== null) node.textContent = String(text);
     return node;
}

/**
 * Renders the shared, accessible WebGL fallback view when renderer initialization cannot succeed.
 */
export function renderWebGLFallback(input) {
     const opts = typeof input === 'string' ? { title: input } : (input || {});
     const pathname = opts.pathname ?? (typeof location !== 'undefined' ? location.pathname : '');
     const entry = getFallbackPreviewEntry(opts.slug || opts.id || opts.title, pathname);
     const isEmbed = Boolean(opts.isEmbed);
     const isExample = opts.examplePreview !== undefined ? Boolean(opts.examplePreview) : Boolean(entry.examplePreview);

     document.querySelectorAll('.webgl-fallback').forEach(existing => existing.remove());
     const canvasEl = document.getElementById('gl');
     if (canvasEl) {
          canvasEl.hidden = true;
          canvasEl.setAttribute('aria-hidden', 'true');
     }

     const containerTag = isEmbed ? 'section' : 'main';
     const fb = el(containerTag, 'webgl-fallback' + (isEmbed ? ' is-embed' : ''));
     fb.setAttribute('aria-labelledby', 'webglFallbackHeading');
     fb.dataset.sceneId = entry.id;
     fb.dataset.previewState = entry.image ? 'loading' : 'unavailable';

     const card = el('div', 'fallback-card');
     const header = el('div', 'fallback-header');
     const eyebrow = el('span', 'fallback-eyebrow', isExample ? '3D Scene Unavailable · Example Preview' : '3D Scene Unavailable');
     const h1 = el('h1', 'fallback-title', opts.heading || entry.heading || opts.title || 'Nocturne Herbarium');
     h1.id = 'webglFallbackHeading';
     header.append(eyebrow, h1);

     const latinText = opts.latin !== undefined ? opts.latin : entry.latin;
     if (latinText) {
          header.appendChild(el('p', 'fallback-latin', latinText));
     }

     const statusEl = el('p', 'fallback-status', entry.image ? BASE_NOTICE : PREVIEW_UNAVAILABLE_NOTICE);
     statusEl.id = 'fallbackStatusMessage';

     const descText = opts.description || entry.description;
     const descEl = descText ? el('p', 'fallback-desc', descText) : null;

     // Preserve user-supplied readable content (e.g. shared gift dedication or garden plant list) separately from sample previews
     let noteCard = null;
     const hasMeta = Array.isArray(opts.metaLines) && opts.metaLines.length > 0;
     if (opts.quoteText || hasMeta) {
          noteCard = el('section', 'fallback-note-card');
          noteCard.setAttribute('aria-label', opts.detailsHeading || 'Readable scene details');
          if (opts.detailsHeading) {
               noteCard.appendChild(el('h2', 'fallback-note-heading', opts.detailsHeading));
          }
          if (opts.quoteText) {
               const bq = el('blockquote', 'fallback-quote', `“${opts.quoteText}”`);
               noteCard.appendChild(bq);
          }
          if (hasMeta) {
               const list = el('div', 'fallback-meta-list');
               for (const line of opts.metaLines) {
                    if (line) list.appendChild(el('p', 'fallback-meta-line', line));
               }
               noteCard.appendChild(list);
          }
     }

     const markUnavailable = (figure, captionEl) => {
          fb.dataset.previewState = 'unavailable';
          statusEl.textContent = PREVIEW_UNAVAILABLE_NOTICE;
          if (captionEl) captionEl.remove();
          if (figure && figure.parentNode) figure.remove();
          if (!isExample) eyebrow.textContent = '3D Scene Unavailable';
          else eyebrow.textContent = '3D Scene Unavailable · Text Overview';
     };

     let figure = null;
     let imgEl = null;
     if (entry.image) {
          figure = el('figure', 'fallback-media');
          imgEl = document.createElement('img');
          imgEl.className = 'fallback-img';
          imgEl.alt = opts.alt || entry.alt;
          imgEl.decoding = 'async';
          imgEl.loading = 'eager';

          let captionEl = null;
          if (isExample) {
               const badgeRow = el('figcaption', 'fallback-caption');
               badgeRow.append(
                    el('span', 'fallback-example-badge', 'Example preview'),
                    el('span', 'fallback-example-note', opts.exampleLabel || entry.exampleLabel || 'Sample illustration — exact custom scene requires WebGL.')
               );
               captionEl = badgeRow;
          }

          figure.appendChild(imgEl);
          if (captionEl) figure.appendChild(captionEl);

          const markLoaded = () => {
               if (fb.dataset.previewState === 'unavailable') return;
               fb.dataset.previewState = 'loaded';
               statusEl.textContent = PREVIEW_SHOWN_NOTICE;
               figure.classList.add('is-loaded');
          };

          imgEl.addEventListener('load', markLoaded, { once: true });
          imgEl.addEventListener('error', () => markUnavailable(figure, captionEl), { once: true });
          imgEl.src = entry.image;
          if (imgEl.complete && imgEl.naturalWidth > 0) {
               markLoaded();
          }
     }

     const nav = el('nav', 'fallback-actions');
     nav.setAttribute('aria-label', 'Fallback navigation');
     if (!isEmbed) {
          const backLink = el('a', 'btn primary fallback-exit', `← ${opts.exitLabel || entry.exitLabel || 'Back to Gallery'}`);
          backLink.href = opts.exitHref || entry.exitHref || 'index.html';
          nav.appendChild(backLink);
     }
     if (Array.isArray(opts.links)) {
          for (const item of opts.links) {
               if (!item || !item.href || !item.label) continue;
               const link = el('a', 'btn fallback-link-extra', item.label);
               link.href = item.href;
               if (isEmbed) link.target = '_top';
               nav.appendChild(link);
          }
     }

     card.append(header, statusEl);
     if (noteCard) card.appendChild(noteCard);
     if (figure) card.appendChild(figure);
     if (descEl) card.appendChild(descEl);
     if (nav.childElementCount > 0) card.appendChild(nav);

     fb.appendChild(card);
     document.body.appendChild(fb);
     return fb;
}
