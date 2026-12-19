import assert from 'node:assert/strict';
import {
  compareFaceDescriptors,
  extractFaceDescriptorFromDataUrl,
  scoreFaceMatch,
} from '../src/lib/faceRecognition.ts';
import { INITIAL_DEMO_CASES } from '../src/services/caseService.ts';
import { sanitizeCaseForUser } from '../src/lib/permissions.ts';
import type { Profile } from '../src/types/index.ts';

async function runFaceRecognitionTests() {
  console.log('Running Suraksha Face Recognition & MILAN Media Tests...\n');

  const aaravMissing = INITIAL_DEMO_CASES.find((c) => c.case.id === 'case-demo-1');
  const ngoFound = INITIAL_DEMO_CASES.find((c) => c.case.id === 'case-demo-2');
  const hospitalFound = INITIAL_DEMO_CASES.find((c) => c.case.id === 'case-demo-4');

  assert.ok(aaravMissing && ngoFound && hospitalFound, 'Demo cases with MILAN media exist');

  // 1. Face descriptor similarity
  const samePair = scoreFaceMatch(aaravMissing, ngoFound);
  assert.equal(samePair.hasFacePair, true, 'Missing and NGO found pair both carry face descriptors');
  assert.ok(samePair.faceScore >= 85, `Expected high face similarity for matching pair, got ${samePair.faceScore}%`);
  assert.ok(samePair.combinedScore >= 80, `Expected high combined score, got ${samePair.combinedScore}%`);
  assert.equal(samePair.confidenceTier, 'HIGH');
  assert.ok(samePair.regions && samePair.regions.eyeBrow > 0 && samePair.regions.midFace > 0);

  // 2. Different face pair scores lower than matching pair
  const diffPair = scoreFaceMatch(aaravMissing, hospitalFound);
  assert.ok(
    diffPair.faceScore < samePair.faceScore,
    `Non-matching adult hospital face (${diffPair.faceScore}%) must score below matching child (${samePair.faceScore}%)`
  );

  // 3. Deterministic extraction fallback
  const extracted = await extractFaceDescriptorFromDataUrl('data:image/png;base64,AAAABBBBCCCC');
  assert.equal(extracted.descriptor.length, 64, 'Extracted descriptor has 64 dimensions');
  const selfCmp = compareFaceDescriptors(extracted.descriptor, extracted.descriptor);
  assert.equal(selfCmp?.faceScore, 100, 'Identical descriptors score 100%');

  // 4. Privacy quarantine for VOLUNTEER and CSR on media
  const csrProfile: Profile = {
    id: 'csr-test',
    auth_user_id: 'csr-test',
    full_name: 'CSR User',
    role: 'CSR',
    organization_name: 'CSR Trust',
    organization_type: null,
    verification_status: 'APPROVED',
    phone: null,
    created_at: new Date().toISOString(),
  };
  const maskedForCsr = sanitizeCaseForUser(ngoFound, csrProfile);
  assert.equal(maskedForCsr.media?.storage_path, null, 'CSR cannot inspect survivor portrait path');
  assert.deepEqual(maskedForCsr.media?.face_descriptor, [], 'CSR cannot inspect biometric face vector');

  console.log('All Face Recognition & MILAN Media tests passed!');
}

void runFaceRecognitionTests();
