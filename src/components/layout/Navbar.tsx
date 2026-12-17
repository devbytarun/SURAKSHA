import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth, DEMO_USERS } from '../../context/AuthContext.tsx';
import { useI18n } from '../../context/I18nContext.tsx';
import type { UserRole } from '../../types/index.ts';
import { hasPermission } from '../../lib/permissions.ts';
import {
  FilePlus,
  CheckCircle2,
  LogOut,
  Menu,
  X,
  ChevronDown,
  Building2,
  Search,
  Radio,
  FileText,
  PlusCircle,
  ArrowRight,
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
  const [scrolled, setScrolled] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const intakeMenuRef = useRef<HTMLDivElement>(null);

  const role = profile?.role;
  const isFamily = role === 'FAMILY';
  const canViewCases = hasPermission(role, 'VIEW_PUBLIC_CASE');
  const canReportMissing = hasPermission(role, 'CREATE_MISSING_REPORT');
  const canReportFound = hasPermission(role, 'CREATE_FOUND_REPORT');
  const canReportHospital = hasPermission(role, 'CREATE_HOSPITAL_REPORT');
  const canReview = hasPermission(role, 'REVIEW_MATCH');
  const canVoice = hasPermission(role, 'USE_VOICE_AI');
  const canDossier = hasPermission(role, 'VIEW_FORENSIC_DOSSIER');

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 8);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setRoleSwitcherOpen(false);
    setIntakeMenuOpen(false);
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
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleRoleChange = (nextRole: UserRole) => {
    switchDemoRole(nextRole);
    setRoleSwitcherOpen(false);
    navigate('/dashboard');
  };

  const isActive = (path: string) => location.pathname === path;
  const roleLabelText = t('nav_role_label').replace(/:$/, '');
  const isLanding = location.pathname === '/';

  return (
    <header
      className={`sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-md border-b border-[#e4e6e2] w-full transition-shadow duration-200 ${
        scrolled ? 'shadow-card' : ''
      }`}
    >
      <div className="container-suraksha h-full">
        <div className="relative flex items-center justify-between h-full gap-4">
          {/* Brand Logo: left on app/auth screens, centered on guest landing */}
          <div
            className={`flex items-center shrink-0 z-10 ${
              isLanding && !profile
                ? 'lg:absolute lg:left-1/2 lg:-translate-x-1/2'
                : 'lg:order-1'
            }`}
          >
            <Link
              to="/"
              className="flex items-center gap-2 group select-none whitespace-nowrap py-1"
              aria-label="Suraksha Home"
              translate="no"
            >
              <span className="w-6 h-6 rounded-md bg-[#2d3f18] flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M12 3l7 3v5.5c0 4.2-2.9 7.9-7 9.5-4.1-1.6-7-5.3-7-9.5V6l7-3z" />
                </svg>
              </span>
              <span className="font-brand text-lg sm:text-xl font-semibold tracking-[-0.02em] text-[#141814]">
                Suraksha
              </span>
              <span className="hidden sm:inline text-xs font-medium text-[#646a63]">
                सुरक्षा
              </span>
            </Link>
          </div>

          {/* Left/Center Navigation (Desktop) */}
          <nav
            className={`hidden lg:flex items-center gap-1 min-w-0 ${
              isLanding && !profile ? '' : 'lg:order-2 flex-1 justify-center'
            }`}
            aria-label="Main Navigation"
          >
            {isLanding && !profile ? (
              <>
                <a
                  href="#platform"
                  className="px-2.5 py-1.5 rounded-lg text-sm font-medium text-[#3f453f] hover:text-[#141814] hover:bg-[#f6f7f5] transition-colors"
                >
                  {language === 'hi' ? 'प्रणाली' : 'Platform'}
                </a>
                <a
                  href="#how-it-works"
                  className="px-2.5 py-1.5 rounded-lg text-sm font-medium text-[#3f453f] hover:text-[#141814] hover:bg-[#f6f7f5] transition-colors"
                >
                  {language === 'hi' ? 'कार्यप्रणाली' : 'How It Works'}
                </a>
                <Link
                  to="/cases"
                  className="px-2.5 py-1.5 rounded-lg text-sm font-medium text-[#3f453f] hover:text-[#141814] hover:bg-[#f6f7f5] transition-colors"
                >
                  {t('nav_cases')}
                </Link>
              </>
            ) : (
              <>
                {profile && (
                  <Link
                    to="/dashboard"
                    className={`whitespace-nowrap px-3 py-1.5 rounded-lg text-xs xl:text-sm font-medium transition-colors ${
                      isActive('/dashboard')
                        ? 'bg-[#eef3e8] text-[#2d3f18]'
                        : 'text-[#3f453f] hover:text-[#141814] hover:bg-[#f6f7f5]'
                    }`}
                  >
                    {isFamily ? 'My Case Status' : role === 'VOLUNTEER' ? 'Volunteer Hub' : t('nav_dashboard')}
                  </Link>
                )}

                {canViewCases && (
                  <Link
                    to="/cases"
                    className={`whitespace-nowrap flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs xl:text-sm font-medium transition-colors ${
                      isActive('/cases')
                        ? 'bg-[#eef3e8] text-[#2d3f18]'
                        : 'text-[#3f453f] hover:text-[#141814] hover:bg-[#f6f7f5]'
                    }`}
                  >
                    <Search className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isFamily || role === 'VOLUNTEER' ? 'Public Directory' : t('nav_cases')}</span>
                  </Link>
                )}

                {isFamily && canReportMissing && (
                  <Link
                    to="/report/missing"
                    className={`whitespace-nowrap flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs xl:text-sm font-medium transition-colors ${
                      isActive('/report/missing')
                        ? 'bg-[#eef3e8] text-[#2d3f18]'
                        : 'text-[#3f453f] hover:text-[#141814] hover:bg-[#f6f7f5]'
                    }`}
                  >
                    <FilePlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('nav_report_missing')}</span>
                  </Link>
                )}

                {!isFamily && (canReportMissing || canReportFound || canReportHospital || canVoice) && (
                  <div className="relative" ref={intakeMenuRef}>
                    <button
                      type="button"
                      onClick={() => setIntakeMenuOpen(!intakeMenuOpen)}
                      className={`whitespace-nowrap flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs xl:text-sm font-medium transition-colors ${
                        isActive('/report/missing') ||
                        isActive('/report/found') ||
                        isActive('/report/hospital') ||
                        isActive('/report/voice')
                          ? 'bg-[#eef3e8] text-[#2d3f18]'
                          : 'text-[#3f453f] hover:text-[#141814] hover:bg-[#f6f7f5]'
                      }`}
                      aria-expanded={intakeMenuOpen}
                    >
                      <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Intake Forms</span>
                      <ChevronDown className="w-3 h-3 opacity-60" aria-hidden="true" />
                    </button>

                    {intakeMenuOpen && (
                      <div className="absolute left-0 mt-2 w-64 rounded-xl shadow-dropdown py-1.5 z-50 border border-[#e4e6e2] bg-white text-[#141814]">
                        {canReportMissing && (
                          <Link
                            to="/report/missing"
                            onClick={() => setIntakeMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3.5 py-2 text-xs hover:bg-[#f6f7f5] transition-colors"
                          >
                            <FilePlus className="w-3.5 h-3.5 text-[#2d3f18]" aria-hidden="true" />
                            <div>
                              <span className="font-semibold block">{t('nav_report_missing')}</span>
                              <span className="text-[11px] text-[#646a63]">Family missing person report</span>
                            </div>
                          </Link>
                        )}
                        {canReportFound && (
                          <Link
                            to="/report/found"
                            onClick={() => setIntakeMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3.5 py-2 text-xs hover:bg-[#f6f7f5] transition-colors"
                          >
                            <FilePlus className="w-3.5 h-3.5 text-[#1d5e2c]" aria-hidden="true" />
                            <div>
                              <span className="font-semibold block">{t('nav_report_found')}</span>
                              <span className="text-[11px] text-[#646a63]">Field rescue shelter intake</span>
                            </div>
                          </Link>
                        )}
                        {canReportHospital && (
                          <Link
                            to="/report/hospital"
                            onClick={() => setIntakeMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3.5 py-2 text-xs hover:bg-[#f6f7f5] transition-colors"
                          >
                            <Building2 className="w-3.5 h-3.5 text-[#1c4f82]" aria-hidden="true" />
                            <div>
                              <span className="font-semibold block">{t('nav_report_hospital')}</span>
                              <span className="text-[11px] text-[#646a63]">Clinical patient triage</span>
                            </div>
                          </Link>
                        )}
                        {canVoice && (
                          <Link
                            to="/report/voice"
                            onClick={() => setIntakeMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3.5 py-2 text-xs hover:bg-[#f6f7f5] transition-colors border-t border-[#e4e6e2] mt-1 pt-2"
                          >
                            <Radio className="w-3.5 h-3.5 text-[#141814]" aria-hidden="true" />
                            <div>
                              <span className="font-semibold block">{t('nav_voice_ai')}</span>
                              <span className="text-[11px] text-[#646a63]">Radio dispatch and voice parser</span>
                            </div>
                          </Link>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {canReview && (
                  <Link
                    to="/review"
                    className={`whitespace-nowrap flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs xl:text-sm font-medium transition-colors ${
                      isActive('/review')
                        ? 'bg-[#eef3e8] text-[#2d3f18]'
                        : 'text-[#3f453f] hover:text-[#141814] hover:bg-[#f6f7f5]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('nav_review')}</span>
                  </Link>
                )}

                {canDossier && (
                  <Link
                    to="/dossier"
                    className={`whitespace-nowrap flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs xl:text-sm font-medium transition-colors ${
                      isActive('/dossier')
                        ? 'bg-[#eef3e8] text-[#2d3f18]'
                        : 'text-[#3f453f] hover:text-[#141814] hover:bg-[#f6f7f5]'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('nav_forensic_dossiers')}</span>
                  </Link>
                )}
              </>
            )}
          </nav>

          {/* Right Controls (Language / Role Switcher / Auth or Explore) */}
          <div className="hidden lg:flex items-center gap-2 shrink-0 z-10 lg:order-3">
            <LanguageSwitcher variant="pill" />

            {isDemoMode ? (
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setRoleSwitcherOpen(!roleSwitcherOpen)}
                  className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border border-[#e4e6e2] bg-white text-[#3f453f] hover:bg-[#f6f7f5] hover:border-[#c8ccc5] font-medium transition-colors whitespace-nowrap"
                  title="Switch evaluation role (Simulation Mode)"
                  aria-expanded={roleSwitcherOpen}
                >
                  <span className="text-[#646a63]">Role:</span>
                  <span className="font-semibold text-[#141814]">
                    {profile ? profile.role.replace('_', ' ') : t('nav_guest')}
                  </span>
                  <ChevronDown className="w-3 h-3 opacity-60" aria-hidden="true" />
                </button>

                {roleSwitcherOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-xl shadow-dropdown py-2 z-50 border border-[#e4e6e2] bg-white text-[#141814]">
                    <div className="px-3.5 py-2 border-b border-[#e4e6e2] mb-1">
                      <div className="text-xs font-semibold text-[#141814]">
                        Simulation Persona
                      </div>
                      <div className="text-[11px] text-[#646a63] mt-0.5">
                        Switch active RBAC role and view permissions
                      </div>
                    </div>
                    {(Object.keys(DEMO_USERS) as UserRole[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => handleRoleChange(r)}
                        className={`w-full text-left px-3.5 py-2 text-xs flex items-center justify-between transition-colors ${
                          profile?.role === r
                            ? 'bg-[#eef3e8] text-[#2d3f18] font-semibold'
                            : 'text-[#3f453f] hover:bg-[#f6f7f5]'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="font-semibold block">{r.replace('_', ' ')}</span>
                          <span className="text-[11px] text-[#646a63] truncate block">
                            {DEMO_USERS[r].fullName} · {DEMO_USERS[r].orgName}
                          </span>
                        </div>
                        {profile?.role === r && (
                          <span className="w-2 h-2 rounded-full bg-[#2d3f18] shrink-0" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              profile && (
                <div className="px-2.5 py-1 text-xs rounded-full bg-[#f6f7f5] border border-[#e4e6e2] font-medium text-[#141814]">
                  {profile.role.replace('_', ' ')}
                </div>
              )
            )}

            {profile ? (
              <div className="flex items-center gap-2 pl-2 border-l border-[#e4e6e2] shrink-0">
                <button
                  type="button"
                  onClick={() => signOut()}
                  className="p-2 rounded-full text-[#646a63] hover:text-[#a32424] hover:bg-[#fdf0f0] transition-colors"
                  title={t('nav_sign_out')}
                  aria-label={t('nav_sign_out')}
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 whitespace-nowrap">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/login')}
                >
                  {t('nav_sign_in')}
                </Button>
                <button
                  type="button"
                  onClick={() => navigate('/cases')}
                  className="inline-flex items-center gap-2 pl-3.5 pr-1.5 py-1.5 rounded-[10px] border border-[#e4e6e2] bg-white hover:bg-[#f6f7f5] text-xs font-medium text-[#141814] transition-colors active:scale-[0.97]"
                >
                  <span>Explore Platform</span>
                  <span className="w-6 h-6 rounded-md bg-[#141814] text-white flex items-center justify-center">
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Mobile Menu Trigger */}
          <div className="lg:hidden flex items-center gap-2 shrink-0 z-10">
            <LanguageSwitcher variant="compact" />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-lg text-[#3f453f] hover:text-[#141814] hover:bg-[#f6f7f5] transition-colors"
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
        <div className="lg:hidden border-b border-[#e4e6e2] bg-white text-[#141814] px-4 pt-3 pb-6 space-y-4 shadow-dropdown">
          <div className="space-y-1">
            <Link
              to="/"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg text-sm font-medium hover:bg-[#f6f7f5]"
            >
              Home
            </Link>
            {profile && (
              <Link
                to="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium hover:bg-[#f6f7f5]"
              >
                {isFamily ? 'My Case Status' : role === 'VOLUNTEER' ? 'Volunteer Hub' : t('nav_dashboard')}
              </Link>
            )}
            {canViewCases && (
              <Link
                to="/cases"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium hover:bg-[#f6f7f5]"
              >
                {isFamily || role === 'VOLUNTEER' ? 'Public Directory' : t('nav_cases')}
              </Link>
            )}
            {canReportMissing && (
              <Link
                to="/report/missing"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium hover:bg-[#f6f7f5]"
              >
                {t('nav_report_missing')}
              </Link>
            )}
            {canReportFound && (
              <Link
                to="/report/found"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium hover:bg-[#f6f7f5]"
              >
                {t('nav_report_found')}
              </Link>
            )}
            {canReportHospital && (
              <Link
                to="/report/hospital"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium hover:bg-[#f6f7f5]"
              >
                {t('nav_report_hospital')}
              </Link>
            )}
            {canReview && (
              <Link
                to="/review"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium hover:bg-[#f6f7f5]"
              >
                {t('nav_review')}
              </Link>
            )}
            {canVoice && (
              <Link
                to="/report/voice"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium hover:bg-[#f6f7f5]"
              >
                {t('nav_voice_ai')}
              </Link>
            )}
            {canDossier && (
              <Link
                to="/dossier"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium hover:bg-[#f6f7f5]"
              >
                {t('nav_forensic_dossiers')}
              </Link>
            )}
          </div>

          {isDemoMode && (
            <div className="pt-3 border-t border-[#e4e6e2]">
              <div className="text-xs text-[#646a63] mb-2 font-medium">
                {roleLabelText} (Simulation Mode):
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(DEMO_USERS) as UserRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      handleRoleChange(r);
                      setMobileMenuOpen(false);
                    }}
                    className={`text-left px-2.5 py-2 text-xs rounded-lg border transition-colors ${
                      profile?.role === r
                        ? 'bg-[#2d3f18] text-white font-medium border-[#2d3f18]'
                        : 'bg-white border-[#e4e6e2] text-[#3f453f] hover:bg-[#f6f7f5]'
                    }`}
                  >
                    {r.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>
          )}

          {profile ? (
            <div className="pt-3 border-t border-[#e4e6e2]">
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
            <div className="pt-3 border-t border-[#e4e6e2] flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigate('/login')}
                className="flex-1"
              >
                {t('nav_sign_in')}
              </Button>
              <Button
                variant="brand"
                size="sm"
                onClick={() => navigate('/signup')}
                className="flex-1"
              >
                {t('nav_sign_up')}
              </Button>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
