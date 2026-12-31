import type { UiGradientStyle, UiThemePreset } from '../types';

export interface ThemePaletteTokens {
  bgPaper: string;
  bgCard: string;
  bgMuted: string;
  textMain: string;
  textMuted: string;
  borderSoft: string;
  accent: string;
  accentHover: string;
  accentGradient: string;
  glassCardRgb: string;
  glassMutedRgb: string;
  glassChromeRgb: string;
}

export interface ThemePresetDefinition {
  id: UiThemePreset;
  name: string;
  subtitle: string;
  swatches: [string, string, string?];
  light: ThemePaletteTokens;
  dark: ThemePaletteTokens;
}

export const THEME_PRESETS: ThemePresetDefinition[] = [
  {
    id: 'ice_blue',
    name: '冰蓝 · Ice Blue',
    subtitle: 'PLA Matte 哑光莫兰迪蓝',
    swatches: ['#d7eaf8', '#89bde6', '#3e7cb8'],
    light: {
      bgPaper: '#f1f6fa',
      bgCard: '#fafdff',
      bgMuted: '#e3eef6',
      textMain: '#1d2b36',
      textMuted: '#5b7285',
      borderSoft: '#cfe0ee',
      accent: '#3e7cb8',
      accentHover: '#2f689e',
      accentGradient: 'linear-gradient(120deg, #3e7cb8, #5fa3d8, #72b6c9)',
      glassCardRgb: '250, 253, 255',
      glassMutedRgb: '227, 238, 246',
      glassChromeRgb: '245, 250, 254',
    },
    dark: {
      bgPaper: '#12171c',
      bgCard: '#1a222a',
      bgMuted: '#232e39',
      textMain: '#edf3f8',
      textMuted: '#92a6b8',
      borderSoft: '#2b3845',
      accent: '#7cb4e8',
      accentHover: '#96c5f0',
      accentGradient: 'linear-gradient(120deg, #5b9ad5, #7cb4e8, #6cc2cf)',
      glassCardRgb: '26, 34, 42',
      glassMutedRgb: '35, 46, 57',
      glassChromeRgb: '20, 26, 32',
    },
  },
  {
    id: 'sakura_pink',
    name: '樱花粉 · Sakura Pink',
    subtitle: 'PLA Matte 柔和粉彩',
    swatches: ['#fae1ea', '#f2bfd0', '#c96b88'],
    light: {
      bgPaper: '#fdf5f7',
      bgCard: '#fffafd',
      bgMuted: '#f7e6eb',
      textMain: '#2d1f24',
      textMuted: '#7d626c',
      borderSoft: '#ecd3dc',
      accent: '#c96b88',
      accentHover: '#b35573',
      accentGradient: 'linear-gradient(120deg, #c96b88, #dd87a1, #b37ec9)',
      glassCardRgb: '255, 250, 253',
      glassMutedRgb: '247, 230, 235',
      glassChromeRgb: '253, 245, 248',
    },
    dark: {
      bgPaper: '#1a1316',
      bgCard: '#241b1f',
      bgMuted: '#302429',
      textMain: '#f8eef2',
      textMuted: '#b89ca6',
      borderSoft: '#3d2d34',
      accent: '#e593ac',
      accentHover: '#efa9bf',
      accentGradient: 'linear-gradient(120deg, #d17492, #e593ac, #be8cd6)',
      glassCardRgb: '36, 27, 31',
      glassMutedRgb: '48, 36, 41',
      glassChromeRgb: '28, 21, 24',
    },
  },
  {
    id: 'lilac_purple',
    name: '丁香紫 · Lilac Purple',
    subtitle: 'PLA Matte 温柔薰衣草',
    swatches: ['#ebe4fa', '#c7baf0', '#826cc2'],
    light: {
      bgPaper: '#f6f4fb',
      bgCard: '#fcfbff',
      bgMuted: '#ece7f6',
      textMain: '#252033',
      textMuted: '#6d6582',
      borderSoft: '#dcd4ec',
      accent: '#826cc2',
      accentHover: '#6d56b0',
      accentGradient: 'linear-gradient(120deg, #826cc2, #a58fe0, #789de8)',
      glassCardRgb: '252, 251, 255',
      glassMutedRgb: '236, 231, 246',
      glassChromeRgb: '248, 246, 253',
    },
    dark: {
      bgPaper: '#15131c',
      bgCard: '#1e1b29',
      bgMuted: '#292538',
      textMain: '#f1eef9',
      textMuted: '#a29ab8',
      borderSoft: '#363047',
      accent: '#a995e3',
      accentHover: '#bbaaed',
      accentGradient: 'linear-gradient(120deg, #8c77cf, #a995e3, #80a9ed)',
      glassCardRgb: '30, 27, 41',
      glassMutedRgb: '41, 37, 56',
      glassChromeRgb: '23, 20, 31',
    },
  },
  {
    id: 'sage_green',
    name: '浅灰绿 · Sage Green',
    subtitle: 'PLA Matte 护眼鼠尾草绿',
    swatches: ['#dcebe1', '#b4cfc0', '#558b71'],
    light: {
      bgPaper: '#f3f7f4',
      bgCard: '#fbfdfb',
      bgMuted: '#e5eee8',
      textMain: '#1f2b24',
      textMuted: '#5f7367',
      borderSoft: '#d1dfd6',
      accent: '#558b71',
      accentHover: '#44735c',
      accentGradient: 'linear-gradient(120deg, #558b71, #6da694, #5c96b8)',
      glassCardRgb: '251, 253, 251',
      glassMutedRgb: '229, 238, 232',
      glassChromeRgb: '245, 250, 247',
    },
    dark: {
      bgPaper: '#121815',
      bgCard: '#1a231e',
      bgMuted: '#233029',
      textMain: '#ecf4ef',
      textMuted: '#94ab9d',
      borderSoft: '#2c3c33',
      accent: '#7db499',
      accentHover: '#93c7ad',
      accentGradient: 'linear-gradient(120deg, #5b967a, #7db499, #6ea9c4)',
      glassCardRgb: '26, 35, 30',
      glassMutedRgb: '35, 48, 41',
      glassChromeRgb: '20, 27, 23',
    },
  },
  {
    id: 'desert_tan',
    name: '沙漠棕 · Desert Tan',
    subtitle: 'PLA Matte 温润燕麦驼',
    swatches: ['#f1e5d6', '#dcc6ad', '#a67c52'],
    light: {
      bgPaper: '#f8f4ee',
      bgCard: '#fffcf8',
      bgMuted: '#efe7dc',
      textMain: '#2e241b',
      textMuted: '#7a6b5c',
      borderSoft: '#e0d3c2',
      accent: '#a67c52',
      accentHover: '#8d6640',
      accentGradient: 'linear-gradient(120deg, #a67c52, #c49a6c, #b58074)',
      glassCardRgb: '255, 252, 248',
      glassMutedRgb: '239, 231, 220',
      glassChromeRgb: '251, 248, 243',
    },
    dark: {
      bgPaper: '#191511',
      bgCard: '#241e18',
      bgMuted: '#302820',
      textMain: '#f5efe7',
      textMuted: '#b2a292',
      borderSoft: '#3d3328',
      accent: '#c99f74',
      accentHover: '#dab38b',
      accentGradient: 'linear-gradient(120deg, #ad8256, #c99f74, #c99082)',
      glassCardRgb: '36, 30, 24',
      glassMutedRgb: '48, 40, 32',
      glassChromeRgb: '27, 22, 18',
    },
  },
  {
    id: 'ivory_white',
    name: '象牙白 · Ivory White',
    subtitle: 'PLA Matte 极简哑光灰白',
    swatches: ['#f5f3ec', '#d8d5cc', '#687684'],
    light: {
      bgPaper: '#faf9f5',
      bgCard: '#ffffff',
      bgMuted: '#f0eee7',
      textMain: '#262522',
      textMuted: '#6f6e68',
      borderSoft: '#e3dfd4',
      accent: '#687684',
      accentHover: '#53606d',
      accentGradient: 'linear-gradient(120deg, #687684, #8494a4, #7d9b94)',
      glassCardRgb: '255, 255, 253',
      glassMutedRgb: '240, 238, 231',
      glassChromeRgb: '251, 250, 247',
    },
    dark: {
      bgPaper: '#171715',
      bgCard: '#21211e',
      bgMuted: '#2b2b27',
      textMain: '#f2f1ec',
      textMuted: '#a2a199',
      borderSoft: '#373731',
      accent: '#9aa7b4',
      accentHover: '#b1bdc8',
      accentGradient: 'linear-gradient(120deg, #7d8b99, #9aa7b4, #8eab9f)',
      glassCardRgb: '33, 33, 30',
      glassMutedRgb: '43, 43, 39',
      glassChromeRgb: '25, 25, 23',
    },
  },
  {
    id: 'google_aurora',
    name: '谷歌极光 · Gemini',
    subtitle: 'Google 柔和三色流光',
    swatches: ['#8ab4f8', '#c58af9', '#f497b6'],
    light: {
      bgPaper: '#f4f7fc',
      bgCard: '#fcfdff',
      bgMuted: '#e8effa',
      textMain: '#1d2536',
      textMuted: '#5e6b82',
      borderSoft: '#d5e1f4',
      accent: '#4e7cf0',
      accentHover: '#3c67da',
      accentGradient: 'linear-gradient(120deg, #4e7cf0, #8a6ee8, #d9739b)',
      glassCardRgb: '252, 253, 255',
      glassMutedRgb: '232, 239, 250',
      glassChromeRgb: '247, 250, 255',
    },
    dark: {
      bgPaper: '#12151f',
      bgCard: '#1b2030',
      bgMuted: '#242b40',
      textMain: '#edf2fc',
      textMuted: '#99a6c2',
      borderSoft: '#2f3852',
      accent: '#8ab4f8',
      accentHover: '#a7c8fb',
      accentGradient: 'linear-gradient(120deg, #6293f2, #9b7ef0, #e082ab)',
      glassCardRgb: '27, 32, 48',
      glassMutedRgb: '36, 43, 64',
      glassChromeRgb: '20, 24, 36',
    },
  },
  {
    id: 'classic_red',
    name: '经典红宝书',
    subtitle: '传统宣纸与朱砂暗红',
    swatches: ['#faf7f2', '#e6ded3', '#9e2a2b'],
    light: {
      bgPaper: '#faf7f2',
      bgCard: '#ffffff',
      bgMuted: '#f2ece2',
      textMain: '#1f1a17',
      textMuted: '#6e645b',
      borderSoft: '#e6ded3',
      accent: '#9e2a2b',
      accentHover: '#7c1d1e',
      accentGradient: 'linear-gradient(120deg, #9e2a2b, #b84239, #c46d45)',
      glassCardRgb: '255, 253, 249',
      glassMutedRgb: '242, 236, 226',
      glassChromeRgb: '255, 252, 246',
    },
    dark: {
      bgPaper: '#161412',
      bgCard: '#211d1a',
      bgMuted: '#2c2723',
      textMain: '#f3eee8',
      textMuted: '#a69b90',
      borderSoft: '#36302b',
      accent: '#d45d5e',
      accentHover: '#e07677',
      accentGradient: 'linear-gradient(120deg, #d45d5e, #e07c64, #c9835b)',
      glassCardRgb: '28, 24, 21',
      glassMutedRgb: '44, 39, 35',
      glassChromeRgb: '24, 21, 18',
    },
  },
];

