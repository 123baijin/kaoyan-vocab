import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { api, pwaBoot } from './api';
import { AmbientGradientLayer } from './components/AmbientGradientLayer';
import { Layout } from './components/Layout';
import { ShortcutHelpModal } from './components/ShortcutHelpModal';
import { ThemeModal, type ThemeUpdatePatch } from './components/ThemeModal';
import { WallpaperLayer } from './components/WallpaperLayer';
import { WallpaperModal } from './components/WallpaperModal';
import { CaptureToolsPage } from './pages/CaptureToolsPage';
import { SettingsPage } from './pages/SettingsPage';
import { StatsPage } from './pages/StatsPage';
import { StudyPage } from './pages/StudyPage';
import { StoryPage } from './pages/StoryPage';
import { VocabPage } from './pages/VocabPage';
import type {
  ReadingSubMode,
  SettingsMap,
  SyncState,
  TabKey,
  UiGradientStyle,
  UiThemePreset,
  WallpaperItem,
} from './types';
import { applyThemeToDocument } from './utils/themes';

export default function App() {
  const [dbReady, setDbReady] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('study');
  const [dark, setDark] = useState(() => localStorage.getItem('kv_dark') === '1');
  const [accent, setAccent] = useState<'us' | 'uk'>('us');
  const [todayMistakes, setTodayMistakes] = useState(0);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showWallpapers, setShowWallpapers] = useState(false);
  const [showTheme, setShowTheme] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null);
  const [syncState, setSyncState] = useState<SyncState>(() => pwaBoot.getSyncState());

  // Morandi Pastel & Dynamic Gradient Theme State
  const [uiThemeEnabled, setUiThemeEnabled] = useState(
    () => localStorage.getItem('kv_ui_theme_enabled') !== '0'
  );
  const [uiThemePreset, setUiThemePreset] = useState<UiThemePreset>(() => {
    const v = localStorage.getItem('kv_ui_theme_preset');
    return (v as UiThemePreset) || 'ice_blue';
  });
  const [uiDynamicGradient, setUiDynamicGradient] = useState(
    () => localStorage.getItem('kv_ui_dynamic_gradient') !== '0'
  );
  const [uiGradientStyle, setUiGradientStyle] = useState<UiGradientStyle>(() => {
    const v = localStorage.getItem('kv_ui_gradient_style');
    return (v as UiGradientStyle) || 'google_aurora';
  });

  // Motivational Wallpaper State
  const [wallpapers, setWallpapers] = useState<WallpaperItem[]>([]);
  const [bgMode, setBgMode] = useState<'off' | 'fixed' | 'rotate'>(() => {
    const v = localStorage.getItem('kv_bg_mode');
    return v === 'fixed' || v === 'rotate' || v === 'off' ? v : 'off';
  });
  const [bgSelected, setBgSelected] = useState(
    () => localStorage.getItem('kv_bg_selected') || '03-campus-morning'
  );
  const [bgRotateEvery, setBgRotateEvery] = useState(
    () => Number(localStorage.getItem('kv_bg_rotate_every')) || 5
  );
  const [bgOpacity, setBgOpacity] = useState(
    () => Number(localStorage.getItem('kv_bg_opacity')) || 0.86
  );
  const [bgQuoteStyle, setBgQuoteStyle] = useState<'poster' | 'pill' | 'off'>(() => {
    const v = localStorage.getItem('kv_bg_quote_style');
    return v === 'poster' || v === 'pill' || v === 'off' ? v : 'poster';
  });
  const reviewCounterRef = useRef(0);
  const wallpapersRef = useRef(wallpapers);
  wallpapersRef.current = wallpapers;
  const bgModeRef = useRef(bgMode);
  bgModeRef.current = bgMode;
  const bgSelectedRef = useRef(bgSelected);
  bgSelectedRef.current = bgSelected;
  const bgRotateEveryRef = useRef(bgRotateEvery);
  bgRotateEveryRef.current = bgRotateEvery;

  // Persistent Study Toggles (survive page switches & restarts)
  const [studyDeck, setStudyDeck] = useState(
    () => localStorage.getItem('kv_study_deck') || 'all'
  );
  const [studyReading, setStudyReading] = useState(
    () => localStorage.getItem('kv_study_reading') !== '0'
  );
  const [studyReadingSubmode, setStudyReadingSubmode] = useState<ReadingSubMode>(() => {
    const v = localStorage.getItem('kv_study_reading_submode');
    return v === 'skim' || v === 'skimmed_only' ? v : 'normal';
  });
  const [studySpelling, setStudySpelling] = useState(
    () => localStorage.getItem('kv_study_spelling') === '1'
  );
  const [studyGroupEnabled, setStudyGroupEnabled] = useState(
    () => localStorage.getItem('kv_study_group_enabled') === '1'
  );
  const [studyGroupSize, setStudyGroupSize] = useState(
    () => Math.min(200, Math.max(10, Number(localStorage.getItem('kv_study_group_size')) || 50))
  );
  const [studyGroupIndex, setStudyGroupIndex] = useState(
    () => Math.max(1, Number(localStorage.getItem('kv_study_group_index')) || 1)
  );
  const [studyFocusMode, setStudyFocusMode] = useState(
    () => localStorage.getItem('kv_study_focus_mode') === '1'
  );
  const studyFocusModeRef = useRef(studyFocusMode);
  studyFocusModeRef.current = studyFocusMode;
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const modalOpenRef = useRef(false);
  modalOpenRef.current = showShortcuts || showWallpapers || showTheme;
  const [autoPronounce, setAutoPronounce] = useState(
    () => localStorage.getItem('kv_auto_pronounce') !== '0'
  );
  const [colorMorphemes, setColorMorphemes] = useState(
    () => localStorage.getItem('kv_color_morphemes') !== '0'
  );
  const [colorPos, setColorPos] = useState(
    () => localStorage.getItem('kv_color_pos') !== '0'
  );
  const [senseDividerBar, setSenseDividerBar] = useState(
    () => localStorage.getItem('kv_sense_divider_bar') !== '0'
  );
  const [senseColorBubbles, setSenseColorBubbles] = useState(
    () => localStorage.getItem('kv_sense_color_bubbles') !== '0'
  );
  const [showEtymology, setShowEtymology] = useState(
    () => localStorage.getItem('kv_show_etymology') === '1'
  );
  const [showPhrases, setShowPhrases] = useState(
    () => localStorage.getItem('kv_show_phrases') === '1'
  );
  const [studyPhraseMode, setStudyPhraseMode] = useState(
    () => localStorage.getItem('kv_study_phrase_mode') === '1'
  );
  const [hardDrillIds, setHardDrillIds] = useState<number[]>([]);
  const [storyPreselectIds, setStoryPreselectIds] = useState<number[]>([]);

  const notify = useCallback((msg: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ msg, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('kv_dark', dark ? '1' : '0');
  }, [dark]);

  const applyLoadedSettings = useCallback((s: SettingsMap) => {
    setAccent(s.audio_accent === 'uk' ? 'uk' : 'us');
    if (s.bg_mode === 'fixed' || s.bg_mode === 'rotate' || s.bg_mode === 'off') {
      setBgMode(s.bg_mode);
      localStorage.setItem('kv_bg_mode', s.bg_mode);
    }
    if (s.bg_selected) {
      setBgSelected(s.bg_selected);
      localStorage.setItem('kv_bg_selected', s.bg_selected);
    }
    if (s.bg_rotate_every) {
      const n = Math.max(1, Number(s.bg_rotate_every) || 5);
      setBgRotateEvery(n);
      localStorage.setItem('kv_bg_rotate_every', String(n));
    }
    if (s.bg_opacity) {
      const op = Math.min(0.98, Math.max(0.65, Number(s.bg_opacity) || 0.86));
      setBgOpacity(op);
      localStorage.setItem('kv_bg_opacity', String(op));
    }
    if (s.bg_quote_style === 'poster' || s.bg_quote_style === 'pill' || s.bg_quote_style === 'off') {
      setBgQuoteStyle(s.bg_quote_style);
      localStorage.setItem('kv_bg_quote_style', s.bg_quote_style);
    }
    if (s.study_deck) {
      setStudyDeck(s.study_deck);
      localStorage.setItem('kv_study_deck', s.study_deck);
    }
    if (s.study_reading !== undefined) {
      const r = s.study_reading !== '0';
      setStudyReading(r);
      localStorage.setItem('kv_study_reading', r ? '1' : '0');
    }
    if (
      s.study_reading_submode === 'normal' ||
      s.study_reading_submode === 'skim' ||
      s.study_reading_submode === 'skimmed_only'
    ) {
      setStudyReadingSubmode(s.study_reading_submode);
      localStorage.setItem('kv_study_reading_submode', s.study_reading_submode);
    }
    if (s.study_spelling !== undefined) {
      const sp = s.study_spelling === '1';
      setStudySpelling(sp);
      localStorage.setItem('kv_study_spelling', sp ? '1' : '0');
    }
    if (s.study_group_enabled !== undefined) {
      const ge = s.study_group_enabled === '1';
      setStudyGroupEnabled(ge);
      localStorage.setItem('kv_study_group_enabled', ge ? '1' : '0');
    }
    if (s.study_group_size) {
      const gs = Math.min(200, Math.max(10, Number(s.study_group_size) || 50));
      setStudyGroupSize(gs);
      localStorage.setItem('kv_study_group_size', String(gs));
    }
    if (s.study_group_index) {
      const gi = Math.max(1, Math.floor(Number(s.study_group_index) || 1));
      setStudyGroupIndex(gi);
      localStorage.setItem('kv_study_group_index', String(gi));
    }
    if (s.study_focus_mode !== undefined) {
      const fm = s.study_focus_mode === '1';
      setStudyFocusMode(fm);
      localStorage.setItem('kv_study_focus_mode', fm ? '1' : '0');
    }
    if (s.auto_pronounce !== undefined) {
      const ap = s.auto_pronounce !== '0';
      setAutoPronounce(ap);
      localStorage.setItem('kv_auto_pronounce', ap ? '1' : '0');
    }
    if (s.color_morphemes !== undefined) {
      const cm = s.color_morphemes !== '0';
      setColorMorphemes(cm);
      localStorage.setItem('kv_color_morphemes', cm ? '1' : '0');
    }
    if (s.color_pos !== undefined) {
      const cp = s.color_pos !== '0';
      setColorPos(cp);
      localStorage.setItem('kv_color_pos', cp ? '1' : '0');
    }
    if (s.sense_divider_bar !== undefined) {
      const sd = s.sense_divider_bar !== '0';
      setSenseDividerBar(sd);
      localStorage.setItem('kv_sense_divider_bar', sd ? '1' : '0');
    }
    if (s.sense_color_bubbles !== undefined) {
      const sc = s.sense_color_bubbles !== '0';
      setSenseColorBubbles(sc);
      localStorage.setItem('kv_sense_color_bubbles', sc ? '1' : '0');
    }
    if (s.show_etymology !== undefined) {
      const se = s.show_etymology === '1';
      setShowEtymology(se);
      localStorage.setItem('kv_show_etymology', se ? '1' : '0');
    }
    if (s.show_phrases !== undefined) {
      const sp = s.show_phrases === '1';
      setShowPhrases(sp);
      localStorage.setItem('kv_show_phrases', sp ? '1' : '0');
    }
    if (s.study_phrase_mode !== undefined) {
      const pm = s.study_phrase_mode === '1';
      setStudyPhraseMode(pm);
      localStorage.setItem('kv_study_phrase_mode', pm ? '1' : '0');
    }
    if (s.ui_theme_enabled !== undefined) {
      const te = s.ui_theme_enabled !== '0';
      setUiThemeEnabled(te);
      localStorage.setItem('kv_ui_theme_enabled', te ? '1' : '0');
    }
    if (s.ui_theme_preset) {
      setUiThemePreset(s.ui_theme_preset);
      localStorage.setItem('kv_ui_theme_preset', s.ui_theme_preset);
    }
    if (s.ui_dynamic_gradient !== undefined) {
      const dg = s.ui_dynamic_gradient !== '0';
      setUiDynamicGradient(dg);
      localStorage.setItem('kv_ui_dynamic_gradient', dg ? '1' : '0');
    }
    if (s.ui_gradient_style) {
      setUiGradientStyle(s.ui_gradient_style);
      localStorage.setItem('kv_ui_gradient_style', s.ui_gradient_style);
    }
  }, []);

  const loadWallpapers = useCallback(() => {
    api
      .getWallpapers()
      .then((res) => setWallpapers(res.items))
      .catch(() => {});
  }, []);

  const startBoot = useCallback(async () => {
    setBootError(null);
    try {
      await pwaBoot.init();
      const sRes = await api.getSettings();
      applyLoadedSettings(sRes.settings);
      loadWallpapers();
      setDbReady(true);

      // Silent background sync on startup if signed in
      pwaBoot.syncNow('startup').catch(() => {});
    } catch (err) {
      setBootError(err instanceof Error ? err.message : '初始化本地词库失败');
    }
  }, [applyLoadedSettings, loadWallpapers]);

  useEffect(() => {
    const unsubSync = pwaBoot.subscribeSyncState(setSyncState);
    const unsubMerge = pwaBoot.subscribeRemoteMerged(() => {
      api.getSettings().then((res) => applyLoadedSettings(res.settings)).catch(() => {});
      setRefreshSignal((n) => n + 1);
    });
    startBoot();
    return () => {
      unsubSync();
      unsubMerge();
    };
  }, [startBoot, applyLoadedSettings]);

  // Handle HTTPS URL quick-capture (?quickadd=word&sentence=...&title=...)
  useEffect(() => {
    if (!dbReady) return;
    const params = new URLSearchParams(window.location.search);
    const quickWord = params.get('quickadd')?.trim();
    if (!quickWord) return;

    const sentence = params.get('sentence')?.trim() || undefined;
    const title = params.get('title')?.trim() || params.get('url')?.trim() || '网页抓词';
    window.history.replaceState({}, '', window.location.pathname + window.location.hash);

    api
      .quickAdd({ word: quickWord, sentence, sourceTitle: title })
      .then((res) => {
        setRefreshSignal((n) => n + 1);
        notify(`已抓取「${res.word.word}」${res.word.phonetic || ''} · ${res.word.meaning_cn}`);
      })
      .catch((err) => {
        notify(err instanceof Error ? err.message : '抓词入队失败', 'err');
      });
  }, [dbReady, notify]);

  const activeWallpaper =
    wallpapers.find((w) => w.id === bgSelected) ?? wallpapers[0] ?? null;
  const wallpaperEnabled = bgMode !== 'off' && activeWallpaper !== null;

  useEffect(() => {
    document.documentElement.classList.toggle('wallpaper-active', wallpaperEnabled);
    document.documentElement.style.setProperty('--card-bg-alpha', String(bgOpacity));
  }, [wallpaperEnabled, bgOpacity]);

  useEffect(() => {
    applyThemeToDocument({
      themeEnabled: uiThemeEnabled,
      themePreset: uiThemePreset,
      dynamicGradient: uiDynamicGradient,
      dark,
      wallpaperEnabled,
    });
  }, [uiThemeEnabled, uiThemePreset, uiDynamicGradient, dark, wallpaperEnabled]);

  const updateThemeSettings = useCallback((patch: ThemeUpdatePatch) => {
    const payload: Record<string, string> = {};
    if (patch.ui_theme_enabled !== undefined) {
      setUiThemeEnabled(patch.ui_theme_enabled);
      localStorage.setItem('kv_ui_theme_enabled', patch.ui_theme_enabled ? '1' : '0');
      payload.ui_theme_enabled = patch.ui_theme_enabled ? '1' : '0';
    }
    if (patch.ui_theme_preset !== undefined) {
      setUiThemePreset(patch.ui_theme_preset);
      localStorage.setItem('kv_ui_theme_preset', patch.ui_theme_preset);
      payload.ui_theme_preset = patch.ui_theme_preset;
    }
    if (patch.ui_dynamic_gradient !== undefined) {
      setUiDynamicGradient(patch.ui_dynamic_gradient);
      localStorage.setItem('kv_ui_dynamic_gradient', patch.ui_dynamic_gradient ? '1' : '0');
      payload.ui_dynamic_gradient = patch.ui_dynamic_gradient ? '1' : '0';
    }
    if (patch.ui_gradient_style !== undefined) {
      setUiGradientStyle(patch.ui_gradient_style);
      localStorage.setItem('kv_ui_gradient_style', patch.ui_gradient_style);
      payload.ui_gradient_style = patch.ui_gradient_style;
    }
    api.saveSettings(payload).catch(() => {});
  }, []);

  const updateWallpaperSettings = useCallback(
    (patch: {
      bg_mode?: 'off' | 'fixed' | 'rotate';
      bg_selected?: string;
      bg_rotate_every?: string;
      bg_opacity?: string;
      bg_quote_style?: 'poster' | 'pill' | 'off';
    }) => {
      if (patch.bg_mode !== undefined) {
        setBgMode(patch.bg_mode);
        localStorage.setItem('kv_bg_mode', patch.bg_mode);
      }
      if (patch.bg_selected !== undefined) {
        setBgSelected(patch.bg_selected);
        localStorage.setItem('kv_bg_selected', patch.bg_selected);
      }
      if (patch.bg_rotate_every !== undefined) {
        const n = Math.max(1, Number(patch.bg_rotate_every) || 5);
        setBgRotateEvery(n);
        localStorage.setItem('kv_bg_rotate_every', String(n));
      }
      if (patch.bg_opacity !== undefined) {
        const op = Math.min(0.98, Math.max(0.65, Number(patch.bg_opacity) || 0.86));
        setBgOpacity(op);
        localStorage.setItem('kv_bg_opacity', String(op));
      }
      if (patch.bg_quote_style !== undefined) {
        setBgQuoteStyle(patch.bg_quote_style);
        localStorage.setItem('kv_bg_quote_style', patch.bg_quote_style);
      }
      api.saveSettings(patch).catch(() => {});
    },
    []
  );

  const updateStudyPrefs = useCallback(
    (patch: {
      study_deck?: string;
      study_reading?: boolean;
      study_reading_submode?: ReadingSubMode;
      study_spelling?: boolean;
      study_group_enabled?: boolean;
      study_group_size?: number;
      study_group_index?: number;
      study_focus_mode?: boolean;
      auto_pronounce?: boolean;
      color_morphemes?: boolean;
      color_pos?: boolean;
      sense_divider_bar?: boolean;
      sense_color_bubbles?: boolean;
      show_etymology?: boolean;
      show_phrases?: boolean;
      study_phrase_mode?: boolean;
    }) => {
      const payload: Record<string, string> = {};
      if (patch.study_deck !== undefined) {
        setStudyDeck(patch.study_deck);
        localStorage.setItem('kv_study_deck', patch.study_deck);
        payload.study_deck = patch.study_deck;
      }
      if (patch.study_reading !== undefined) {
        setStudyReading(patch.study_reading);
        localStorage.setItem('kv_study_reading', patch.study_reading ? '1' : '0');
        payload.study_reading = patch.study_reading ? '1' : '0';
      }
      if (patch.study_reading_submode !== undefined) {
        setStudyReadingSubmode(patch.study_reading_submode);
        localStorage.setItem('kv_study_reading_submode', patch.study_reading_submode);
        payload.study_reading_submode = patch.study_reading_submode;
      }
      if (patch.study_spelling !== undefined) {
        setStudySpelling(patch.study_spelling);
        localStorage.setItem('kv_study_spelling', patch.study_spelling ? '1' : '0');
        payload.study_spelling = patch.study_spelling ? '1' : '0';
      }
      if (patch.study_group_enabled !== undefined) {
        setStudyGroupEnabled(patch.study_group_enabled);
        localStorage.setItem('kv_study_group_enabled', patch.study_group_enabled ? '1' : '0');
        payload.study_group_enabled = patch.study_group_enabled ? '1' : '0';
      }
      if (patch.study_group_size !== undefined) {
        const gs = Math.min(200, Math.max(10, Math.floor(patch.study_group_size) || 50));
        setStudyGroupSize(gs);
        localStorage.setItem('kv_study_group_size', String(gs));
        payload.study_group_size = String(gs);
      }
      if (patch.study_group_index !== undefined) {
        const gi = Math.max(1, Math.floor(patch.study_group_index) || 1);
        setStudyGroupIndex(gi);
        localStorage.setItem('kv_study_group_index', String(gi));
        payload.study_group_index = String(gi);
      }
      if (patch.study_focus_mode !== undefined) {
        setStudyFocusMode(patch.study_focus_mode);
        localStorage.setItem('kv_study_focus_mode', patch.study_focus_mode ? '1' : '0');
        payload.study_focus_mode = patch.study_focus_mode ? '1' : '0';
      }
      if (patch.auto_pronounce !== undefined) {
        setAutoPronounce(patch.auto_pronounce);
        localStorage.setItem('kv_auto_pronounce', patch.auto_pronounce ? '1' : '0');
        payload.auto_pronounce = patch.auto_pronounce ? '1' : '0';
      }
      if (patch.color_morphemes !== undefined) {
        setColorMorphemes(patch.color_morphemes);
        localStorage.setItem('kv_color_morphemes', patch.color_morphemes ? '1' : '0');
        payload.color_morphemes = patch.color_morphemes ? '1' : '0';
      }
      if (patch.color_pos !== undefined) {
        setColorPos(patch.color_pos);
        localStorage.setItem('kv_color_pos', patch.color_pos ? '1' : '0');
        payload.color_pos = patch.color_pos ? '1' : '0';
      }
      if (patch.sense_divider_bar !== undefined) {
        setSenseDividerBar(patch.sense_divider_bar);
        localStorage.setItem('kv_sense_divider_bar', patch.sense_divider_bar ? '1' : '0');
        payload.sense_divider_bar = patch.sense_divider_bar ? '1' : '0';
      }
      if (patch.sense_color_bubbles !== undefined) {
        setSenseColorBubbles(patch.sense_color_bubbles);
        localStorage.setItem('kv_sense_color_bubbles', patch.sense_color_bubbles ? '1' : '0');
        payload.sense_color_bubbles = patch.sense_color_bubbles ? '1' : '0';
      }
      if (patch.show_etymology !== undefined) {
        setShowEtymology(patch.show_etymology);
        localStorage.setItem('kv_show_etymology', patch.show_etymology ? '1' : '0');
        payload.show_etymology = patch.show_etymology ? '1' : '0';
      }
      if (patch.show_phrases !== undefined) {
        setShowPhrases(patch.show_phrases);
        localStorage.setItem('kv_show_phrases', patch.show_phrases ? '1' : '0');
        payload.show_phrases = patch.show_phrases ? '1' : '0';
      }
      if (patch.study_phrase_mode !== undefined) {
        setStudyPhraseMode(patch.study_phrase_mode);
        localStorage.setItem('kv_study_phrase_mode', patch.study_phrase_mode ? '1' : '0');
        payload.study_phrase_mode = patch.study_phrase_mode ? '1' : '0';
      }
      api.saveSettings(payload).catch(() => {});
    },
    []
  );

  const advanceWallpaper = useCallback(() => {
    const list = wallpapersRef.current;
    if (list.length <= 1) return;
    const idx = list.findIndex((w) => w.id === bgSelectedRef.current);
    const next = list[(idx + 1) % list.length];
    if (next) {
      setBgSelected(next.id);
      localStorage.setItem('kv_bg_selected', next.id);
      api.saveSettings({ bg_selected: next.id }).catch(() => {});
    }
  }, []);

  const handleCardReviewed = useCallback(() => {
    if (bgModeRef.current !== 'rotate' || wallpapersRef.current.length <= 1) return;
    reviewCounterRef.current += 1;
    if (reviewCounterRef.current % Math.max(1, bgRotateEveryRef.current) === 0) {
      advanceWallpaper();
    }
  }, [advanceWallpaper]);

  const handleWordAdded = useCallback(() => setRefreshSignal((n) => n + 1), []);
  const handleGoStories = useCallback(() => setActiveTab('stories'), []);
  const handleOpenShortcuts = useCallback(() => setShowShortcuts(true), []);
  const handleOpenWallpapers = useCallback(() => setShowWallpapers(true), []);
  const handleOpenTheme = useCallback(() => setShowTheme(true), []);
  const toggleFocusMode = useCallback(() => {
    const next = !studyFocusModeRef.current;
    updateStudyPrefs({ study_focus_mode: next });
    if (next) {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [updateStudyPrefs]);
  const handleDisableWallpaper = useCallback(
    () => updateWallpaperSettings({ bg_mode: 'off' }),
    [updateWallpaperSettings]
  );
  const toggleSenseDividerBar = useCallback(
    () => updateStudyPrefs({ sense_divider_bar: !senseDividerBar }),
    [updateStudyPrefs, senseDividerBar]
  );
  const toggleSenseColorBubbles = useCallback(
    () => updateStudyPrefs({ sense_color_bubbles: !senseColorBubbles }),
    [updateStudyPrefs, senseColorBubbles]
  );
  const handleToggleDark = useCallback(() => setDark((d) => !d), []);

  const handleSyncNow = useCallback(async () => {
    if (!syncState.signedIn) {
      setActiveTab('settings');
      notify('请先在设置页配置并登录 Supabase 云同步');
      return;
    }
    try {
      const res = await pwaBoot.syncNow('manual');
      if (res.pushed === 0 && res.pulled === 0) {
        notify('云端与本地已完全一致，无需同步');
      } else {
        notify(`同步成功：上传 ${res.pushed} 条改动，拉取 ${res.pulled} 条更新`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : '同步失败', 'err');
    }
  }, [syncState.signedIn, notify]);

  // Global '?' / 'F' / 'Escape' shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (e.key === '?' && !isTyping) {
        e.preventDefault();
        setShowShortcuts((v) => !v);
      } else if (
        e.key.toLowerCase() === 'f' &&
        !isTyping &&
        activeTabRef.current === 'study' &&
        !modalOpenRef.current
      ) {
        e.preventDefault();
        toggleFocusMode();
      } else if (e.key === 'Escape') {
        if (modalOpenRef.current) {
          setShowShortcuts(false);
          setShowWallpapers(false);
          setShowTheme(false);
        } else if (studyFocusModeRef.current && activeTabRef.current === 'study') {
          updateStudyPrefs({ study_focus_mode: false });
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [toggleFocusMode, updateStudyPrefs]);

  const handleSettingsChanged = useCallback((s: SettingsMap) => {
    applyLoadedSettings(s);
    setRefreshSignal((n) => n + 1);
  }, [applyLoadedSettings]);

  const isStudyFocus = studyFocusMode && activeTab === 'study';

  if (!dbReady) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="paper-card rounded-3xl p-8 max-w-md w-full text-center space-y-4">
          {bootError ? (
            <>
              <div className="text-base font-bold text-rose-600">本地词库初始化失败</div>
              <p className="text-xs text-[var(--text-muted)]">{bootError}</p>
              <button
                type="button"
                onClick={startBoot}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-medium cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                重试加载
              </button>
            </>
          ) : (
            <>
              <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)] mx-auto" />
              <div className="text-base font-bold">正在初始化离线红宝词库</div>
              <p className="text-xs text-[var(--text-muted)]">
                首次打开将约 5,000 词载入本机 IndexedDB（约需 1 秒），此后断网也能 0ms 秒开。
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <AmbientGradientLayer
        enabled={uiDynamicGradient}
        wallpaperEnabled={wallpaperEnabled}
        gradientStyle={uiGradientStyle}
        themePreset={uiThemePreset}
        dark={dark}
      />
      <WallpaperLayer
        enabled={wallpaperEnabled}
        wallpaper={activeWallpaper}
        quoteStyle={bgQuoteStyle}
        dark={dark}
        focusMode={isStudyFocus}
      />
      <Layout
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        dark={dark}
        onToggleDark={handleToggleDark}
        todayMistakes={todayMistakes}
        extraBottomSpace={wallpaperEnabled && bgQuoteStyle !== 'off'}
        focusMode={isStudyFocus}
        syncState={syncState}
        onSyncNow={handleSyncNow}
        onOpenSyncSettings={() => setActiveTab('settings')}
        onWordAdded={handleWordAdded}
        onNotify={notify}
      >
        {activeTab === 'study' && (
          <StudyPage
            accent={accent}
            refreshSignal={refreshSignal}
            bgMode={bgMode}
            themeActive={uiThemeEnabled || uiDynamicGradient}
            focusMode={studyFocusMode}
            modalOpen={showShortcuts || showWallpapers || showTheme}
            deck={studyDeck}
            readingEnabled={studyReading}
            readingSubmode={studyReadingSubmode}
            spellingEnabled={studySpelling}
            groupEnabled={studyGroupEnabled}
            groupSize={studyGroupSize}
            groupIndex={studyGroupIndex}
            autoPronounce={autoPronounce}
            colorMorphemes={colorMorphemes}
            colorPos={colorPos}
            senseDividerBar={senseDividerBar}
            senseColorBubbles={senseColorBubbles}
            showEtymology={showEtymology}
            showPhrases={showPhrases}
            studyPhraseMode={studyPhraseMode}
            hardDrillIds={hardDrillIds}
            onUpdateStudyPrefs={updateStudyPrefs}
            onClearHardDrill={() => setHardDrillIds([])}
            onGoStatsHardWords={() => setActiveTab('stats')}
            onToggleFocusMode={toggleFocusMode}
            onMistakesUpdated={setTodayMistakes}
            onCardReviewed={handleCardReviewed}
            onGoStories={handleGoStories}
            onOpenShortcuts={handleOpenShortcuts}
            onOpenWallpapers={handleOpenWallpapers}
            onOpenTheme={handleOpenTheme}
            onNotify={notify}
          />
        )}
        {activeTab === 'stories' && (
          <StoryPage
            accent={accent}
            preselectWordIds={storyPreselectIds}
            onClearPreselect={() => setStoryPreselectIds([])}
            onNotify={notify}
          />
        )}
        {activeTab === 'vocab' && (
          <VocabPage accent={accent} refreshSignal={refreshSignal} onNotify={notify} />
        )}
        {activeTab === 'capture' && (
          <CaptureToolsPage
            onWordAdded={handleWordAdded}
            onNotify={notify}
          />
        )}
        {activeTab === 'stats' && (
          <StatsPage
            accent={accent}
            refreshSignal={refreshSignal}
            onStartDrillWords={(ids) => {
              setHardDrillIds(ids);
              updateStudyPrefs({ study_phrase_mode: false });
              setActiveTab('study');
              notify(`已开启顽固词专项死磕（${ids.length} 词）`);
            }}
            onSendToStory={(ids) => {
              setStoryPreselectIds(ids);
              setActiveTab('stories');
            }}
            onNotify={notify}
          />
        )}
        {activeTab === 'settings' && (
          <SettingsPage
            themeEnabled={uiThemeEnabled}
            themePreset={uiThemePreset}
            dynamicGradient={uiDynamicGradient}
            gradientStyle={uiGradientStyle}
            wallpaperEnabled={wallpaperEnabled}
            senseDividerBar={senseDividerBar}
            senseColorBubbles={senseColorBubbles}
            syncState={syncState}
            onUpdateThemeSettings={updateThemeSettings}
            onToggleSenseDividerBar={toggleSenseDividerBar}
            onToggleSenseColorBubbles={toggleSenseColorBubbles}
            onDisableWallpaper={handleDisableWallpaper}
            onSettingsChanged={handleSettingsChanged}
            onOpenWallpapers={handleOpenWallpapers}
            onNotify={notify}
          />
        )}

        <ShortcutHelpModal open={showShortcuts} onClose={() => setShowShortcuts(false)} />

        <ThemeModal
          open={showTheme}
          onClose={() => setShowTheme(false)}
          themeEnabled={uiThemeEnabled}
          themePreset={uiThemePreset}
          dynamicGradient={uiDynamicGradient}
          gradientStyle={uiGradientStyle}
          wallpaperEnabled={wallpaperEnabled}
          senseDividerBar={senseDividerBar}
          senseColorBubbles={senseColorBubbles}
          onUpdateTheme={updateThemeSettings}
          onToggleSenseDividerBar={toggleSenseDividerBar}
          onToggleSenseColorBubbles={toggleSenseColorBubbles}
          onDisableWallpaper={handleDisableWallpaper}
          onOpenWallpapers={handleOpenWallpapers}
        />

        <WallpaperModal
          open={showWallpapers}
          onClose={() => setShowWallpapers(false)}
          wallpapers={wallpapers}
          bgMode={bgMode}
          bgSelected={bgSelected}
          bgRotateEvery={bgRotateEvery}
          bgOpacity={bgOpacity}
          bgQuoteStyle={bgQuoteStyle}
          onUpdateSettings={updateWallpaperSettings}
          onNextWallpaper={advanceWallpaper}
          onWallpapersReload={loadWallpapers}
          onNotify={notify}
        />

        {toast && (
          <div className="fixed top-16 right-4 z-50 max-w-sm animate-in fade-in">
            <div
              className={`px-4 py-2.5 rounded-2xl shadow-lg text-xs sm:text-sm font-medium border ${
                toast.type === 'err'
                  ? 'bg-rose-950 text-rose-50 border-rose-700'
                  : 'bg-[var(--text-main)] text-[var(--bg-paper)] border-transparent'
              }`}
            >
              {toast.msg}
            </div>
          </div>
        )}
      </Layout>
    </>
  );
}
