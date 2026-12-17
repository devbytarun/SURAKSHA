// ============================================================
// Suraksha — Phase 1 Typed Ecosystem Operational Baseline
// Used strictly as structured scenario context and navigation scaffolding
// before Phase 2-7 Supabase tables & RPCs are deployed.
// All items carry explicit operational baseline / simulation flags.
// ============================================================

export interface DisasterEvent {
  id: string;
  code: string;
  name: string;
  category: 'FLOOD_LANDSLIDE' | 'CYCLONE' | 'EARTHQUAKE' | 'HEATWAVE';
  state: string;
  districts: string[];
  severity: 'HIGH' | 'MODERATE' | 'MONITORING';
  status: 'ACTIVE' | 'STABILIZING' | 'MONITORING';
  startedAt: string;
  summary: string;
  requiredSupport: string[];
  participatingOrgsCount: number;
  isSimulationBaseline: true;
}

export interface DisasterSite {
  id: string;
  disasterId: string;
  name: string;
  type: 'RELIEF_CAMP' | 'HOSPITAL' | 'CITY_DESK' | 'SUPPLY_HUB';
  city: string;
  district: string;
  state: string;
  mode: 'FIELD' | 'REMOTE_CITY';
  notes: string;
}

export interface ReliefRequirementBaseline {
  id: string;
  disasterId: string;
  siteId: string;
  siteName: string;
  city: string;
  title: string;
  category: 'FOOD_WATER' | 'MEDICAL' | 'SHELTER' | 'LOGISTICS' | 'MISSING_DESK';
  targetQuantity: string;
  participationMode: 'FIELD' | 'CITY_REMOTE';
  requiredVerifiedSkill: string | null;
  safetyTier: 'STANDARD' | 'QUALIFIED_ONLY';
  status: 'OPEN' | 'PARTIAL';
}

export const DISASTER_BASELINE_EVENTS: DisasterEvent[] = [
  {
    id: 'dis-hp-floods-2026',
    code: 'DIS-HP-2026',
    name: 'Himachal Pradesh Monsoon Floods',
    category: 'FLOOD_LANDSLIDE',
    state: 'Himachal Pradesh',
    districts: ['Kullu', 'Mandi', 'Shimla', 'Kinnaur'],
    severity: 'HIGH',
    status: 'ACTIVE',
    startedAt: '2026-08-14',
    summary:
      'Severe flash floods and road washouts across Beas and Sutlej valleys displacing families across highland and riverside settlements.',
    requiredSupport: [
      'Food and safe drinking water kits',
      'Shelter registration & survivor care',
      'Medical trauma supply coordination',
      'Found-person documentation at camps',
      'Remote family missing-person intake desks',
    ],
    participatingOrgsCount: 4,
    isSimulationBaseline: true,
  },
  {
    id: 'dis-uk-watershed-2026',
    code: 'DIS-UK-2026',
    name: 'Uttarakhand Valley Landslide Watch',
    category: 'FLOOD_LANDSLIDE',
    state: 'Uttarakhand',
    districts: ['Nainital', 'Chamoli', 'Rudraprayag'],
    severity: 'MODERATE',
    status: 'STABILIZING',
    startedAt: '2026-08-10',
    summary:
      'Localized slope instability and highway blockages requiring shelter monitoring, hospital transfers, and family helpline desk coverage.',
    requiredSupport: [
      'Hospital admission reconciliation',
      'Supply transport and camp inventory',
      'Remote bilingual case verification outreach',
    ],
    participatingOrgsCount: 2,
    isSimulationBaseline: true,
  },
];

