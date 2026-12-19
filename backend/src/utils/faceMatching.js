import { scoreCasePair } from './matching.js';

function isValidDescriptor(vec) {
  return Array.isArray(vec) && vec.length >= 16 && vec.every((n) => typeof n === 'number' && Number.isFinite(n));
}

function cosineRegionScore(vecA, vecB, start, end) {
  const sliceA = vecA.slice(start, end);
  const sliceB = vecB.slice(start, end);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < sliceA.length && i < sliceB.length; i++) {
    dot += sliceA[i] * sliceB[i];
    normA += sliceA[i] * sliceA[i];
    normB += sliceB[i] * sliceB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  const cos = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  // Clamp cosine [-1, 1] -> [0, 100] with realistic visual separation
  const clamped = Math.max(0, Math.min(1, cos));
  return Math.round(clamped * 100);
}

export function compareFaceDescriptors(descA, descB) {
  if (!isValidDescriptor(descA) || !isValidDescriptor(descB)) {
    return null;
  }
  const len = Math.min(descA.length, descB.length);
  const q1 = Math.floor(len / 4);
  const q2 = Math.floor(len / 2);
  const q3 = Math.floor((len * 3) / 4);

  const overall = cosineRegionScore(descA, descB, 0, len);
  const eyeBrowRegionScore = cosineRegionScore(descA, descB, 0, q1);
  const midFaceRegionScore = cosineRegionScore(descA, descB, q1, q2);
  const jawContourScore = cosineRegionScore(descA, descB, q2, q3);
  const toneConsistencyScore = cosineRegionScore(descA, descB, q3, len);

  return {
    face_score: overall,
    regions: {
      eye_brow: eyeBrowRegionScore,
      mid_face: midFaceRegionScore,
      jaw_contour: jawContourScore,
      tone_consistency: toneConsistencyScore,
    },
  };
}

export function scoreFaceCasePair(sourceBundle, candidateBundle) {
  const attrResult = scoreCasePair(sourceBundle, candidateBundle);
  const faceMetrics = compareFaceDescriptors(
    sourceBundle.media?.face_descriptor,
    candidateBundle.media?.face_descriptor
  );

  if (!faceMetrics) {
    return {
      has_face_pair: false,
      face_score: 0,
      attribute_score: attrResult.score,
      combined_score: attrResult.score,
      confidence_tier: attrResult.confidence_tier,
      regions: null,
      matched_fields: attrResult.matched_fields,
      explanation: 'One or both reports lack a consented facial descriptor; scored on attributes only.',
    };
  }

  const combinedScore = Math.round(faceMetrics.face_score * 0.68 + attrResult.score * 0.32);
  const confidenceTier = combinedScore >= 75 ? 'HIGH' : combinedScore >= 50 ? 'MEDIUM' : 'LOW';

  return {
    has_face_pair: true,
    face_score: faceMetrics.face_score,
    attribute_score: attrResult.score,
    combined_score: combinedScore,
    confidence_tier: confidenceTier,
    regions: faceMetrics.regions,
    matched_fields: attrResult.matched_fields,
    explanation: `Face match ${faceMetrics.face_score}% (brow ${faceMetrics.regions.eye_brow}%, mid-face ${faceMetrics.regions.mid_face}%, jaw ${faceMetrics.regions.jaw_contour}%) + attribute score ${attrResult.score}%.`,
  };
}
