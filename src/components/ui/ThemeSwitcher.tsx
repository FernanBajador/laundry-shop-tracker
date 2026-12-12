import { LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { Moon, Sparkles } from 'lucide-react';
import { useTheme, type ThemeMode } from '../../context/ThemeContext';

const THEME_OPTIONS: ReadonlyArray<{
  mode: ThemeMode;
  label: string;
  title: string;
  icon: typeof Sparkles;
}> = [
  {
    mode: 'glass',
    label: 'Glass',
    title: 'Glass Mode',
    icon: Sparkles,
  },
  {
    mode: 'dark',
    label: 'Dark',
    title: 'Dark Mode',
    icon: Moon,
  },
];

const SWITCHER_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 28,
};

interface ThemeSwitcherProps {
  layoutId?: string;
  showLabels?: boolean;
  className?: string;
}

export default function ThemeSwitcher({
  layoutId = 'theme-switcher-pill',
  showLabels = false,
  className = '',
}: ThemeSwitcherProps) {
  const { theme, setTheme } = useTheme();
  const prefersReducedMotion = useReducedMotion();

  const isDark = theme === 'dark';

  return (
    <LayoutGroup id={`group-${layoutId}`}>
      <div
        role="radiogroup"
        aria-label="Theme mode"
        className={`inline-flex shrink-0 items-center gap-0.5 rounded-full border p-1 transition-colors ${
          isDark
            ? 'border-white/10 bg-[#0B0F17]/80 shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)]'
            : 'border-white/80 bg-slate-200/70 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)]'
        } ${className}`}
      >
        {THEME_OPTIONS.map((option) => {
          const Icon = option.icon;
          const isActive = theme === option.mode;

          return (
            <button
              key={option.mode}
              type="button"
              role="radio"
              aria-checked={isActive}
              aria-label={`${option.label} theme`}
              title={option.title}
              onClick={() => setTheme(option.mode)}
              className={`relative inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full transition-colors active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/40 ${
                showLabels ? 'flex-1 px-3 py-1.5 text-xs font-semibold' : 'h-7 w-7'
              } ${
                isActive
                  ? isDark
                    ? 'text-[#0A84FF]'
                    : 'text-[#007AFF]'
                  : isDark
                    ? 'text-[#94A3B8] hover:text-[#F5F5F7]'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId={layoutId}
                  transition={
                    prefersReducedMotion ? { duration: 0 } : SWITCHER_SPRING
                  }
                  className={`absolute inset-0 rounded-full ${
                    isDark
                      ? 'bg-[#242E42] shadow-[0_2px_10px_rgba(0,0,0,0.45)] ring-1 ring-white/12'
                      : 'bg-white shadow-sm ring-1 ring-black/[0.04]'
                  }`}
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {showLabels && <span>{option.label}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}
