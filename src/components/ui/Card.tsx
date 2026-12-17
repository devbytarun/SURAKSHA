import React from 'react';

export type CardVariant =
  | 'default'
  | 'elevated'
  | 'featured-aloe'
  | 'pistachio'
  | 'cinematic'
  | 'flat'
  | 'emergency'
  | 'informational'
  | 'sunlight'
  | 'signature-coral'
  | 'signature-forest'
  | 'signature-cream'
  | 'signature-dark'
  | 'demo-grid'
  | 'tabbed';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  interactive?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  variant = 'default',
  interactive = false,
  className = '',
  ...props
}) => {
  const baseStyles =
    'rounded-2xl transition-[border-color,background-color,box-shadow] duration-200 ease-[var(--ease-out)] font-body';

  const variantStyles: Record<CardVariant, string> = {
    default: 'bg-white text-[#141812] border border-[#dadcd2] shadow-card p-5 sm:p-6',
    elevated: 'bg-white text-[#141812] shadow-card-hover p-5 sm:p-6',
    'featured-aloe': 'bg-[#1d3310] text-white shadow-card p-5 sm:p-6',
    pistachio: 'bg-[#ebf1e3] text-[#141812] border border-[#b8cca3] p-5 sm:p-6',
    cinematic: 'bg-[#141812] text-white p-5 sm:p-6',
    flat: 'bg-white text-[#141812] border border-[#dadcd2] p-5 sm:p-6',
    emergency: 'bg-[#fdf0f0] border border-[#e8bcbc] text-[#a32020] p-5 sm:p-6',
    informational: 'bg-[#f0efe8] border border-[#dadcd2] text-[#141812] p-5 sm:p-6',
    sunlight: 'bg-white border-2 border-[#141812] text-[#141812] p-5 sm:p-6',
    'signature-coral': 'bg-[#1d3310] text-white p-6 sm:p-8',
    'signature-forest': 'bg-[#1d3310] text-white p-6 sm:p-8',
    'signature-cream': 'bg-[#f0efe8] text-[#141812] border border-[#dadcd2] p-5 sm:p-6',
    'signature-dark': 'bg-[#141812] text-white p-6 sm:p-8',
    'demo-grid': 'bg-white text-[#141812] border border-[#dadcd2] rounded-xl p-4 sm:p-5',
    tabbed: 'bg-[#f0efe8] text-[#141812] border border-[#dadcd2] p-5 sm:p-6',
  };

  const interactiveStyles = interactive
    ? 'suraksha-card-interactive cursor-pointer'
    : '';

  return (
    <div
      className={`${baseStyles} ${variantStyles[variant]} ${interactiveStyles} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
