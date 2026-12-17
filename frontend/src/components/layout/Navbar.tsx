import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth, DEMO_USERS } from '../../context/AuthContext.tsx';
import { useI18n } from '../../context/I18nContext.tsx';
import type { UserRole } from '../../types/index.ts';
import { hasPermission } from '../../lib/permissions.ts';
import { subscribeStoreUpdates } from '../../lib/storeEvents.ts';
import { getHydratedCommandSummary } from '../../services/backendSync.ts';
import {
  FilePlus,
  CheckCircle2,
  LogOut,
  Menu,
  X,
  ChevronDown,
  Building2,
  Radio,
  FileText,
  PlusCircle,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '../ui/Button.tsx';
import { LanguageSwitcher } from '../common/LanguageSwitcher.tsx';

export const Navbar: React.FC = () => {
  const { profile, signOut, switchDemoRole, isDemoMode } = useAuth();
  const { t, language } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [roleSwitcherOpen, setRoleSwitcherOpen] = useState(false);
  const [intakeMenuOpen, setIntakeMenuOpen] = useState(false);
  const [operationsMenuOpen, setOperationsMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [storeTick, setStoreTick] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const intakeMenuRef = useRef<HTMLDivElement>(null);
  const operationsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => subscribeStoreUpdates(() => setStoreTick((t) => t + 1)), []);

  const role = profile?.role;
  const canViewCases = hasPermission(role, 'VIEW_PUBLIC_CASE') && role !== 'CSR';
  const canReportMissing = hasPermission(role, 'CREATE_MISSING_REPORT');
  const canReportFound = hasPermission(role, 'CREATE_FOUND_REPORT');
  const canReportHospital = hasPermission(role, 'CREATE_HOSPITAL_REPORT');
  const canReview = hasPermission(role, 'REVIEW_MATCH');
  const canVoice = hasPermission(role, 'USE_VOICE_AI');
  const canDossier = hasPermission(role, 'VIEW_FORENSIC_DOSSIER');

  // Read live verified service hours ledger dynamically across route changes and store hydration
  void storeTick;
  const verifiedHours = getHydratedCommandSummary().verifiedServiceHours;

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setRoleSwitcherOpen(false);
    setIntakeMenuOpen(false);
    setOperationsMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setRoleSwitcherOpen(false);
        setIntakeMenuOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setRoleSwitcherOpen(false);
      }
      if (intakeMenuRef.current && !intakeMenuRef.current.contains(e.target as Node)) {
        setIntakeMenuOpen(false);
      }
      if (operationsMenuRef.current && !operationsMenuRef.current.contains(e.target as Node)) {
        setOperationsMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleRoleChange = async (nextRole: UserRole) => {
    setRoleSwitcherOpen(false);
    await switchDemoRole(nextRole);
    if (nextRole === 'VOLUNTEER') navigate('/volunteer');
    else if (nextRole === 'NGO') navigate('/ngo');
    else if (nextRole === 'CSR') navigate('/csr');
    else if (nextRole === 'ADMIN') navigate('/command');
    else navigate('/dashboard');
  };

  const isActive = (path: string) => location.pathname === path;
  const brandWordmark = language === 'hi' ? 'सुरक्षा' : 'Suraksha';

  const navLinkClass = (path: string) =>
    `whitespace-nowrap px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors duration-150 ${
      isActive(path)
        ? 'bg-[#1d3310] text-white'
        : 'text-[#363c34] hover:text-[#141812] hover:bg-[#f0efe8]'
    }`;

  const navDropdownItemClass = (active: boolean) =>
    `block px-3.5 py-2 text-[13px] transition-colors ${
      active ? 'bg-[#ebf1e3] text-[#1d3310] font-semibold' : 'text-[#363c34] hover:bg-[#f6f5f0]'
    }`;

  return (
    <header
      className={`sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-md border-b border-[#dadcd2] w-full transition-shadow duration-200 ${
        scrolled ? 'shadow-card' : ''
      }`}
    >
      <div className="container-suraksha h-full">
        <div className="relative flex items-center justify-between h-full gap-3">
          {/* Single crisp brand lockup (fixes duplicate Suraksha text) */}
          <Link
            to="/"
            className="flex items-center gap-2.5 shrink-0 select-none whitespace-nowrap py-1 lg:absolute lg:left-1/2 lg:-translate-x-1/2"
            aria-label="Suraksha Home"
            translate="no"
          >
            <img
              src="/suraksha-hand.png"
              alt=""
              width="28"
              height="28"
              className="w-7 h-7 shrink-0 object-contain"
            />
            <span className="font-brand text-[19px] font-semibold tracking-[-0.025em] text-[#141812]">
              {brandWordmark}
            </span>
          </Link>

          {/* Primary Volunteer, NGO, CSR & Reunification Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1 min-w-0" aria-label="Main Navigation">
            <Link to="/disasters" className={navLinkClass('/disasters')}>
              Disasters
            </Link>
            <Link to="/volunteer" className={navLinkClass('/volunteer')}>
              Volunteers
            </Link>
            <Link to="/ngo" className={navLinkClass('/ngo')}>
              NGO Ops
            </Link>
            <div className="relative" ref={operationsMenuRef}>
              <button
                type="button"
                onClick={() => setOperationsMenuOpen(!operationsMenuOpen)}
                className={`whitespace-nowrap flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors duration-150 ${
                  isActive('/csr') || isActive('/command') || isActive('/cases')
                    ? 'bg-[#1d3310] text-white'
                    : 'text-[#363c34] hover:text-[#141812] hover:bg-[#f0efe8]'
                }`}
                aria-expanded={operationsMenuOpen}
              >
                <span>Operations</span>
                <ChevronDown className="w-3 h-3 opacity-70" aria-hidden="true" />
              </button>

              {operationsMenuOpen && (
                <div className="absolute left-0 mt-2 w-44 rounded-xl shadow-dropdown py-1.5 z-50 border border-[#dadcd2] bg-white text-[#141814]">
                  <Link
                    to="/csr"
                    onClick={() => setOperationsMenuOpen(false)}
                    className={navDropdownItemClass(isActive('/csr'))}
                  >
                    CSR Impact
                  </Link>
                  <Link
                    to="/command"
                    onClick={() => setOperationsMenuOpen(false)}
                    className={navDropdownItemClass(isActive('/command'))}
                  >
                    Command
                  </Link>
                  {(!profile || canViewCases) && (
                    <Link
                      to="/cases"
                      onClick={() => setOperationsMenuOpen(false)}
                      className={navDropdownItemClass(isActive('/cases'))}
                    >
                      Cases
                    </Link>
                  )}
                </div>
              )}
            </div>

            {/* Case Intake & Verification Audit Dropdown when logged into operational/family roles */}
            {profile && (canReportMissing || canReportFound || canReportHospital || canVoice || canReview || canDossier) && (
              <div className="relative" ref={intakeMenuRef}>
                <button
                  type="button"
                  onClick={() => setIntakeMenuOpen(!intakeMenuOpen)}
                  className={`whitespace-nowrap flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors duration-150 ${
                    location.pathname.startsWith('/report') ||
                    isActive('/review') ||
                    isActive('/dossier')
                      ? 'bg-[#ebf1e3] text-[#1d3310] border border-[#b8cca3]'
                      : 'text-[#363c34] hover:text-[#141812] hover:bg-[#f0efe8]'
                  }`}
                  aria-expanded={intakeMenuOpen}
                >
                  <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Case Ops</span>
                  <ChevronDown className="w-3 h-3 opacity-70" aria-hidden="true" />
                </button>

                {intakeMenuOpen && (
                  <div className="absolute left-0 mt-2 w-60 rounded-xl shadow-dropdown py-1.5 z-50 border border-[#dadcd2] bg-white text-[#141812]">
                    {canReportMissing && (
                      <Link
                        to="/report/missing"
                        onClick={() => setIntakeMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-[13px] hover:bg-[#f6f5f0] transition-colors"
                      >
                        <FilePlus className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
                        <span>{t('nav_report_missing')}</span>
                      </Link>
                    )}
                    {canReportFound && (
                      <Link
                        to="/report/found"
                        onClick={() => setIntakeMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-[13px] hover:bg-[#f6f5f0] transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#175424]" aria-hidden="true" />
                        <span>{t('nav_report_found')}</span>
                      </Link>
                    )}
                    {canReportHospital && (
                      <Link
                        to="/report/hospital"
                        onClick={() => setIntakeMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-[13px] hover:bg-[#f6f5f0] transition-colors"
                      >
                        <Building2 className="w-4 h-4 text-[#1a4b7c]" aria-hidden="true" />
                        <span>{t('nav_report_hospital')}</span>
                      </Link>
                    )}
                    {canVoice && (
                      <Link
                        to="/report/voice"
                        onClick={() => setIntakeMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-[13px] hover:bg-[#f6f5f0] transition-colors"
                      >
                        <Radio className="w-4 h-4 text-[#c25e00]" aria-hidden="true" />
                        <span>{t('nav_voice_ai')}</span>
                      </Link>
                    )}
                    {canReview && (
                      <Link
                        to="/review"
                        onClick={() => setIntakeMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-[13px] hover:bg-[#f6f5f0] transition-colors border-t border-[#dadcd2] mt-1 pt-2"
                      >
                        <ShieldCheck className="w-4 h-4 text-[#175424]" aria-hidden="true" />
                        <span>{t('nav_review')}</span>
                      </Link>
                    )}
                    {canDossier && (
                      <Link
                        to="/dossier"
                        onClick={() => setIntakeMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-[13px] hover:bg-[#f6f5f0] transition-colors"
                      >
                        <FileText className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
                        <span>{t('nav_forensic_dossiers')}</span>
                      </Link>
                    )}
                  </div>
                )}
              </div>
            )}
          </nav>

          {/* Right Live Telemetry + Role Controls + Language (Desktop) */}
          <div className="hidden lg:flex items-center gap-2 shrink-0">
            {/* Live Verified Service Hours Ledger Pill */}
            <Link
              to="/csr"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#eaf5ec] border border-[#b6d9be] text-[13px] font-semibold text-[#175424] hover:bg-[#ddf0e1] transition-colors tabular-nums"
              title="Verified volunteer service ledger hours"
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{verifiedHours} hrs verified</span>
            </Link>

            <LanguageSwitcher variant="compact" />

            {/* Clear NGO / CSR / Volunteer / Admin Role Switcher in Evaluation Mode */}
            {isDemoMode && (
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setRoleSwitcherOpen(!roleSwitcherOpen)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#bfc3b6] bg-white hover:bg-[#f0efe8] text-[13px] font-medium text-[#141812] transition-colors whitespace-nowrap"
                  title="Switch active NGO / Volunteer / CSR / Admin role"
                  aria-expanded={roleSwitcherOpen}
                >
                  <span className="w-2 h-2 rounded-full bg-[#175424]" aria-hidden="true" />
                  <span>{profile ? profile.role.replace('_', ' ') : 'Switch Role'}</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                </button>

                {roleSwitcherOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-xl shadow-dropdown py-2 z-50 border border-[#dadcd2] bg-white text-[#141812]">
                    <div className="px-3.5 py-2 border-b border-[#dadcd2] mb-1">
                      <div className="text-[13px] font-semibold text-[#141812]">
                        Active Role Context
                      </div>
                      <div className="text-[12px] text-[#586056]">
                        Test Volunteer, NGO, CSR Sponsor, or Admin permissions live
                      </div>
                    </div>
                    {(Object.keys(DEMO_USERS) as UserRole[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => handleRoleChange(r)}
                        className={`w-full text-left px-3.5 py-2 text-[13px] flex items-center justify-between transition-colors ${
                          profile?.role === r
                            ? 'bg-[#ebf1e3] text-[#1d3310] font-semibold'
                            : 'text-[#363c34] hover:bg-[#f6f5f0]'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="font-semibold block">{r.replace('_', ' ')}</span>
                          <span className="text-[12px] text-[#586056] truncate block">
                            {DEMO_USERS[r].fullName} ({DEMO_USERS[r].orgName})
                          </span>
                        </div>
                        {profile?.role === r && (
                          <ShieldCheck className="w-4 h-4 text-[#1d3310] shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {profile ? (
              <button
                type="button"
                onClick={() => signOut()}
                className="p-2 rounded-full text-[#586056] hover:text-[#a32020] hover:bg-[#fdf0f0] transition-colors"
                title={t('nav_sign_out')}
                aria-label={t('nav_sign_out')}
              >
                <LogOut className="w-4 h-4" />
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/login"
                  className="px-3 py-1.5 rounded-lg text-[13px] font-medium text-[#141812] hover:bg-[#f0efe8] transition-colors whitespace-nowrap"
                >
                  {t('nav_sign_in')}
                </Link>
                <Link to="/signup">
                  <Button variant="brand" size="sm">
                    {t('nav_sign_up')}
                  </Button>
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Compact Controls */}
          <div className="lg:hidden flex items-center gap-2 shrink-0">
            <Link
              to="/csr"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#eaf5ec] border border-[#b6d9be] text-[12px] font-semibold text-[#175424] tabular-nums"
              title="Verified volunteer service hours"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{verifiedHours}h</span>
            </Link>
            <LanguageSwitcher variant="compact" />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-lg text-[#141812] hover:bg-[#f0efe8] transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center"
              aria-label={mobileMenuOpen ? 'Close Menu' : 'Open Menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-b border-[#dadcd2] bg-white text-[#141812] px-4 pt-3 pb-6 space-y-4 shadow-dropdown max-h-[85vh] overflow-y-auto overscroll-contain">
          <div className="grid grid-cols-2 gap-2">
            <Link to="/disasters" className="px-3 py-2.5 rounded-lg bg-[#f6f5f0] text-[14px] font-medium hover:bg-[#ebf1e3]">
              Disasters
            </Link>
            <Link to="/volunteer" className="px-3 py-2.5 rounded-lg bg-[#f6f5f0] text-[14px] font-medium hover:bg-[#ebf1e3]">
              Volunteer Hub
            </Link>
            <Link to="/ngo" className="px-3 py-2.5 rounded-lg bg-[#f6f5f0] text-[14px] font-medium hover:bg-[#ebf1e3]">
              NGO Ops
            </Link>
            <Link to="/csr" className="px-3 py-2.5 rounded-lg bg-[#f6f5f0] text-[14px] font-medium hover:bg-[#ebf1e3]">
              CSR Impact
            </Link>
            <Link to="/command" className="px-3 py-2.5 rounded-lg bg-[#f6f5f0] text-[14px] font-medium hover:bg-[#ebf1e3]">
              Command
            </Link>
            {(!profile || canViewCases) && (
              <Link to="/cases" className="px-3 py-2.5 rounded-lg bg-[#f6f5f0] text-[14px] font-medium hover:bg-[#ebf1e3]">
                Cases
              </Link>
            )}
          </div>

          {profile && (
            <div className="space-y-1 pt-2 border-t border-[#dadcd2]">
              <Link to="/dashboard" className="block px-3 py-2 rounded-lg text-[14px] font-medium hover:bg-[#f0efe8]">
                {t('nav_dashboard')}
              </Link>
              {canReportMissing && (
                <Link to="/report/missing" className="block px-3 py-2 rounded-lg text-[14px] font-medium hover:bg-[#f0efe8]">
                  {t('nav_report_missing')}
                </Link>
              )}
              {canReportFound && (
                <Link to="/report/found" className="block px-3 py-2 rounded-lg text-[14px] font-medium hover:bg-[#f0efe8]">
                  {t('nav_report_found')}
                </Link>
              )}
              {canReportHospital && (
                <Link to="/report/hospital" className="block px-3 py-2 rounded-lg text-[14px] font-medium hover:bg-[#f0efe8]">
                  {t('nav_report_hospital')}
                </Link>
              )}
              {canVoice && (
                <Link to="/report/voice" className="block px-3 py-2 rounded-lg text-[14px] font-medium hover:bg-[#f0efe8]">
                  {t('nav_voice_ai')}
                </Link>
              )}
              {canReview && (
                <Link to="/review" className="block px-3 py-2 rounded-lg text-[14px] font-medium hover:bg-[#f0efe8]">
                  {t('nav_review')}
                </Link>
              )}
              {canDossier && (
                <Link to="/dossier" className="block px-3 py-2 rounded-lg text-[14px] font-medium hover:bg-[#f0efe8]">
                  {t('nav_forensic_dossiers')}
                </Link>
              )}
            </div>
          )}

          {isDemoMode && (
            <div className="pt-3 border-t border-[#dadcd2]">
              <div className="text-[13px] text-[#586056] mb-2 font-medium">
                Active Role Context (Simulation Mode):
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(DEMO_USERS) as UserRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleRoleChange(r)}
                    className={`text-left px-3 py-2 text-[13px] rounded-lg border transition-colors ${
                      profile?.role === r
                        ? 'bg-[#1d3310] text-white font-medium border-[#1d3310]'
                        : 'bg-white border-[#dadcd2] text-[#363c34] hover:bg-[#f0efe8]'
                    }`}
                  >
                    {r.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>
          )}

          {profile ? (
            <div className="pt-3 border-t border-[#dadcd2]">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => signOut()}
                leftIcon={<LogOut className="w-4 h-4" />}
                className="w-full"
              >
                {t('nav_sign_out')} ({profile.full_name})
              </Button>
            </div>
          ) : (
            <div className="pt-3 border-t border-[#dadcd2] flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => navigate('/login')} className="flex-1">
                {t('nav_sign_in')}
              </Button>
              <Button variant="brand" size="sm" onClick={() => navigate('/signup')} className="flex-1">
                {t('nav_sign_up')}
              </Button>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
