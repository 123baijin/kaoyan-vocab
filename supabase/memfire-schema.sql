-- ============================================================================
-- 红宝研词 · MemFire Cloud (Supabase 兼容 PostgreSQL) 免费三端云同步表结构
-- 使用方法：打开 MemFire Cloud 控制台 -> SQL 编辑器 -> 全部复制粘贴 -> 点击运行
-- 安全保障：全部 6 张表均启用 Row Level Security (RLS)，仅登录本人可读写自己数据
-- ============================================================================

-- 1. 用户新增词、修改过的释义/笔记/AI助记、以及极速过词「混脸熟」时间
CREATE TABLE IF NOT EXISTS public.user_words (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  word_key text NOT NULL,
  word text NOT NULL,
  phonetic text NOT NULL DEFAULT '',
  pos text NOT NULL DEFAULT '',
  meaning_cn text NOT NULL DEFAULT '',
  meaning_detail text NOT NULL DEFAULT '',
  study_mode text NOT NULL DEFAULT 'reading',
  deck text NOT NULL DEFAULT '生词录入',
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  examples jsonb NOT NULL DEFAULT '[]'::jsonb,
  mnemonic_book text NOT NULL DEFAULT '',
  mnemonic_ai text NOT NULL DEFAULT '',
  mnemonic_ai_updated_at text NOT NULL DEFAULT '',
  user_note text NOT NULL DEFAULT '',
  synonyms text NOT NULL DEFAULT '',
  antonyms text NOT NULL DEFAULT '',
  derivatives text NOT NULL DEFAULT '',
  phrases text NOT NULL DEFAULT '',
  confusables text NOT NULL DEFAULT '',
  priority integer NOT NULL DEFAULT 0,
  skimmed_at text NOT NULL DEFAULT '',
  is_custom boolean NOT NULL DEFAULT false,
  deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, word_key)
);

CREATE INDEX IF NOT EXISTS idx_user_words_sync ON public.user_words(user_id, updated_at);

-- 2. FSRS 记忆卡片状态表
CREATE TABLE IF NOT EXISTS public.user_cards (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  word_key text NOT NULL,
  state integer NOT NULL DEFAULT 0,
  due_at timestamptz NOT NULL DEFAULT now(),
  stability double precision NOT NULL DEFAULT 0,
  difficulty double precision NOT NULL DEFAULT 0,
  reps integer NOT NULL DEFAULT 0,
  lapses integer NOT NULL DEFAULT 0,
  last_review_at timestamptz,
  fsrs_card_json text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, word_key)
);

CREATE INDEX IF NOT EXISTS idx_user_cards_sync ON public.user_cards(user_id, updated_at);

-- 3. 复习流水账表（Append-only + client_id 幂等去重，三端离线刷词互不覆盖）
CREATE TABLE IF NOT EXISTS public.user_review_logs (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id text NOT NULL,
  word_key text NOT NULL,
  rating integer NOT NULL,
  study_mode text NOT NULL DEFAULT 'reading',
  spelling_input text,
  elapsed_ms integer NOT NULL DEFAULT 0,
  prev_card_json text NOT NULL,
  new_card_json text NOT NULL,
  review_date text NOT NULL,
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, client_id)
);

CREATE INDEX IF NOT EXISTS idx_user_review_logs_sync ON public.user_review_logs(user_id, reviewed_at);

-- 4. 错词串烧短文归档表
CREATE TABLE IF NOT EXISTS public.user_stories (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id text NOT NULL,
  title text NOT NULL DEFAULT '',
  style text NOT NULL DEFAULT 'kaoyan_reading',
  words_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  pairs_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  content_en text NOT NULL DEFAULT '',
  content_zh text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_date text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted boolean NOT NULL DEFAULT false,
  UNIQUE (user_id, client_id)
);

CREATE INDEX IF NOT EXISTS idx_user_stories_sync ON public.user_stories(user_id, updated_at);

-- 5. 考研写作拔高金句库
CREATE TABLE IF NOT EXISTS public.user_golden_sentences (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id text NOT NULL,
  story_client_id text,
  en text NOT NULL DEFAULT '',
  zh text NOT NULL DEFAULT '',
  structure text NOT NULL DEFAULT '',
  topic text NOT NULL DEFAULT '',
  why text NOT NULL DEFAULT '',
  starred integer NOT NULL DEFAULT 1,
  created_date text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted boolean NOT NULL DEFAULT false,
  UNIQUE (user_id, client_id)
);

CREATE INDEX IF NOT EXISTS idx_user_golden_sync ON public.user_golden_sentences(user_id, updated_at);

-- 6. 学习偏好设置表（严格不包含任何 AI API Key）
CREATE TABLE IF NOT EXISTS public.user_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  settings_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 开启全部表的行级安全策略 (Row Level Security)
-- ============================================================================
ALTER TABLE public.user_words ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_review_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_golden_sentences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owner_all_user_words" ON public.user_words;
CREATE POLICY "owner_all_user_words" ON public.user_words
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "owner_all_user_cards" ON public.user_cards;
CREATE POLICY "owner_all_user_cards" ON public.user_cards
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "owner_all_user_review_logs" ON public.user_review_logs;
CREATE POLICY "owner_all_user_review_logs" ON public.user_review_logs
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "owner_all_user_stories" ON public.user_stories;
CREATE POLICY "owner_all_user_stories" ON public.user_stories
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "owner_all_user_golden_sentences" ON public.user_golden_sentences;
CREATE POLICY "owner_all_user_golden_sentences" ON public.user_golden_sentences
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "owner_all_user_settings" ON public.user_settings;
CREATE POLICY "owner_all_user_settings" ON public.user_settings
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
