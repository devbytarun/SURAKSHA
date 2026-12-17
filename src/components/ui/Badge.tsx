import React from 'react';

export type BadgeVariant =
  | 'brand'
  | 'mint'
  | 'shade'
  | 'dark'
  | 'outline'
  | 'verified'
  | 'pending'
  | 'critical'
  | 'info'
  | 'offline'
  | 'rescue'
  | 'hospital'
  | 'coral'
  | 'forest'
  | 'cream'
  | 'peach';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  icon?: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'shade',
  size = 'md',
  icon,
  className = '',
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center gap-1.5 font-body font-medium rounded-full select-none transition-colors duration-150';

  const variantStyles: Record<BadgeVariant, string> = {
    brand: 'bg-[#ebf1e3] text-[#1d3310] border border-[#b8cca3]',
    mint: 'bg-[#eaf5ec] text-[#175424] border border-[#b6d9be]',
    verified: 'bg-[#eaf5ec] text-[#175424] border border-[#b6d9be]',
    pending: 'bg-[#fef5e7] text-[#8f4f00] border border-[#efc784]',
    critical: 'bg-[#fdf0f0] text-[#a32020] border border-[#e8bcbc]',
    coral: 'bg-[#fef5e7] text-[#9a4600] border border-[#efc784]',
    info: 'bg-[#edf4fb] text-[#1a4b7c] border border-[#bfd4eb]',
    offline: 'bg-[#f0efe8] text-[#586056] border border-[#dadcd2]',
    shade: 'bg-[#f0efe8] text-[#363c34] border border-[#dadcd2]',
    outline: 'bg-white text-[#363c34] border border-[#bfc3b6]',
    dark: 'bg-[#141812] text-white border border-[#141812]',
    rescue: 'bg-[#ebf1e3] text-[#1d3310] border border-[#b8cca3]',
    hospital: 'bg-[#edf4fb] text-[#1a4b7c] border border-[#bfd4eb]',
    forest: 'bg-[#1d3310] text-white border border-[#1d3310]',
    cream: 'bg-[#f6f5f0] text-[#363c34] border border-[#dadcd2]',
    peach: 'bg-[#fef5e7] text-[#8f4f00] border border-[#efc784]',
  };

  const sizeStyles = {
    sm: 'text-[12px] leading-none py-1 px-2.5',
    md: 'text-[13px] leading-none py-1.5 px-3',
  };

  return (
    <span
      className={`${baseStyles} ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      {...props}
    >
      {icon && <span className="shrink-0 inline-flex items-center">{icon}</span>}
      <span className="inline-flex items-center gap-1.5">{children}</span>
    </span>
  );
};
