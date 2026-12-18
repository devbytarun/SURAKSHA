import React from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { Button } from '../ui/Button.tsx';
import { Badge } from '../ui/Badge.tsx';

export interface FormStep {
  id: string;
  title: string;
  subtitle?: string;
}

interface FormStepWrapperProps {
  steps: FormStep[];
  currentStep: number;
  onPrev: () => void;
  onNext: () => void;
  onSubmit?: () => void;
  isSubmitting?: boolean;
  canNext?: boolean;
  children: React.ReactNode;
  badgeText?: string;
  badgeColor?: 'emerald' | 'blue' | 'purple';
}

export const FormStepWrapper: React.FC<FormStepWrapperProps> = ({
  steps,
  currentStep,
  onPrev,
  onNext,
  onSubmit,
  isSubmitting = false,
  canNext = true,
  children,
  badgeText,
}) => {
  const isFirst = currentStep === 0;
  const isLast = currentStep === steps.length - 1;

  const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isLast) {
      onSubmit?.();
    } else if (canNext) {
      onNext();
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 font-body">
      <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-8 shadow-card space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#e4e6e2] pb-5">
          <div>
            {badgeText && (
              <Badge variant="brand" size="sm">
                {badgeText}
              </Badge>
            )}
            <h1 className="font-display text-2xl font-medium text-[#141814] tracking-[-0.02em] mt-2">
              {steps[currentStep].title}
            </h1>
            {steps[currentStep].subtitle && (
              <p className="text-xs text-[#646a63] mt-1">
                {steps[currentStep].subtitle}
              </p>
            )}
          </div>
          <div className="text-xs font-medium text-[#646a63] tabular-nums shrink-0">
            Step <span className="text-[#141814] font-semibold">{currentStep + 1}</span> of {steps.length}
          </div>
        </div>

        <div className="space-y-3">
          <div className="w-full bg-[#f6f7f5] h-2 rounded-full overflow-hidden border border-[#e4e6e2]">
            <div
              className="h-full bg-[#2d3f18] transition-[width] duration-300 ease-[var(--ease-out)]"
              style={{ width: `${((currentStep + 1) / steps.length) * 100}%` }}
            />
          </div>

          <div className="hidden sm:flex justify-between gap-2 text-xs font-medium text-[#646a63] pt-1">
            {steps.map((step, idx) => (
              <div
                key={step.id}
                className={`flex items-center gap-1.5 min-w-0 ${
                  idx === currentStep
                    ? 'text-[#2d3f18] font-semibold'
                    : idx < currentStep
                    ? 'text-[#141814]'
                    : 'text-[#8d938b]'
                }`}
              >
                {idx < currentStep ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#1d5e2c] shrink-0" aria-hidden="true" />
                ) : (
                  <span
                    className={`w-4 h-4 rounded-full border text-[10px] flex items-center justify-center shrink-0 tabular-nums ${
                      idx === currentStep
                        ? 'border-[#2d3f18] bg-[#eef3e8] text-[#2d3f18] font-semibold'
                        : 'border-[#c8ccc5] text-[#8d938b]'
                    }`}
                  >
                    {idx + 1}
                  </span>
                )}
                <span className="truncate">{step.title}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <form onSubmit={handleFormSubmit} className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-8 shadow-card">
        {children}

        <div className="mt-8 pt-6 border-t border-[#e4e6e2] flex items-center justify-between gap-4">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={onPrev}
            disabled={isFirst}
            leftIcon={<ArrowLeft className="w-4 h-4" />}
          >
            Previous
          </Button>

          {!isLast ? (
            <Button
              type="submit"
              variant="brand"
              size="md"
              disabled={!canNext}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              Continue
            </Button>
          ) : (
            <Button
              type="submit"
              variant="brand"
              size="md"
              isLoading={isSubmitting}
              leftIcon={<ShieldCheck className="w-4 h-4" />}
            >
              Submit Official Report
            </Button>
          )}
        </div>
      </form>
    </div>
  );
};
