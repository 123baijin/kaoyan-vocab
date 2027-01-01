import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { BackupImportSummary, ExampleItem, StoryPair, StoryStyle, StoryWordMeta, SyncState } from '../types';
import {
  getDirtyCount,
  localDb,
  type CardRecord,
  type GoldenSentenceRecord,
  type ReviewLogRecord,
  type StoryRecord,
  type WordRecord,
} from './db';
import { createEmptyCard, serializeCard } from './fsrs';
import {
  getMemfireConfig,
  getSettingsUpdatedAt,
  getSyncableSettings,
  saveSettingsPatch,
  setMemfireConfig,
} from './settingsStore';
import {
  generateUuid,
  getLocalDateString,
  normalizeIso,
  normalizeWordKey,
  safeJsonParse,
  toEpochMs,
} from './utils';

const BATCH_THRESHOLD = 10;
const SYNC_PULL_VERSION = 2;

async function fetchAllPages(
  queryFn: (
    fromIdx: number,
    toIdx: number
  ) => PromiseLike<{
    data: Array<Record<string, unknown>> | null;
    error: { message: string } | null;
  }>,
  errPrefix: string
): Promise<Array<Record<string, unknown>>> {
  const pageSize = 1000;
  const all: Array<Record<string, unknown>> = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await queryFn(offset, offset + pageSize - 1);
    if (error) throw new Error(`${errPrefix}: ${error.message}`);
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
  }
  return all;
}

let cachedClientKey = '';
let cachedClient: SupabaseClient | null = null;

function getSupabaseClient(): SupabaseClient | null {
  const { url, anonKey } = getMemfireConfig();
  if (!url || !anonKey) {
    cachedClient = null;
    cachedClientKey = '';
    return null;
  }
  const key = `${url}::${anonKey}`;
  if (cachedClient && cachedClientKey === key) {
    return cachedClient;
  }
  cachedClient = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  cachedClientKey = key;
  return cachedClient;
}

const syncStateListeners = new Set<(state: SyncState) => void>();
const remoteMergedListeners = new Set<() => void>();

let currentState: SyncState = {
  configured: false,
  signedIn: false,
  email: null,
  userId: null,
  dirtyCount: 0,
  syncing: false,
  lastSyncAt: null,
  lastError: null,
};

let syncingPromise: Promise<{ pushed: number; pulled: number }> | null = null;
let autoSyncTimer: ReturnType<typeof setTimeout> | null = null;
let listenersInitialized = false;

function emitSyncState(patch?: Partial<SyncState>) {
  const { url, anonKey } = getMemfireConfig();
  currentState = {
    ...currentState,
    configured: Boolean(url && anonKey),
    dirtyCount: getDirtyCount(localDb.dirtyQueue),
    ...patch,
  };
  for (const fn of syncStateListeners) {
    try {
      fn(currentState);
    } catch {
      // ignore
    }
  }
}

export function getSyncState(): SyncState {
  return currentState;
}

export function subscribeSyncState(fn: (state: SyncState) => void): () => void {
  syncStateListeners.add(fn);
  fn(currentState);
  return () => {
    syncStateListeners.delete(fn);
  };
}

export function subscribeRemoteMerged(fn: () => void): () => void {
  remoteMergedListeners.add(fn);
  return () => {
    remoteMergedListeners.delete(fn);
  };
}

