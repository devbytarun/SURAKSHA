import { apiRequest, ApiError, canUseBackendApi, getAuthToken } from '../lib/apiClient.ts';
import { notifyStoreUpdated } from '../lib/storeEvents.ts';
import { newPhase2Id } from './phase2Store.ts';
import type {
  Case,
  Report,
  PersonAttributes,
  Media,
  CaseStatus,
  CreateCaseWithReportInput,
  Profile,
} from '../types/index.ts';
import { canViewCase, sanitizeCaseForUser } from '../lib/permissions.ts';
import { buildDemoPortraitSvg } from '../lib/faceRecognition.ts';

export interface FullCaseData {
  case: Case;
  report: Report;
  attributes: PersonAttributes;
  media?: Media | null;
}

const DEMO_AARAV_DESC = Array.from({ length: 64 }, (_, i) =>
  Number((Math.sin(i * 0.45 + 1.1) * 0.45 + 0.55).toFixed(4))
);
const DEMO_NGO_FOUND_DESC = DEMO_AARAV_DESC.map((v, i) =>
  Number((v + (i % 3 === 0 ? 0.04 : -0.03)).toFixed(4))
);
const DEMO_MEERA_DESC = Array.from({ length: 64 }, (_, i) =>
  Number((Math.sin(i * 0.62 + 0.3) * 0.38 + 0.52).toFixed(4))
);
const DEMO_HOSPITAL_DESC = Array.from({ length: 64 }, (_, i) =>
  Number((Math.cos(i * 0.72 + 2.4) * 0.4 + 0.5).toFixed(4))
);

const STORAGE_KEY = 'suraksha_demo_cases';

const hasStorage = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';
  } catch {
    return false;
  }
};

let memoryCases: FullCaseData[] | null = null;

