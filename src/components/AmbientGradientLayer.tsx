import type { UiGradientStyle, UiThemePreset } from '../types';
import { getGradientOrbs } from '../utils/themes';

interface AmbientGradientLayerProps {
  enabled: boolean;
  wallpaperEnabled: boolean;
  gradientStyle: UiGradientStyle;
  themePreset: UiThemePreset;
  dark: boolean;
}

export function AmbientGradientLayer({
  enabled,
  wallpaperEnabled,
  gradientStyle,
  themePreset,
  dark,
}: AmbientGradientLayerProps) {
  if (!enabled || wallpaperEnabled) return null;

  const [orb1, orb2, orb3, orb4] = getGradientOrbs(gradientStyle, themePreset, dark);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-20 pointer-events-none overflow-hidden transition-colors duration-500"
      style={{ backgroundColor: 'var(--bg-paper)' }}
    >
      <div
        className="ambient-orb-1 absolute -top-28 -left-24 w-[62vw] max-w-[780px] aspect-square rounded-full blur-[70px] sm:blur-[95px]"
        style={{ background: `radial-gradient(circle, ${orb1} 0%, transparent 72%)` }}
      />
      <div
        className="ambient-orb-2 absolute -top-20 -right-24 w-[58vw] max-w-[740px] aspect-square rounded-full blur-[70px] sm:blur-[95px]"
        style={{ background: `radial-gradient(circle, ${orb2} 0%, transparent 72%)` }}
      />
      <div
        className="ambient-orb-3 absolute -bottom-32 left-[12%] w-[60vw] max-w-[760px] aspect-square rounded-full blur-[75px] sm:blur-[100px]"
        style={{ background: `radial-gradient(circle, ${orb3} 0%, transparent 72%)` }}
      />
      <div
        className="ambient-orb-4 absolute -bottom-24 -right-20 w-[52vw] max-w-[680px] aspect-square rounded-full blur-[70px] sm:blur-[95px]"
        style={{ background: `radial-gradient(circle, ${orb4} 0%, transparent 72%)` }}
      />
    </div>
  );
}
