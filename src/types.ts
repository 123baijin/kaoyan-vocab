export type StudyMode = 'reading' | 'spelling';
export type ReadingSubMode = 'normal' | 'skim' | 'skimmed_only';
export type RatingValue = 1 | 2 | 3 | 4;
export type UiThemePreset =
  | 'ice_blue'
  | 'sakura_pink'
  | 'lilac_purple'
  | 'sage_green'
  | 'desert_tan'
  | 'ivory_white'
  | 'google_aurora'
  | 'classic_red';
export type UiGradientStyle =
  | 'google_aurora'
  | 'pastel_macaron'
  | 'morandi_mist'
  | 'match_theme';
export type TabKey =
  | 'study'
  | 'stories'
  | 'vocab'
  | 'capture'
  | 'stats'
  | 'settings';

export interface ExampleItem {
  en: string;
  zh: string;
  source?: string;
}

export interface IntervalPreview {
  label: string;
  due: string;
  state: number;
  scheduledDays: number;
}

export interface CardStateInfo {
  state: number;
  due_at: string;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  last_review_at: string | null;
}

export interface WordDeepDiveFamilyMember {
  word: string;
  breakdown?: string;
  meaning: string;
}

export interface WordDeepDive {
  coreRoot: string;
  rootMeaning: string;
  originStory: string;
  meaningEvolution: string;
  family: WordDeepDiveFamilyMember[];
  updatedAt?: string;
}

export type PhraseCategory = '阅读高频' | '完形搭配' | '写作高分' | '红宝原书' | 'AI精选';

export interface WordPhraseItem {
  id: string;
  phrase: string;
  meaning: string;
  category: PhraseCategory;
  example?: string;
  source: 'builtin' | 'book' | 'ai';
}

export interface OfflineRootFamilyMember {
  id: number;
  word: string;
  phonetic: string;
  pos: string;
  meaning_cn: string;
  deck: string;
  studied: boolean;
  skimmed: boolean;
}

export interface OfflineRootFamilyResult {
  familyId: string;
  displayRoot: string;
  origin: string;
  coreMeaning: string;
  story: string;
  members: OfflineRootFamilyMember[];
}

export interface WordItem {
  id: number;
  word: string;
  phonetic: string;
  pos: string;
  meaning_cn: string;
  meaning_detail: string;
  study_mode: StudyMode;
  deck: string;
  tags: string[];
  examples: ExampleItem[];
  mnemonic_book: string;
  mnemonic_ai: string;
  mnemonic_ai_updated_at: string;
  user_note: string;
  synonyms: string;
  antonyms: string;
  derivatives: string;
  phrases: string;
  confusables: string;
  priority: number;
  skimmed_at?: string;
  card: CardStateInfo;
}

export interface StudyItem extends WordItem {
  nextIntervals: Record<RatingValue, IntervalPreview>;
}

export interface StudyGroupSummary {
  index: number;
  total: number;
  readingTotal: number;
  firstWord: string;
  lastWord: string;
  unseenCount: number;
  skimmedPendingCount: number;
  skimmedReadingPendingCount: number;
  studiedCount: number;
  dueCount: number;
  masteredCount: number;
}

export interface StudyGroupWordItem {
  id: number;
  word: string;
  phonetic: string;
  pos: string;
  meaning_cn: string;
  study_mode: StudyMode;
  deck: string;
  skimmed_at: string;
  state: number;
  due_at: string;
  stability: number;
  reps: number;
}

export interface StudyGroupMeta {
  enabled: boolean;
  groupSize: number;
  groupIndex: number;
  totalGroups: number;
  totalWords: number;
  summary: StudyGroupSummary | null;
}

export interface DeckCount {
  deck: string;
  count: number;
}

export interface StudyMeta {
  todayNewDone: number;
  dailyNewLimit: number;
  todayReviewDone: number;
  dailyReviewLimit: number;
  dueRemaining: number;
  newRemaining: number;
  todayMistakes: number;
  pendingSkimmedCount: number;
  decks?: DeckCount[];
  group?: StudyGroupMeta;
}