export interface GradientStyleMeta {
  id: UiGradientStyle;
  name: string;
  desc: string;
  preview: string;
}

export const GRADIENT_STYLES: GradientStyleMeta[] = [
  {
    id: 'google_aurora',
    name: '谷歌极光流彩',
    desc: 'Gemini 冰蓝 · 紫罗兰 · 霞粉柔光漂浮',
    preview: 'linear-gradient(135deg, #c2dafc 0%, #dfc7fa 50%, #fbd1df 100%)',
  },
  {
    id: 'pastel_macaron',
    name: '马卡龙粉彩',
    desc: '樱花粉 · 薄荷绿 · 奶油鹅黄轻盈渐变',
    preview: 'linear-gradient(135deg, #fad6e2 0%, #d4eee1 50%, #f9ebd2 100%)',
  },
  {
    id: 'morandi_mist',
    name: '莫兰迪晨雾',
    desc: '灰蓝 · 鼠尾草绿 · 燕麦驼低饱和雾感',
    preview: 'linear-gradient(135deg, #cfe0ed 0%, #d6e4dc 50%, #eae0d4 100%)',
  },
  {
    id: 'match_theme',
    name: '跟随当前配色',
    desc: '由当前选定的主题主色衍生同色系柔光',
    preview: 'var(--accent-gradient)',
  },
];

