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
    default: 'bg-white text-[#141814] border border-[#e4e6e2] p-6 sm:p-8',
    elevated: 'bg-white text-[#141814] border border-[#e4e6e2] shadow-card p-6 sm:p-8',
    'featured-aloe': 'bg-[#2d3f18] text-white p-6 sm:p-8',
    pistachio: 'bg-[#eef3e8] text-[#141814] border border-[#c9d7ba] p-6 sm:p-8',
    cinematic: 'bg-[#141814] text-white p-6 sm:p-8',
    flat: 'bg-white text-[#141814] border border-[#e4e6e2] p-6 sm:p-8',
    emergency: 'bg-[#fdf0f0] border border-[#ebc2c2] text-[#a32424] p-6 sm:p-8',
    informational: 'bg-[#f6f7f5] border border-[#e4e6e2] text-[#141814] p-6 sm:p-8',
    sunlight: 'bg-white border border-[#141814] text-[#141814] p-6 sm:p-8',
    'signature-coral': 'bg-[#2d3f18] text-white p-8 sm:p-10',
    'signature-forest': 'bg-[#2d3f18] text-white p-8 sm:p-10',
    'signature-cream': 'bg-[#f6f7f5] text-[#141814] border border-[#e4e6e2] p-6 sm:p-8',
    'signature-dark': 'bg-[#141814] text-white p-8 sm:p-10',
    'demo-grid': 'bg-white text-[#141814] border border-[#e4e6e2] rounded-xl p-4 sm:p-6',
    tabbed: 'bg-[#f6f7f5] text-[#141814] border border-[#e4e6e2] p-6 sm:p-8',
  };

  const interactiveStyles = interactive
    ? 'hover:border-[#c8ccc5] hover:shadow-card-hover cursor-pointer'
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
