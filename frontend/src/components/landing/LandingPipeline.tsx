import React from 'react';
import {
  FileText,
  Cpu,
  GitMerge,
  ShieldCheck,
  HeartHandshake,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';

export const LandingPipeline: React.FC = () => {
  const steps = [
    {
      step: '01',
      tag: 'Intake',
      title: 'Raw Information',
      desc: 'Fragmented reports arrive from family hotlines, shelter logs, and emergency medical admissions.',
      icon: FileText,
    },
    {
      step: '02',
      tag: 'Structure',
      title: 'Signal Extraction',
      desc: 'Multilingual NLP transforms unstructured transcripts into normalized physical attributes.',
      icon: Cpu,
    },
    {
      step: '03',
      tag: 'Reconcile',
      title: 'Signal Convergence',
      desc: 'Deterministic matching correlates scars, clothing clues, and locations across separate databases.',
      icon: GitMerge,
    },
    {
      step: '04',
      tag: 'Verify',
      title: 'Human Audit',
      desc: 'Officers inspect evidence side by side, enforce child protection protocols, and resolve conflicts.',
      icon: ShieldCheck,
    },
    {
      step: '05',
      tag: 'Reunite',
      title: 'Confirmed Identity',
      desc: 'Handover protocol is signed, next of kin are notified securely, and family reunion is completed.',
      icon: HeartHandshake,
    },
  ];

  return (
    <div className="w-full space-y-6 font-body">
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {steps.map((item, idx) => {
          const Icon = item.icon;
          const isLast = idx === steps.length - 1;

          return (
            <div
              key={item.step}
              className="p-5 rounded-2xl bg-white border border-[#e4e6e2] shadow-card flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="w-9 h-9 rounded-xl flex items-center justify-center border border-[#c9d7ba] bg-[#eef3e8] text-[#2d3f18]">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-xs font-medium text-[#8d938b] tabular-nums">
                    {item.step}
                  </span>
                </div>

                <div>
                  <div className="text-xs font-medium text-[#2d3f18]">{item.tag}</div>
                  <h3 className="font-medium text-base text-[#141814] mt-0.5">{item.title}</h3>
                </div>

                <p className="text-xs text-[#646a63] leading-relaxed">{item.desc}</p>
              </div>

              <div className="pt-2 border-t border-[#e4e6e2] flex items-center justify-between text-xs text-[#646a63]">
                <span>Phase {item.step}</span>
                {!isLast ? (
                  <ArrowRight className="w-3.5 h-3.5 text-[#2d3f18]" aria-hidden="true" />
                ) : (
                  <span className="text-[#1d5e2c] font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Complete
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
