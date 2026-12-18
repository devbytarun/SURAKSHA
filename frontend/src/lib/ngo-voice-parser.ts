import type { ReliefRequirementCategory, VolunteerSkillCategory } from '../types/index.ts';

export type NgoVoiceIntent =
  | 'OPEN_SHIFT'
  | 'PUBLISH_REQUIREMENT'
  | 'REGISTER_ORG'
  | 'LOG_DELIVERY';

export interface ParsedNgoVoiceCommand {
  intent: NgoVoiceIntent;
  rawTranscript: string;
  confidence: number;
  summary: string;
  fields: {
    // Shared / location
    city?: string;
    state?: string;
    mode?: 'FIELD' | 'CITY_REMOTE';
    disasterId?: string;
    // Shift
    shiftTitle?: string;
    skillCategory?: VolunteerSkillCategory;
    credentialKeyword?: string;
    safetyTier?: 'QUALIFIED_ONLY' | 'STANDARD';
    radiusKm?: number;
    capacity?: number;
    // Requirement
    reqTitle?: string;
    reqCategory?: ReliefRequirementCategory;
    quantity?: number;
    unit?: string;
    requiredSkill?: string;
    // Organization
    orgName?: string;
    orgRegNo?: string;
    // Delivery
    itemLabel?: string;
    evidenceReference?: string;
  };
}

const CITY_TO_STATE: Record<string, { city: string; state: string; defaultMode: 'FIELD' | 'CITY_REMOTE' }> = {
  mandi: { city: 'Mandi', state: 'Himachal Pradesh', defaultMode: 'FIELD' },
  kullu: { city: 'Kullu', state: 'Himachal Pradesh', defaultMode: 'FIELD' },
  shimla: { city: 'Shimla', state: 'Himachal Pradesh', defaultMode: 'FIELD' },
  bhuntar: { city: 'Bhuntar', state: 'Himachal Pradesh', defaultMode: 'FIELD' },
  nerchowk: { city: 'Nerchowk', state: 'Himachal Pradesh', defaultMode: 'FIELD' },
  kinnaur: { city: 'Kinnaur', state: 'Himachal Pradesh', defaultMode: 'FIELD' },
  jaipur: { city: 'Jaipur', state: 'Rajasthan', defaultMode: 'CITY_REMOTE' },
  delhi: { city: 'Delhi', state: 'Delhi', defaultMode: 'CITY_REMOTE' },
  nainital: { city: 'Nainital', state: 'Uttarakhand', defaultMode: 'FIELD' },
  chamoli: { city: 'Chamoli', state: 'Uttarakhand', defaultMode: 'FIELD' },
};

const WORD_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100,
  ek: 1, do: 2, teen: 3, char: 4, paanch: 5, das: 10, pachaas: 50, sau: 100,
};

function extractNumberBefore(text: string, regexPattern: string): number | undefined {
  const re = new RegExp(`(\\d+|${Object.keys(WORD_NUMBERS).join('|')})\\s*(?:${regexPattern})`, 'i');
  const m = text.match(re);
  if (!m) return undefined;
  const raw = m[1].toLowerCase();
  if (/^\d+$/.test(raw)) return Number(raw);
  return WORD_NUMBERS[raw];
}

export const NGO_VOICE_SAMPLES: { label: string; intent: NgoVoiceIntent; text: string }[] = [
  {
    label: 'Open Medical Shift (Mandi, 50 km)',
    intent: 'OPEN_SHIFT',
    text: 'Open urgent medical trauma shift in Mandi for 3 volunteers within 50 km radius requiring first aid certification.',
  },
  {
    label: 'Publish Relief Need (200 Blankets)',
    intent: 'PUBLISH_REQUIREMENT',
    text: 'Publish requirement for 200 winter blankets shelter kits at Kullu camp immediately.',
  },
  {
    label: 'Log Delivery Batch (50 Food Packets)',
    intent: 'LOG_DELIVERY',
    text: 'Log delivery of 50 cooked food packets against receipt batch-04 for Kullu distribution.',
  },
  {
    label: 'Register NGO Partner (Shimla)',
    intent: 'REGISTER_ORG',
    text: 'Register organization Beas Valley Humanitarian Trust registration NGO-HP-2026-908 in Shimla.',
  },
];

