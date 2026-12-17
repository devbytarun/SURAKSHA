import React from 'react';
import { Volume2, Cpu } from 'lucide-react';
import { useI18n } from '../../context/I18nContext.tsx';

export const LandingSignalExtraction: React.FC = () => {
  const { t } = useI18n();

  const structuredClues = [
    { category: 'Gender', extracted: 'Male', tag: 'Normalized' },
    { category: 'Estimated Age', extracted: 'Approx. 28 years (+/- 2 yrs)', tag: 'Tolerance' },
    { category: 'Clothing Recorded', extracted: 'Blue denim jacket, dark trousers', tag: 'Apparel' },
    { category: 'Distinctive Mark', extracted: 'Scar near left eyebrow', tag: 'Primary Clue' },
    { category: 'Evacuation Zone', extracted: 'Riverine bypass camp', tag: 'Location' },
    { category: 'Communication', extracted: 'Non-verbal / shock disoriented', tag: 'Protected' },
  ];

  return (
    <div className="rounded-2xl bg-white text-[#141814] border border-[#e4e6e2] overflow-hidden font-body">
      <div className="border-b border-[#e4e6e2] bg-[#f6f7f5] px-5 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-[#141814]">
          <Cpu className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" />
          <span>Voice & Radio Signal Extraction</span>
        </div>
        <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] px-2.5 py-0.5 rounded-full border border-[#c9d7ba]">
          Offline NLP
        </span>
      </div>

      <div className="p-5 space-y-4">
        <div className="p-4 rounded-xl bg-[#f6f7f5] border border-[#e4e6e2] space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#2d3f18]">
            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('trans_raw_title')}</span>
          </div>
          <p className="text-xs text-[#3f453f] leading-relaxed">
            &ldquo;Ek ladka mila Bhimtal camp ke paas, umar lagbhag 28 saal, blue denim jacket pehni hai, left eyebrow ke paas scar hai.&rdquo;
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {structuredClues.map((clue) => (
            <div key={clue.category} className="p-3 rounded-xl border border-[#e4e6e2] bg-white">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-[#646a63]">{clue.category}</span>
                <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] px-2 py-0.5 rounded-full">
                  {clue.tag}
                </span>
              </div>
              <div className="text-xs font-medium text-[#141814] mt-1">{clue.extracted}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
