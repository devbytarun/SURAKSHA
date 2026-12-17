import React, { forwardRef } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(({
  label,
  error,
  helperText,
  leftIcon,
  rightIcon,
  className = '',
  id,
  disabled,
  ...props
}, ref) => {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className="w-full space-y-1.5 text-left font-body">
      {label && (
        <label
          htmlFor={inputId}
          className="block type-label text-[#363c34]"
        >
          {label}
        </label>
      )}

      <div className="relative flex items-center">
        {leftIcon && (
          <div className="absolute left-3.5 text-[#586056] pointer-events-none flex items-center justify-center">
            {leftIcon}
          </div>
        )}

        <input
          ref={ref}
          id={inputId}
          disabled={disabled}
          className={`w-full min-h-[42px] px-3.5 py-2 text-[15px] font-normal text-[#141812] bg-white border rounded-[10px] transition-[border-color,box-shadow] duration-150 ease-[var(--ease-out)] placeholder:text-[#7c8479] disabled:bg-[#f0efe8] disabled:text-[#7c8479] disabled:cursor-not-allowed ${
            leftIcon ? '!pl-10' : ''
          } ${
            rightIcon ? '!pr-10' : ''
          } ${
            error
              ? 'border-[#e8bcbc] focus-visible:border-[#a32020] focus-visible:ring-2 focus-visible:ring-[#a32020]/20'
              : 'border-[#dadcd2] hover:border-[#bfc3b6] focus-visible:border-[#1d3310] focus-visible:ring-2 focus-visible:ring-[#1d3310]/20'
          } ${className}`}
          {...props}
        />

        {rightIcon && (
          <div className="absolute right-3.5 text-[#646a63] flex items-center justify-center">
            {rightIcon}
          </div>
        )}
      </div>

      {error ? (
        <p className="text-xs text-[#a32424] font-medium">{error}</p>
      ) : helperText ? (
        <p className="text-xs text-[#646a63]">{helperText}</p>
      ) : null}
    </div>
  );
});

Input.displayName = 'Input';
