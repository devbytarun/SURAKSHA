import React from 'react';
import { GitCompare, UserCheck } from 'lucide-react';
import { useI18n } from '../../context/I18nContext.tsx';

export const LandingReconciliationVisual: React.FC = () => {
  const { t } = useI18n();

  const signals = [
    {
      label: 'Age Proximity',
      detail: '28 yrs vs 27 yrs (within tolerance)',
      status: 'Aligned',
      statusClass: 'text-[#1d5e2c] bg-[#eef6f0] border-[#c3dfc9]',
    },
    {
      label: 'Clothing Clues',
      detail: 'Blue denim jacket on both records',
      status: 'Aligned',
      statusClass: 'text-[#1d5e2c] bg-[#eef6f0] border-[#c3dfc9]',
    },
    {
      label: 'Distinctive Mark',
      detail: 'Left eyebrow scar noted in triage',
      status: 'Aligned',
      statusClass: 'text-[#1d5e2c] bg-[#eef6f0] border-[#c3dfc9]',
    },
    {
      label: 'Location Zone',
      detail: 'Riverine sector correlated with camp',
      status: 'Correlated',
      statusClass: 'text-[#2d3f18] bg-[#eef3e8] border-[#c9d7ba]',
    },
    {
      label: 'Clinical Data',
      detail: 'Family record incomplete vs camp log',
      status: 'Data Gap',
      statusClass: 'text-[#646a63] bg-[#f6f7f5] border-[#e4e6e2]',
    },
  ];

  return (
    <div className="rounded-2xl bg-white text-[#141814] border border-[#e4e6e2] overflow-hidden font-body">
      <div className="border-b border-[#e4e6e2] bg-[#f6f7f5] px-5 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-[#141814]">
          <GitCompare className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" />
          <span>{t('dossier_title')}</span>
        </div>
        <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] px-2.5 py-0.5 rounded-full border border-[#c9d7ba]">
          Simulation Example
        </span>
      </div>

      <div className="p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl bg-[#f6f7f5] border border-[#e4e6e2] space-y-1">
            <div className="text-[11px] font-medium text-[#646a63]">{t('dossier_source_a')}</div>
            <div className="text-sm font-medium text-[#141814]">Missing Person Report</div>
            <div className="text-xs text-[#646a63]">Approx. 28 yrs · Male · Family Desk</div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#eef3e8] border border-[#c9d7ba] space-y-1">
            <div className="text-[11px] font-medium text-[#2d3f18]">{t('dossier_source_b')}</div>
            <div className="text-sm font-medium text-[#141814]">Rescue Shelter Arrival</div>
            <div className="text-xs text-[#3f453f]">Approx. 27 yrs · Male · Camp Intake</div>
          </div>
        </div>

        <div className="divide-y divide-[#e4e6e2] border border-[#e4e6e2] rounded-xl">
          {signals.map((s) => (
            <div key={s.label} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <div className="font-medium text-[#141814]">{s.label}</div>
                <div className="text-[#646a63] truncate">{s.detail}</div>
              </div>
              <span className={`shrink-0 text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${s.statusClass}`}>
                {s.status}
              </span>
            </div>
          ))}
        </div>

        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#f6f7f5] border border-[#e4e6e2] text-xs text-[#3f453f]">
          <UserCheck className="w-4 h-4 text-[#2d3f18] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <span className="font-semibold text-[#141814]">{t('dossier_signoff_title')}: </span>
            <span>{t('dossier_signoff_desc')}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