export interface MistakeItem {
  id: number;
  word: string;
  phonetic: string;
  pos: string;
  meaning_cn: string;
  study_mode: StudyMode;
  deck: string;
  miss_count: number;
  worst_rating: number;
  last_missed_at: string;
}

export interface HardWordRankItem {
  word: WordItem;
  forgotCount: number;
  hardCount: number;
  totalReviews: number;
  lapses: number;
  difficulty: number;
  painScore: number;
  lastMissedAt: string | null;
  hasDeepDive: boolean;
  phraseCount: number;
}

export interface PhraseDeckItem {
  id: string;
  phrase: string;
  meaning: string;
  category: PhraseCategory;
  example?: string;
  source: 'builtin' | 'book' | 'ai';
  anchorWord: string;
  anchorWordId: number | null;
  anchorPhonetic: string;
  isHardWord: boolean;
}

export type StoryStyle = 'kaoyan_reading' | 'tech_mechanical' | 'popular_science';

export interface StoryWordMeta {
  id: number;
  word: string;
  phonetic: string;
  pos: string;
  meaning_cn: string;
}

export interface StoryPair {
  en: string;
  zh: string;
}

export interface GoldenSentenceItem {
  id: number;
  story_id: number | null;
  story_title?: string | null;
  en: string;
  zh: string;
  structure: string;
  topic: string;
  why: string;
  starred: number;
  created_date: string;
  created_at: string;
}

export interface StoryItem {
  id: number;
  title: string;
  style: StoryStyle;
  words: StoryWordMeta[];
  pairs: StoryPair[];
  goldenSentences: GoldenSentenceItem[];
  content_en: string;
  content_zh: string;
  notes: string;
  created_date: string;
  created_at: string;
}

export interface StatsData {
  totalWords: number;
  readingCount: number;
  spellingCount: number;
  states: {
    new: number;
    learning: number;
    review: number;
    mastered: number;
  };
  todayReviews: number;
  todayMistakes: number;
  todayAccuracy: number;
  heatmap: Array<{ date: string; count: number }>;
  forecast: Array<{ date: string; count: number }>;
  decks: Array<{
    deck: string;
    total: number;
    spelling: number;
    mastered: number;
  }>;
}

export interface SettingsMap {
  daily_new_limit: string;
  daily_review_limit: string;
  request_retention: string;
  ai_provider: string;
  ai_base_url: string;
  ai_api_key: string;
  ai_model: string;
  audio_accent: string;
  audio_dir?: string;
  pdf_dir?: string;
  bg_mode: 'off' | 'fixed' | 'rotate';
  bg_selected: string;
  bg_rotate_every: string;
  bg_opacity: string;
  bg_show_quote: string;
  bg_quote_style: 'poster' | 'pill' | 'off';
  study_deck: string;
  study_reading: string;
  study_reading_submode?: ReadingSubMode;
  study_spelling: string;
  study_group_enabled?: string;
  study_group_size?: string;
  study_group_index?: string;
  study_focus_mode?: string;
  auto_pronounce: string;
  color_morphemes: string;
  color_pos: string;
  sense_divider_bar?: string;
  sense_color_bubbles?: string;
  show_etymology?: string;
  show_phrases?: string;
  study_phrase_mode?: string;
  ui_theme_enabled?: string;
  ui_theme_preset?: UiThemePreset;
  ui_dynamic_gradient?: string;
  ui_gradient_style?: UiGradientStyle;
}

export interface WallpaperItem {
  id: string;
  title: string;
  quote: string;
  subQuote?: string;
  featuredPoster?: boolean;
  url: string;
  builtin: boolean;
  filename?: string;
}

export interface SyncState {
  configured: boolean;
  signedIn: boolean;
  email: string | null;
  userId: string | null;
  dirtyCount: number;
  syncing: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
}

export interface BackupImportSummary {
  restoredWords: number;
  restoredCards: number;
  restoredLogs: number;
  restoredStories: number;
  restoredGolden: number;
  restoredSettings: boolean;
}
