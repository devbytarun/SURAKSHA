import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  AlertTriangle,
  Heart,
  ShieldCheck,
  Building2,
  Users,
  ArrowRight,
  Package,
  Filter,
  PlusCircle,
} from 'lucide-react';
import {
  listDisasters,
  listDisasterLocations,
} from '../services/disasterService.ts';
import { apiAddDisasterLocation, apiCreateDisaster } from '../services/backendSync.ts';
import { subscribeStoreUpdates } from '../lib/storeEvents.ts';
import { listReliefRequirements } from '../services/orgService.ts';
import type {
  DisasterLocationType,
  DisasterSeverity,
  ParticipationMode,
} from '../types/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { hasPermission } from '../lib/permissions.ts';
import { Badge } from '../components/ui/Badge.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Input } from '../components/ui/Input.tsx';
import { LiveActivityStrip } from '../components/ecosystem/LiveActivityStrip.tsx';
import { SectorTerrainMap } from '../components/ecosystem/SectorTerrainMap.tsx';

export const DisastersHubPage: React.FC = () => {
  const { profile } = useAuth();
  const [refreshTick, setRefreshTick] = useState(0);
  const [selectedDisasterId, setSelectedDisasterId] = useState<string>('dis-hp-floods-2026');
  const [modeFilter, setModeFilter] = useState<'ALL' | 'FIELD' | 'CITY_REMOTE'>('ALL');
  const [cityFilter, setCityFilter] = useState<string>('ALL');

  const [showCreateDisaster, setShowCreateDisaster] = useState(false);
  const [showAddLocation, setShowAddLocation] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const [dCode, setDCode] = useState('');
  const [dName, setDName] = useState('');
  const [dState, setDState] = useState('');
  const [dDistricts, setDDistricts] = useState('');
  const [dSeverity, setDSeverity] = useState<DisasterSeverity>('HIGH');
  const [dSummary, setDSummary] = useState('');

  const [lName, setLName] = useState('');
  const [lType, setLType] = useState<DisasterLocationType>('RELIEF_CAMP');
  const [lCity, setLCity] = useState('');
  const [lDistrict, setLDistrict] = useState('');
  const [lState, setLState] = useState('');
  const [lMode, setLMode] = useState<ParticipationMode>('FIELD');

  useEffect(() => subscribeStoreUpdates(() => setRefreshTick((t) => t + 1)), []);

  const disasters = useMemo(() => {
    void refreshTick;
    return listDisasters();
  }, [refreshTick]);

  const activeDisaster = useMemo(
    () => disasters.find((d) => d.id === selectedDisasterId) || disasters[0],
    [disasters, selectedDisasterId]
  );

  const sites = useMemo(() => {
    void refreshTick;
    return listDisasterLocations(activeDisaster?.id);
  }, [activeDisaster?.id, refreshTick]);

  const cities = useMemo(
    () => ['ALL', ...Array.from(new Set(sites.map((s) => s.city)))],
    [sites]
  );

  const allReqs = useMemo(() => {
    void refreshTick;
    return listReliefRequirements(activeDisaster?.id);
  }, [activeDisaster?.id, refreshTick]);

  const requirements = useMemo(() => {
    return allReqs.filter((r) => {
      if (modeFilter !== 'ALL' && r.participation_mode !== modeFilter) return false;
      const site = sites.find((s) => s.id === r.location_id);
      if (cityFilter !== 'ALL' && site?.city !== cityFilter) return false;
      return true;
    });
  }, [allReqs, modeFilter, cityFilter, sites]);

  const isAdmin = profile?.role === 'ADMIN';
  const canAddLocation = profile && ['ADMIN', 'NGO', 'HOSPITAL'].includes(profile.role);
  const canFound = hasPermission(profile?.role, 'CREATE_FOUND_REPORT');
  const canMissing = hasPermission(profile?.role, 'CREATE_MISSING_REPORT');

  const handleCreateDisaster = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    try {
      const created = await apiCreateDisaster(profile, {
        code: dCode,
        name: dName,
        state: dState,
        districts: dDistricts.split(','),
        severity: dSeverity,
        summary: dSummary,
      });
      setSelectedDisasterId(created.id);
      setDCode('');
      setDName('');
      setDState('');
      setDDistricts('');
      setDSummary('');
      setShowCreateDisaster(false);
      setFormSuccess(`Disaster "${created.name}" (${created.code}) registered.`);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create disaster event.');
    }
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDisaster) return;
    setFormError(null);
    setFormSuccess(null);
    try {
      const created = await apiAddDisasterLocation(profile, {
        disaster_id: activeDisaster.id,
        name: lName,
        location_type: lType,
        city: lCity,
        district: lDistrict || lCity,
        state: lState || activeDisaster.state,
        participation_mode: lMode,
      });
      setLName('');
      setLCity('');
      setLDistrict('');
      setLState('');
      setShowAddLocation(false);
      setFormSuccess(`Added node "${created.name}" under ${activeDisaster.code}.`);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to add location.');
    }
  };

  return (
    <div className="space-y-6 pb-12 font-body suraksha-enter">
      {/* Header Banner */}
      <div className="bg-white border border-[#dadcd2] rounded-2xl p-6 sm:p-8 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="brand" size="sm">Disaster Operations Hub</Badge>
            <Badge variant="coral" size="sm">
              <span className="w-2 h-2 rounded-full bg-[#d97706] suraksha-pulse" aria-hidden="true" />
              Active Response Grid
            </Badge>
          </div>
          <h1 className="type-hero text-[#141812]">
            Active Disaster Corridors & Operational Nodes
          </h1>
          <p className="type-body text-[#586056]">
            Inspect active disaster sectors, relief camps, hospital intakes, and browse open field or Jaipur remote help desk needs manually without mandatory GPS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isAdmin && (
            <Button
              variant="brand"
              size="md"
              onClick={() => setShowCreateDisaster((v) => !v)}
              leftIcon={<PlusCircle className="w-4 h-4" />}
            >
              {showCreateDisaster ? 'Close Form' : 'New Disaster Event'}
            </Button>
          )}
          <Link to="/volunteer">
            <Button variant="secondary" size="md" leftIcon={<Users className="w-4 h-4" />}>
              Volunteer Hub
            </Button>
          </Link>
          <Link to="/ngo">
            <Button variant="secondary" size="md">NGO Ops</Button>
          </Link>
        </div>
      </div>

      {/* Live Telemetry Strip */}
      <LiveActivityStrip refreshKey={refreshTick} highlightMode="DISASTERS" />

      {formError && (
        <div role="alert" className="p-4 rounded-xl bg-[#fdf0f0] border border-[#e8bcbc] text-[14px] text-[#a32020] font-medium">
          {formError}
        </div>
      )}
      {formSuccess && (
        <div role="status" className="p-4 rounded-xl bg-[#eaf5ec] border border-[#b6d9be] text-[14px] text-[#175424] font-medium">
          {formSuccess}
        </div>
      )}

      {/* Admin Create Disaster Event Drawer */}
      {showCreateDisaster && isAdmin && (
        <form onSubmit={handleCreateDisaster} className="bg-white border border-[#b8cca3] rounded-2xl p-6 space-y-4 shadow-card">
          <h2 className="type-card text-[#141812]">Register Official Disaster Event (ADMIN)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Input label="Disaster Code" value={dCode} onChange={(e) => setDCode(e.target.value)} placeholder="e.g., DIS-AS-2026" required />
            <Input label="Event Name" value={dName} onChange={(e) => setDName(e.target.value)} placeholder="e.g., Assam Floods" required />
            <Input label="State" value={dState} onChange={(e) => setDState(e.target.value)} placeholder="e.g., Assam" required />
            <Input label="Districts (comma separated)" value={dDistricts} onChange={(e) => setDDistricts(e.target.value)} placeholder="Jorhat, Majuli" required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div className="space-y-1">
              <label htmlFor="dis-sev" className="block type-label text-[#363c34]">Severity</label>
              <select id="dis-sev" value={dSeverity} onChange={(e) => setDSeverity(e.target.value as DisasterSeverity)} className="w-full text-[14px]">
                <option value="HIGH">HIGH</option>
                <option value="MODERATE">MODERATE</option>
                <option value="MONITORING">MONITORING</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <Input label="Operational Summary" value={dSummary} onChange={(e) => setDSummary(e.target.value)} placeholder="Brief sector summary…" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setShowCreateDisaster(false)}>Cancel</Button>
            <Button type="submit" variant="brand" size="sm">Publish Disaster Record</Button>
          </div>
        </form>
      )}

      {/* Disaster Event Selector */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {disasters.map((ev) => {
          const isSelected = ev.id === activeDisaster?.id;
          return (
            <button
              key={ev.id}
              type="button"
              onClick={() => {
                setSelectedDisasterId(ev.id);
                setCityFilter('ALL');
              }}
              className={`text-left p-5 sm:p-6 rounded-2xl border transition-[background-color,border-color,box-shadow] duration-150 ${
                isSelected
                  ? 'bg-[#ebf1e3] border-[#1d3310] shadow-card'
                  : 'bg-white border-[#dadcd2] hover:border-[#bfc3b6]'
              }`}
              aria-pressed={isSelected}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="font-mono text-[12px] font-semibold text-[#141812] bg-white px-2.5 py-1 rounded-md border border-[#dadcd2]">
                  {ev.code}
                </span>
                <div className="flex items-center gap-2">
                  <Badge variant={ev.severity === 'HIGH' ? 'critical' : 'pending'} size="sm">
                    {ev.severity} Severity
                  </Badge>
                  <Badge variant={ev.status === 'ACTIVE' ? 'verified' : 'shade'} size="sm">
                    {ev.status}
                  </Badge>
                </div>
              </div>
              <h2 className="type-card text-[#141812]">{ev.name}</h2>
              <p className="text-[14px] text-[#363c34] mt-1 leading-relaxed">{ev.summary}</p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                {ev.districts.map((dist) => (
                  <span key={dist} className="text-[12px] font-medium px-2.5 py-0.5 rounded-full bg-white border border-[#dadcd2] text-[#363c34]">
                    {dist}
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {/* Tactical Terrain Map + Operational Sites & Relief Requirements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-5">
          <SectorTerrainMap
            selectedCity={cityFilter}
            onSelectCity={(c) => setCityFilter(c || 'ALL')}
            title="Operational Terrain & Deployment Corridors"
            subtitle="Click a location node to filter active relief requirements manually."
          />

          <div className="bg-white border border-[#dadcd2] rounded-2xl p-5 sm:p-6 space-y-4 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="type-card text-[#141812] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
                Operational Locations ({sites.length})
              </h2>
              {canAddLocation && (
                <button
                  type="button"
                  onClick={() => setShowAddLocation((v) => !v)}
                  className="text-[13px] font-semibold text-[#1d3310] hover:underline"
                >
                  {showAddLocation ? 'Cancel' : '+ Add Site'}
                </button>
              )}
            </div>

            {showAddLocation && canAddLocation && (
              <form onSubmit={handleAddLocation} className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] space-y-3">
                <Input label="Site / Camp / Desk Name" value={lName} onChange={(e) => setLName(e.target.value)} placeholder="Bhuntar Relief Shelter" required />
                <div className="grid grid-cols-2 gap-2.5">
                  <Input label="City" value={lCity} onChange={(e) => setLCity(e.target.value)} placeholder="Bhuntar" required />
                  <div className="space-y-1">
                    <label htmlFor="loc-mode" className="block type-label text-[#363c34]">Mode</label>
                    <select id="loc-mode" value={lMode} onChange={(e) => setLMode(e.target.value as ParticipationMode)} className="w-full text-[13px]">
                      <option value="FIELD">FIELD</option>
                      <option value="REMOTE_CITY">REMOTE_CITY</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="loc-type" className="block type-label text-[#363c34]">Facility Type</label>
                    <select id="loc-type" value={lType} onChange={(e) => setLType(e.target.value as DisasterLocationType)} className="w-full text-[13px]">
                      <option value="RELIEF_CAMP">RELIEF_CAMP</option>
                      <option value="HOSPITAL">HOSPITAL</option>
                      <option value="SUPPLY_HUB">SUPPLY_HUB</option>
                      <option value="CITY_DESK">CITY_DESK</option>
                      <option value="NGO_SITE">NGO_SITE</option>
                    </select>
                  </div>
                  <Input label="State" value={lState} onChange={(e) => setLState(e.target.value)} placeholder={activeDisaster?.state || 'State'} />
                </div>
                <Button type="submit" variant="brand" size="sm" className="w-full">Save Location Node</Button>
              </form>
            )}

            {sites.length === 0 ? (
              <div className="p-5 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[13px] text-[#586056]">
                No operational camp or remote desk nodes linked to this disaster yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {sites.map((site) => (
                  <div key={site.id} className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-semibold text-[#141812]">{site.name}</span>
                      <Badge variant={site.participation_mode === 'REMOTE_CITY' ? 'info' : 'brand'} size="sm">
                        {site.participation_mode === 'REMOTE_CITY' ? 'City Desk' : 'Field Sector'}
                      </Badge>
                    </div>
                    <div className="text-[12px] font-medium text-[#586056]">
                      {site.city}, {site.state}
                    </div>
                    {site.address_notes && <p className="text-[13px] text-[#363c34]">{site.address_notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Filterable Relief Requirements with Animated Fulfillment Bars */}
        <div className="lg:col-span-7 bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-5 shadow-card">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="type-section text-[#141812] flex items-center gap-2">
                <Package className="w-5 h-5 text-[#1d3310]" aria-hidden="true" />
                Published Relief Requirements
              </h2>
              <p className="text-[13px] text-[#586056] mt-0.5">
                Filter manually by city or participation mode - GPS permission stays optional.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[13px] text-[#586056]">
              <Filter className="w-4 h-4" aria-hidden="true" />
              <span className="tabular-nums font-medium">{requirements.length} Listed</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-[#dadcd2]">
            {(['ALL', 'FIELD', 'CITY_REMOTE'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setModeFilter(mode)}
                className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium transition-colors ${
                  modeFilter === mode
                    ? 'bg-[#1d3310] text-white'
                    : 'bg-[#f6f5f0] text-[#363c34] border border-[#dadcd2] hover:border-[#bfc3b6]'
                }`}
              >
                {mode === 'ALL' ? 'All Modes' : mode === 'FIELD' ? 'Field On-Site' : 'City Remote Help'}
              </button>
            ))}

            <select
              aria-label="Filter by city"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="ml-auto !min-h-[36px] !py-1 text-[13px] rounded-full bg-[#f6f5f0]"
            >
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c === 'ALL' ? 'All Cities & Districts' : c}
                </option>
              ))}
            </select>
          </div>

          {requirements.length === 0 ? (
            <div className="p-8 text-center rounded-xl bg-[#f6f5f0] border border-[#dadcd2] space-y-2">
              <p className="text-[15px] font-semibold text-[#141812]">No requirements match this filter</p>
              <p className="text-[13px] text-[#586056]">Switch back to All Modes or select another active disaster corridor.</p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {requirements.map((req) => {
                const site = sites.find((s) => s.id === req.location_id);
                const ratio = req.target_quantity > 0 ? Math.min(1, req.fulfilled_quantity / req.target_quantity) : 0;
                return (
                  <div
                    key={req.id}
                    className="p-4 sm:p-5 rounded-xl border border-[#dadcd2] bg-white space-y-3 suraksha-card-interactive"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={req.participation_mode === 'CITY_REMOTE' ? 'info' : 'brand'} size="sm">
                          {req.participation_mode === 'CITY_REMOTE'
                            ? `City Desk: ${site?.city || 'Remote'}`
                            : `Field: ${site?.city || 'Affected Area'}`}
                        </Badge>
                        {req.safety_tier === 'QUALIFIED_ONLY' && (
                          <Badge variant="critical" size="sm">Verified Credential Required</Badge>
                        )}
                      </div>
                      <span className="text-[13px] font-mono text-[#141812] font-semibold tabular-nums">
                        {req.fulfilled_quantity} / {req.target_quantity} {req.unit}
                      </span>
                    </div>

                    <div>
                      <h3 className="type-card text-[#141812]">{req.title}</h3>
                      <div className="text-[13px] text-[#586056] mt-0.5">{site?.name || activeDisaster?.name}</div>
                    </div>

                    <div className="suraksha-progress-track">
                      <div className="suraksha-progress-fill bg-[#1d3310]" style={{ transform: `scaleX(${Math.max(0.04, ratio)})` }} />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[13px]">
                      <span className="text-[#586056]">
                        Skill gate: <strong className="text-[#141812] font-medium">{req.required_verified_skill || 'Verified Identity'}</strong>
                      </span>
                      <Link to="/volunteer" className="inline-flex items-center gap-1 font-semibold text-[#1d3310] hover:underline">
                        <span>Check Eligibility</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Preserved Case Reporting Bridge */}
      <div className="bg-white border border-[#dadcd2] rounded-2xl p-6 shadow-card flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[15px] font-semibold text-[#141812] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
            Authoritative Missing & Found Person Intake
          </div>
          <p className="text-[13px] text-[#586056] max-w-2xl">
            Every survivor encounter or family inquiry enters Suraksha&apos;s verified matching engine with strict minor custody safeguards.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          {canMissing && (
            <Link to="/report/missing">
              <Button variant="brand" size="sm" leftIcon={<Heart className="w-3.5 h-3.5" />}>File Missing Report</Button>
            </Link>
          )}
          {canFound && (
            <Link to="/report/found">
              <Button variant="secondary" size="sm" leftIcon={<Building2 className="w-3.5 h-3.5" />}>Found Survivor Intake</Button>
            </Link>
          )}
          {!profile && (
            <Link to="/login">
              <Button variant="secondary" size="sm" leftIcon={<AlertTriangle className="w-3.5 h-3.5" />}>Sign In to Report</Button>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};