export function getThemePreset(id: UiThemePreset): ThemePresetDefinition {
  return THEME_PRESETS.find((p) => p.id === id) ?? THEME_PRESETS[0];
}

export function getGradientOrbs(
  style: UiGradientStyle,
  presetId: UiThemePreset,
  dark: boolean
): [string, string, string, string] {
  if (style === 'google_aurora') {
    return dark
      ? [
          'rgba(96, 152, 246, 0.28)',
          'rgba(167, 120, 240, 0.25)',
          'rgba(232, 118, 168, 0.22)',
          'rgba(86, 198, 212, 0.2)',
        ]
      : [
          'rgba(148, 194, 255, 0.52)',
          'rgba(202, 168, 252, 0.45)',
          'rgba(250, 178, 206, 0.42)',
          'rgba(154, 224, 232, 0.4)',
        ];
  }
  if (style === 'pastel_macaron') {
    return dark
      ? [
          'rgba(230, 138, 170, 0.25)',
          'rgba(116, 194, 166, 0.24)',
          'rgba(224, 188, 120, 0.2)',
          'rgba(152, 170, 235, 0.22)',
        ]
      : [
          'rgba(248, 186, 208, 0.52)',
          'rgba(168, 228, 202, 0.48)',
          'rgba(250, 224, 164, 0.46)',
          'rgba(182, 208, 252, 0.44)',
        ];
  }
  if (style === 'morandi_mist') {
    return dark
      ? [
          'rgba(118, 156, 190, 0.26)',
          'rgba(118, 164, 142, 0.24)',
          'rgba(188, 154, 120, 0.22)',
          'rgba(154, 142, 186, 0.22)',
        ]
      : [
          'rgba(176, 208, 232, 0.55)',
          'rgba(184, 214, 196, 0.52)',
          'rgba(228, 208, 186, 0.5)',
          'rgba(202, 194, 228, 0.46)',
        ];
  }

  // match_theme
  const map: Record<UiThemePreset, [string, string, string, string]> = {
    ice_blue: dark
      ? ['rgba(94, 156, 218, 0.28)', 'rgba(104, 190, 208, 0.24)', 'rgba(130, 148, 222, 0.2)', 'rgba(120, 176, 224, 0.22)']
      : ['rgba(164, 208, 244, 0.58)', 'rgba(176, 224, 234, 0.5)', 'rgba(196, 210, 248, 0.44)', 'rgba(208, 232, 250, 0.52)'],
    sakura_pink: dark
      ? ['rgba(218, 124, 158, 0.28)', 'rgba(190, 134, 212, 0.22)', 'rgba(232, 162, 168, 0.22)', 'rgba(168, 126, 172, 0.2)']
      : ['rgba(248, 192, 212, 0.58)', 'rgba(226, 196, 244, 0.46)', 'rgba(252, 212, 216, 0.5)', 'rgba(244, 186, 218, 0.45)'],
    lilac_purple: dark
      ? ['rgba(154, 130, 224, 0.28)', 'rgba(122, 162, 232, 0.22)', 'rgba(204, 140, 216, 0.22)', 'rgba(142, 138, 208, 0.22)']
      : ['rgba(204, 188, 248, 0.56)', 'rgba(180, 206, 248, 0.46)', 'rgba(234, 196, 244, 0.46)', 'rgba(216, 204, 248, 0.5)'],
    sage_green: dark
      ? ['rgba(108, 172, 142, 0.28)', 'rgba(102, 172, 184, 0.22)', 'rgba(156, 186, 132, 0.2)', 'rgba(116, 156, 134, 0.22)']
      : ['rgba(180, 222, 198, 0.56)', 'rgba(176, 222, 224, 0.46)', 'rgba(212, 230, 190, 0.44)', 'rgba(196, 226, 210, 0.5)'],
    desert_tan: dark
      ? ['rgba(196, 150, 104, 0.28)', 'rgba(198, 138, 122, 0.22)', 'rgba(176, 160, 118, 0.22)', 'rgba(164, 134, 102, 0.2)']
      : ['rgba(232, 206, 176, 0.58)', 'rgba(238, 198, 186, 0.46)', 'rgba(224, 216, 184, 0.48)', 'rgba(240, 222, 198, 0.5)'],
    ivory_white: dark
      ? ['rgba(148, 162, 176, 0.24)', 'rgba(144, 168, 158, 0.2)', 'rgba(176, 168, 152, 0.2)', 'rgba(136, 146, 164, 0.2)']
      : ['rgba(222, 228, 234, 0.55)', 'rgba(216, 228, 222, 0.48)', 'rgba(234, 228, 214, 0.5)', 'rgba(224, 222, 232, 0.46)'],
    google_aurora: dark
      ? ['rgba(96, 152, 246, 0.28)', 'rgba(167, 120, 240, 0.25)', 'rgba(232, 118, 168, 0.22)', 'rgba(86, 198, 212, 0.2)']
      : ['rgba(148, 194, 255, 0.52)', 'rgba(202, 168, 252, 0.45)', 'rgba(250, 178, 206, 0.42)', 'rgba(154, 224, 232, 0.4)'],
    classic_red: dark
      ? ['rgba(206, 98, 96, 0.24)', 'rgba(198, 134, 96, 0.2)', 'rgba(180, 110, 130, 0.18)', 'rgba(168, 118, 92, 0.18)']
      : ['rgba(238, 186, 176, 0.45)', 'rgba(242, 210, 178, 0.45)', 'rgba(232, 196, 202, 0.4)', 'rgba(236, 220, 198, 0.45)'],
  };
  return map[presetId] ?? map.ice_blue;
}

