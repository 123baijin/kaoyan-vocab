import type { SettingsMap } from '../types';

/** Device-local ONLY storage key for the user's DeepSeek / LLM API key (never synced or exported). */
export const LOCAL_AI_KEY_STORAGE = 'kv_pwa_ai_api_key';
export const LOCAL_SETTINGS_STORAGE = 'kv_pwa_settings_v1';
export const LOCAL_SETTINGS_UPDATED_STORAGE = 'kv_pwa_settings_updated_at';
export const LOCAL_MEMFIRE_URL_STORAGE = 'kv_pwa_memfire_url';
export const LOCAL_MEMFIRE_ANON_STORAGE = 'kv_pwa_memfire_anon_key';

export const DEFAULT_PWA_SETTINGS: SettingsMap = {
  daily_new_limit: '30',
  daily_review_limit: '150',
  request_retention: '0.9',
  ai_provider: 'openai_compatible',
  ai_base_url: 'https://api.deepseek.com/v1',
  ai_api_key: '',
  ai_model: 'deepseek-chat',
  audio_accent: 'us',
  audio_dir: '',
  pdf_dir: '',
  bg_mode: 'off',
  bg_selected: '03-campus-morning',
  bg_rotate_every: '5',
  bg_opacity: '0.86',
  bg_show_quote: '1',
  bg_quote_style: 'poster',
  study_deck: 'all',
  study_reading: '1',
  study_reading_submode: 'normal',
  study_spelling: '0',
  study_group_enabled: '0',
  study_group_size: '50',
  study_group_index: '1',
  study_focus_mode: '0',
  auto_pronounce: '1',
  color_morphemes: '1',
  color_pos: '1',
  sense_divider_bar: '1',
  sense_color_bubbles: '1',
  show_etymology: '0',
  show_phrases: '0',
  study_phrase_mode: '0',
  ui_theme_enabled: '1',
  ui_theme_preset: 'ice_blue',
  ui_dynamic_gradient: '1',
  ui_gradient_style: 'google_aurora',
};

const NON_SYNCABLE_SETTING_KEYS = new Set([
  'ai_api_key',
  'audio_dir',
  'pdf_dir',
  'vault_dir',
]);

const SYNCABLE_KEY_WHITELIST = new Set(
  Object.keys(DEFAULT_PWA_SETTINGS).filter((k) => !NON_SYNCABLE_SETTING_KEYS.has(k))
);

export function getLocalAiApiKey(): string {
  try {
    return (localStorage.getItem(LOCAL_AI_KEY_STORAGE) ?? '').trim();
  } catch {
    return '';
  }
}

export function setLocalAiApiKey(apiKey: string): void {
  try {
    const clean = apiKey.trim();
    if (clean) {
      localStorage.setItem(LOCAL_AI_KEY_STORAGE, clean);
    } else {
      localStorage.removeItem(LOCAL_AI_KEY_STORAGE);
    }
  } catch {
    // ignore storage errors
  }
}

export function getMemfireConfig(): { url: string; anonKey: string } {
  try {
    return {
      url: (localStorage.getItem(LOCAL_MEMFIRE_URL_STORAGE) ?? '').trim().replace(/\/+$/, ''),
      anonKey: (localStorage.getItem(LOCAL_MEMFIRE_ANON_STORAGE) ?? '').trim(),
    };
  } catch {
    return { url: '', anonKey: '' };
  }
}

export function setMemfireConfig(url: string, anonKey: string): void {
  try {
    const cleanUrl = url.trim().replace(/\/+$/, '');
    const cleanKey = anonKey.trim();
    if (cleanUrl) localStorage.setItem(LOCAL_MEMFIRE_URL_STORAGE, cleanUrl);
    else localStorage.removeItem(LOCAL_MEMFIRE_URL_STORAGE);
    if (cleanKey) localStorage.setItem(LOCAL_MEMFIRE_ANON_STORAGE, cleanKey);
    else localStorage.removeItem(LOCAL_MEMFIRE_ANON_STORAGE);
  } catch {
    // ignore storage errors
  }
}

export function getSettingsMap(): SettingsMap {
  let stored: Partial<Record<string, string>> = {};
  try {
    const raw = localStorage.getItem(LOCAL_SETTINGS_STORAGE);
    if (raw) {
      stored = JSON.parse(raw) as Partial<Record<string, string>>;
    }
  } catch {
    stored = {};
  }

  const merged: SettingsMap = { ...DEFAULT_PWA_SETTINGS };
  for (const [key, val] of Object.entries(stored)) {
    if (!NON_SYNCABLE_SETTING_KEYS.has(key) && typeof val === 'string') {
      (merged as unknown as Record<string, string>)[key] = val;
    }
  }
  merged.ai_api_key = getLocalAiApiKey();
  return merged;
}

export function getSyncableSettings(): Record<string, string> {
  const full = getSettingsMap();
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(full)) {
    if (SYNCABLE_KEY_WHITELIST.has(k) && typeof v === 'string') {
      out[k] = v;
    }
  }
  return out;
}

export function getSettingsUpdatedAt(): string {
  try {
    return localStorage.getItem(LOCAL_SETTINGS_UPDATED_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function saveSettingsPatch(
  patch: Partial<Record<string, unknown>>,
  options?: { updatedAt?: string }
): { settings: SettingsMap; syncableChanged: boolean } {
  if (patch.ai_api_key !== undefined && patch.ai_api_key !== null) {
    setLocalAiApiKey(String(patch.ai_api_key));
  }

  let current: Record<string, string> = {};
  try {
    const raw = localStorage.getItem(LOCAL_SETTINGS_STORAGE);
    if (raw) current = JSON.parse(raw) as Record<string, string>;
  } catch {
    current = {};
  }

  let syncableChanged = false;
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || value === null) continue;
    if (NON_SYNCABLE_SETTING_KEYS.has(key)) continue;
    if (!SYNCABLE_KEY_WHITELIST.has(key)) continue;
    const strVal = String(value);
    if (current[key] !== strVal) {
      current[key] = strVal;
      syncableChanged = true;
    }
  }

  // Explicitly ensure no secret ever resides inside LOCAL_SETTINGS_STORAGE
  delete current.ai_api_key;
  delete current.audio_dir;
  delete current.pdf_dir;
  delete current.vault_dir;

  try {
    localStorage.setItem(LOCAL_SETTINGS_STORAGE, JSON.stringify(current));
    if (syncableChanged || options?.updatedAt) {
      localStorage.setItem(
        LOCAL_SETTINGS_UPDATED_STORAGE,
        options?.updatedAt || new Date().toISOString()
      );
    }
  } catch {
    // ignore storage errors
  }

  return {
    settings: getSettingsMap(),
    syncableChanged,
  };
}
