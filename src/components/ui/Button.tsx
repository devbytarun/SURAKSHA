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
    'inline-flex items-center justify-center font-body font-medium select-none whitespace-nowrap cursor-pointer touch-manipulation transition-[background-color,border-color,color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2d3f18] focus-visible:ring-offset-2';

  const variantStyles: Record<ButtonVariant, string> = {
    primary: 'bg-[#141814] text-white hover:bg-[#252b25] active:bg-[#0b0e0b]',
    brand: 'bg-[#2d3f18] text-white hover:bg-[#233212] active:bg-[#1a260d]',
    secondary: 'bg-white text-[#141814] border border-[#e4e6e2] hover:bg-[#f6f7f5] hover:border-[#c8ccc5] active:bg-[#eceeed]',
    tertiary: 'bg-transparent text-[#3f453f] hover:text-[#141814] hover:bg-[#f6f7f5] active:bg-[#eceeed]',
    'secondary-on-dark': 'bg-white text-[#141814] hover:bg-[#f6f7f5] active:bg-[#eceeed]',
    'outline-dark': 'bg-white text-[#141814] hover:bg-[#f6f7f5] active:bg-[#eceeed]',
    'outline-light': 'bg-white text-[#141814] border border-[#e4e6e2] hover:bg-[#f6f7f5] hover:border-[#c8ccc5]',
    critical: 'bg-[#a32424] text-white hover:bg-[#881d1d] active:bg-[#701616]',
    coral: 'bg-[#2d3f18] text-white hover:bg-[#233212]',
    forest: 'bg-[#2d3f18] text-white hover:bg-[#233212]',
    aloe: 'bg-[#2d3f18] text-white hover:bg-[#233212]',
    rescue: 'bg-[#141814] text-white hover:bg-[#252b25]',
    ghost: 'bg-transparent text-[#3f453f] hover:text-[#141814] hover:bg-[#f6f7f5]',
    'ghost-dark': 'bg-transparent text-white hover:bg-white/10 active:bg-white/20',
    pill: 'bg-white text-[#141814] border border-[#e4e6e2] rounded-full hover:bg-[#f6f7f5] hover:border-[#c8ccc5]',
  };

  const sizeStyles: Record<ButtonSize, string> = {
    sm: 'text-xs h-9 px-3.5 gap-1.5 rounded-[10px]',
    md: 'text-sm h-10 px-4 gap-2 rounded-[10px]',
    lg: 'text-sm h-11 px-5 gap-2.5 rounded-[12px]',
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