export const INITIAL_DEMO_CASES: FullCaseData[] = [
  {
    case: {
      id: 'case-demo-1',
      case_uid: 'SURAKSHA-2026-081',
      case_type: 'MISSING',
      status: 'POSSIBLE_MATCH',
      created_by: 'demo-volunteer',
      created_at: new Date(Date.now() - 3600000 * 4).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 1).toISOString(),
    },
    report: {
      id: 'rep-demo-1',
      case_id: 'case-demo-1',
      reporter_id: 'demo-volunteer',
      source_type: 'VOLUNTEER',
      comm_status: 'CAN_COMMUNICATE',
      report_notes: 'Separated during sudden flash flood near riverside market.',
      found_location: 'Alaknanda Riverside Market, Sector 4',
      found_at: new Date(Date.now() - 3600000 * 6).toISOString(),
      referral_info: null,
      created_at: new Date(Date.now() - 3600000 * 4).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 1).toISOString(),
    },
    attributes: {
      id: 'attr-demo-1',
      report_id: 'rep-demo-1',
      full_name: 'Aarav Sharma',
      alternative_names: 'Guddu',
      age: 9,
      approximate_age: 9,
      gender: 'Male',
      date_of_birth: '2017-05-14',
      blood_group: 'B+',
      height_cm: 128,
      weight_kg: 27,
      build: 'Slim',
      hair_description: 'Short straight black hair with small cowlick on crown',
      hair_colour: 'Black',
      eye_colour: 'Dark Brown',
      skin_description: 'Fair to wheatish',
      birthmarks: 'Small oval birthmark on right shoulder',
      scars: 'Prominent 2-inch surgical scar on left forearm from childhood fracture',
      tattoos: null,
      anatomical_features: null,
      clothing: 'Bright red collared polo t-shirt with navy stripes, blue denim shorts',
      footwear: 'Blue sandals with velcro straps',
      accessories: 'Black sacred thread (dhaga) on right wrist with silver charm',
      belongings: 'Small yellow cartoon water bottle',
      identifying_clue: 'Surgical scar on left forearm and black thread with silver charm on right wrist',
      condition_status: null,
    },
    media: {
      id: 'media-demo-1',
      report_id: 'rep-demo-1',
      case_id: 'case-demo-1',
      storage_path: buildDemoPortraitSvg('AARAV-081', '#1d3310', '#b91c1c', '#1c1917'),
      media_type: 'face_portrait',
      visibility: 'private',
      face_descriptor: DEMO_AARAV_DESC,
      face_quality: 94,
      consent_granted: true,
      created_at: new Date(Date.now() - 3600000 * 4).toISOString(),
    },
  },
  {
    case: {
      id: 'case-demo-2',
      case_uid: 'SURAKSHA-2026-094',
      case_type: 'FOUND',
      status: 'POSSIBLE_MATCH',
      created_by: 'demo-ngo',
      created_at: new Date(Date.now() - 3600000 * 2).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 1).toISOString(),
    },
    report: {
      id: 'rep-demo-2',
      case_id: 'case-demo-2',
      reporter_id: 'demo-ngo',
      source_type: 'NGO',
      comm_status: 'CANNOT_COMMUNICATE',
      report_notes: 'Child in acute psychological shock, unable to articulate full name or address. Rescued from rooftop near market perimeter.',
      found_location: 'Camp Relief Zone 2 (NDRF Intake)',
      found_at: new Date(Date.now() - 3600000 * 3).toISOString(),
      referral_info: 'Evacuated by Himalayan Relief Alliance field team',
      created_at: new Date(Date.now() - 3600000 * 2).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 1).toISOString(),
    },
    attributes: {
      id: 'attr-demo-2',
      report_id: 'rep-demo-2',
      full_name: 'Unidentified Minor',
      alternative_names: null,
      age: null,
      approximate_age: 9,
      gender: 'Male',
      date_of_birth: null,
      blood_group: 'B+',
      height_cm: 130,
      weight_kg: 26,
      build: 'Slim',
      hair_description: 'Short black hair, damp/mud-stained',
      hair_colour: 'Black',
      eye_colour: 'Dark Brown',
      skin_description: 'Wheatish, mild scratches on cheeks',
      birthmarks: 'Faint birthmark right upper arm',
      scars: 'Noticeable surgical scar across left forearm',
      tattoos: null,
      anatomical_features: null,
      clothing: 'Red collared polo shirt (soiled), dark shorts',
      footwear: 'One blue sandal recovered',
      accessories: 'Black thread on right wrist with metallic charm',
      belongings: null,
      identifying_clue: 'Left forearm surgical scar; black wrist thread with charm',
      condition_status: 'Stable, minor abrasions, non-verbal due to trauma shock',
    },
    media: {
      id: 'media-demo-2',
      report_id: 'rep-demo-2',
      case_id: 'case-demo-2',
      storage_path: buildDemoPortraitSvg('NGO-094', '#263829', '#991b1b', '#292524'),
      media_type: 'face_portrait',
      visibility: 'private',
      face_descriptor: DEMO_NGO_FOUND_DESC,
      face_quality: 89,
      consent_granted: true,
      created_at: new Date(Date.now() - 3600000 * 2).toISOString(),
    },
  },
  {
    case: {
      id: 'case-demo-3',
      case_uid: 'SURAKSHA-2026-065',
      case_type: 'MISSING',
      status: 'VERIFIED_MATCH',
      created_by: 'demo-ngo',
      created_at: new Date(Date.now() - 3600000 * 12).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 2).toISOString(),
    },
    report: {
      id: 'rep-demo-3',
      case_id: 'case-demo-3',
      reporter_id: 'demo-ngo',
      source_type: 'NGO',
      comm_status: 'CAN_COMMUNICATE',
      report_notes: 'Elderly grandmother separated during bridge colony evacuation.',
      found_location: 'Bridge Colony, Block C',
      found_at: new Date(Date.now() - 3600000 * 14).toISOString(),
      referral_info: null,
      created_at: new Date(Date.now() - 3600000 * 12).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 2).toISOString(),
    },
    attributes: {
      id: 'attr-demo-3',
      report_id: 'rep-demo-3',
      full_name: 'Meera Sen',
      alternative_names: 'Dida',
      age: 64,
      approximate_age: 64,
      gender: 'Female',
      date_of_birth: '1962-08-20',
      blood_group: 'O+',
      height_cm: 155,
      weight_kg: 58,
      build: 'Medium',
      hair_description: 'Gray and white curly hair tied in bun',
      hair_colour: 'Gray',
      eye_colour: 'Brown',
      skin_description: 'Fair',
      birthmarks: null,
      scars: null,
      tattoos: null,
      anatomical_features: 'Wears bifocal spectacles with golden metal frame',
      clothing: 'Green cotton saree with maroon border',
      footwear: 'Brown leather slippers',
      accessories: 'Gold chain with rudraksha bead',
      belongings: 'Canvas shoulder bag with blood pressure prescription',
      identifying_clue: 'Bifocal glasses, rudraksha gold chain',
      condition_status: null,
    },
    media: {
      id: 'media-demo-3',
      report_id: 'rep-demo-3',
      case_id: 'case-demo-3',
      storage_path: buildDemoPortraitSvg('MEERA-065', '#3f3f46', '#15803d', '#d4d4d8'),
      media_type: 'face_portrait',
      visibility: 'private',
      face_descriptor: DEMO_MEERA_DESC,
      face_quality: 91,
      consent_granted: true,
      created_at: new Date(Date.now() - 3600000 * 12).toISOString(),
    },
  },
  {
    case: {
      id: 'case-demo-4',
      case_uid: 'SURAKSHA-2026-102',
      case_type: 'FOUND',
      status: 'SEARCHING',
      created_by: 'hospital-demo',
      created_at: new Date(Date.now() - 3600000 * 5).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 1).toISOString(),
    },
    report: {
      id: 'rep-demo-4',
      case_id: 'case-demo-4',
      reporter_id: 'hospital-demo',
      source_type: 'HOSPITAL',
      comm_status: 'CANNOT_COMMUNICATE',
      report_notes: 'Admitted via Army ambulance from Sector 9 bridge collapse. Unconscious on arrival.',
      found_location: 'City Trauma Center (Emergency Ward, Bed 14)',
      found_at: new Date(Date.now() - 3600000 * 6).toISOString(),
      referral_info: 'Ambulance #NDRF-07',
      created_at: new Date(Date.now() - 3600000 * 5).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 1).toISOString(),
    },
    attributes: {
      id: 'attr-demo-4',
      report_id: 'rep-demo-4',
      full_name: 'Unknown Adult Male',
      alternative_names: null,
      age: null,
      approximate_age: 40,
      gender: 'Male',
      date_of_birth: null,
      blood_group: 'A+',
      height_cm: 172,
      weight_kg: 70,
      build: 'Athletic',
      hair_description: 'Short black hair with slight receding hairline',
      hair_colour: 'Black',
      eye_colour: 'Dark Brown',
      skin_description: 'Tanned/wheatish',
      birthmarks: null,
      scars: 'Old appendectomy scar',
      tattoos: 'Om tattoo on inner right wrist',
      anatomical_features: null,
      clothing: 'Torn grey athletic hoodie, black track pants',
      footwear: 'None',
      accessories: 'Silver ring on left ring finger',
      belongings: 'Waterlogged Casio digital watch',
      identifying_clue: 'Om tattoo on inner right wrist, Casio watch',
      condition_status: 'Moderate head concussion, receiving IV fluids, responsive to tactile stimuli',
    },
    media: {
      id: 'media-demo-4',
      report_id: 'rep-demo-4',
      case_id: 'case-demo-4',
      storage_path: buildDemoPortraitSvg('HOSP-102', '#1a4b7c', '#475569', '#111827'),
      media_type: 'face_portrait',
      visibility: 'private',
      face_descriptor: DEMO_HOSPITAL_DESC,
      face_quality: 86,
      consent_granted: true,
      created_at: new Date(Date.now() - 3600000 * 5).toISOString(),
    },
  },
];