export function applyThemeToDocument(opts: {
  themeEnabled: boolean;
  themePreset: UiThemePreset;
  dynamicGradient: boolean;
  dark: boolean;
  wallpaperEnabled: boolean;
}): void {
  const root = document.documentElement;
  const preset = opts.themeEnabled ? getThemePreset(opts.themePreset) : getThemePreset('classic_red');
  const tokens = opts.dark ? preset.dark : preset.light;

  root.style.setProperty('--bg-paper', tokens.bgPaper);
  root.style.setProperty('--bg-card', tokens.bgCard);
  root.style.setProperty('--bg-muted', tokens.bgMuted);
  root.style.setProperty('--text-main', tokens.textMain);
  root.style.setProperty('--text-muted', tokens.textMuted);
  root.style.setProperty('--border-soft', tokens.borderSoft);
  root.style.setProperty('--accent', tokens.accent);
  root.style.setProperty('--accent-hover', tokens.accentHover);
  root.style.setProperty('--accent-gradient', tokens.accentGradient);
  root.style.setProperty('--glass-card-rgb', tokens.glassCardRgb);
  root.style.setProperty('--glass-muted-rgb', tokens.glassMutedRgb);
  root.style.setProperty('--glass-chrome-rgb', tokens.glassChromeRgb);

  root.classList.toggle('ambient-active', opts.dynamicGradient && !opts.wallpaperEnabled);
  root.dataset.dynamicGradient = opts.dynamicGradient ? '1' : '0';
}
