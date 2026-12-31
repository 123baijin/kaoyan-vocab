import type { WallpaperItem } from '../types';

export interface CustomWallpaperRecord {
  id: string;
  title: string;
  quote: string;
  dataUrl: string;
  filename: string;
  created_at: string;
}

const BUILTIN_META: Array<{
  id: string;
  title: string;
  quote: string;
  subQuote: string;
  featuredPoster: boolean;
}> = [
  {
    id: '01-sunrise-peak',
    title: '破晓云海',
    quote: '星光不负赶路人，时光不负考研人。',
    subQuote: 'Every dawn brings you one step closer to your dream.',
    featuredPoster: true,
  },
  {
    id: '02-sunlit-library',
    title: '晨光书海',
    quote: '你背过的每一个单词，都在考场替你发光。',
    subQuote: 'Quiet mornings build unstoppable confidence.',
    featuredPoster: true,
  },
  {
    id: '03-campus-morning',
    title: '林荫晨曦',
    quote: '乾坤未定，你我皆是黑马；稳扎稳打，一战成硕。',
    subQuote: 'Keep going—your future campus is waiting.',
    featuredPoster: true,
  },
  {
    id: '04-golden-ocean',
    title: '金色海平线',
    quote: '山高路远，但见风光无限；坚持本身就是胜利。',
    subQuote: 'Steady drops carve through solid stone.',
    featuredPoster: false,
  },
  {
    id: '05-meadow-sunbeam',
    title: '向阳山野',
    quote: '念念不忘，必有回响；向阳而行，终抵彼岸。',
    subQuote: 'Stay steady, stay bright, keep climbing.',
    featuredPoster: false,
  },
  {
    id: '06-dawn-desk',
    title: '朝阳书桌',
    quote: '把每一个平凡的清晨，过成离理想更近的一天。',
    subQuote: 'Discipline today turns into freedom tomorrow.',
    featuredPoster: true,
  },
  {
    id: '07-mountain-clouds',
    title: '云端群峰',
    quote: '关关难过关关过，前路漫漫亦灿灿。',
    subQuote: 'Above the clouds, the sky is always clear.',
    featuredPoster: true,
  },
  {
    id: '08-golden-forest',
    title: '林间光束',
    quote: '耐得住寂寞，才能守得住繁华。',
    subQuote: 'Growth happens quietly beneath the morning light.',
    featuredPoster: false,
  },
  {
    id: '09-sunflower-field',
    title: '向阳花海',
    quote: '心中有光，脚下有路，追光的人终会光芒万丈。',
    subQuote: 'Turn your face toward the sun every single day.',
    featuredPoster: true,
  },
  {
    id: '10-lake-sunrise',
    title: '湖畔日出',
    quote: '半山腰总是挤的，你得去山顶看看。',
    subQuote: 'Calm focus beats frantic haste.',
    featuredPoster: false,
  },
  {
    id: '11-golden-sky',
    title: '金色天际',
    quote: '愿你合上笔盖的那一刻，有侠客收剑入鞘的骄傲。',
    subQuote: 'Trust the hours you invest today.',
    featuredPoster: false,
  },
  {
    id: '12-warm-coffee-study',
    title: '暖光笔记本',
    quote: '慢慢来，比较快；每天三十词，胜过临时抱佛脚。',
    subQuote: 'Small daily habits compound into mastery.',
    featuredPoster: false,
  },
  {
    id: '13-alpine-dawn',
    title: '雪岭朝霞',
    quote: '长风破浪会有时，直挂云帆济沧海。',
    subQuote: 'Aim high; every challenge sharpens your edge.',
    featuredPoster: false,
  },
  {
    id: '14-cherry-sunlight',
    title: '春樱晴日',
    quote: '明年花开之时，愿你的录取通知如约而至。',
    subQuote: 'Spring rewards those who sow through winter.',
    featuredPoster: false,
  },
];

export function getBuiltinWallpapers(): WallpaperItem[] {
  return BUILTIN_META.map((m) => ({
    id: m.id,
    title: m.title,
    quote: m.quote,
    subQuote: m.subQuote,
    featuredPoster: m.featuredPoster,
    url: `./wallpapers/${m.id}.jpg`,
    builtin: true,
  }));
}