export function getLocalCases(): FullCaseData[] {
  if (!hasStorage()) {
    if (!memoryCases) {
      memoryCases = [...INITIAL_DEMO_CASES];
    }
    return memoryCases;
  }
  const data = localStorage.getItem(STORAGE_KEY);
  if (!data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_DEMO_CASES));
    return INITIAL_DEMO_CASES;
  }
  try {
    return JSON.parse(data);
  } catch {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_DEMO_CASES));
    return INITIAL_DEMO_CASES;
  }
}

export function resetLocalCases(): void {
  memoryCases = [...INITIAL_DEMO_CASES];
  if (hasStorage()) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_DEMO_CASES));
  }
}

export function replaceLocalCases(cases: FullCaseData[]): void {
  memoryCases = [...cases];
  if (hasStorage()) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cases));
  }
}

/**
 * Retrieve cases filtered and sanitized for a specific user profile and role
 */
export function getCasesForUser(profile: Profile | null): FullCaseData[] {
  const allCases = getLocalCases();
  if (!profile) {
    return allCases
      .filter((c) => c.case.case_type === 'MISSING' || c.case.case_type === 'FOUND' || c.case.status === 'VERIFIED_MATCH')
      .map((c) => sanitizeCaseForUser(c, null));
  }

  return allCases
    .filter((c) => canViewCase(profile, c))
    .map((c) => sanitizeCaseForUser(c, profile));
}

export function saveLocalCase(newCase: FullCaseData) {
  const current = getLocalCases();
  const updated = [newCase, ...current];
  if (hasStorage()) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } else {
    memoryCases = updated;
  }
  return updated;
}

export function updateCaseStatus(caseId: string, status: CaseStatus) {
  const current = getLocalCases();
  const updated = current.map((item) => {
    if (item.case.id === caseId) {
      return {
        ...item,
        case: { ...item.case, status, updated_at: new Date().toISOString() },
      };
    }
    return item;
  });
  if (hasStorage()) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } else {
    memoryCases = updated;
  }
  return updated;
}

