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
    brand: 'bg-[#eef3e8] text-[#2d3f18] border border-[#c9d7ba]',
    mint: 'bg-[#eef6f0] text-[#1d5e2c] border border-[#c3dfc9]',
    verified: 'bg-[#eef6f0] text-[#1d5e2c] border border-[#c3dfc9]',
    pending: 'bg-[#fdf6e7] text-[#855200] border border-[#ebd4a4]',
    critical: 'bg-[#fdf0f0] text-[#a32424] border border-[#ebc2c2]',
    coral: 'bg-[#eef3e8] text-[#2d3f18] border border-[#c9d7ba]',
    info: 'bg-[#eef4fb] text-[#1c4f82] border border-[#c3d6ec]',
    offline: 'bg-[#f6f7f5] text-[#646a63] border border-[#e4e6e2]',
    shade: 'bg-[#f6f7f5] text-[#3f453f] border border-[#e4e6e2]',
    outline: 'bg-white text-[#3f453f] border border-[#e4e6e2]',
    dark: 'bg-[#141814] text-white border border-[#141814]',
    rescue: 'bg-[#eef3e8] text-[#2d3f18] border border-[#c9d7ba]',
    hospital: 'bg-[#eef4fb] text-[#1c4f82] border border-[#c3d6ec]',
    forest: 'bg-[#2d3f18] text-white border border-[#2d3f18]',
    cream: 'bg-[#f6f7f5] text-[#3f453f] border border-[#e4e6e2]',
    peach: 'bg-[#fdf6e7] text-[#855200] border border-[#ebd4a4]',
  };

  const sizeStyles = {
    sm: 'text-[11px] py-0.5 px-2.5',
    md: 'text-xs py-1 px-3',
  };

  return (
    <span
      className={`${baseStyles} ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      {...props}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
};