function emitRemoteMerged() {
  for (const fn of remoteMergedListeners) {
    try {
      fn();
    } catch {
      // ignore
    }
  }
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

export async function refreshAuthSession(): Promise<SyncState> {
  const lastSync = (await localDb.getMeta<string>('last_sync_at')) ?? null;
  const client = getSupabaseClient();
  if (!client) {
    emitSyncState({
      configured: false,
      signedIn: false,
      email: null,
      userId: null,
      lastSyncAt: lastSync,
      lastError: null,
    });
    return currentState;
  }

  try {
    const { data, error } = await client.auth.getSession();
    if (error) {
      emitSyncState({
        configured: true,
        signedIn: false,
        email: null,
        userId: null,
        lastSyncAt: lastSync,
        lastError: error.message,
      });
      return currentState;
    }
    const user = data.session?.user ?? null;
    emitSyncState({
      configured: true,
      signedIn: Boolean(user),
      email: user?.email ?? null,
      userId: user?.id ?? null,
      lastSyncAt: lastSync,
      lastError: null,
    });
    return currentState;
  } catch (err) {
    emitSyncState({
      configured: true,
      lastSyncAt: lastSync,
      lastError: err instanceof Error ? err.message : String(err),
    });
    return currentState;
  }
}

export async function configureMemfire(url: string, anonKey: string): Promise<SyncState> {
  setMemfireConfig(url, anonKey);
  cachedClient = null;
  cachedClientKey = '';
  return refreshAuthSession();
}

export async function signUpMemfire(email: string, password: string): Promise<{ needsEmailConfirm: boolean }> {
  const client = getSupabaseClient();
  if (!client) throw new Error('请先填写 Supabase Project URL 和 Publishable Key');
  const { data, error } = await client.auth.signUp({ email: email.trim(), password });
  if (error) throw new Error(error.message);
  await refreshAuthSession();
  return { needsEmailConfirm: Boolean(data.user && !data.session) };
}

export async function signInMemfire(email: string, password: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('请先填写 Supabase Project URL 和 Publishable Key');
  const { error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw new Error(error.message);
  await refreshAuthSession();
}

export async function signOutMemfire(): Promise<void> {
  const client = getSupabaseClient();
  if (client) {
    await client.auth.signOut().catch(() => {});
  }
  await localDb.setMeta('last_sync_at', null);
  emitSyncState({
    signedIn: false,
    email: null,
    userId: null,
    lastSyncAt: null,
    lastError: null,
  });
}

export async function syncNow(
  reason: 'startup' | 'batch' | 'background' | 'online' | 'manual' = 'manual'
): Promise<{ pushed: number; pulled: number }> {
  if (syncingPromise) return syncingPromise;

  const client = getSupabaseClient();
  if (!client) {
    if (reason === 'manual') {
      throw new Error('尚未配置 Supabase 同步地址与 Publishable Key');
    }
    return { pushed: 0, pulled: 0 };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    if (reason === 'manual') {
      throw new Error('当前处于离线状态，已暂存在本地待上传队列');
    }
    return { pushed: 0, pulled: 0 };
  }

  await localDb.ensureInitialized();

  const { data: sessData } = await client.auth.getSession();
  const user = sessData.session?.user;
  if (!user) {
    if (reason === 'manual') {
      throw new Error('请先登录 Supabase 云同步账号');
    }
    return { pushed: 0, pulled: 0 };
  }

  syncingPromise = (async () => {
    emitSyncState({
      syncing: true,
      lastError: null,
      signedIn: true,
      email: user.email ?? null,
      userId: user.id,
    });

    let pushed = 0;
    let pulled = 0;

    try {
      const dq = localDb.dirtyQueue;
      const nowIso = new Date().toISOString();

      // 1. Push dirty & deleted words (snapshot first to avoid wiping concurrent edits)
      const snapWordKeys = [...dq.wordKeys];
      const snapDeletedWordKeys = [...dq.deletedWordKeys];
      const wordPayloads: Array<Record<string, unknown>> = [];
      for (const wk of snapWordKeys) {
        const w = localDb.wordsByKey.get(wk);
        if (!w) continue;
        wordPayloads.push({
          user_id: user.id,
          word_key: w.word_key,
          word: w.word,
          phonetic: w.phonetic,
          pos: w.pos,
          meaning_cn: w.meaning_cn,
          meaning_detail: w.meaning_detail,
          study_mode: w.study_mode,
          deck: w.deck,
          tags: w.tags,
          examples: w.examples,
          mnemonic_book: w.mnemonic_book,
          mnemonic_ai: w.mnemonic_ai,
          mnemonic_ai_updated_at: w.mnemonic_ai_updated_at,
          user_note: w.user_note,
          synonyms: w.synonyms,
          antonyms: w.antonyms,
          derivatives: w.derivatives,
          phrases: w.phrases,
          confusables: w.confusables,
          priority: w.priority,
          skimmed_at: w.skimmed_at,
          is_custom: Boolean(w.is_custom),
          deleted: false,
          created_at: w.created_at,
          updated_at: w.updated_at || nowIso,
        });
      }
      for (const wk of snapDeletedWordKeys) {
        wordPayloads.push({
          user_id: user.id,
          word_key: wk,
          word: wk,
          deleted: true,
          updated_at: nowIso,
        });
      }
      for (const batch of chunkArray(wordPayloads, 100)) {
        const { error } = await client
          .from('user_words')
          .upsert(batch, { onConflict: 'user_id,word_key' });
        if (error) throw new Error(`同步词库失败: ${error.message}`);
        pushed += batch.length;
      }
      if (snapWordKeys.length > 0) {
        const pushedSet = new Set(snapWordKeys);
        dq.wordKeys = dq.wordKeys.filter((k) => !pushedSet.has(k));
      }
      if (snapDeletedWordKeys.length > 0) {
        const pushedDelSet = new Set(snapDeletedWordKeys);
        dq.deletedWordKeys = dq.deletedWordKeys.filter((k) => !pushedDelSet.has(k));
      }

      // 2. Push dirty cards
      const snapCardKeys = [...dq.cardKeys];
      const cardPayloads: Array<Record<string, unknown>> = [];
      for (const wk of snapCardKeys) {
        const w = localDb.wordsByKey.get(wk);
        if (!w) continue;
        const c = localDb.cardsByWordId.get(w.id);
        if (!c) continue;
        cardPayloads.push({
          user_id: user.id,
          word_key: c.word_key,
          state: c.state,
          due_at: c.due_at,
          stability: c.stability,
          difficulty: c.difficulty,
          reps: c.reps,
          lapses: c.lapses,
          last_review_at: c.last_review_at,
          fsrs_card_json: c.fsrs_card_json,
          updated_at: c.updated_at || nowIso,
        });
      }
      for (const batch of chunkArray(cardPayloads, 100)) {
        const { error } = await client
          .from('user_cards')
          .upsert(batch, { onConflict: 'user_id,word_key' });
        if (error) throw new Error(`同步记忆进度失败: ${error.message}`);
        pushed += batch.length;
      }
      if (snapCardKeys.length > 0) {
        const pushedCardSet = new Set(snapCardKeys);
        dq.cardKeys = dq.cardKeys.filter((k) => !pushedCardSet.has(k));
      }

      // 3. Push append-only review logs
      const snapReviewIds = [...dq.reviewClientIds];
      const logPayloads: Array<Record<string, unknown>> = [];
      for (const cid of snapReviewIds) {
        const l = localDb.reviewLogsByClientId.get(cid);
        if (!l) continue;
        logPayloads.push({
          user_id: user.id,
          client_id: l.client_id,
          word_key: l.word_key,
          rating: l.rating,
          study_mode: l.study_mode,
          spelling_input: l.spelling_input,
          elapsed_ms: l.elapsed_ms,
          prev_card_json: l.prev_card_json,
          new_card_json: l.new_card_json,
          review_date: l.review_date,
          reviewed_at: l.reviewed_at,
        });
      }
      for (const batch of chunkArray(logPayloads, 100)) {
        const { error } = await client
          .from('user_review_logs')
          .upsert(batch, { onConflict: 'user_id,client_id', ignoreDuplicates: true });
        if (error) throw new Error(`同步复习日志失败: ${error.message}`);
        pushed += batch.length;
      }
      if (snapReviewIds.length > 0) {
        const pushedLogSet = new Set(snapReviewIds);
        dq.reviewClientIds = dq.reviewClientIds.filter((id) => !pushedLogSet.has(id));
      }

      const snapDeletedReviewIds = [...dq.deletedReviewClientIds];
      if (snapDeletedReviewIds.length > 0) {
        for (const batch of chunkArray(snapDeletedReviewIds, 100)) {
          const { error } = await client
            .from('user_review_logs')
            .delete()
            .eq('user_id', user.id)
            .in('client_id', batch);
          if (error) throw new Error(`同步撤销复习记录失败: ${error.message}`);
          pushed += batch.length;
        }
        const pushedDelLogSet = new Set(snapDeletedReviewIds);
        dq.deletedReviewClientIds = dq.deletedReviewClientIds.filter(
          (id) => !pushedDelLogSet.has(id)
        );
      }

      // 4. Push dirty & deleted stories
      const snapStoryIds = [...dq.storyClientIds];
      const snapDeletedStoryIds = [...dq.deletedStoryClientIds];
      const storyPayloads: Array<Record<string, unknown>> = [];
      for (const cid of snapStoryIds) {
        const s = localDb.storiesByClientId.get(cid);
        if (!s) continue;
        storyPayloads.push({
          user_id: user.id,
          client_id: s.client_id,
          title: s.title,
          style: s.style,
          words_json: s.words,
          pairs_json: s.pairs,
          content_en: s.content_en,
          content_zh: s.content_zh,
          notes: s.notes,
          created_date: s.created_date,
          created_at: s.created_at,
          updated_at: s.updated_at || nowIso,
          deleted: false,
        });
      }
      for (const cid of snapDeletedStoryIds) {
        storyPayloads.push({
          user_id: user.id,
          client_id: cid,
          title: '',
          style: 'kaoyan_reading',
          content_en: '',
          created_date: getLocalDateString(),
          created_at: nowIso,
          updated_at: nowIso,
          deleted: true,
        });
      }
      for (const batch of chunkArray(storyPayloads, 50)) {
        const { error } = await client
          .from('user_stories')
          .upsert(batch, { onConflict: 'user_id,client_id' });
        if (error) throw new Error(`同步错词短文失败: ${error.message}`);
        pushed += batch.length;
      }
      if (snapStoryIds.length > 0) {
        const pushedStorySet = new Set(snapStoryIds);
        dq.storyClientIds = dq.storyClientIds.filter((id) => !pushedStorySet.has(id));
      }
      if (snapDeletedStoryIds.length > 0) {
        const pushedDelStorySet = new Set(snapDeletedStoryIds);
        dq.deletedStoryClientIds = dq.deletedStoryClientIds.filter(
          (id) => !pushedDelStorySet.has(id)
        );
      }

      // 5. Push dirty & deleted golden sentences
      const snapGoldenIds = [...dq.goldenClientIds];
      const snapDeletedGoldenIds = [...dq.deletedGoldenClientIds];
      const goldenPayloads: Array<Record<string, unknown>> = [];
      for (const cid of snapGoldenIds) {
        const g = localDb.goldenByClientId.get(cid);
        if (!g) continue;
        goldenPayloads.push({
          user_id: user.id,
          client_id: g.client_id,
          story_client_id: g.story_client_id,
          en: g.en,
          zh: g.zh,
          structure: g.structure,
          topic: g.topic,
          why: g.why,
          starred: g.starred,
          created_date: g.created_date,
          created_at: g.created_at,
          updated_at: g.updated_at || nowIso,
          deleted: false,
        });
      }
      for (const cid of snapDeletedGoldenIds) {
        goldenPayloads.push({
          user_id: user.id,
          client_id: cid,
          en: '',
          created_date: getLocalDateString(),
          created_at: nowIso,
          updated_at: nowIso,
          deleted: true,
        });
      }
      for (const batch of chunkArray(goldenPayloads, 50)) {
        const { error } = await client
          .from('user_golden_sentences')
          .upsert(batch, { onConflict: 'user_id,client_id' });
        if (error) throw new Error(`同步写作金句失败: ${error.message}`);
        pushed += batch.length;
      }
      if (snapGoldenIds.length > 0) {
        const pushedGoldenSet = new Set(snapGoldenIds);
        dq.goldenClientIds = dq.goldenClientIds.filter((id) => !pushedGoldenSet.has(id));
      }
      if (snapDeletedGoldenIds.length > 0) {
        const pushedDelGoldenSet = new Set(snapDeletedGoldenIds);
        dq.deletedGoldenClientIds = dq.deletedGoldenClientIds.filter(
          (id) => !pushedDelGoldenSet.has(id)
        );
      }

      // 6. Push syncable settings (NEVER includes ai_api_key!)
      if (dq.settingsDirty) {
        const pushedSettingsAt = getSettingsUpdatedAt();
        const { error } = await client.from('user_settings').upsert(
          {
            user_id: user.id,
            settings_json: getSyncableSettings(),
            updated_at: pushedSettingsAt || nowIso,
          },
          { onConflict: 'user_id' }
        );
        if (error) throw new Error(`同步设置失败: ${error.message}`);
        if (getSettingsUpdatedAt() === pushedSettingsAt) {
          dq.settingsDirty = false;
        }
        pushed += 1;
      }

      await localDb.saveDirtyQueue(dq);

      // 7. Pull remote deltas since lastSyncAt (or full paginated pull when pull schema bumps)
      const prevSyncAt = await localDb.getMeta<string | null>('last_sync_at');
      const storedPullVer = (await localDb.getMeta<number>('sync_pull_version')) ?? 1;
      const forceFullPull = storedPullVer < SYNC_PULL_VERSION;
      const sinceIso =
        prevSyncAt && !forceFullPull
          ? new Date(Math.max(0, toEpochMs(prevSyncAt) - 60_000)).toISOString()
          : null;

      const remoteWords = await fetchAllPages((fromIdx, toIdx) => {
        let q = client.from('user_words').select('*').eq('user_id', user.id);
        if (sinceIso) q = q.gt('updated_at', sinceIso);
        return q.order('id', { ascending: true }).range(fromIdx, toIdx);
      }, '拉取词库失败');

      if (remoteWords.length > 0) {
        const toPutWords: WordRecord[] = [];
        const toPutCards: CardRecord[] = [];
        for (const rw of remoteWords) {
          const wk = normalizeWordKey(String(rw.word_key || rw.word || ''));
          if (!wk) continue;
          const remoteUpdated = normalizeIso(String(rw.updated_at || ''), nowIso);
          const remoteMs = toEpochMs(remoteUpdated);
          const localW = localDb.wordsByKey.get(wk);
          const localMs = localW ? toEpochMs(localW.updated_at) : 0;

          if (rw.deleted) {
            if (localW && (!localW.user_modified || remoteMs >= localMs)) {
              await localDb.deleteWord(localW.id);
              localDb.dirtyQueue.deletedWordKeys = localDb.dirtyQueue.deletedWordKeys.filter(
                (k) => k !== wk
              );
              await localDb.saveDirtyQueue();
              pulled++;
            }
            continue;
          }

          if (!localW || !localW.user_modified || remoteMs > localMs) {
            const wordId = localW ? localW.id : localDb.nextWordId++;
            const rec: WordRecord = {
              id: wordId,
              word: String(rw.word || wk),
              word_key: wk,
              phonetic: String(rw.phonetic ?? localW?.phonetic ?? ''),
              pos: String(rw.pos ?? localW?.pos ?? ''),
              meaning_cn: String(rw.meaning_cn ?? localW?.meaning_cn ?? ''),
              meaning_detail: String(rw.meaning_detail ?? localW?.meaning_detail ?? ''),
              study_mode: rw.study_mode === 'spelling' ? 'spelling' : 'reading',
              deck: String(rw.deck ?? localW?.deck ?? '生词录入'),
              tags: safeJsonParse<string[]>(rw.tags, localW?.tags ?? []),
              examples: safeJsonParse<ExampleItem[]>(rw.examples, localW?.examples ?? []),
              mnemonic_book: String(rw.mnemonic_book ?? localW?.mnemonic_book ?? ''),
              mnemonic_ai: String(rw.mnemonic_ai ?? ''),
              mnemonic_ai_updated_at: String(rw.mnemonic_ai_updated_at ?? ''),
              user_note: String(rw.user_note ?? ''),
              synonyms: String(rw.synonyms ?? localW?.synonyms ?? ''),
              antonyms: String(rw.antonyms ?? localW?.antonyms ?? ''),
              derivatives: String(rw.derivatives ?? localW?.derivatives ?? ''),
              phrases: String(rw.phrases ?? localW?.phrases ?? ''),
              confusables: String(rw.confusables ?? localW?.confusables ?? ''),
              priority: Number(rw.priority ?? localW?.priority ?? 0),
              skimmed_at: String(rw.skimmed_at ?? ''),
              created_at: normalizeIso(String(rw.created_at || ''), localW?.created_at || nowIso),
              updated_at: remoteUpdated,
              is_custom: Boolean(rw.is_custom ?? localW?.is_custom ?? false),
              user_modified: true,
            };
            toPutWords.push(rec);
            if (!localW) {
              toPutCards.push({
                word_id: wordId,
                word_key: wk,
                state: 0,
                due_at: nowIso,
                stability: 0,
                difficulty: 0,
                reps: 0,
                lapses: 0,
                last_review_at: null,
                fsrs_card_json: serializeCard(createEmptyCard(new Date())),
                updated_at: '',
              });
            }
            pulled++;
          }
        }
        if (toPutWords.length > 0 || toPutCards.length > 0) {
          await localDb.putWordsBatch(toPutWords, toPutCards, false);
        }
      }

      const remoteCards = await fetchAllPages((fromIdx, toIdx) => {
        let q = client.from('user_cards').select('*').eq('user_id', user.id);
        if (sinceIso) q = q.gt('updated_at', sinceIso);
        return q.order('id', { ascending: true }).range(fromIdx, toIdx);
      }, '拉取记忆进度失败');

      if (remoteCards.length > 0) {
        const toPutCards: CardRecord[] = [];
        for (const rc of remoteCards) {
          const wk = normalizeWordKey(String(rc.word_key || ''));
          const localW = localDb.wordsByKey.get(wk);
          if (!localW) continue;
          const localC = localDb.cardsByWordId.get(localW.id);
          const remoteUpdated = normalizeIso(String(rc.updated_at || ''), nowIso);
          const remoteMs = toEpochMs(remoteUpdated);
          const localMs = localC ? toEpochMs(localC.updated_at) : 0;
          const remoteActive = Number(rc.reps ?? 0) > 0 || Number(rc.state ?? 0) > 0;
          const shouldOverwrite =
            !localC ||
            (localC.reps === 0 && localC.state === 0 && remoteActive) ||
            remoteMs > localMs;
          if (shouldOverwrite) {
            toPutCards.push({
              word_id: localW.id,
              word_key: wk,
              state: Number(rc.state ?? 0),
              due_at: normalizeIso(String(rc.due_at ?? ''), nowIso),
              stability: Number(rc.stability ?? 0),
              difficulty: Number(rc.difficulty ?? 0),
              reps: Number(rc.reps ?? 0),
              lapses: Number(rc.lapses ?? 0),
              last_review_at: rc.last_review_at
                ? normalizeIso(String(rc.last_review_at), nowIso)
                : null,
              fsrs_card_json: String(rc.fsrs_card_json || serializeCard(createEmptyCard())),
              updated_at: remoteUpdated,
            });
            pulled++;
          }
        }
        if (toPutCards.length > 0) {
          await localDb.putWordsBatch([], toPutCards, false);
        }
      }

      const remoteLogs = await fetchAllPages((fromIdx, toIdx) => {
        let q = client.from('user_review_logs').select('*').eq('user_id', user.id);
        if (sinceIso) q = q.gt('reviewed_at', sinceIso);
        return q.order('id', { ascending: true }).range(fromIdx, toIdx);
      }, '拉取复习记录失败');

      if (remoteLogs.length > 0) {
        const toInsertLogs: ReviewLogRecord[] = [];
        for (const rl of remoteLogs) {
          const cid = String(rl.client_id || '');
          if (!cid || localDb.reviewLogsByClientId.has(cid)) continue;
          const wk = normalizeWordKey(String(rl.word_key || ''));
          const w = localDb.wordsByKey.get(wk);
          if (!w) continue;
          toInsertLogs.push({
            client_id: cid,
            word_id: w.id,
            word_key: wk,
            rating: Number(rl.rating ?? 3),
            study_mode: rl.study_mode === 'spelling' ? 'spelling' : 'reading',
            spelling_input: rl.spelling_input ? String(rl.spelling_input) : null,
            elapsed_ms: Number(rl.elapsed_ms ?? 0),
            prev_card_json: String(rl.prev_card_json || '{}'),
            new_card_json: String(rl.new_card_json || '{}'),
            review_date: String(rl.review_date || getLocalDateString()),
            reviewed_at: normalizeIso(String(rl.reviewed_at || ''), nowIso),
          });
          pulled++;
        }
        if (toInsertLogs.length > 0) {
          await localDb.putLogsBatch(toInsertLogs, false);
        }
      }

      const remoteStories = await fetchAllPages((fromIdx, toIdx) => {
        let q = client.from('user_stories').select('*').eq('user_id', user.id);
        if (sinceIso) q = q.gt('updated_at', sinceIso);
        return q.order('id', { ascending: true }).range(fromIdx, toIdx);
      }, '拉取短文失败');

      if (remoteStories.length > 0) {
        for (const rs of remoteStories) {
          const cid = String(rs.client_id || '');
          if (!cid) continue;
          const localS = localDb.storiesByClientId.get(cid);
          const remoteUpdated = normalizeIso(String(rs.updated_at || ''), nowIso);
          const remoteMs = toEpochMs(remoteUpdated);
          const localMs = localS ? toEpochMs(localS.updated_at) : 0;
          if (rs.deleted) {
            if (localS?.id !== undefined && remoteMs >= localMs) {
              await localDb.deleteStory(localS.id);
              localDb.dirtyQueue.deletedStoryClientIds =
                localDb.dirtyQueue.deletedStoryClientIds.filter((x) => x !== cid);
              await localDb.saveDirtyQueue();
              pulled++;
            }
            continue;
          }
          if (!localS || remoteMs > localMs) {
            await localDb.putStory(
              {
                client_id: cid,
                title: String(rs.title || 'Story'),
                style: (rs.style as StoryStyle) || 'kaoyan_reading',
                words: safeJsonParse<StoryWordMeta[]>(rs.words_json, []),
                pairs: safeJsonParse<StoryPair[]>(rs.pairs_json, []),
                content_en: String(rs.content_en || ''),
                content_zh: String(rs.content_zh || ''),
                notes: String(rs.notes || ''),
                created_date: String(rs.created_date || getLocalDateString()),
                created_at: normalizeIso(String(rs.created_at || ''), nowIso),
                updated_at: remoteUpdated,
              },
              false
            );
            pulled++;
          }
        }
      }

      const remoteGolden = await fetchAllPages((fromIdx, toIdx) => {
        let q = client.from('user_golden_sentences').select('*').eq('user_id', user.id);
        if (sinceIso) q = q.gt('updated_at', sinceIso);
        return q.order('id', { ascending: true }).range(fromIdx, toIdx);
      }, '拉取写作金句失败');

      if (remoteGolden.length > 0) {
        for (const rg of remoteGolden) {
          const cid = String(rg.client_id || '');
          if (!cid) continue;
          const localG = localDb.goldenByClientId.get(cid);
          const remoteUpdated = normalizeIso(String(rg.updated_at || ''), nowIso);
          const remoteMs = toEpochMs(remoteUpdated);
          const localMs = localG ? toEpochMs(localG.updated_at) : 0;
          if (rg.deleted) {
            if (localG?.id !== undefined && remoteMs >= localMs) {
              await localDb.deleteGoldenSentence(localG.id);
              localDb.dirtyQueue.deletedGoldenClientIds =
                localDb.dirtyQueue.deletedGoldenClientIds.filter((x) => x !== cid);
              await localDb.saveDirtyQueue();
              pulled++;
            }
            continue;
          }
          if (!localG || remoteMs > localMs) {
            const storyCid = rg.story_client_id ? String(rg.story_client_id) : null;
            const matchedStory = storyCid ? localDb.storiesByClientId.get(storyCid) : undefined;
            await localDb.putGoldenSentence(
              {
                client_id: cid,
                story_id: matchedStory?.id ?? null,
                story_client_id: storyCid,
                en: String(rg.en || ''),
                zh: String(rg.zh || ''),
                structure: String(rg.structure || ''),
                topic: String(rg.topic || ''),
                why: String(rg.why || ''),
                starred: Number(rg.starred ?? 1),
                created_date: String(rg.created_date || getLocalDateString()),
                created_at: normalizeIso(String(rg.created_at || ''), nowIso),
                updated_at: remoteUpdated,
              },
              false
            );
            pulled++;
          }
        }
      }

      const { data: remoteSettingsRow, error: rsetErr } = await client
        .from('user_settings')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();
      if (rsetErr) throw new Error(`拉取设置失败: ${rsetErr.message}`);

      if (remoteSettingsRow && remoteSettingsRow.settings_json) {
        const remoteUpdated = normalizeIso(String(remoteSettingsRow.updated_at || ''), nowIso);
        const localUpdated = getSettingsUpdatedAt();
        if (!localUpdated || toEpochMs(remoteUpdated) > toEpochMs(localUpdated)) {
          saveSettingsPatch(remoteSettingsRow.settings_json as Record<string, unknown>, {
            updatedAt: remoteUpdated,
          });
          pulled++;
        }
      }

      await localDb.setMeta('sync_pull_version', SYNC_PULL_VERSION);
      await localDb.setMeta('last_sync_at', nowIso);
      emitSyncState({ syncing: false, lastSyncAt: nowIso, lastError: null });
      if (pulled > 0) {
        emitRemoteMerged();
      }
      return { pushed, pulled };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      emitSyncState({ syncing: false, lastError: msg });
      throw err;
    } finally {
      syncingPromise = null;
    }
  })();

  return syncingPromise;
}

export function initSyncListeners(): void {
  if (listenersInitialized) return;
  listenersInitialized = true;

  localDb.onDirtyChange((count) => {
    emitSyncState({ dirtyCount: count });
    if (count >= BATCH_THRESHOLD && currentState.signedIn && navigator.onLine) {
      if (autoSyncTimer) clearTimeout(autoSyncTimer);
      autoSyncTimer = setTimeout(() => {
        syncNow('batch').catch(() => {});
      }, 1500);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (
      document.visibilityState === 'hidden' &&
      currentState.signedIn &&
      getDirtyCount(localDb.dirtyQueue) > 0 &&
      navigator.onLine
    ) {
      syncNow('background').catch(() => {});
    }
  });

  window.addEventListener('pagehide', () => {
    if (
      currentState.signedIn &&
      getDirtyCount(localDb.dirtyQueue) > 0 &&
      navigator.onLine
    ) {
      syncNow('background').catch(() => {});
    }
  });

  window.addEventListener('online', () => {
    if (currentState.signedIn && getDirtyCount(localDb.dirtyQueue) > 0) {
      syncNow('online').catch(() => {});
    }
  });
}

export async function exportBackupJson(): Promise<string> {
  await localDb.ensureInitialized();
  const modifiedWords = await localDb.markWordsModifiedForExport();
  const studiedCards: Array<Record<string, unknown>> = [];
  for (const c of localDb.cardsByWordId.values()) {
    if (c.reps > 0 || c.state > 0) {
      studiedCards.push({
        word: c.word_key,
        state: c.state,
        due_at: c.due_at,
        stability: c.stability,
        difficulty: c.difficulty,
        reps: c.reps,
        lapses: c.lapses,
        last_review_at: c.last_review_at,
        fsrs_card_json: c.fsrs_card_json,
        updated_at: c.updated_at,
      });
    }
  }

  const logs = Array.from(localDb.reviewLogsByClientId.values()).map((l) => ({
    client_id: l.client_id,
    word: l.word_key,
    rating: l.rating,
    study_mode: l.study_mode,
    spelling_input: l.spelling_input,
    elapsed_ms: l.elapsed_ms,
    prev_card_json: l.prev_card_json,
    new_card_json: l.new_card_json,
    review_date: l.review_date,
    reviewed_at: l.reviewed_at,
  }));

  const stories = Array.from(localDb.storiesByClientId.values()).map((s) => ({
    client_id: s.client_id,
    title: s.title,
    style: s.style,
    words: s.words,
    pairs: s.pairs,
    content_en: s.content_en,
    content_zh: s.content_zh,
    notes: s.notes,
    created_date: s.created_date,
    created_at: s.created_at,
    updated_at: s.updated_at,
  }));

  const goldenSentences = Array.from(localDb.goldenByClientId.values()).map((g) => ({
    client_id: g.client_id,
    story_client_id: g.story_client_id,
    en: g.en,
    zh: g.zh,
    structure: g.structure,
    topic: g.topic,
    why: g.why,
    starred: g.starred,
    created_date: g.created_date,
    created_at: g.created_at,
    updated_at: g.updated_at,
  }));

  const payload = {
    format: 'kaoyan-vocab-pwa-backup-v1',
    exportedAt: new Date().toISOString(),
    note: 'Personal study progress backup (AI API keys strictly excluded)',
    words: modifiedWords.map((w) => ({
      word: w.word,
      phonetic: w.phonetic,
      pos: w.pos,
      meaning_cn: w.meaning_cn,
      meaning_detail: w.meaning_detail,
      study_mode: w.study_mode,
      deck: w.deck,
      tags: w.tags,
      examples: w.examples,
      mnemonic_book: w.mnemonic_book,
      mnemonic_ai: w.mnemonic_ai,
      mnemonic_ai_updated_at: w.mnemonic_ai_updated_at,
      user_note: w.user_note,
      synonyms: w.synonyms,
      antonyms: w.antonyms,
      derivatives: w.derivatives,
      phrases: w.phrases,
      confusables: w.confusables,
      priority: w.priority,
      skimmed_at: w.skimmed_at,
      created_at: w.created_at,
      updated_at: w.updated_at,
      is_custom: Boolean(w.is_custom),
    })),
    cards: studiedCards,
    reviewLogs: logs,
    stories,
    goldenSentences,
    settings: getSyncableSettings(),
  };

  return JSON.stringify(payload, null, 2);
}

export async function importBackupJson(rawText: string): Promise<BackupImportSummary> {
  await localDb.ensureInitialized();
  const parsed = JSON.parse(rawText) as {
    format?: string;
    words?: Array<Record<string, unknown>>;
    cards?: Array<Record<string, unknown>>;
    reviewLogs?: Array<Record<string, unknown>>;
    stories?: Array<Record<string, unknown>>;
    goldenSentences?: Array<Record<string, unknown>>;
    settings?: Record<string, unknown>;
  };

  const nowIso = new Date().toISOString();
  const legacyIdToWordKey = new Map<number, string>();
  let restoredWords = 0;
  let restoredCards = 0;
  let restoredLogs = 0;
  let restoredStories = 0;
  let restoredGolden = 0;
  let restoredSettings = false;

  const wordsToPut: WordRecord[] = [];
  const cardsToPut: CardRecord[] = [];

  for (const rawW of parsed.words ?? []) {
    const wordText = String(rawW.word || '').trim();
    if (!wordText) continue;
    const wk = normalizeWordKey(wordText);
    if (typeof rawW.id === 'number') {
      legacyIdToWordKey.set(rawW.id, wk);
    }

    const existing = localDb.wordsByKey.get(wk);
    const wordId = existing ? existing.id : localDb.nextWordId++;
    const tags = safeJsonParse<string[]>(rawW.tags, existing?.tags ?? []);
    const examples = safeJsonParse<ExampleItem[]>(rawW.examples, existing?.examples ?? []);

    const rec: WordRecord = {
      id: wordId,
      word: existing?.word ?? wordText,
      word_key: wk,
      phonetic: String(rawW.phonetic ?? existing?.phonetic ?? ''),
      pos: String(rawW.pos ?? existing?.pos ?? ''),
      meaning_cn: String(rawW.meaning_cn ?? existing?.meaning_cn ?? ''),
      meaning_detail: String(rawW.meaning_detail ?? existing?.meaning_detail ?? ''),
      study_mode: rawW.study_mode === 'spelling' ? 'spelling' : 'reading',
      deck: String(rawW.deck ?? existing?.deck ?? '生词录入'),
      tags,
      examples,
      mnemonic_book: String(rawW.mnemonic_book ?? existing?.mnemonic_book ?? ''),
      mnemonic_ai: String(rawW.mnemonic_ai ?? existing?.mnemonic_ai ?? ''),
      mnemonic_ai_updated_at: String(
        rawW.mnemonic_ai_updated_at ?? existing?.mnemonic_ai_updated_at ?? ''
      ),
      user_note: String(rawW.user_note ?? existing?.user_note ?? ''),
      synonyms: String(rawW.synonyms ?? existing?.synonyms ?? ''),
      antonyms: String(rawW.antonyms ?? existing?.antonyms ?? ''),
      derivatives: String(rawW.derivatives ?? existing?.derivatives ?? ''),
      phrases: String(rawW.phrases ?? existing?.phrases ?? ''),
      confusables: String(rawW.confusables ?? existing?.confusables ?? ''),
      priority: Number(rawW.priority ?? existing?.priority ?? 0),
      skimmed_at: String(rawW.skimmed_at || existing?.skimmed_at || ''),
      created_at: normalizeIso(String(rawW.created_at || existing?.created_at || ''), nowIso),
      updated_at: normalizeIso(String(rawW.updated_at || ''), nowIso),
      is_custom: Boolean(rawW.is_custom ?? !existing),
      user_modified: true,
    };

    wordsToPut.push(rec);
    if (!existing) {
      cardsToPut.push({
        word_id: wordId,
        word_key: wk,
        state: 0,
        due_at: nowIso,
        stability: 0,
        difficulty: 0,
        reps: 0,
        lapses: 0,
        last_review_at: null,
        fsrs_card_json: serializeCard(createEmptyCard()),
        updated_at: rec.created_at,
      });
    }
    restoredWords++;
  }

  if (wordsToPut.length > 0 || cardsToPut.length > 0) {
    await localDb.putWordsBatch(wordsToPut, cardsToPut, true);
  }

  const cardUpdates: CardRecord[] = [];
  for (const rawC of parsed.cards ?? []) {
    let wk = normalizeWordKey(String(rawC.word || rawC.word_key || ''));
    if (!wk && typeof rawC.word_id === 'number') {
      wk = legacyIdToWordKey.get(rawC.word_id) ?? '';
    }
    if (!wk) continue;
    const w = localDb.wordsByKey.get(wk);
    if (!w) continue;
    const reps = Number(rawC.reps ?? 0);
    const state = Number(rawC.state ?? 0);
    if (reps === 0 && state === 0) continue;

    cardUpdates.push({
      word_id: w.id,
      word_key: wk,
      state,
      due_at: normalizeIso(String(rawC.due_at ?? ''), nowIso),
      stability: Number(rawC.stability ?? 0),
      difficulty: Number(rawC.difficulty ?? 0),
      reps,
      lapses: Number(rawC.lapses ?? 0),
      last_review_at: rawC.last_review_at
        ? normalizeIso(String(rawC.last_review_at), nowIso)
        : null,
      fsrs_card_json: String(rawC.fsrs_card_json || serializeCard(createEmptyCard())),
      updated_at: normalizeIso(String(rawC.updated_at || rawC.last_review_at || ''), nowIso),
    });
    restoredCards++;
  }
  if (cardUpdates.length > 0) {
    await localDb.putWordsBatch([], cardUpdates, true);
  }

  const logUpdates: ReviewLogRecord[] = [];
  for (const rawL of parsed.reviewLogs ?? []) {
    let wk = normalizeWordKey(String(rawL.word || rawL.word_key || ''));
    if (!wk && typeof rawL.word_id === 'number') {
      wk = legacyIdToWordKey.get(rawL.word_id) ?? '';
    }
    const w = wk ? localDb.wordsByKey.get(wk) : undefined;
    if (!w) continue;
    const cid = String(
      rawL.client_id ||
        `imported-${w.word_key}-${rawL.reviewed_at || ''}-${rawL.rating || ''}`
    );
    if (localDb.reviewLogsByClientId.has(cid)) continue;

    logUpdates.push({
      client_id: cid,
      word_id: w.id,
      word_key: w.word_key,
      rating: Number(rawL.rating ?? 3),
      study_mode: rawL.study_mode === 'spelling' ? 'spelling' : 'reading',
      spelling_input: rawL.spelling_input ? String(rawL.spelling_input) : null,
      elapsed_ms: Number(rawL.elapsed_ms ?? 0),
      prev_card_json: String(rawL.prev_card_json || '{}'),
      new_card_json: String(rawL.new_card_json || '{}'),
      review_date: String(rawL.review_date || getLocalDateString()),
      reviewed_at: normalizeIso(String(rawL.reviewed_at || ''), nowIso),
    });
    restoredLogs++;
  }
  if (logUpdates.length > 0) {
    await localDb.putLogsBatch(logUpdates, true);
  }

  const storyIdMap = new Map<number, string>();
  for (const rawS of parsed.stories ?? []) {
    const cid = String(
      rawS.client_id || `imported-story-${rawS.id ?? generateUuid()}`
    );
    if (typeof rawS.id === 'number') storyIdMap.set(rawS.id, cid);
    const wordsMeta = safeJsonParse<StoryWordMeta[]>(rawS.words ?? rawS.words_json, []);
    const pairs = safeJsonParse<StoryPair[]>(rawS.pairs ?? rawS.pairs_json, []);

    const rec: StoryRecord = {
      client_id: cid,
      title: String(rawS.title || 'Story'),
      style: (rawS.style as StoryStyle) || 'kaoyan_reading',
      words: wordsMeta,
      pairs,
      content_en: String(rawS.content_en || ''),
      content_zh: String(rawS.content_zh || ''),
      notes: String(rawS.notes || ''),
      created_date: String(rawS.created_date || getLocalDateString()),
      created_at: String(rawS.created_at || nowIso),
      updated_at: String(rawS.updated_at || rawS.created_at || nowIso),
    };
    await localDb.putStory(rec, true);
    restoredStories++;
  }

  for (const rawG of parsed.goldenSentences ?? []) {
    const cid = String(
      rawG.client_id || `imported-golden-${rawG.id ?? generateUuid()}`
    );
    const storyCid = rawG.story_client_id
      ? String(rawG.story_client_id)
      : typeof rawG.story_id === 'number'
      ? storyIdMap.get(rawG.story_id) ?? null
      : null;
    const matchedStory = storyCid ? localDb.storiesByClientId.get(storyCid) : undefined;
    const rec: GoldenSentenceRecord = {
      client_id: cid,
      story_id: matchedStory?.id ?? null,
      story_client_id: storyCid,
      en: String(rawG.en || ''),
      zh: String(rawG.zh || ''),
      structure: String(rawG.structure || ''),
      topic: String(rawG.topic || ''),
      why: String(rawG.why || ''),
      starred: Number(rawG.starred ?? 1),
      created_date: String(rawG.created_date || getLocalDateString()),
      created_at: String(rawG.created_at || nowIso),
      updated_at: String(rawG.updated_at || rawG.created_at || nowIso),
    };
    await localDb.putGoldenSentence(rec, true);
    restoredGolden++;
  }

  if (parsed.settings && typeof parsed.settings === 'object') {
    const { syncableChanged } = saveSettingsPatch(parsed.settings);
    if (syncableChanged) {
      await localDb.markSettingsDirty();
      restoredSettings = true;
    }
  }

  emitSyncState();
  emitRemoteMerged();

  return {
    restoredWords,
    restoredCards,
    restoredLogs,
    restoredStories,
    restoredGolden,
    restoredSettings,
  };
}
