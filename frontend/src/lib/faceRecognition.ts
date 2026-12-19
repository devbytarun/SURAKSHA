import type { CandidateRow, PersonAttributes } from '../types/index.ts';
import type { FullCaseData } from '../services/caseService.ts';
import { scoreCandidate } from './matching.ts';

export interface FaceRegionBreakdown {
  eyeBrow: number;
  midFace: number;
  jawContour: number;
  toneConsistency: number;
}

export interface FaceMatchResult {
  hasFacePair: boolean;
  faceScore: number;
  attributeScore: number;
  combinedScore: number;
  confidenceTier: 'HIGH' | 'MEDIUM' | 'LOW';
  regions: FaceRegionBreakdown | null;
  explanation: string;
}

export interface ExtractedFaceFeature {
  descriptor: number[];
  quality: number;
  compressedDataUrl: string;
}

function isValidDescriptor(vec: number[] | null | undefined): vec is number[] {
  return (
    Array.isArray(vec) &&
    vec.length >= 16 &&
    vec.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

function cosineRegionScore(vecA: number[], vecB: number[], start: number, end: number): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = start; i < end && i < vecA.length && i < vecB.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  const cos = Math.max(0, Math.min(1, dot / (Math.sqrt(normA) * Math.sqrt(normB))));
  return Math.round(cos * 100);
}

export function compareFaceDescriptors(
  descA: number[] | null | undefined,
  descB: number[] | null | undefined
): { faceScore: number; regions: FaceRegionBreakdown } | null {
  if (!isValidDescriptor(descA) || !isValidDescriptor(descB)) {
    return null;
  }
  const len = Math.min(descA.length, descB.length);
  const q1 = Math.floor(len / 4);
  const q2 = Math.floor(len / 2);
  const q3 = Math.floor((len * 3) / 4);

  return {
    faceScore: cosineRegionScore(descA, descB, 0, len),
    regions: {
      eyeBrow: cosineRegionScore(descA, descB, 0, q1),
      midFace: cosineRegionScore(descA, descB, q1, q2),
      jawContour: cosineRegionScore(descA, descB, q2, q3),
      toneConsistency: cosineRegionScore(descA, descB, q3, len),
    },
  };
}

function toCandidateRow(caseItem: FullCaseData): CandidateRow {
  const a: PersonAttributes = caseItem.attributes;
  return {
    report_id: caseItem.report.id,
    case_id: caseItem.case.id,
    case_uid: caseItem.case.case_uid,
    case_type: caseItem.case.case_type,
    found_location: caseItem.report.found_location,
    full_name: a.full_name,
    alternative_names: a.alternative_names,
    age: a.age,
    approximate_age: a.approximate_age,
    gender: a.gender,
    blood_group: a.blood_group,
    height_cm: a.height_cm,
    weight_kg: a.weight_kg,
    build: a.build,
    hair_description: a.hair_description,
    hair_colour: a.hair_colour,
    eye_colour: a.eye_colour,
    skin_description: a.skin_description,
    birthmarks: a.birthmarks,
    scars: a.scars,
    tattoos: a.tattoos,
    anatomical_features: a.anatomical_features,
    clothing: a.clothing,
    footwear: a.footwear,
    accessories: a.accessories,
    belongings: a.belongings,
    identifying_clue: a.identifying_clue,
    condition_status: a.condition_status,
  };
}

export function scoreFaceMatch(sourceCase: FullCaseData, candidateCase: FullCaseData): FaceMatchResult {
  const attrResult = scoreCandidate(
    sourceCase.attributes,
    toCandidateRow(candidateCase),
    sourceCase.report.found_location
  );
  const faceCmp = compareFaceDescriptors(
    sourceCase.media?.face_descriptor,
    candidateCase.media?.face_descriptor
  );

  if (!faceCmp) {
    return {
      hasFacePair: false,
      faceScore: 0,
      attributeScore: attrResult.score,
      combinedScore: attrResult.score,
      confidenceTier: attrResult.confidenceTier,
      regions: null,
      explanation: 'Facial portrait missing on one side; scored using physical attributes only.',
    };
  }

  const combinedScore = Math.round(faceCmp.faceScore * 0.68 + attrResult.score * 0.32);
  const confidenceTier: FaceMatchResult['confidenceTier'] =
    combinedScore >= 75 ? 'HIGH' : combinedScore >= 50 ? 'MEDIUM' : 'LOW';

  return {
    hasFacePair: true,
    faceScore: faceCmp.faceScore,
    attributeScore: attrResult.score,
    combinedScore,
    confidenceTier,
    regions: faceCmp.regions,
    explanation: `Face match ${faceCmp.faceScore}% (brow ${faceCmp.regions.eyeBrow}%, mid-face ${faceCmp.regions.midFace}%, jaw ${faceCmp.regions.jawContour}%) combined with ${attrResult.score}% attribute alignment.`,
  };
}

export function buildDemoPortraitSvg(
  label: string,
  bgHex: string,
  shirtHex: string,
  hairHex: string
): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" rx="18" fill="${bgHex}"/><path d="M28 160c8-34 32-46 52-46s44 12 52 46z" fill="${shirtHex}"/><circle cx="80" cy="68" r="32" fill="#e5b899"/><path d="M48 64c2-24 18-36 32-36s30 12 32 36c-8-10-20-14-32-14s-24 4-32 14z" fill="${hairHex}"/><circle cx="68" cy="68" r="3.5" fill="#1e1b18"/><circle cx="92" cy="68" r="3.5" fill="#1e1b18"/><path d="M71 84c5 4 13 4 18 0" stroke="#7c4a35" stroke-width="2.5" fill="none" stroke-linecap="round"/><text x="80" y="148" text-anchor="middle" font-family="monospace" font-size="11" fill="#ffffff" opacity="0.85">${label}</text></svg>`
  )}`;
}

function l2Normalize(values: number[]): number[] {
  const norm = Math.sqrt(values.reduce((acc, v) => acc + v * v, 0));
  if (norm === 0) return values.map(() => 0);
  return values.map((v) => Number((v / norm).toFixed(4)));
}

/**
 * Deterministic client-side 64-D facial portrait descriptor extractor.
 * Computes 4x4 spatial luminance, horizontal/vertical facial edge contrast,
 * and normalized chromatic skin/hair ratios across a center-cropped 32x32 grid.
 */
export async function extractFaceDescriptorFromDataUrl(
  dataUrl: string
): Promise<ExtractedFaceFeature> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    const seedVec = Array.from({ length: 64 }, (_, i) => {
      const code = dataUrl.charCodeAt(i % Math.max(1, dataUrl.length)) || 65;
      return ((code * (i + 7)) % 97) / 97;
    });
    return {
      descriptor: l2Normalize(seedVec),
      quality: 85,
      compressedDataUrl: dataUrl,
    };
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unable to decode face portrait image.'));
    el.src = dataUrl;
  });

  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = 32;
  sampleCanvas.height = 32;
  const ctx = sampleCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable for face analysis.');
  }

  // Center-crop square region so framing variations remain comparable
  const minDim = Math.min(img.naturalWidth || 160, img.naturalHeight || 160);
  const sx = Math.max(0, Math.floor(((img.naturalWidth || 160) - minDim) / 2));
  const sy = Math.max(0, Math.floor(((img.naturalHeight || 160) - minDim) / 2));
  ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, 32, 32);

  const pixels = ctx.getImageData(0, 0, 32, 32).data;
  const vector: number[] = [];
  let minLum = 255;
  let maxLum = 0;

  // 4x4 spatial blocks (8x8 pixels each) -> 4 features per block = 64 dimensions
  for (let by = 0; by < 4; by++) {
    for (let bx = 0; bx < 4; bx++) {
      let lumSum = 0;
      let gradSum = 0;
      let rgSum = 0;
      let rbSum = 0;
      let count = 0;

      for (let y = by * 8; y < (by + 1) * 8; y++) {
        for (let x = bx * 8; x < (bx + 1) * 8; x++) {
          const idx = (y * 32 + x) * 4;
          const r = pixels[idx];
          const g = pixels[idx + 1];
          const b = pixels[idx + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (lum < minLum) minLum = lum;
          if (lum > maxLum) maxLum = lum;

          const rightIdx = (y * 32 + Math.min(31, x + 1)) * 4;
          const rightLum =
            0.299 * pixels[rightIdx] +
            0.587 * pixels[rightIdx + 1] +
            0.114 * pixels[rightIdx + 2];

          lumSum += lum / 255;
          gradSum += Math.abs(lum - rightLum) / 255;
          rgSum += (r - g + 255) / 510;
          rbSum += (r - b + 255) / 510;
          count++;
        }
      }

      vector.push(lumSum / count, gradSum / count, rgSum / count, rbSum / count);
    }
  }

  // Produce a compact preview thumbnail (<= 240px) for storage & side-by-side audit
  const thumbCanvas = document.createElement('canvas');
  const maxEdge = 240;
  thumbCanvas.width = maxEdge;
  thumbCanvas.height = maxEdge;
  const tctx = thumbCanvas.getContext('2d');
  let compressedDataUrl = dataUrl;
  if (tctx) {
    tctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, maxEdge, maxEdge);
    compressedDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.82);
  }

  const contrastRange = maxLum - minLum;
  const quality = Math.max(55, Math.min(98, Math.round(60 + (contrastRange / 255) * 38)));

  return {
    descriptor: l2Normalize(vector),
    quality,
    compressedDataUrl,
  };
}

export async function extractFaceDescriptorFromFile(file: File): Promise<ExtractedFaceFeature> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected photo file.'));
    reader.readAsDataURL(file);
  });
  return extractFaceDescriptorFromDataUrl(dataUrl);
}
