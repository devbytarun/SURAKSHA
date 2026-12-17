import { haversineKm, KNOWN_CITY_COORDS } from './geo.js';

function buildSafeKeywordRegex(rawKeyword) {
  if (!rawKeyword || typeof rawKeyword !== 'string') return null;
  const terms = rawKeyword
    .split('|')
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (terms.length === 0) return null;
  return new RegExp(terms.join('|'), 'i');
}

function getEffectiveCredentialStatus(cred, now = new Date()) {
  if (
    cred.status === 'VERIFIED' &&
    cred.expires_at &&
    new Date(cred.expires_at).getTime() < now.getTime()
  ) {
    return 'EXPIRED';
  }
  return cred.status;
}

export function isCredentialVerifiedActive(cred, now = new Date()) {
  if (cred.status !== 'VERIFIED') return false;
  if (!cred.expires_at) return true;
  return new Date(cred.expires_at).getTime() >= now.getTime();
}

export function evaluateVolunteerForShift(volunteer, skills, credentials, assignments, shift) {
  const inclusion = [];
  const exclusion = [];
  const matchedCreds = [];
  const now = new Date();

  if (volunteer.verification_status !== 'VERIFIED') {
    exclusion.push(
      `Identity not verified (current status: ${volunteer.verification_status}). Unverified or pending volunteers cannot be shortlisted.`
    );
  } else {
    inclusion.push('Identity verification confirmed');
  }

  const activeCreds = credentials.filter((c) => isCredentialVerifiedActive(c, now));
  if (shift.safety_tier === 'QUALIFIED_ONLY' || shift.required_credential_keyword) {
    const regex = buildSafeKeywordRegex(shift.required_credential_keyword);

    for (const cred of activeCreds) {
      const linkedSkill = skills.find((s) => s.id === cred.skill_id);
      const catMatch = Boolean(
        shift.required_skill_category && linkedSkill?.category === shift.required_skill_category
      );
      const titleMatch = Boolean(regex && regex.test(cred.credential_title));
      if (catMatch || titleMatch) {
        matchedCreds.push(`${cred.credential_title} (${cred.issuer_name})`);
      }
    }

    if (matchedCreds.length === 0) {
      const pendingMatch = credentials.find((c) => {
        const effectiveStatus = getEffectiveCredentialStatus(c, now);
        if (!['PENDING_REVIEW', 'SELF_DECLARED', 'EXPIRED'].includes(effectiveStatus)) {
          return false;
        }
        const linkedSkill = skills.find((s) => s.id === c.skill_id);
        const catMatch = Boolean(
          shift.required_skill_category && linkedSkill?.category === shift.required_skill_category
        );
        const titleMatch = Boolean(regex && regex.test(c.credential_title));
        return catMatch || titleMatch;
      });
      if (pendingMatch) {
        const effectiveStatus = getEffectiveCredentialStatus(pendingMatch, now);
        exclusion.push(
          `Excluded: Credential "${pendingMatch.credential_title}" is ${effectiveStatus} (only active VERIFIED credentials qualify for ${shift.safety_tier} shifts).`
        );
      } else {
        exclusion.push(
          `Excluded: Missing active verified credential for ${shift.required_skill_category || 'qualified role'}.`
        );
      }
    } else {
      inclusion.push(`Verified qualification matched: ${matchedCreds[0]}`);
    }
  } else if (
    shift.required_skill_category &&
    skills.some((s) => s.category === shift.required_skill_category)
  ) {
    inclusion.push(`Relevant skill declared (${shift.required_skill_category})`);
  }

  if (shift.affiliation_policy === 'NGO_ONLY') {
    if (
      volunteer.affiliation_type !== 'NGO_AFFILIATED' ||
      volunteer.affiliated_org_id !== shift.organization_id
    ) {
      exclusion.push('Shift restricted to verified volunteers affiliated with the hosting NGO.');
    } else {
      inclusion.push('Affiliated with hosting NGO');
    }
  } else if (
    shift.affiliation_policy === 'INDEPENDENT_ONLY' &&
    volunteer.affiliation_type !== 'INDEPENDENT'
  ) {
    exclusion.push('Shift designated specifically for independent community volunteers.');
  }

  if (volunteer.availability_status === 'UNAVAILABLE') {
    exclusion.push('Volunteer availability is currently set to UNAVAILABLE.');
  } else if (volunteer.availability_hours_per_week < shift.min_hours_required) {
    exclusion.push(
      `Declared weekly availability (${volunteer.availability_hours_per_week}h) is below minimum shift window (${shift.min_hours_required}h).`
    );
  } else {
    inclusion.push(
      `Available (${volunteer.availability_status}, ${volunteer.availability_hours_per_week}h/wk)`
    );
  }

  if (shift.status !== 'OPEN' || shift.assigned_count >= shift.max_capacity) {
    exclusion.push(`Shift capacity full (${shift.assigned_count}/${shift.max_capacity}).`);
  }

  if (
    assignments.some(
      (a) =>
        a.shift_id === shift.id &&
        a.volunteer_profile_id === volunteer.id &&
        ['OFFERED', 'ACCEPTED'].includes(a.status)
    )
  ) {
    exclusion.push('Volunteer already holds an active assignment/offer for this shift.');
  }

  const volCoord = KNOWN_CITY_COORDS[volunteer.city.trim().toLowerCase()];
  const siteCoord =
    shift.site_lat != null && shift.site_lng != null
      ? { lat: shift.site_lat, lng: shift.site_lng }
      : KNOWN_CITY_COORDS[shift.site_city.trim().toLowerCase()];

  let distanceKm = null;
  if (volCoord && siteCoord) {
    distanceKm = Math.round(haversineKm(volCoord.lat, volCoord.lng, siteCoord.lat, siteCoord.lng) * 10) / 10;
  } else if (
    volunteer.city.trim().toLowerCase() === shift.site_city.trim().toLowerCase() &&
    volunteer.state.trim().toLowerCase() === shift.site_state.trim().toLowerCase()
  ) {
    distanceKm = 1;
  }

  if (shift.participation_mode === 'FIELD') {
    if (volunteer.participation_mode === 'CITY_REMOTE') {
      exclusion.push(
        'Mode mismatch: on-site FIELD deployment required; volunteer registered for CITY_REMOTE only.'
      );
    } else if (distanceKm !== null && distanceKm > shift.service_radius_km) {
      exclusion.push(
        `Outside field service radius (${distanceKm} km > ${shift.service_radius_km} km limit).`
      );
    } else if (
      distanceKm === null &&
      volunteer.state.trim().toLowerCase() !== shift.site_state.trim().toLowerCase()
    ) {
      exclusion.push(
        `Location mismatch: volunteer state (${volunteer.state}) differs from field site (${shift.site_state}).`
      );
    } else {
      inclusion.push(
        distanceKm !== null
          ? `Within field deployment radius (${distanceKm} km)`
          : `Matches state corridor (${volunteer.state})`
      );
    }
  } else if (volunteer.participation_mode === 'FIELD') {
    exclusion.push('Mode mismatch: remote city desk requires CITY_REMOTE or BOTH preference.');
  } else {
    inclusion.push('Eligible for remote city-based desk coordination');
  }

  const eligible = exclusion.length === 0;
  let score = 0;
  if (eligible) {
    score = 60;
    if (matchedCreds.length > 0) score += 20;
    if (distanceKm !== null && shift.participation_mode === 'FIELD') {
      score += Math.max(0, Math.round(20 - Math.min(20, distanceKm / 3)));
    } else {
      score += 10;
    }
    score += Math.min(10, Math.floor(volunteer.availability_hours_per_week / 4));
  }

  return {
    volunteer_profile_id: volunteer.id,
    volunteer_name: volunteer.full_name,
    city: volunteer.city,
    state: volunteer.state,
    eligible,
    distance_km: distanceKm,
    suitability_rank_score: score,
    inclusion_reasons: inclusion,
    exclusion_reasons: exclusion,
    verified_credentials_matched: matchedCreds,
  };
}
