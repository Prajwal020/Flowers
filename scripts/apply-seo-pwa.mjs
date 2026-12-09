import fs from 'node:fs';
import { SPECIES_CATALOG } from '../src/species/registry.js';

const BASE_URL = 'https://prajwal020.github.io/Flowers/';
const OG_IMAGE = `${BASE_URL}assets/og-preview.png`;

const STUDIO_META = {
     'index.html': {
          title: 'Nocturne Herbarium — 17 Living Procedural 3D Botanical Species',
          desc: 'Interactive WebGL procedural botanical gallery featuring 17 mathematical flower species, My Botanical Garden, Custom Flower Studio, Bouquet Creator, and Ambient Mode.',
          canonical: BASE_URL,
          isHome: true
     },
     'Garden.html': {
          title: 'My Botanical Garden — Nocturne Herbarium',
          desc: 'Plant and arrange up to 8 blooming 3D procedural flowers (including your own custom creations) across 7 nocturnal garden themes with atmospheric wind and rain.',
          canonical: `${BASE_URL}Garden.html`
     },
     'Designer.html': {
          title: 'Custom Flower Studio — Nocturne Herbarium',
          desc: 'Design bespoke 3D procedural flowers in real time using curvature polynomials, Fibonacci golden-angle phyllotaxis, Fourier edge ruffles, and chromatic gradients.',
          canonical: `${BASE_URL}Designer.html`
     },
     'Bouquet.html': {
          title: 'Bouquet Composer & Digital Gifting — Nocturne Herbarium',
          desc: 'Compose 1 to 5 interactive 3D stems across 8 spatial arrangements and 9 occasions, seal a private animated envelope gift link, and share.',
          canonical: `${BASE_URL}Bouquet.html`
     },
     'Tour.html': {
          title: 'Guided Botanical Tour — Nocturne Herbarium',
          desc: 'Automated screensaver blooming sequentially, randomly, or across your Favorites through all 17 procedural WebGL species with botanical field notes.',
          canonical: `${BASE_URL}Tour.html`
     },
     'Ambient.html': {
          title: 'Ambient Mode — Nocturne Herbarium',
          desc: 'Distraction-free fullscreen browser botanical display with 6 curated twilight and rain themes, configurable bloom dwell timers, and auto-hiding controls.',
          canonical: `${BASE_URL}Ambient.html`
     }
};

function escAttr(s) {
     return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function buildHeadTags(meta) {
     const lines = [
          '     <!-- SEO & PWA Metadata -->',
          `     <meta name="description" content="${escAttr(meta.desc)}">`,
          '     <meta name="theme-color" content="#06060b">',
          `     <link rel="canonical" href="${escAttr(meta.canonical)}">`,
          '     <link rel="manifest" href="manifest.webmanifest">',
          '     <link rel="icon" type="image/svg+xml" href="favicon.svg">',
          '     <link rel="icon" href="favicon.ico" sizes="any">',
          '     <link rel="apple-touch-icon" href="assets/icon-192.png">',
          `     <meta property="og:type" content="website">`,
          `     <meta property="og:site_name" content="Nocturne Herbarium">`,
          `     <meta property="og:title" content="${escAttr(meta.title)}">`,
          `     <meta property="og:description" content="${escAttr(meta.desc)}">`,
          `     <meta property="og:url" content="${escAttr(meta.canonical)}">`,
          `     <meta property="og:image" content="${OG_IMAGE}">`,
          '     <meta property="og:image:width" content="1200">',
          '     <meta property="og:image:height" content="630">',
          '     <meta name="twitter:card" content="summary_large_image">',
          `     <meta name="twitter:title" content="${escAttr(meta.title)}">`,
          `     <meta name="twitter:description" content="${escAttr(meta.desc)}">`,
          `     <meta name="twitter:image" content="${OG_IMAGE}">`
     ];
     if (meta.isHome) {
          const ld = {
               '@context': 'https://schema.org',
               '@type': 'WebApplication',
               name: 'Nocturne Herbarium',
               url: BASE_URL,
               applicationCategory: 'DesignApplication',
               operatingSystem: 'Any (WebGL Browser)',
               license: 'https://opensource.org/licenses/MIT',
               description: meta.desc
          };
          lines.push(`     <script type="application/ld+json">${JSON.stringify(ld)}</script>`);
     }
     return lines.join('\n');
}

const targets = { ...STUDIO_META };
for (const sp of SPECIES_CATALOG) {
     targets[sp.file] = {
          title: `${sp.name} (${sp.latin}) — Nocturne Herbarium`,
          desc: `${sp.name} (${sp.latin}) interactive procedural 3D WebGL model: ${sp.desc}`,
          canonical: `${BASE_URL}${sp.file}`
     };
}

let updated = 0;
for (const [file, meta] of Object.entries(targets)) {
     if (!fs.existsSync(file)) continue;
     let html = fs.readFileSync(file, 'utf8');
     // Strip any older injected/duplicate head metadata markers safely before reinserting clean block
     html = html.replace(/^[ \t]*<!-- SEO & PWA Metadata -->[\s\S]*?(?=\n[ \t]*<(?:link rel="stylesheet"|<style>))/m, '');
     html = html.replace(/^[ \t]*<meta name="description"[^>]*>\r?\n/gm, '');
     html = html.replace(/^[ \t]*<link rel="icon"[^>]*>\r?\n/gm, '');
     html = html.replace(/^[ \t]*<link rel="manifest"[^>]*>\r?\n/gm, '');

     const block = buildHeadTags(meta);
     if (html.includes('<link rel="stylesheet" href="flower.css">')) {
          html = html.replace('<link rel="stylesheet" href="flower.css">', `${block}\n     <link rel="stylesheet" href="flower.css">`);
     } else if (html.includes('<style>')) {
          html = html.replace('<style>', `${block}\n     <style>`);
     }
     fs.writeFileSync(file, html, 'utf8');
     updated++;
}

console.log(`Updated SEO & PWA metadata across ${updated} HTML files.`);
