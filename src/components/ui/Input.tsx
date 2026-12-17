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
          className="block text-xs font-medium text-[#3f453f]"
        >
          {label}
        </label>
      )}

      <div className="relative flex items-center">
        {leftIcon && (
          <div className="absolute left-3.5 text-[#646a63] pointer-events-none flex items-center justify-center">
            {leftIcon}
          </div>
        )}

        <input
          ref={ref}
          id={inputId}
          disabled={disabled}
          className={`w-full min-h-[42px] px-3.5 py-2 text-sm font-normal text-[#141814] bg-white border rounded-[10px] transition-[border-color,box-shadow] duration-150 ease-[var(--ease-out)] outline-none placeholder:text-[#8d938b] disabled:bg-[#f6f7f5] disabled:text-[#8d938b] disabled:cursor-not-allowed ${
            leftIcon ? '!pl-10' : ''
          } ${
            rightIcon ? '!pr-10' : ''
          } ${
            error
              ? 'border-[#ebc2c2] focus-visible:border-[#a32424] focus-visible:ring-2 focus-visible:ring-[#a32424]/15'
              : 'border-[#e4e6e2] hover:border-[#c8ccc5] focus-visible:border-[#2d3f18] focus-visible:ring-2 focus-visible:ring-[#2d3f18]/15'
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
