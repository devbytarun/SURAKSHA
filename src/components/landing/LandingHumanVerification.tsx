import React from 'react';
import { ShieldCheck, Lock, FileCheck2 } from 'lucide-react';

export const LandingHumanVerification: React.FC = () => {
  const stages = [
    {
      title: 'Candidate Alignment',
      desc: 'Deterministic scoring groups matching records without releasing raw probabilities to families.',
      tag: 'Algorithmic Assist',
    },
    {
      title: 'Minor Protection Lock',
      desc: 'Section 370 IPC safeguard blocks discharge of any person under 18 without verified guardian proof.',
      tag: 'Child Safeguard',
    },
    {
      title: 'Dual-Officer Sign-off',
      desc: 'Camp officer and verification reviewer inspect scars, clothing, and identity proofs side by side.',
      tag: 'Human Review',
    },
    {
      title: 'Tamper-Proof Certificate',
      desc: 'Issues a cryptographic SURAKSHA-SAFE handover token with full custody audit trail.',
      tag: 'Audit Token',
    },
  ];

  return (
    <div className="rounded-2xl bg-white text-[#141814] border border-[#e4e6e2] overflow-hidden font-body">
      <div className="border-b border-[#e4e6e2] bg-[#f6f7f5] px-5 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-[#141814]">
          <ShieldCheck className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" />
          <span>Section 370 IPC Safeguard & Audit Trail</span>
        </div>
        <span className="text-[11px] font-medium text-[#1d5e2c] bg-[#eef6f0] px-2.5 py-0.5 rounded-full border border-[#c3dfc9]">
          Zero Auto-Release
        </span>
      </div>

      <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
        {stages.map((s) => (
          <div key={s.title} className="p-3.5 rounded-xl bg-[#f6f7f5] border border-[#e4e6e2] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#141814]">{s.title}</span>
              <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] px-2 py-0.5 rounded-full">
                {s.tag}
              </span>
            </div>
            <p className="text-xs text-[#646a63] leading-relaxed">{s.desc}</p>
          </div>
        ))}
      </div>

      <div className="px-5 py-3 bg-[#eef3e8] border-t border-[#c9d7ba] flex items-center justify-between gap-3 text-xs text-[#2d3f18]">
        <span className="flex items-center gap-1.5 font-medium">
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
          RBAC Data Quarantine Active
        </span>
        <span className="flex items-center gap-1.5 font-mono text-[11px]">
          <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
          SURAKSHA-SAFE-*
        </span>
      </div>
    </div>
  );
};
