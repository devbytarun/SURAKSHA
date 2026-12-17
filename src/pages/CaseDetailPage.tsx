import React, { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { getLocalCases, FullCaseData } from '../services/caseService.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { canViewCase, sanitizeCaseForUser, hasPermission } from '../lib/permissions.ts';
import { AccessDenied } from './AccessDenied.tsx';
import {
  MapPin,
  CheckCircle2,
  Check,
  Clock,
  ArrowLeft,
  ShieldCheck,
  FileText,
  AlertTriangle,
  Lock,
  Phone,
  Building,
  Heart,
} from 'lucide-react';
import { Button } from '../components/ui/Button.tsx';
import { Badge } from '../components/ui/Badge.tsx';
import { evaluateChildSafeguards } from '../lib/anti-trafficking.ts';

export const CaseDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();

  const caseData: FullCaseData | null = React.useMemo(() => {
    const all = getLocalCases();
    return all.find((c) => c.case.id === id || c.case.case_uid === id) || null;
  }, [id]);

  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'ATTRIBUTES' | 'RECONCILIATION'>('OVERVIEW');

  if (!caseData) {
    return (
      <div className="max-w-2xl mx-auto my-12 p-8 bg-white border border-[#e4e6e2] rounded-2xl text-center space-y-4 shadow-card">
        <h2 className="text-2xl font-medium text-[#141814]">Case Record Not Found</h2>
        <p className="text-sm text-[#646a63]">
          The requested case identifier does not exist in the active disaster shelter registry.
        </p>
        <Button
          variant="brand"
          size="sm"
          onClick={() => navigate('/cases')}
          leftIcon={<ArrowLeft className="w-4 h-4" />}
        >
          Back to Cases Registry
        </Button>
      </div>
    );
  }

  if (!canViewCase(profile, caseData)) {
    return (
      <AccessDenied
        moduleName="Case Record"
        reason="You do not have authorization to inspect this confidential operational case record."
      />
    );
  }

  const safeData = sanitizeCaseForUser(caseData, profile);
  const { case: c, report: r, attributes: a } = safeData;
  const childSafeguards = evaluateChildSafeguards(a.age, a.approximate_age);

  const canReview = hasPermission(profile?.role, 'REVIEW_MATCH');
  const canViewDossier = hasPermission(profile?.role, 'VIEW_FORENSIC_DOSSIER');
  const isFamily = profile?.role === 'FAMILY';
  const isOwner =
    (c.created_by && (c.created_by === profile?.id || c.created_by === profile?.auth_user_id)) ||
    (isFamily && (c.created_by === 'family-demo' || c.id === 'case-demo-1'));

  const timelineSteps = [
    {
      title: 'Report Registered in Suraksha',
      date: new Date(c.created_at).toLocaleDateString(),
      desc: `Case created with UID ${c.case_uid} via ${r.source_type} intake.`,
      done: true,
    },
    {
      title: 'Distributed to Relief Shelters',
      date: 'Synchronized',
      desc: 'Physical identifiers shared across active relief shelter nodes.',
      done: true,
    },
    {
      title: 'Multi-Attribute Algorithmic Sweep',
      date: 'Continuous',
      desc:
        c.status === 'POSSIBLE_MATCH' || c.status === 'VERIFIED_MATCH'
          ? 'High-confidence candidate surfaced through weighted similarity scoring.'
          : 'Algorithmic cross-referencing against rescue shelter intakes active.',
      done: c.status === 'POSSIBLE_MATCH' || c.status === 'VERIFIED_MATCH',
    },
    {
      title: 'Coordinator Verification Decision',
      date: c.status === 'VERIFIED_MATCH' ? 'Audit Verified' : 'Pending',
      desc:
        c.status === 'VERIFIED_MATCH'
          ? 'Relief coordinator reviewed physical scar, clothing, and identity evidence.'
          : 'Awaiting candidate discovery or reviewer verification decision.',
      done: c.status === 'VERIFIED_MATCH',
    },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-16 font-body">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => navigate(-1)}
          leftIcon={<ArrowLeft className="w-4 h-4" />}
        >
          Back
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          {(isFamily || isOwner) && (
            <Link to={`/cases/${c.id}/status`}>
              <Button variant="secondary" size="sm" leftIcon={<FileText className="w-3.5 h-3.5" />}>
                Family Status View
              </Button>
            </Link>
          )}

          {canViewDossier && (
            <Link to="/dossier">
              <Button variant="secondary" size="sm" leftIcon={<FileText className="w-3.5 h-3.5" />}>
                Forensic Dossier
              </Button>
            </Link>
          )}

          {canReview && c.status === 'POSSIBLE_MATCH' && (
            <Link to="/review">
              <Button variant="brand" size="sm" leftIcon={<ShieldCheck className="w-3.5 h-3.5" />}>
                Review Match
              </Button>
            </Link>
          )}
        </div>
      </div>

      <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-8 shadow-card space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#e4e6e2] pb-6">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={c.case_type === 'MISSING' ? 'critical' : 'verified'} size="sm">
                {c.case_type === 'MISSING' ? 'Missing Person' : 'Rescued Person'}
              </Badge>
              <span className="font-mono text-xs font-semibold text-[#141814] bg-[#f6f7f5] px-2.5 py-0.5 rounded-md border border-[#e4e6e2]">
                {c.case_uid}
              </span>
              {childSafeguards.isMinor && (
                <Badge variant="brand" size="sm" icon={<Lock className="w-3 h-3" />}>
                  Protected Minor
                </Badge>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#141814]">
              {a.full_name || (c.case_type === 'FOUND' ? 'Unidentified Survivor' : 'Name Withheld')}
            </h1>

            <p className="text-xs text-[#646a63] flex flex-wrap items-center gap-2">
              <span>Reported via {r.source_type}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" /> {r.found_location || 'Location not recorded'}
              </span>
              <span aria-hidden="true">·</span>
              <span>Simulation Data</span>
            </p>
          </div>

          <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0">
            <Badge
              variant={
                c.status === 'VERIFIED_MATCH'
                  ? 'verified'
                  : c.status === 'POSSIBLE_MATCH'
                  ? 'pending'
                  : 'shade'
              }
              size="md"
              icon={
                c.status === 'VERIFIED_MATCH' ? (
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Clock className="w-4 h-4" aria-hidden="true" />
                )
              }
            >
              {c.status.replace('_', ' ')}
            </Badge>
            <span className="text-[11px] text-[#646a63] tabular-nums">
              Updated {new Date(c.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
        </div>

        {childSafeguards.isMinor && (
          <div className="p-4 bg-[#fdf0f0] border border-[#ebc2c2] rounded-xl flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#a32424] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs space-y-1">
              <div className="font-semibold text-[#a32424]">
                Anti-Trafficking & Child Protection Protocol Active
              </div>
              <p className="text-[#7c1b1b] leading-relaxed">
                Individual is identified as a minor (approximate age {a.age || a.approximate_age || 'under 18'}). Under Section 370 IPC safeguards, dual-officer photo ID authorization and guardian custody proof are required before discharge.
              </p>
            </div>
          </div>
        )}

        <div className="flex border-b border-[#e4e6e2] gap-6 text-xs font-medium overflow-x-auto">
          {(
            [
              { id: 'OVERVIEW', label: 'Case Overview' },
              { id: 'ATTRIBUTES', label: 'Physical Attributes' },
              { id: 'RECONCILIATION', label: 'Reconciliation & Shelter' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`pb-3 border-b-2 whitespace-nowrap transition-colors duration-150 ${
                activeTab === tab.id
                  ? 'border-[#2d3f18] text-[#141814] font-semibold'
                  : 'border-transparent text-[#646a63] hover:text-[#141814]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'OVERVIEW' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 bg-[#f6f7f5] border border-[#e4e6e2] rounded-xl space-y-1">
                <div className="text-[#646a63]">Age & Demographics</div>
                <div className="font-semibold text-[#141814] text-sm">
                  {a.age || a.approximate_age || 'Unknown'} Years · {a.gender || 'Not specified'}
                </div>
                <div className="text-[#646a63]">
                  Blood Group: <strong className="text-[#141814]">{a.blood_group || 'Unknown'}</strong>
                </div>
              </div>

              <div className="p-4 bg-[#f6f7f5] border border-[#e4e6e2] rounded-xl space-y-1">
                <div className="text-[#646a63]">Reporting Channel</div>
                <div className="font-semibold text-[#141814] text-sm">{r.source_type} Intake</div>
                <div className="text-[#646a63]">
                  Communication: <strong className="text-[#141814]">{r.comm_status || 'Unknown'}</strong>
                </div>
              </div>
            </div>

            {r.report_notes && (
              <div className="p-4 bg-[#f6f7f5] border border-[#e4e6e2] rounded-xl text-xs space-y-1">
                <div className="font-semibold text-[#141814]">Intake Notes</div>
                <p className="text-[#3f453f] leading-relaxed">{r.report_notes}</p>
              </div>
            )}

            <div className="p-5 sm:p-6 bg-white border border-[#e4e6e2] rounded-2xl space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#e4e6e2] pb-4">
                <div>
                  <h3 className="text-base font-medium text-[#141814]">Case Reconciliation Milestones</h3>
                  <p className="text-xs text-[#646a63] mt-0.5">
                    Audit tracking across shelter nodes and verification desks.
                  </p>
                </div>
                <span className="inline-flex items-center self-start sm:self-auto px-2.5 py-1 rounded-full text-xs font-medium bg-[#eef3e8] text-[#2d3f18] border border-[#c9d7ba] tabular-nums">
                  {timelineSteps.filter((s) => s.done).length} of {timelineSteps.length} Completed
                </span>
              </div>

              <div>
                {timelineSteps.map((step, idx) => {
                  const isLast = idx === timelineSteps.length - 1;
                  const isCurrent = !step.done && (idx === 0 || timelineSteps[idx - 1].done);

                  return (
                    <div key={step.title} className="flex gap-4">
                      <div className="flex flex-col items-center">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                            step.done
                              ? 'bg-[#2d3f18] text-white'
                              : isCurrent
                              ? 'border-2 border-[#2d3f18] bg-[#eef3e8] text-[#2d3f18]'
                              : 'border border-[#e4e6e2] bg-[#f6f7f5] text-[#8d938b]'
                          }`}
                        >
                          {step.done ? (
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <span className="w-2 h-2 rounded-full bg-current" />
                          )}
                        </div>
                        {!isLast && (
                          <div
                            className={`w-0.5 my-1.5 flex-1 min-h-[32px] ${
                              step.done && timelineSteps[idx + 1].done ? 'bg-[#2d3f18]' : 'bg-[#e4e6e2]'
                            }`}
                          />
                        )}
                      </div>

                      <div className={`flex-1 ${isLast ? '' : 'pb-6'}`}>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                          <span className={`text-sm font-medium ${step.done || isCurrent ? 'text-[#141814]' : 'text-[#646a63]'}`}>
                            {step.title}
                          </span>
                          <span className="text-xs text-[#646a63]">{step.date}</span>
                        </div>
                        <p className="text-xs text-[#646a63] mt-1 leading-relaxed">{step.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'ATTRIBUTES' && (
          <div className="border border-[#e4e6e2] rounded-xl overflow-hidden divide-y divide-[#e4e6e2] text-xs">
            <div className="grid grid-cols-3 p-3.5 bg-[#f6f7f5] font-semibold text-[#141814]">
              <div>Physical Feature</div>
              <div className="col-span-2">Recorded Intake Attributes</div>
            </div>
            {[
              ['Alternative Names', a.alternative_names || '—'],
              ['Height & Weight', `${a.height_cm ? `${a.height_cm} cm` : '—'} · ${a.weight_kg ? `${a.weight_kg} kg` : '—'} (Build: ${a.build || '—'})`],
              ['Hair & Eyes', `Hair: ${a.hair_colour || '—'} (${a.hair_description || '—'}), Eyes: ${a.eye_colour || '—'}`],
              ['Clothing Recorded', a.clothing || '—'],
              ['Footwear', a.footwear || '—'],
              ['Accessories / Items', a.accessories || '—'],
              ['Scars & Marks', a.scars || 'None recorded'],
              ['Birthmarks & Tattoos', a.birthmarks || a.tattoos || 'None recorded'],
            ].map(([label, val]) => (
              <div key={label} className="grid grid-cols-1 sm:grid-cols-3 gap-1 p-3.5">
                <div className="font-medium text-[#646a63]">{label}</div>
                <div className="sm:col-span-2 text-[#141814]">{val}</div>
              </div>
            ))}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 p-3.5 bg-[#eef3e8]">
              <div className="font-semibold text-[#141814]">Key Distinguishing Clue</div>
              <div className="sm:col-span-2 font-semibold text-[#2d3f18]">{a.identifying_clue || 'None'}</div>
            </div>
          </div>
        )}

        {activeTab === 'RECONCILIATION' && (
          <div className="space-y-6">
            {c.status === 'VERIFIED_MATCH' ? (
              <div className="p-6 bg-[#eef6f0] border border-[#c3dfc9] rounded-2xl space-y-4">
                <div className="flex items-center gap-2 text-[#1d5e2c] font-semibold text-base">
                  <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                  Verified Positive Match Confirmed
                </div>
                <p className="text-xs text-[#1d5e2c] leading-relaxed">
                  Relief coordinators have audited the evidence and confirmed this record matches an active rescue intake.
                </p>

                <div className="p-5 bg-white border border-[#c3dfc9] rounded-xl space-y-3 text-xs text-[#141814]">
                  <div className="font-semibold text-sm border-b border-[#e4e6e2] pb-2 flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Building className="w-4 h-4 text-[#646a63]" aria-hidden="true" /> Designated Reunion Location
                    </span>
                    <span className="text-[11px] font-mono text-[#646a63]">Protected</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <span className="text-[#646a63] block">Shelter Camp</span>
                      <strong className="text-sm">Camp Relief Zone 2 (NDRF Battalion 4 Intake)</strong>
                    </div>
                    <div>
                      <span className="text-[#646a63] block">Designated Coordinator</span>
                      <strong className="text-sm">Major Vikram Rathore</strong>
                    </div>
                    <div>
                      <span className="text-[#646a63] block">Verification UID</span>
                      <span className="font-mono font-semibold bg-[#f6f7f5] border border-[#e4e6e2] px-2 py-0.5 rounded inline-block mt-0.5">
                        {c.case_uid}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#646a63] block">Emergency Helpline</span>
                      <strong className="text-sm flex items-center gap-1.5 mt-0.5 text-[#1d5e2c]">
                        <Phone className="w-3.5 h-3.5" aria-hidden="true" /> +91 98765 43210 (24/7)
                      </strong>
                    </div>
                  </div>

                  {childSafeguards.isMinor && (
                    <div className="mt-3 p-3 bg-[#fdf0f0] border border-[#ebc2c2] rounded-lg text-xs space-y-1">
                      <span className="font-semibold text-[#a32424] flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" /> Chain of Custody Guardian Requirement
                      </span>
                      <p className="text-[#7c1b1b]">
                        In-person custody handover requires claimant Aadhaar/Voter ID matching next-of-kin records, co-signed by the Camp Magistrate.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : c.status === 'POSSIBLE_MATCH' ? (
              <div className="p-6 bg-[#fdf6e7] border border-[#ebd4a4] rounded-2xl space-y-4">
                <div className="flex items-center gap-2 text-[#855200] font-semibold text-base">
                  <Clock className="w-5 h-5" aria-hidden="true" />
                  Potential Candidate Under Review
                </div>
                <p className="text-xs text-[#855200] leading-relaxed">
                  The matching engine flagged a candidate record sharing key physical clues. Coordinators are auditing evidence side by side.
                </p>
                {canReview ? (
                  <Link to="/review">
                    <Button variant="brand" size="sm" leftIcon={<ShieldCheck className="w-4 h-4" />}>
                      Open Match Reviewer Audit
                    </Button>
                  </Link>
                ) : isFamily ? (
                  <div className="p-4 bg-white rounded-xl border border-[#ebd4a4] text-xs space-y-2">
                    <div className="font-semibold text-[#141814]">Verification Status</div>
                    <p className="text-[#646a63] leading-relaxed">
                      A verification officer is cross-checking physical clues with shelter staff. Updates will appear automatically.
                    </p>
                    <Link to={`/cases/${c.id}/status`}>
                      <Button variant="brand" size="sm" leftIcon={<Heart className="w-4 h-4" />}>
                        Open Family Status Tracker
                      </Button>
                    </Link>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="p-6 bg-[#f6f7f5] border border-[#e4e6e2] rounded-2xl space-y-2 text-xs text-[#646a63]">
                <div className="font-semibold text-[#141814] text-sm">Active Algorithmic Sweep</div>
                <p className="leading-relaxed">
                  Continuously checked against incoming survivor admissions from rescue boats, shelters, and medical intake desks.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
