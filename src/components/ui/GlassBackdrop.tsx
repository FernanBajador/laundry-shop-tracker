import { useLocation } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';

const HERO_RIBBON_SRC = `${import.meta.env.BASE_URL}images/hero-ribbon.png`;

/**
 * Fixed ambient Apple Liquid Glass backdrop for all inner application routes.
 * Skipped on "/" so LandingPage preserves its own pinned scroll ribbon and hero layout.
 */
export default function GlassBackdrop() {
  const { pathname } = useLocation();
  const { theme } = useTheme();

  if (pathname === '/') {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      data-testid="glass-backdrop"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none print:hidden"
    >
      {theme === 'glass' ? (
        <>
          {/* Soft Light-Ice Base Canvas */}
          <div className="absolute inset-0 bg-gradient-to-br from-[#F1F6FE] via-[#F7FAFF] to-[#EEF5FC]" />

          {/* Top-Left: Soft Apple Sky Blue Glow */}
          <div
            className="glass-orb-drift-a absolute -top-28 -left-20 h-[560px] w-[660px] rounded-full opacity-45 blur-[100px]"
            style={{
              background:
                'radial-gradient(circle, #38BDF8 0%, #60A5FA 52%, transparent 76%)',
            }}
          />

          {/* Top-Right / Upper-Right: Fresh Luminous Aqua Cyan Glow */}
          <div
            className="glass-orb-drift-b absolute -top-24 -right-16 h-[580px] w-[660px] rounded-full opacity-40 blur-[110px]"
            style={{
              background:
                'radial-gradient(circle, #22D3EE 0%, #67E8F9 50%, transparent 76%)',
            }}
          />

          {/* Mid-Right / Lower-Right: Gentle Periwinkle Lavender Glow */}
          <div
            className="glass-orb-drift-a absolute top-[28%] -right-20 h-[580px] w-[600px] rounded-full opacity-35 blur-[115px]"
            style={{
              background:
                'radial-gradient(circle, #818CF8 0%, #A5B4FC 52%, transparent 76%)',
            }}
          />

          {/* Lower-Left: Soft Ice Blue Glow */}
          <div
            className="glass-orb-drift-b absolute -bottom-24 -left-16 h-[520px] w-[600px] rounded-full opacity-32 blur-[105px]"
            style={{
              background:
                'radial-gradient(circle, #93C5FD 0%, #BFDBFE 52%, transparent 76%)',
            }}
          />

          {/* Ultra-Subtle Micro-Dot Texture */}
          <div
            className="absolute inset-0"
            style={{
              backgroundImage:
                'radial-gradient(rgba(15, 23, 42, 0.055) 1px, transparent 1px)',
              backgroundSize: '22px 22px',
            }}
          />

          {/* Fixed Lower-Half Diffused Satin Ribbon Refracting Behind Cards */}
          <img
            src={HERO_RIBBON_SRC}
            alt=""
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-auto w-full object-cover opacity-30 blur-[2px] sm:opacity-55 sm:blur-[1.5px]"
          />
        </>
      ) : (
        <>
          {/* Deep Obsidian-Navy Canvas */}
          <div className="absolute inset-0 bg-[#060B16]" />

          {/* Top-Left: Subtle Deep Sapphire Orb */}
          <div
            className="glass-orb-drift-a absolute -top-36 -left-24 h-[560px] w-[580px] rounded-full opacity-18 blur-[120px]"
            style={{
              background:
                'radial-gradient(circle, #0A84FF 0%, #1D4ED8 55%, transparent 78%)',
            }}
          />

          {/* Upper-Right: Subtle Teal-Sky Orb */}
          <div
            className="glass-orb-drift-b absolute -top-24 -right-24 h-[540px] w-[560px] rounded-full opacity-14 blur-[120px]"
            style={{
              background:
                'radial-gradient(circle, #38BDF8 0%, #0284C7 52%, transparent 78%)',
            }}
          />

          {/* Mid-Right: Subtle Indigo Depth Orb */}
          <div
            className="glass-orb-drift-a absolute top-[34%] -right-24 h-[520px] w-[520px] rounded-full opacity-14 blur-[120px]"
            style={{
              background:
                'radial-gradient(circle, #6366F1 0%, #4338CA 52%, transparent 78%)',
            }}
          />

          {/* Subtle Dark Micro-Dot Grid */}
          <div
            className="absolute inset-0"
            style={{
              backgroundImage:
                'radial-gradient(rgba(148, 163, 184, 0.06) 1px, transparent 1px)',
              backgroundSize: '22px 22px',
            }}
          />

          {/* Subtle Diffused Lower Satin Ribbon */}
          <img
            src={HERO_RIBBON_SRC}
            alt=""
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-auto w-full object-cover opacity-12 brightness-75 blur-[2px] mix-blend-screen sm:opacity-20"
          />
        </>
      )}
    </div>
  );
}
