import React, { useState } from 'react';
import { Zap, FastForward, CheckCircle2, Sparkles } from 'lucide-react';
import { Button } from '../ui/Button.tsx';
import { DEMO_PRESETS, DemoPresetKey } from '../../data/demoPresets.ts';

interface DemoAutoFillBarProps {
  onFill: (key: DemoPresetKey) => void;
  onFillAndFastForward?: (key: DemoPresetKey) => void;
  formType: 'family' | 'found' | 'hospital' | 'voice';
  currentStep?: number;
  totalSteps?: number;
}

export const DemoAutoFillBar: React.FC<DemoAutoFillBarProps> = ({
  onFill,
  onFillAndFastForward,
  formType,
  currentStep = 0,
  totalSteps = 5,
}) => {
  const [selectedKey, setSelectedKey] = useState<DemoPresetKey>('aarav_child');
  const [filledFeedback, setFilledFeedback] = useState<string | null>(null);

  const activePreset = DEMO_PRESETS[selectedKey];

  const handleApply = (fastForward = false) => {
    if (fastForward && onFillAndFastForward) {
      onFillAndFastForward(selectedKey);
    } else {
      onFill(selectedKey);
    }

    setFilledFeedback(`Loaded: ${activePreset.shortName}`);
    setTimeout(() => {
      setFilledFeedback(null);
    }, 4000);
  };

  const formTypeLabels: Record<string, string> = {
    family: 'Missing Person Report',
    found: 'Rescued Survivor Intake',
    hospital: 'Trauma Ward Registry',
    voice: 'Voice / Radio Parser',
  };

  return (
    <div className="bg-[#eef3e8] border border-[#c9d7ba] rounded-2xl p-4 space-y-3 mb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#2d3f18] text-white flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-[#141814]">
                Simulation Demo Mode
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-white text-[#2d3f18] border border-[#c9d7ba]">
                {formTypeLabels[formType] || 'Intake Form'}
              </span>
            </div>
            <p className="text-xs text-[#3f453f] mt-0.5">
              Populate realistic coordinated disaster case details for evaluation.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-stretch sm:self-auto">
          <label htmlFor={`demo-preset-${formType}`} className="sr-only">
            Select demo preset
          </label>
          <select
            id={`demo-preset-${formType}`}
            value={selectedKey}
            onChange={(e) => setSelectedKey(e.target.value as DemoPresetKey)}
            className="w-full sm:w-auto h-9 px-3 text-xs font-medium text-[#141814] bg-white border border-[#c9d7ba] rounded-xl cursor-pointer"
          >
            <option value="aarav_child">Aarav Sharma (Child, 6) - Alaknanda Flood</option>
            <option value="veer_adult">Veer Kumar (Adult, 24) - Bhimtal Landslide</option>
          </select>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2.5 border-t border-[#c9d7ba]">
        <div className="flex items-center gap-2 text-xs text-[#3f453f]">
          {filledFeedback ? (
            <span className="flex items-center gap-1.5 font-medium text-[#1d5e2c] bg-[#eef6f0] px-2.5 py-1 rounded-lg border border-[#c3dfc9]">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              {filledFeedback} (Ready to proceed)
            </span>
          ) : (
            <span>
              Scenario: <strong className="text-[#141814] font-medium">{activePreset.description}</strong>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="brand"
            size="sm"
            onClick={() => handleApply(false)}
            leftIcon={<Sparkles className="w-3.5 h-3.5" />}
            className="flex-1 sm:flex-initial"
          >
            Auto-Fill Demo Details
          </Button>

          {onFillAndFastForward && currentStep < totalSteps - 1 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => handleApply(true)}
              leftIcon={<FastForward className="w-3.5 h-3.5 text-[#2d3f18]" />}
              className="flex-1 sm:flex-initial"
              title="Auto-fills all fields and skips directly to final review step"
            >
              Fill & Skip to Review
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
