function bigrams(str) {
  const s = (str || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (s.length < 2) return [];
  const res = [];
  for (let i = 0; i < s.length - 1; i++) {
    res.push(s.slice(i, i + 2));
  }
  return res;
}

export function diceSimilarity(a, b) {
  if (!a || !b) return 0;
  const s1 = a.toLowerCase().trim();
  const s2 = b.toLowerCase().trim();
  if (s1 === s2) return 1;
  const b1 = bigrams(s1);
  const b2 = bigrams(s2);
  if (b1.length === 0 || b2.length === 0) return 0;
  const map = new Map();
  for (const bg of b1) map.set(bg, (map.get(bg) || 0) + 1);
  let overlap = 0;
  for (const bg of b2) {
    const count = map.get(bg) || 0;
    if (count > 0) {
      overlap++;
      map.set(bg, count - 1);
    }
  }
  return (2 * overlap) / (b1.length + b2.length);
}

function scoreNumerical(v1, v2, exactTol, maxTol) {
  if (v1 == null || v2 == null) return null;
  const diff = Math.abs(v1 - v2);
  if (diff <= exactTol) return 1;
  if (diff >= maxTol) return 0;
  return 1 - (diff - exactTol) / (maxTol - exactTol);
}

export function scoreCasePair(sourceBundle, candidateBundle) {
  const a = sourceBundle.attributes || {};
  const b = candidateBundle.attributes || {};
  const matchedFields = [];
  const missingFields = [];
  const conflictingFields = [];

  let earnedWeight = 0;
  let availableWeight = 0;

  // 1. Name (15)
  if (a.full_name && b.full_name && !/unknown|unidentified/i.test(b.full_name)) {
    availableWeight += 15;
    const sim = Math.max(
      diceSimilarity(a.full_name, b.full_name),
      a.alternative_names ? diceSimilarity(a.alternative_names, b.full_name) : 0
    );
    earnedWeight += sim * 15;
    if (sim >= 0.5) matchedFields.push('full_name');
    else conflictingFields.push('full_name');
  } else {
    missingFields.push('full_name');
  }

  // 2. Gender (20)
  if (a.gender && b.gender) {
    availableWeight += 20;
    if (a.gender.toLowerCase() === b.gender.toLowerCase()) {
      earnedWeight += 20;
      matchedFields.push('gender');
    } else {
      conflictingFields.push('gender');
    }
  } else {
    missingFields.push('gender');
  }

  // 3. Age (15)
  const ageA = a.age ?? a.approximate_age;
  const ageB = b.age ?? b.approximate_age;
  const ageScore = scoreNumerical(ageA, ageB, 1, 8);
  if (ageScore !== null) {
    availableWeight += 15;
    earnedWeight += ageScore * 15;
    if (ageScore >= 0.5) matchedFields.push('age');
    else conflictingFields.push('age');
  } else {
    missingFields.push('age');
  }

  // 4. Blood group (10)
  if (a.blood_group && b.blood_group) {
    availableWeight += 10;
    if (a.blood_group.toUpperCase() === b.blood_group.toUpperCase()) {
      earnedWeight += 10;
      matchedFields.push('blood_group');
    } else {
      conflictingFields.push('blood_group');
    }
  } else {
    missingFields.push('blood_group');
  }

  // 5. Height & Weight (5 + 5)
  const hScore = scoreNumerical(a.height_cm, b.height_cm, 3, 15);
  if (hScore !== null) {
    availableWeight += 5;
    earnedWeight += hScore * 5;
    if (hScore >= 0.5) matchedFields.push('height_cm');
  }
  const wScore = scoreNumerical(a.weight_kg, b.weight_kg, 3, 15);
  if (wScore !== null) {
    availableWeight += 5;
    earnedWeight += wScore * 5;
    if (wScore >= 0.5) matchedFields.push('weight_kg');
  }

  // 6. Physical Marks (15)
  const marksA = [a.scars, a.birthmarks, a.tattoos, a.identifying_clue].filter(Boolean).join(' ');
  const marksB = [b.scars, b.birthmarks, b.tattoos, b.identifying_clue].filter(Boolean).join(' ');
  if (marksA && marksB) {
    availableWeight += 15;
    const sim = diceSimilarity(marksA, marksB);
    earnedWeight += sim * 15;
    if (sim >= 0.35) matchedFields.push('identifying_marks');
  } else {
    missingFields.push('identifying_marks');
  }

  // 7. Clothing (10)
  if (a.clothing && b.clothing) {
    availableWeight += 10;
    const sim = diceSimilarity(a.clothing, b.clothing);
    earnedWeight += sim * 10;
    if (sim >= 0.35) matchedFields.push('clothing');
  } else {
    missingFields.push('clothing');
  }

  // 8. Location (10)
  const locA = sourceBundle.report?.found_location;
  const locB = candidateBundle.report?.found_location;
  if (locA && locB) {
    availableWeight += 10;
    const sim = diceSimilarity(locA, locB);
    earnedWeight += sim * 10;
    if (sim >= 0.3) matchedFields.push('location');
  } else {
    missingFields.push('location');
  }

  const score = availableWeight > 0 ? Math.round((earnedWeight / availableWeight) * 100) : 0;
  const confidence_tier = score >= 75 ? 'HIGH' : score >= 50 ? 'MEDIUM' : 'LOW';

  return {
    score,
    confidence_tier,
    matched_fields: matchedFields,
    missing_fields: missingFields,
    conflicting_fields: conflictingFields,
    explanation: `Deterministic score ${score}% (${confidence_tier}): matched [${matchedFields.join(', ') || 'none'}].`,
  };
}

export function maskCaseBundleForRole(bundle, viewerRole, viewerProfileId) {
  const isPrivileged = ['ADMIN', 'REVIEWER', 'NGO', 'HOSPITAL'].includes(viewerRole);
  const isOwner = Boolean(
    viewerProfileId &&
      (bundle.case.created_by === viewerProfileId || bundle.report?.reporter_id === viewerProfileId)
  );
  if (isPrivileged || isOwner) {
    return bundle;
  }
  // Quarantine RBAC: mask clinical trauma condition_status & internal notes for VOLUNTEER/PUBLIC
  return {
    ...bundle,
    report: bundle.report
      ? {
          ...bundle.report,
          reporter_id: viewerRole === 'PUBLIC' ? null : bundle.report.reporter_id,
          report_notes: null,
          referral_info: null,
        }
      : null,
    attributes: bundle.attributes
      ? {
          ...bundle.attributes,
          condition_status: null,
        }
      : null,
    media: bundle.media
      ? {
          id: bundle.media.id,
          report_id: bundle.media.report_id,
          case_id: bundle.media.case_id || bundle.case.id,
          storage_path: null,
          media_type: bundle.media.media_type,
          visibility: 'private',
          face_descriptor: [],
          face_quality: bundle.media.face_quality ?? null,
          consent_granted: Boolean(bundle.media.consent_granted),
          created_at: bundle.media.created_at,
        }
      : null,
  };
}