export async function submitCaseReport(input: CreateCaseWithReportInput): Promise<{
  success: boolean;
  caseUid?: string;
  caseId?: string;
  deduplicated?: boolean;
  error?: string;
}> {
  if (canUseBackendApi() && getAuthToken()) {
    const clientEventId =
      input.p_client_event_id || `case-evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    try {
      const res = await apiRequest<{
        success: boolean;
        caseId: string;
        caseUid: string;
        deduplicated?: boolean;
        case?: Case;
        report?: Report;
        attributes?: PersonAttributes;
        media?: Media | null;
      }>('/api/cases', {
        method: 'POST',
        body: JSON.stringify({
          ...input,
          p_client_event_id: clientEventId,
        }),
      });

      if (res.case && res.report && res.attributes) {
        const bundle: FullCaseData = {
          case: res.case,
          report: res.report,
          attributes: res.attributes,
          media: res.media ?? null,
        };
        const existing = getLocalCases().filter((c) => c.case.id !== bundle.case.id);
        replaceLocalCases([bundle, ...existing]);
        notifyStoreUpdated();
      }

      return {
        success: true,
        caseUid: res.caseUid || res.case?.case_uid || undefined,
        caseId: res.caseId || res.case?.id,
        deduplicated: Boolean(res.deduplicated),
      };
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        return { success: false, error: err.message };
      }
      // If network is unreachable, fall back to local blackout storage below
    }
  }

  // Synchronous local fallback (Node tests & offline simulation)
  const randomNum = Math.floor(100 + Math.random() * 900);
  const generatedUid = `SURAKSHA-${new Date().getFullYear()}-${randomNum}`;
  const caseId = newPhase2Id('case');
  const reportId = newPhase2Id('rep');
  const attrId = newPhase2Id('attr');

  const fullRecord: FullCaseData = {
    case: {
      id: caseId,
      case_uid: generatedUid,
      case_type: input.p_case_type,
      status: 'SUBMITTED',
      created_by: input.p_created_by_profile_id || 'current-user',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    report: {
      id: reportId,
      case_id: caseId,
      reporter_id: input.p_created_by_profile_id || 'current-user',
      source_type: input.p_source_type,
      comm_status: input.p_comm_status || 'UNKNOWN',
      report_notes: input.p_report_notes || null,
      found_location: input.p_found_location || null,
      found_at: input.p_found_at || new Date().toISOString(),
      referral_info: input.p_referral_info || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      disaster_id: input.p_disaster_id ?? null,
      disaster_location_id: input.p_disaster_location_id ?? null,
      reporting_organization_id: input.p_reporting_organization_id ?? null,
      volunteer_profile_id: input.p_volunteer_profile_id ?? null,
      photo_consent_granted: Boolean(input.p_photo_consent_granted),
      family_consent_recorded: Boolean(input.p_family_consent_recorded),
      client_event_id: input.p_client_event_id ?? null,
    },
    attributes: {
      id: attrId,
      report_id: reportId,
      full_name: input.p_full_name || null,
      alternative_names: input.p_alternative_names || null,
      age: input.p_age || null,
      approximate_age: input.p_approximate_age || null,
      gender: input.p_gender || null,
      date_of_birth: input.p_date_of_birth || null,
      blood_group: input.p_blood_group || null,
      height_cm: input.p_height_cm || null,
      weight_kg: input.p_weight_kg || null,
      build: input.p_build || null,
      hair_description: input.p_hair_description || null,
      hair_colour: input.p_hair_colour || null,
      eye_colour: input.p_eye_colour || null,
      skin_description: input.p_skin_description || null,
      birthmarks: input.p_birthmarks || null,
      scars: input.p_scars || null,
      tattoos: input.p_tattoos || null,
      anatomical_features: input.p_anatomical_features || null,
      clothing: input.p_clothing || null,
      footwear: input.p_footwear || null,
      accessories: input.p_accessories || null,
      belongings: input.p_belongings || null,
      identifying_clue: input.p_identifying_clue || null,
      condition_status: input.p_condition_status || null,
    },
    media:
      input.p_face_photo_data_url || (input.p_face_descriptor && input.p_face_descriptor.length > 0)
        ? {
            id: newPhase2Id('media'),
            report_id: reportId,
            case_id: caseId,
            storage_path: input.p_face_photo_data_url || null,
            media_type: input.p_media_type || 'face_portrait',
            visibility: 'private',
            face_descriptor: input.p_face_descriptor || [],
            face_quality: input.p_face_quality ?? null,
            consent_granted: Boolean(input.p_photo_consent_granted),
            created_at: new Date().toISOString(),
          }
        : null,
  };

  saveLocalCase(fullRecord);
  return { success: true, caseUid: generatedUid, caseId };
}
import { localStorage } from '../lib/workspaceStorage.ts';
