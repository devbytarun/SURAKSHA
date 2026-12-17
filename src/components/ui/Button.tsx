import React, { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant =
  | 'primary'
  | 'brand'
  | 'secondary'
  | 'tertiary'
  | 'secondary-on-dark'
  | 'outline-dark'
  | 'outline-light'
  | 'coral'
  | 'forest'
  | 'aloe'
  | 'rescue'
  | 'critical'
  | 'ghost'
  | 'ghost-dark'
  | 'pill';

export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  className = '',
  disabled,
  ...props
}, ref) => {
  const baseStyles =
    'inline-flex items-center justify-center font-body font-medium select-none whitespace-nowrap cursor-pointer touch-manipulation transition-[background-color,border-color,color,transform,box-shadow] duration-150 ease-[var(--ease-out)] active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d3310] focus-visible:ring-offset-2';

  const variantStyles: Record<ButtonVariant, string> = {
    primary: 'bg-[#141812] text-white shadow-card hover:bg-[#242a21] active:bg-[#0b0e0b]',
    brand: 'bg-[#1d3310] text-white shadow-card hover:bg-[#284417] active:bg-[#14250a]',
    secondary: 'bg-white text-[#141812] border border-[#bfc3b6] shadow-card hover:bg-[#f0efe8] hover:border-[#9fa596] active:bg-[#e7e8df]',
    tertiary: 'bg-transparent text-[#363c34] hover:text-[#141812] hover:bg-[#f0efe8] active:bg-[#e7e8df]',
    'secondary-on-dark': 'bg-white text-[#141812] shadow-card hover:bg-[#f0efe8] active:bg-[#e7e8df]',
    'outline-dark': 'bg-white text-[#141812] border border-[#dadcd2] hover:bg-[#f0efe8]',
    'outline-light': 'bg-white text-[#141812] border border-[#bfc3b6] hover:bg-[#f0efe8]',
    critical: 'bg-[#a32020] text-white shadow-card hover:bg-[#871919] active:bg-[#6e1313]',
    coral: 'bg-[#c25e00] text-white shadow-card hover:bg-[#a64f00]',
    forest: 'bg-[#1d3310] text-white shadow-card hover:bg-[#284417]',
    aloe: 'bg-[#1d3310] text-white shadow-card hover:bg-[#284417]',
    rescue: 'bg-[#141812] text-white shadow-card hover:bg-[#242a21]',
    ghost: 'bg-transparent text-[#363c34] hover:text-[#141812] hover:bg-[#f0efe8]',
    'ghost-dark': 'bg-transparent text-white hover:bg-white/15 active:bg-white/25',
    pill: 'bg-white text-[#141812] border border-[#bfc3b6] rounded-full shadow-card hover:bg-[#f0efe8]',
  };

  const sizeStyles: Record<ButtonSize, string> = {
    sm: 'text-[13px] min-h-[38px] px-3.5 gap-1.5 rounded-[10px]',
    md: 'text-[14px] min-h-[42px] px-4 gap-2 rounded-[10px]',
    lg: 'text-[15px] min-h-[46px] px-5 gap-2.5 rounded-[12px]',
  };

  return (
    <button
      ref={ref}
      disabled={disabled || isLoading}
      className={`${baseStyles} ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
      ) : leftIcon ? (
        <span className="shrink-0">{leftIcon}</span>
      ) : null}
      <span>{children}</span>
      {!isLoading && rightIcon && (
        <span className="shrink-0">{rightIcon}</span>
      )}
    </button>
  );
});

Button.displayName = 'Button';
