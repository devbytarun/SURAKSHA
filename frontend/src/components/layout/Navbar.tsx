import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.tsx';
import { useI18n } from '../../context/I18nContext.tsx';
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
  const { profile, signOut } = useAuth();
  const { t, language } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [intakeMenuOpen, setIntakeMenuOpen] = useState(false);
  const [operationsMenuOpen, setOperationsMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [storeTick, setStoreTick] = useState(0);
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
    setIntakeMenuOpen(false);
    setOperationsMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setIntakeMenuOpen(false);
        setOperationsMenuOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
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

  const isActive = (path: string) => location.pathname === path;
  const brandWordmark = language === 'hi' ? 'सुरक्षा' : 'Suraksha';

  const navLinkClass = (path: string) =>
    `whitespace-nowrap px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors duration-150 ${
      isActive(path)
        ? 'bg-[#1d3310] text-white'
        : 'text-[#363c34] hover:text-[#141812] hover:bg-[#f0efe8]'
    }`;

  const navDropdownItemClass = (active: boolean) =>
    `flex items-center justify-between px-3 py-2 rounded-lg text-[13px] transition-colors ${
      active
        ? 'bg-[#ebf1e3] text-[#1d3310] font-semibold'
        : 'text-[#363c34] hover:text-[#141812] hover:bg-[#f6f5f0]'
    }`;

  const intakeDropdownItemClass = (active: boolean) =>
    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] transition-colors ${
      active
        ? 'bg-[#ebf1e3] text-[#1d3310] font-semibold'
        : 'text-[#363c34] hover:text-[#141812] hover:bg-[#f6f5f0]'
    }`;

  return (
    <header
      className={`sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-md border-b border-[#dadcd2] w-full transition-shadow duration-200 ${
        scrolled ? 'shadow-card' : ''
      }`}
    >
      <div className="container-suraksha h-full">
        <div className="relative flex items-center justify-between lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] h-full gap-2">
          {/* Single crisp brand lockup (fixes duplicate Suraksha text) */}
          <Link
            to="/"
            className="flex items-center gap-2.5 shrink-0 select-none whitespace-nowrap py-1 lg:justify-self-start"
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
          <nav className="hidden lg:flex items-center justify-center gap-1 h-full lg:justify-self-center" aria-label="Main Navigation">
            <Link to="/disasters" className={navLinkClass('/disasters')}>
              Disasters
            </Link>
            <Link to="/volunteer" className={navLinkClass('/volunteer')}>
              Volunteers
            </Link>
            <Link to="/ngo" className={navLinkClass('/ngo')}>
              NGO Ops
            </Link>
            <Link to="/hospital" className={navLinkClass('/hospital')}>
              Hospital
            </Link>
            <div className="relative flex items-center h-full" ref={operationsMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setOperationsMenuOpen((prev) => {
                    const next = !prev;
                    if (next) setIntakeMenuOpen(false);
                    return next;
                  });
                }}
                className={`whitespace-nowrap flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors duration-150 ${
                  isActive('/csr') || isActive('/command') || isActive('/cases')
                    ? 'bg-[#1d3310] text-white'
                    : 'text-[#363c34] hover:text-[#141812] hover:bg-[#f0efe8]'
                }`}
                aria-expanded={operationsMenuOpen}
                aria-haspopup="menu"
              >
                <span>Operations</span>
                <ChevronDown className="w-3 h-3 opacity-70" aria-hidden="true" />
              </button>

              {operationsMenuOpen && (
                <div
                  role="menu"
                  aria-label="Operations navigation"
                  className="absolute left-0 top-full mt-1.5 w-48 rounded-xl shadow-dropdown p-1.5 space-y-0.5 z-50 border border-[#dadcd2] bg-white text-[#141814]"
                >
                  <Link
                    to="/csr"
                    role="menuitem"
                    onClick={() => setOperationsMenuOpen(false)}
                    className={navDropdownItemClass(isActive('/csr'))}
                  >
                    CSR Impact
                  </Link>
                  <Link
                    to="/command"
                    role="menuitem"
                    onClick={() => setOperationsMenuOpen(false)}
                    className={navDropdownItemClass(isActive('/command'))}
                  >
                    Command
                  </Link>
                  {(!profile || canViewCases) && (
                    <Link
                      to="/cases"
                      role="menuitem"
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
              <div className="relative flex items-center h-full" ref={intakeMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setIntakeMenuOpen((prev) => {
                      const next = !prev;
                      if (next) setOperationsMenuOpen(false);
                      return next;
                    });
                  }}
                  className={`whitespace-nowrap flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors duration-150 ${
                    location.pathname.startsWith('/report') ||
                    isActive('/review') ||
                    isActive('/dossier')
                      ? 'bg-[#ebf1e3] text-[#1d3310] border border-[#b8cca3]'
                      : 'text-[#363c34] hover:text-[#141812] hover:bg-[#f0efe8]'
                  }`}
                  aria-expanded={intakeMenuOpen}
                  aria-haspopup="menu"
                >
                  <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Case Ops</span>
                  <ChevronDown className="w-3 h-3 opacity-70" aria-hidden="true" />
                </button>

                {intakeMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Case intake and verification"
                    className="absolute left-0 top-full mt-1.5 w-60 rounded-xl shadow-dropdown p-1.5 space-y-0.5 z-50 border border-[#dadcd2] bg-white text-[#141812]"
                  >
                    {canReportMissing && (
                      <Link
                        to="/report/missing"
                        role="menuitem"
                        onClick={() => setIntakeMenuOpen(false)}
                        className={intakeDropdownItemClass(isActive('/report/missing'))}
                      >
                        <FilePlus className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
                        <span>{t('nav_report_missing')}</span>
                      </Link>
                    )}
                    {canReportFound && (
                      <Link
                        to="/report/found"
                        role="menuitem"
                        onClick={() => setIntakeMenuOpen(false)}
                        className={intakeDropdownItemClass(isActive('/report/found'))}
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#175424]" aria-hidden="true" />
                        <span>{t('nav_report_found')}</span>
                      </Link>
                    )}
                    {canReportHospital && (
                      <Link
                        to="/report/hospital"
                        role="menuitem"
                        onClick={() => setIntakeMenuOpen(false)}
                        className={intakeDropdownItemClass(isActive('/report/hospital'))}
                      >
                        <Building2 className="w-4 h-4 text-[#1a4b7c]" aria-hidden="true" />
                        <span>{t('nav_report_hospital')}</span>
                      </Link>
                    )}
                    {canVoice && (
                      <Link
                        to="/report/voice"
                        role="menuitem"
                        onClick={() => setIntakeMenuOpen(false)}
                        className={intakeDropdownItemClass(isActive('/report/voice'))}
                      >
                        <Radio className="w-4 h-4 text-[#c25e00]" aria-hidden="true" />
                        <span>{t('nav_voice_ai')}</span>
                      </Link>
                    )}
                    {(canReportMissing || canReportFound || canReportHospital || canVoice) && (canReview || canDossier) && (
                      <div className="my-1 mx-1 border-t border-[#dadcd2]" role="separator" />
                    )}
                    {canReview && (
                      <Link
                        to="/review"
                        role="menuitem"
                        onClick={() => setIntakeMenuOpen(false)}
                        className={intakeDropdownItemClass(isActive('/review'))}
                      >
                        <ShieldCheck className="w-4 h-4 text-[#175424]" aria-hidden="true" />
                        <span>{t('nav_review')}</span>
                      </Link>
                    )}
                    {canDossier && (
                      <Link
                        to="/dossier"
                        role="menuitem"
                        onClick={() => setIntakeMenuOpen(false)}
                        className={intakeDropdownItemClass(isActive('/dossier'))}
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

          {/* Right Language & Auth Controls (Desktop) */}
          <div className="hidden lg:flex items-center gap-2 shrink-0 lg:justify-self-end">
            <LanguageSwitcher variant="compact" />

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
              <div className="flex items-center gap-1">
                <Link
                  to="/login"
                  className="px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-[#141812] hover:bg-[#f0efe8] transition-colors whitespace-nowrap"
                >
                  {t('nav_sign_in')}
                </Link>
                <Link to="/signup">
                  <Button variant="brand" size="sm" className="!px-3">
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
            <Link to="/hospital" className="px-3 py-2.5 rounded-lg bg-[#f6f5f0] text-[14px] font-medium hover:bg-[#ebf1e3]">
              Hospital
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
