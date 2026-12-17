import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, PhoneCall, AlertTriangle, Radio } from 'lucide-react';
import { useI18n } from '../../context/I18nContext.tsx';
import { LanguageSwitcher } from '../common/LanguageSwitcher.tsx';

export const Footer: React.FC = () => {
  const { t, language } = useI18n();

  return (
    <footer className="mt-auto bg-[#f0efe8] text-[#363c34] border-t border-[#dadcd2] py-14 w-full overflow-x-clip">
      <div className="container-suraksha">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-10">
          {/* Brand & Mission (single crisp wordmark, no duplicate Suraksha label) */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5" translate="no">
              <img src="/suraksha-hand.png" alt="" width="24" height="24" className="w-6 h-6 shrink-0 object-contain" />
              <span className="font-brand text-lg font-semibold text-[#141812]">
                {language === 'hi' ? 'सुरक्षा' : 'Suraksha'}
              </span>
            </div>
            <p className="text-[14px] leading-relaxed text-[#363c34]">
              {t('footer_tagline')}
            </p>
            <div className="flex items-start gap-2 text-[13px] pt-1 text-[#1d3310]">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{t('footer_disclaimer')}</span>
            </div>
          </div>

          {/* National Emergency Desks */}
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-[#141814] flex items-center gap-1.5">
              <PhoneCall className="w-3.5 h-3.5 text-[#2d3f18]" aria-hidden="true" />
              {t('footer_emergency_contacts')}
            </h4>
            <div className="space-y-1.5 text-xs">
              {[
                { label: 'NDRF Control Room', num: '1078' },
                { label: 'National Emergency', num: '112' },
                { label: 'Medical Ambulance', num: '108' },
                { label: 'Childline Distress', num: '1098' },
              ].map((item) => (
                <div
                  key={item.num}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-white border border-[#e4e6e2]"
                >
                  <span className="font-medium text-[#141814]">{item.label}</span>
                  <span className="font-mono font-semibold text-[#2d3f18] tabular-nums">{item.num}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Operational Portals */}
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-[#141814]">
              {t('footer_quick_links')}
            </h4>
            <ul className="space-y-2 text-xs text-[#3f453f]">
              <li>
                <Link to="/disasters" className="font-medium text-[#141814] hover:text-[#2d3f18] hover:underline">
                  Disasters & Relief Needs:
                </Link>{' '}
                Active sectors, camps, and resource requirements.
              </li>
              <li>
                <Link to="/volunteer" className="font-medium text-[#141814] hover:text-[#2d3f18] hover:underline">
                  Volunteer Network:
                </Link>{' '}
                Field relief teams and city-based remote desks.
              </li>
              <li>
                <Link to="/ngo" className="font-medium text-[#141814] hover:text-[#2d3f18] hover:underline">
                  NGO & Hospital Intake:
                </Link>{' '}
                Verified skills, triage tracking, and supply confirmation.
              </li>
              <li>
                <Link to="/command" className="font-medium text-[#141814] hover:text-[#2d3f18] hover:underline">
                  Command & CSR Ledger:
                </Link>{' '}
                Reunification audits and <Link to="/csr" className="underline hover:text-[#2d3f18]">CSR impact provenance</Link>.
              </li>
            </ul>
          </div>

          {/* Bilingual Access */}
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-[#141814] flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-[#2d3f18]" aria-hidden="true" />
              Bilingual Language Access
            </h4>
            <p className="text-xs text-[#646a63] leading-relaxed">
              Suraksha operates in Hindi and English with instant switching for families, relief camps, and command desks.
            </p>
            <div className="pt-1">
              <LanguageSwitcher variant="footer" />
            </div>
            <div className="p-3 rounded-xl border border-[#ebd4a4] bg-[#fdf6e7] text-[11px] text-[#855200] leading-relaxed flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{t('notice_banner_desc')}</span>
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-[#e4e6e2] flex flex-col sm:flex-row items-center justify-between text-xs text-[#646a63] gap-3">
          <div>{t('footer_copyright')}</div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-white text-[#141814] border border-[#e4e6e2]">
              Suraksha Operations
            </span>
            <span className="text-[#3f453f]">NDMA / CDAC Operational Alignment</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
