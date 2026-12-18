import React from 'react';

interface RouteLoaderProps {
  label?: string;
}

/** Quiet, GPU-composited workspace loader replacing generic "Loading module..." text. */
export const RouteLoader: React.FC<RouteLoaderProps> = ({ label = 'Preparing workspace' }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="container-suraksha py-10 sm:py-14 font-body suraksha-enter"
    >
      <div className="max-w-2xl mx-auto flex flex-col items-center justify-center gap-5">
        {/* Compact Suraksha Seal + Dual-Arc Progress Ring */}
        <div className="relative w-14 h-14 flex items-center justify-center">
          <svg
            viewBox="0 0 56 56"
            className="w-14 h-14 animate-spin motion-reduce:animate-none text-[#1d3310]"
            style={{ animationDuration: '950ms' }}
            aria-hidden="true"
          >
            <circle
              cx="28"
              cy="28"
              r="24"
              fill="none"
              stroke="#dadcd2"
              strokeWidth="2.5"
            />
            <path
              d="M28 4 A24 24 0 0 1 52 28"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <img
              src="/suraksha-hand.png"
              alt=""
              width="24"
              height="24"
              className="w-6 h-6 object-contain"
            />
          </div>
        </div>

        <span className="text-sm text-[#586056]">{label}</span>
      </div>
    </div>
  );
};
