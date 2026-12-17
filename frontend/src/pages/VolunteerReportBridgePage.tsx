import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  CheckCircle2,
  ArrowLeft,
  Heart,
  Building2,
  Lock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { listDisasters, listDisasterLocations } from '../services/disasterService.ts';
import {
  apiSubmitCityMissingAssistance,
  apiSubmitVolunteerFoundReport,
} from '../services/backendSync.ts';
import { subscribeStoreUpdates } from '../lib/storeEvents.ts';
import { getOwnVolunteerBundle } from '../services/volunteerService.ts';
import type { CommunicationStatus } from '../types/index.ts';
import { Badge } from '../components/ui/Badge.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Input } from '../components/ui/Input.tsx';

interface VolunteerReportBridgePageProps {
  mode: 'FOUND' | 'MISSING';
}

export const VolunteerReportBridgePage: React.FC<VolunteerReportBridgePageProps> = ({ mode }) => {
  const { profile } = useAuth();
  const [storeTick, setStoreTick] = useState(0);
  useEffect(() => subscribeStoreUpdates(() => setStoreTick((t) => t + 1)), []);

  const disasters = useMemo(() => {
    void storeTick;
    return listDisasters();
  }, [storeTick]);
  const [disasterId, setDisasterId] = useState(disasters[0]?.id || 'dis-hp-floods-2026');
  const locations = useMemo(() => {
    void storeTick;
    return listDisasterLocations(disasterId);
  }, [disasterId, storeTick]);
  const [locationId, setLocationId] = useState(locations[0]?.id || '');

  const vpBundle = useMemo(
    () => {
      void storeTick;
      return profile ? getOwnVolunteerBundle(profile.id) : { profile: null, skills: [], credentials: [] };
    },
    [profile, storeTick]
  );

  // Form fields
  const [fullName, setFullName] = useState('');
  const [ageInput, setAgeInput] = useState('');
  const [gender, setGender] = useState('Male');
  const [commStatus, setCommStatus] = useState<CommunicationStatus>('CANNOT_COMMUNICATE');
  const [locationText, setLocationText] = useState(
    mode === 'FOUND' ? 'Kullu Valley Primary Relief Shelter' : 'Kullu Bus Stand, Himachal Pradesh'
  );
  const [clothing, setClothing] = useState('');
  const [identifyingClue, setIdentifyingClue] = useState('');
  const [notes, setNotes] = useState('');
  const [photoAttached, setPhotoAttached] = useState(false);
  const [photoConsent, setPhotoConsent] = useState(false);
  const [familyConsent, setFamilyConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{ caseUid: string; caseId: string } | null>(
    null
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'FOUND') {
        const res = await apiSubmitVolunteerFoundReport(profile, {
          disaster_id: disasterId,
          location_id: locationId || null,
          comm_status: commStatus,
          found_location: locationText,
          full_name: fullName || undefined,
          approximate_age: ageInput ? parseInt(ageInput, 10) : undefined,
          gender,
          clothing,
          identifying_clue: identifyingClue || undefined,
          report_notes: notes || undefined,
          photoAttached,
          photoConsentGranted: photoConsent,
        });
        setSubmittedResult({ caseUid: res.caseUid, caseId: res.caseId });
      } else {
        const res = await apiSubmitCityMissingAssistance(profile, {
          disaster_id: disasterId,
          location_id: locationId || null,
          family_consent_recorded: familyConsent,
          full_name: fullName,
          age: ageInput ? parseInt(ageInput, 10) : undefined,
          gender,
          last_seen_location: locationText,
          clothing,
          identifying_clue: identifyingClue || undefined,
          report_notes: notes || undefined,
        });
        setSubmittedResult({ caseUid: res.caseUid, caseId: res.caseId });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit assisted report.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedResult) {
    return (
      <div className="max-w-2xl mx-auto py-8 font-body suraksha-enter">
        <div className="bg-white border border-[#e4e6e2] rounded-2xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-xl bg-[#eef6f0] border border-[#c3dfc9] text-[#1d5e2c] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <Badge variant="pending" size="sm">Entered Suraksha Workflow as SUBMITTED</Badge>
            <h1 className="text-2xl font-medium text-[#141814]">
              {mode === 'FOUND' ? 'Found-Person Report Logged' : 'Family-Assisted Missing Report Logged'}
            </h1>
            <p className="text-xs text-[#646a63] max-w-md mx-auto">
              The report has entered Suraksha&apos;s matching and human verification queue linked to the selected disaster. Volunteers cannot self-approve identity matches.
            </p>
          </div>
          <div className="inline-block px-4 py-2 rounded-xl bg-[#f6f7f5] border border-[#e4e6e2] font-mono text-sm font-semibold text-[#141814]">
            Case UID: {submittedResult.caseUid}
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/volunteer">
              <Button variant="brand" size="md">Back to Volunteer Hub</Button>
            </Link>
            <Link to="/cases">
              <Button variant="secondary" size="md">View Case Directory</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12 font-body suraksha-enter">
      <div className="flex items-center justify-between gap-3">
        <Link to="/volunteer">
          <Button variant="secondary" size="sm" leftIcon={<ArrowLeft className="w-4 h-4" />}>
            Back to Volunteer Hub
          </Button>
        </Link>
        <Badge variant="brand" size="sm">
          {vpBundle.profile
            ? `Volunteer: ${vpBundle.profile.verification_status} (${vpBundle.profile.participation_mode})`
            : `Role: ${profile?.role || 'GUEST'}`}
        </Badge>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2 border-b border-[#e4e6e2] pb-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#2d3f18]">
            {mode === 'FOUND' ? (
              <Building2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Heart className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {mode === 'FOUND'
                ? 'Field Volunteer Found-Person Intake Bridge'
                : 'City-Based Family Missing-Person Assistance Bridge'}
            </span>
          </div>
          <h1 className="text-2xl font-medium tracking-[-0.02em] text-[#141814]">
            {mode === 'FOUND'
              ? 'Submit Found-Person Observation to Case Engine'
              : 'Assist Family with Missing-Person Report'}
          </h1>
          <p className="text-xs text-[#646a63] leading-relaxed">
            {mode === 'FOUND'
              ? 'For verified field volunteers encountering separated survivors at relief camps. Reports enter as SUBMITTED pending reviewer verification.'
              : 'For verified city-based volunteers (e.g., Jaipur) helping separated families register missing-person reports with documented consent.'}
          </p>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-[#fdf0f0] border border-[#ebc2c2] text-xs text-[#a32424] font-medium">
            {error}
          </div>
        )}

        {/* Provenance Linkage */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="v-dis" className="block text-xs font-medium text-[#3f453f]">Active Disaster</label>
            <select
              id="v-dis"
              value={disasterId}
              onChange={(e) => setDisasterId(e.target.value)}
              className="w-full"
            >
              {disasters.map((d) => (
                <option key={d.id} value={d.id}>{d.code} - {d.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="v-loc" className="block text-xs font-medium text-[#3f453f]">
              Camp / Coordination Node
            </label>
            <select
              id="v-loc"
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
              className="w-full"
            >
              <option value="">Select operational site…</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>{l.name} ({l.city})</option>
              ))}
            </select>
          </div>
        </div>

        {/* Person Details */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input
            label={mode === 'FOUND' ? 'Known Name (if stated)' : 'Missing Person Full Name'}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder={mode === 'FOUND' ? 'Leave blank if non-verbal' : 'e.g., Ramesh Sharma'}
            required={mode === 'MISSING'}
          />
          <Input
            label={mode === 'FOUND' ? 'Approximate Age' : 'Age'}
            type="number"
            value={ageInput}
            onChange={(e) => setAgeInput(e.target.value)}
            placeholder="e.g., 34"
          />
          <div className="space-y-1.5">
            <label htmlFor="v-gender" className="block text-xs font-medium text-[#3f453f]">Gender</label>
            <select
              id="v-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="w-full"
            >
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other / Unknown</option>
            </select>
          </div>
        </div>

        {mode === 'FOUND' && (
          <div className="space-y-1.5">
            <label htmlFor="v-comm" className="block text-xs font-medium text-[#3f453f]">Communication Status</label>
            <select
              id="v-comm"
              value={commStatus}
              onChange={(e) => setCommStatus(e.target.value as CommunicationStatus)}
              className="w-full"
            >
              <option value="CANNOT_COMMUNICATE">Cannot Communicate / Distressed / Minor</option>
              <option value="CAN_COMMUNICATE">Can Communicate</option>
              <option value="UNKNOWN">Unknown</option>
            </select>
          </div>
        )}

        <Input
          label={mode === 'FOUND' ? 'Shelter / Observation Location' : 'Last Seen Location in Affected Zone'}
          value={locationText}
          onChange={(e) => setLocationText(e.target.value)}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Clothing & Belongings"
            value={clothing}
            onChange={(e) => setClothing(e.target.value)}
            placeholder="e.g., Blue jacket, grey trousers"
            required
          />
          <Input
            label="Identifying Marks / Clues"
            value={identifyingClue}
            onChange={(e) => setIdentifyingClue(e.target.value)}
            placeholder="e.g., Left forearm scar or watch"
          />
        </div>

        <Input
          label="Field Observations / Notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Concise non-diagnostic observation or family assistance notes…"
        />

        {/* Safeguards & Consent Checkboxes */}
        {mode === 'FOUND' ? (
          <div className="space-y-2.5">
            <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#f6f7f5] border border-[#e4e6e2] text-xs text-[#3f453f] cursor-pointer">
              <input
                type="checkbox"
                checked={photoAttached}
                onChange={(e) => setPhotoAttached(e.target.checked)}
                className="mt-0.5 accent-[#2d3f18]"
              />
              <span>Photograph evidence reference included (optional)</span>
            </label>
            {photoAttached && (
              <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#fdf6e7] border border-[#ebd4a4] text-xs text-[#855200] cursor-pointer">
                <input
                  type="checkbox"
                  checked={photoConsent}
                  onChange={(e) => setPhotoConsent(e.target.checked)}
                  className="mt-0.5 accent-[#855200]"
                />
                <span>
                  Confirm survivor dignity, legal safeguards, and on-site supervisor consent before storing any photograph reference.
                </span>
              </label>
            )}
          </div>
        ) : (
          <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#eef3e8] border border-[#c9d7ba] text-xs text-[#2d3f18] cursor-pointer">
            <input
              type="checkbox"
              checked={familyConsent}
              onChange={(e) => setFamilyConsent(e.target.checked)}
              className="mt-0.5 accent-[#2d3f18]"
            />
            <span>
              <strong className="block">Mandatory Family Consent Confirmation</strong>
              Confirm that this missing-person report is recorded in the presence/knowledge and with explicit consent of the searching family.
            </span>
          </label>
        )}

        <div className="p-3.5 rounded-xl bg-[#f6f7f5] border border-[#e4e6e2] text-[11px] text-[#646a63] flex items-start gap-2">
          <Lock className="w-3.5 h-3.5 text-[#2d3f18] shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Volunteers route reports into Suraksha&apos;s verification pipeline. Match approvals and child custody checks stay strictly limited to authorized reviewers.
          </span>
        </div>

        <Button
          type="submit"
          variant="brand"
          size="md"
          isLoading={submitting}
          leftIcon={<ShieldCheck className="w-4 h-4" />}
          className="w-full"
        >
          {mode === 'FOUND' ? 'Submit Found-Person Report' : 'Submit Family-Assisted Missing Report'}
        </Button>
      </form>
    </div>
  );
};