export function parseNgoVoiceCommand(transcript: string): ParsedNgoVoiceCommand {
  const clean = transcript.trim();
  const lower = clean.toLowerCase();

  // 1. Detect Intent
  let intent: NgoVoiceIntent = 'OPEN_SHIFT';
  if (/\b(delivery|deliveries|delivered|dispatch|batch|receipt|handover|chalan|bheja|pahuncha)\b/i.test(lower)) {
    intent = 'LOG_DELIVERY';
  } else if (/\b(register|onboard|new ngo|organization|organisation|trust|sanstha|samiti)\b/i.test(lower)) {
    intent = 'REGISTER_ORG';
  } else if (/\b(requirement|need|shortage|blankets|packets|kits|ration|water|tent|tarpaulin|medicine)\b/i.test(lower) && !/\bshift\b/i.test(lower)) {
    intent = 'PUBLISH_REQUIREMENT';
  } else if (/\b(shift|volunteer|seat|radius|km|duty|roaster|roster|deployment|desk)\b/i.test(lower)) {
    intent = 'OPEN_SHIFT';
  }

  // 2. City & State detection
  let city: string | undefined;
  let state: string | undefined;
  let mode: 'FIELD' | 'CITY_REMOTE' | undefined;

  for (const [key, meta] of Object.entries(CITY_TO_STATE)) {
    if (new RegExp(`\\b${key}\\b`, 'i').test(lower)) {
      city = meta.city;
      state = meta.state;
      mode = meta.defaultMode;
      break;
    }
  }
  if (/\b(remote|city desk|helpline|online|jaipur desk)\b/i.test(lower)) {
    mode = 'CITY_REMOTE';
  } else if (/\b(field|on-site|onsite|camp|hospital)\b/i.test(lower)) {
    mode = 'FIELD';
  }

  const disasterId = /uttarakhand|nainital|chamoli/i.test(lower)
    ? 'dis-uk-watershed-2026'
    : 'dis-hp-floods-2026';

  const fields: ParsedNgoVoiceCommand['fields'] = { city, state, mode, disasterId };
  let confidenceHits = (city ? 1 : 0) + (clean.length > 8 ? 1 : 0);

  // 3. Extract Skill / Category
  let skillCategory: VolunteerSkillCategory = 'GENERAL';
  let reqCategory: ReliefRequirementCategory = 'FOOD_WATER';
  let credentialKeyword = '';
  let safetyTier: 'QUALIFIED_ONLY' | 'STANDARD' = 'STANDARD';

  if (/\b(medical|trauma|doctor|nurse|paramedic|triage|first aid|clinic|dawai|chikit?sa)\b/i.test(lower)) {
    skillCategory = 'MEDICAL';
    reqCategory = 'MEDICAL';
    credentialKeyword = 'first|aid|medical|trauma';
    safetyTier = 'QUALIFIED_ONLY';
    confidenceHits++;
  } else if (/\b(rescue|boat|rope|evacuat|ndrf|flood)\b/i.test(lower)) {
    skillCategory = 'RESCUE';
    reqCategory = 'LOGISTICS';
    credentialKeyword = 'rescue|water|swift|safety';
    safetyTier = 'QUALIFIED_ONLY';
    confidenceHits++;
  } else if (/\b(blanket|shelter|tent|tarpaulin|kambal|aashray)\b/i.test(lower)) {
    skillCategory = 'SHELTER';
    reqCategory = 'SHELTER';
    confidenceHits++;
  } else if (/\b(family|missing|desk|helpline|lapata|reunion|bilingual)\b/i.test(lower)) {
    skillCategory = 'FAMILY_DESK';
    reqCategory = 'MISSING_DESK';
    mode = mode || 'CITY_REMOTE';
    confidenceHits++;
  } else if (/\b(food|water|ration|packet|kit|truck|transport|logistics|khana|paani)\b/i.test(lower)) {
    skillCategory = 'LOGISTICS';
    reqCategory = 'FOOD_WATER';
    confidenceHits++;
  }

  // 4. Intent-specific field mapping
  if (intent === 'OPEN_SHIFT') {
    const capacity = extractNumberBefore(lower, 'volunteers?|seats?|people|responders?|log');
    const radiusKm = extractNumberBefore(lower, 'km|kilomete?rs?|radius');
    const targetCity = city || 'Mandi';
    fields.skillCategory = skillCategory;
    fields.credentialKeyword = credentialKeyword || undefined;
    fields.safetyTier = safetyTier;
    fields.capacity = capacity || 3;
    fields.radiusKm = radiusKm || 50;
    fields.shiftTitle =
      skillCategory === 'MEDICAL'
        ? `${targetCity} Emergency Medical & Triage Shift`
        : skillCategory === 'RESCUE'
        ? `${targetCity} Swift-Water & Evacuation Support`
        : skillCategory === 'FAMILY_DESK'
        ? `${targetCity} Bilingual Family Assistance Desk`
        : skillCategory === 'SHELTER'
        ? `${targetCity} Camp Shelter Coordination Shift`
        : `${targetCity} Relief Logistics & Supply Shift`;
    if (capacity || radiusKm) confidenceHits++;
  } else if (intent === 'PUBLISH_REQUIREMENT') {
    const qty = extractNumberBefore(
      lower,
      'winter blankets|blankets|food packets|packets|kits|tents|liters|litres|bottles|units|medicines|boxes'
    );
    const unitMatch = lower.match(
      /\b\d+\s+(?:cooked\s+)?(winter blankets|blankets|food packets|ration kits|shelter kits|kits|packets|tents|liters|bottles|medical kits|boxes)\b/i
    );
    const unit = unitMatch ? unitMatch[1].toLowerCase() : reqCategory === 'SHELTER' ? 'blankets' : 'food packets';
    fields.reqCategory = reqCategory;
    fields.quantity = qty || 100;
    fields.unit = unit;
    const place = city ? ` at ${city}` : '';
    const prettyUnit = unit.replace(/\b\w/g, (c) => c.toUpperCase());
    fields.reqTitle = `${fields.quantity} ${prettyUnit}${place}`;
    if (/verified|cert|doctor|nurse|emt|medical/i.test(lower)) {
      fields.requiredSkill = 'Verified Medical / EMT Credential';
    }
    if (qty) confidenceHits++;
  } else if (intent === 'LOG_DELIVERY') {
    const qty = extractNumberBefore(
      lower,
      'cooked food packets|food packets|packets|blankets|ration kits|kits|boxes|liters|bottles|units'
    );
    const receiptMatch = clean.match(/\b(?:receipt|ref|reference|batch|invoice|slip)[#:\s-]*([a-z0-9._-]+)\b/i);
    const itemMatch = clean.match(/\b\d+\s+([a-z\s]{4,36}?)(?=\s+(?:against|receipt|batch|for|to|at|in)\b|[.,;]|$)/i);
    fields.quantity = qty || 50;
    fields.itemLabel = itemMatch
      ? itemMatch[1].trim().replace(/\b\w/g, (c) => c.toUpperCase())
      : 'Cooked Food & Water Kits';
    fields.evidenceReference = receiptMatch ? `receipt-${receiptMatch[1]}.pdf` : 'voice-dispatch-receipt.pdf';
    if (qty) confidenceHits++;
  } else if (intent === 'REGISTER_ORG') {
    const regMatch = clean.match(/\b([A-Z]{2,5}-[A-Z0-9-]{3,})\b/);
    const nameMatch = clean.match(
      /(?:organization|organisation|ngo|trust)\s+(?:named\s+)?([A-Za-z0-9\s&.-]{4,48}?)(?=\s+(?:registration|reg|in|at)\b|[.,;]|$)/i
    );
    fields.orgName = nameMatch ? nameMatch[1].trim() : `${city || 'Himachal'} Relief Trust`;
    fields.orgRegNo = regMatch ? regMatch[1].toUpperCase() : `NGO-HP-2026-${Math.floor(100 + Math.random() * 899)}`;
    confidenceHits++;
  }

  const confidence = Math.min(98, Math.max(48, 45 + confidenceHits * 13));
  const summaryMap: Record<NgoVoiceIntent, string> = {
    OPEN_SHIFT: `Prepared shift "${fields.shiftTitle}" (${fields.capacity} seats, ${fields.radiusKm} km fence)`,
    PUBLISH_REQUIREMENT: `Prepared need "${fields.reqTitle}" (${fields.reqCategory})`,
    LOG_DELIVERY: `Prepared delivery batch "${fields.itemLabel}" (${fields.quantity} units)`,
    REGISTER_ORG: `Prepared NGO registration "${fields.orgName}" (${fields.orgRegNo})`,
  };

  return {
    intent,
    rawTranscript: clean,
    confidence,
    summary: summaryMap[intent],
    fields,
  };
}
