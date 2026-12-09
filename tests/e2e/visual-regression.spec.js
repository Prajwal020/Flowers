import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import {
     compareImagesPerceptual,
     computeImageSignature,
     renderFixedSpecimen
} from '../../scripts/contact-sheet.mjs';

const ROOT = process.cwd();
const PLATFORM_DIR = path.join(ROOT, 'tests', 'e2e', 'baselines', process.platform);
const STRUCTURAL_SIGNATURES = JSON.parse(
     fs.readFileSync(path.join(ROOT, 'tests', 'e2e', 'baselines', 'structural-signatures.json'), 'utf8')
);

const REPRESENTATIVE_SPECIES = [
     { id: 'lily-bloom', file: 'LilyBloom.html' },
     { id: 'spider-lily', file: 'SpiderLily.html' },
     { id: 'wisteria', file: 'Wisteria.html' },
     { id: 'bleeding-heart', file: 'BleedingHeart.html' },
     { id: 'venus-flytrap', file: 'VenusFlytrap.html' }
];

test.describe('Fixed-Seed Perceptual Visual Regression (Ultra & Low LOD)', () => {
     for (const sp of REPRESENTATIVE_SPECIES) {
          test(`${sp.id} matches fixed-seed visual baseline and Low silhouette retention`, async ({ browser }, testInfo) => {
               const baseURL = testInfo.project.use.baseURL || 'http://127.0.0.1:4173';
               const shots = {};

               for (const tier of ['ultra', 'low']) {
                    const ctx = await browser.newContext({ viewport: { width: 420, height: 320 }, deviceScaleFactor: 1 });
                    const page = await ctx.newPage();
                    const actualPng = await renderFixedSpecimen(page, baseURL, sp.file, tier);
                    shots[tier] = actualPng;
                    await ctx.close();

                    const baselinePath = path.join(PLATFORM_DIR, `${sp.id}-${tier}.png`);
                    if (fs.existsSync(baselinePath)) {
                         const refPng = fs.readFileSync(baselinePath);
                         const cmp = compareImagesPerceptual(refPng, actualPng);
                         expect(cmp.diffRatio, `${sp.id} ${tier} diffRatio=${cmp.diffRatio}`).toBeLessThanOrEqual(0.035);
                         expect(cmp.rmsDelta, `${sp.id} ${tier} rmsDelta=${cmp.rmsDelta}`).toBeLessThanOrEqual(18);
                         expect(cmp.silhouetteRetention).toBeGreaterThanOrEqual(0.88);
                    } else {
                         // Cross-platform fallback when host OS differs from win32 reference (e.g. Linux CI SwiftShader)
                         const sig = computeImageSignature(actualPng);
                         const refSig = STRUCTURAL_SIGNATURES.species[sp.id][tier];
                         expect(sig.lit).toBeGreaterThanOrEqual(Math.round(refSig.lit * 0.72));
                         expect(Math.abs(sig.rMean - refSig.rMean)).toBeLessThanOrEqual(30);
                         expect(Math.abs(sig.gMean - refSig.gMean)).toBeLessThanOrEqual(30);
                         expect(Math.abs(sig.bMean - refSig.bMean)).toBeLessThanOrEqual(30);
                    }
               }

               const lowVsUltra = compareImagesPerceptual(shots.ultra, shots.low);
               expect(lowVsUltra.silhouetteRetention).toBeGreaterThanOrEqual(0.90);
          });
     }
});
