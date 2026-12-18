import React from 'react';
import { useI18n } from '../../context/I18nContext.tsx';
import { Languages } from 'lucide-react';

interface LanguageSwitcherProps {
  variant?: 'pill' | 'compact' | 'footer';
  className?: string;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  variant = 'pill',
  className = '',
}) => {
  const { language, setLanguage } = useI18n();

  if (variant === 'compact') {
    return (
      <div
        translate="no"
        className={`inline-flex items-center p-0.5 rounded-full border border-[#e4e6e2] bg-[#f6f7f5] ${className}`}
      >
        <button
          type="button"
          onClick={() => setLanguage('en')}
          className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors duration-150 ${
            language === 'en'
              ? 'bg-white text-[#141814] shadow-card'
              : 'text-[#646a63] hover:text-[#141814]'
          }`}
          aria-pressed={language === 'en'}
        >
          EN
        </button>
        <button
          type="button"
          onClick={() => setLanguage('hi')}
          className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors duration-150 ${
            language === 'hi'
              ? 'bg-white text-[#2d3f18] shadow-card'
              : 'text-[#646a63] hover:text-[#141814]'
          }`}
          aria-pressed={language === 'hi'}
        >
          हिन्दी
        </button>
      </div>
    );
  }

  if (variant === 'footer') {
    return (
      <div
        translate="no"
        className={`inline-flex items-center gap-1.5 p-1 rounded-full border border-[#e4e6e2] bg-white ${className}`}
      >
        <Languages className="w-3.5 h-3.5 text-[#646a63] ml-2 shrink-0" aria-hidden="true" />
        <div className="flex items-center p-0.5 rounded-full bg-[#f6f7f5]">
          <button
            type="button"
            onClick={() => setLanguage('en')}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors duration-150 ${
              language === 'en'
                ? 'bg-white text-[#141814] shadow-card'
                : 'text-[#646a63] hover:text-[#141814]'
            }`}
            aria-pressed={language === 'en'}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLanguage('hi')}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors duration-150 ${
              language === 'hi'
                ? 'bg-white text-[#2d3f18] shadow-card'
                : 'text-[#646a63] hover:text-[#141814]'
            }`}
            aria-pressed={language === 'hi'}
          >
            हिन्दी
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      translate="no"
      className={`inline-flex items-center p-0.5 rounded-full border border-[#e4e6e2] bg-[#f6f7f5] select-none ${className}`}
      role="group"
      aria-label="Language selector"
    >
      <button
        type="button"
        onClick={() => setLanguage('en')}
        className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors duration-150 ${
          language === 'en'
            ? 'bg-white text-[#141814] shadow-card'
            : 'text-[#646a63] hover:text-[#141814]'
        }`}
        aria-pressed={language === 'en'}
        title="Switch to English"
      >
        EN
      </button>

      <button
        type="button"
        onClick={() => setLanguage('hi')}
        className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors duration-150 ${
          language === 'hi'
            ? 'bg-white text-[#2d3f18] shadow-card'
            : 'text-[#646a63] hover:text-[#141814]'
        }`}
        aria-pressed={language === 'hi'}
        title="हिन्दी में बदलें"
      >
        हिन्दी
      </button>
    </div>
  );
};