export const DISASTER_BASELINE_SITES: DisasterSite[] = [
  {
    id: 'site-kullu-camp',
    disasterId: 'dis-hp-floods-2026',
    name: 'Kullu Valley Primary Relief Shelter',
    type: 'RELIEF_CAMP',
    city: 'Kullu',
    district: 'Kullu',
    state: 'Himachal Pradesh',
    mode: 'FIELD',
    notes: 'Primary arrival camp for displaced riverside families and unaccompanied survivor registration.',
  },
  {
    id: 'site-mandi-hospital',
    disasterId: 'dis-hp-floods-2026',
    name: 'Mandi Zonal Trauma & Triage Center',
    type: 'HOSPITAL',
    city: 'Mandi',
    district: 'Mandi',
    state: 'Himachal Pradesh',
    mode: 'FIELD',
    notes: 'Handles critical trauma transfers and non-verbal patient identification logging.',
  },
  {
    id: 'site-shimla-hub',
    disasterId: 'dis-hp-floods-2026',
    name: 'Shimla State Supply & Logistics Node',
    type: 'SUPPLY_HUB',
    city: 'Shimla',
    district: 'Shimla',
    state: 'Himachal Pradesh',
    mode: 'FIELD',
    notes: 'Staging point for blankets, drinking water cartons, and district transport convoys.',
  },
  {
    id: 'site-jaipur-desk',
    disasterId: 'dis-hp-floods-2026',
    name: 'Jaipur City Family Assistance & Dispatch Desk',
    type: 'CITY_DESK',
    city: 'Jaipur',
    district: 'Jaipur',
    state: 'Rajasthan',
    mode: 'REMOTE_CITY',
    notes: 'City-based volunteers help out-of-state relatives file missing-person reports and donate relief supplies.',
  },
];

export const RELIEF_REQUIREMENTS_BASELINE: ReliefRequirementBaseline[] = [
  {
    id: 'req-mandi-medical',
    disasterId: 'dis-hp-floods-2026',
    siteId: 'site-mandi-hospital',
    siteName: 'Mandi Zonal Trauma & Triage Center',
    city: 'Mandi',
    title: 'Certified Emergency First-Aid & Triage Support',
    category: 'MEDICAL',
    targetQuantity: '6 verified medical volunteers',
    participationMode: 'FIELD',
    requiredVerifiedSkill: 'Verified Medical / First-Aid Credential',
    safetyTier: 'QUALIFIED_ONLY',
    status: 'OPEN',
  },
  {
    id: 'req-kullu-food',
    disasterId: 'dis-hp-floods-2026',
    siteId: 'site-kullu-camp',
    siteName: 'Kullu Valley Primary Relief Shelter',
    city: 'Kullu',
    title: 'Food Packet & Clean Water Distribution Shift',
    category: 'FOOD_WATER',
    targetQuantity: '500 food packets / 12 camp volunteers',
    participationMode: 'FIELD',
    requiredVerifiedSkill: null,
    safetyTier: 'STANDARD',
    status: 'OPEN',
  },
  {
    id: 'req-jaipur-family-desk',
    disasterId: 'dis-hp-floods-2026',
    siteId: 'site-jaipur-desk',
    siteName: 'Jaipur City Family Assistance & Dispatch Desk',
    city: 'Jaipur',
    title: 'Bilingual Missing-Person Intake & Family Help Desk',
    category: 'MISSING_DESK',
    targetQuantity: '8 Hindi/English city volunteers',
    participationMode: 'CITY_REMOTE',
    requiredVerifiedSkill: null,
    safetyTier: 'STANDARD',
    status: 'OPEN',
  },
  {
    id: 'req-shimla-kits',
    disasterId: 'dis-hp-floods-2026',
    siteId: 'site-shimla-hub',
    siteName: 'Shimla State Supply & Logistics Node',
    city: 'Shimla',
    title: 'Blanket, Dry Ration & Kit Sorting Convoy',
    category: 'LOGISTICS',
    targetQuantity: '200 shelter kits / inventory check',
    participationMode: 'FIELD',
    requiredVerifiedSkill: null,
    safetyTier: 'STANDARD',
    status: 'PARTIAL',
  },
];
