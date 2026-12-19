import assert from 'node:assert/strict';
import test from 'node:test';
import { compareFaceDescriptors, scoreFaceCasePair } from '../src/utils/faceMatching.js';
import { maskCaseBundleForRole } from '../src/utils/matching.js';

test('compareFaceDescriptors returns high score for matching vectors and lower for distinct vectors', () => {
  const vecA = Array.from({ length: 64 }, (_, i) => Number((Math.sin(i * 0.45 + 1.1) * 0.45 + 0.55).toFixed(4)));
  const vecMatch = vecA.map((v, i) => Number((v + (i % 3 === 0 ? 0.04 : -0.03)).toFixed(4)));
  const vecOther = Array.from({ length: 64 }, (_, i) => Number((Math.cos(i * 0.72 + 2.4) * 0.4 + 0.5).toFixed(4)));

  const same = compareFaceDescriptors(vecA, vecMatch);
  const diff = compareFaceDescriptors(vecA, vecOther);

  assert.ok(same && same.face_score >= 90);
  assert.ok(diff && diff.face_score < same.face_score);
});

test('scoreFaceCasePair combines face similarity and attributes, and maskCaseBundleForRole protects media', () => {
  const vecA = Array.from({ length: 64 }, (_, i) => (i % 2 === 0 ? 0.8 : 0.2));
  const bundleA = {
    case: { id: 'c1', case_type: 'MISSING', created_by: 'u1' },
    report: { id: 'r1', reporter_id: 'u1', found_location: 'Kullu Sector 4' },
    attributes: { full_name: 'Aarav Sharma', gender: 'Male', age: 9, clothing: 'Red polo shirt' },
    media: {
      id: 'm1',
      report_id: 'r1',
      case_id: 'c1',
      storage_path: 'data:image/png;base64,secret',
      media_type: 'face_portrait',
      visibility: 'private',
      face_descriptor: vecA,
      face_quality: 92,
      consent_granted: true,
      created_at: new Date().toISOString(),
    },
  };
  const bundleB = {
    case: { id: 'c2', case_type: 'FOUND', created_by: 'u2' },
    report: { id: 'r2', reporter_id: 'u2', found_location: 'Kullu Sector 4' },
    attributes: { full_name: 'Unidentified Minor', gender: 'Male', approximate_age: 9, clothing: 'Red polo shirt' },
    media: { ...bundleA.media, id: 'm2', report_id: 'r2', case_id: 'c2' },
  };

  const scored = scoreFaceCasePair(bundleA, bundleB);
  assert.equal(scored.has_face_pair, true);
  assert.equal(scored.face_score, 100);
  assert.equal(scored.confidence_tier, 'HIGH');

  const maskedPublic = maskCaseBundleForRole(bundleB, 'PUBLIC', null);
  assert.equal(maskedPublic.media.storage_path, null);
  assert.deepEqual(maskedPublic.media.face_descriptor, []);

  const adminView = maskCaseBundleForRole(bundleB, 'ADMIN', 'admin-1');
  assert.equal(adminView.media.storage_path, 'data:image/png;base64,secret');
});
