import type { ExampleItem, StoryPair, StoryStyle, StoryWordMeta } from '../types';
import { createEmptyCard, serializeCard } from './fsrs';
import { getLocalDateString, normalizeWordKey } from './utils';

export interface WordRecord {
  id: number;
  word: string;
  word_key: string;
  phonetic: string;
  pos: string;
  meaning_cn: string;
  meaning_detail: string;
  study_mode: 'reading' | 'spelling';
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
  skimmed_at: string;
  created_at: string;
  updated_at: string;
  is_custom?: boolean;
  user_modified?: boolean;
}

export interface CardRecord {
  word_id: number;
  word_key: string;
  state: number;
  due_at: string;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  last_review_at: string | null;
  fsrs_card_json: string;
  updated_at: string;
}

export interface ReviewLogRecord {
  id?: number;
  client_id: string;
  word_id: number;
  word_key: string;
  rating: number;
  study_mode: 'reading' | 'spelling';
  spelling_input: string | null;
  elapsed_ms: number;
  prev_card_json: string;
  new_card_json: string;
  review_date: string;
  reviewed_at: string;
}

export interface StoryRecord {
  id?: number;
  client_id: string;
  title: string;
  style: StoryStyle;
  words: StoryWordMeta[];
  pairs: StoryPair[];
  content_en: string;
  content_zh: string;
  notes: string;
  created_date: string;
  created_at: string;
  updated_at: string;
}

export interface GoldenSentenceRecord {
  id?: number;
  client_id: string;
  story_id: number | null;
  story_client_id: string | null;
  en: string;
  zh: string;
  structure: string;
  topic: string;
  why: string;
  starred: number;
  created_date: string;
  created_at: string;
  updated_at: string;
}

export interface CustomWallpaperRecord {
  id: string;
  title: string;
  quote: string;
  dataUrl: string;
  filename: string;
  created_at: string;
}

export interface DirtyQueue {
  wordKeys: string[];
  cardKeys: string[];
  reviewClientIds: string[];
  storyClientIds: string[];
  goldenClientIds: string[];
  deletedWordKeys: string[];
  deletedReviewClientIds: string[];
  deletedStoryClientIds: string[];
  deletedGoldenClientIds: string[];
  settingsDirty: boolean;
}

const EMPTY_DIRTY_QUEUE: DirtyQueue = {
  wordKeys: [],
  cardKeys: [],
  reviewClientIds: [],
  storyClientIds: [],
  goldenClientIds: [],
  deletedWordKeys: [],
  deletedReviewClientIds: [],
  deletedStoryClientIds: [],
  deletedGoldenClientIds: [],
  settingsDirty: false,
};

interface SeedFile {
  version: number;
  total: number;
  words: Array<{
    id: number;
    word: string;
    phonetic?: string;
    pos?: string;
    meaning_cn?: string;
    meaning_detail?: string;
    study_mode?: string;
    deck?: string;
    tags?: string[];
    examples?: ExampleItem[];
    mnemonic_book?: string;
    synonyms?: string;
    antonyms?: string;
    derivatives?: string;
    phrases?: string;
    confusables?: string;
    priority?: number;
  }>;
}

const DB_NAME = 'kaoyan_vocab_pwa_v1';
const DB_VERSION = 1;
const CURRENT_SEED_VERSION = 1;

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

export function getDirtyCount(dq: DirtyQueue): number {
  return (
    dq.wordKeys.length +
    dq.cardKeys.length +
    dq.reviewClientIds.length +
    dq.storyClientIds.length +
    dq.goldenClientIds.length +
    dq.deletedWordKeys.length +
    dq.deletedReviewClientIds.length +
    dq.deletedStoryClientIds.length +
    dq.deletedGoldenClientIds.length +
    (dq.settingsDirty ? 1 : 0)
  );
}

class LocalDatabase {
  private idb: IDBDatabase | null = null;
  private initPromise: Promise<void> | null = null;
  private dirtyListeners = new Set<(count: number) => void>();

  wordsById = new Map<number, WordRecord>();
  wordsByKey = new Map<string, WordRecord>();
  cardsByWordId = new Map<number, CardRecord>();
  reviewLogsById = new Map<number, ReviewLogRecord>();
  reviewLogsByClientId = new Map<string, ReviewLogRecord>();
  storiesById = new Map<number, StoryRecord>();
  storiesByClientId = new Map<string, StoryRecord>();
  goldenById = new Map<number, GoldenSentenceRecord>();
  goldenByClientId = new Map<string, GoldenSentenceRecord>();
  customWallpapers: CustomWallpaperRecord[] = [];
  nextWordId = 10000;
  dirtyQueue: DirtyQueue = { ...EMPTY_DIRTY_QUEUE };

  onDirtyChange(cb: (count: number) => void): () => void {
    this.dirtyListeners.add(cb);
    return () => {
      this.dirtyListeners.delete(cb);
    };
  }

  private emitDirty() {
    const count = getDirtyCount(this.dirtyQueue);
    for (const cb of this.dirtyListeners) {
      try {
        cb(count);
      } catch {
        // ignore
      }
    }
  }

  private openIdb(): Promise<IDBDatabase> {
    if (this.idb) return Promise.resolve(this.idb);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('words')) {
          const store = db.createObjectStore('words', { keyPath: 'id' });
          store.createIndex('by_key', 'word_key', { unique: true });
        }
        if (!db.objectStoreNames.contains('cards')) {
          const store = db.createObjectStore('cards', { keyPath: 'word_id' });
          store.createIndex('by_key', 'word_key', { unique: true });
        }
        if (!db.objectStoreNames.contains('review_logs')) {
          const store = db.createObjectStore('review_logs', {
            keyPath: 'id',
            autoIncrement: true,
          });
          store.createIndex('by_client_id', 'client_id', { unique: true });
          store.createIndex('by_review_date', 'review_date', { unique: false });
        }
        if (!db.objectStoreNames.contains('stories')) {
          const store = db.createObjectStore('stories', {
            keyPath: 'id',
            autoIncrement: true,
          });
          store.createIndex('by_client_id', 'client_id', { unique: true });
        }
        if (!db.objectStoreNames.contains('golden_sentences')) {
          const store = db.createObjectStore('golden_sentences', {
            keyPath: 'id',
            autoIncrement: true,
          });
          store.createIndex('by_client_id', 'client_id', { unique: true });
        }
        if (!db.objectStoreNames.contains('custom_wallpapers')) {
          db.createObjectStore('custom_wallpapers', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      };
      req.onsuccess = () => {
        this.idb = req.result;
        resolve(req.result);
      };
      req.onerror = () => reject(req.error ?? new Error('无法打开本地 IndexedDB 数据库'));
    });
  }

  async ensureInitialized(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = this._initInternal();
    try {
      await this.initPromise;
    } catch (err) {
      this.initPromise = null;
      throw err;
    }
  }

  private async _initInternal(): Promise<void> {
    const db = await this.openIdb();

    const metaTx = db.transaction(['meta', 'words'], 'readonly');
    const seedMeta = await reqToPromise<{ key: string; value: number } | undefined>(
      metaTx.objectStore('meta').get('seed_version')
    );
    const wordCount = await reqToPromise<number>(metaTx.objectStore('words').count());

    if (!seedMeta || seedMeta.value < CURRENT_SEED_VERSION || wordCount === 0) {
      await this.hydrateFromSeed(db);
    }

    await this.loadAllIntoMemory(db);
  }

  private async hydrateFromSeed(db: IDBDatabase): Promise<void> {
    const res = await fetch('./vocab-seed.json');
    if (!res.ok) {
      throw new Error(`加载离线词库种子失败 (HTTP ${res.status})`);
    }
    const seed = (await res.json()) as SeedFile;
    const now = new Date();
    const nowIso = now.toISOString();
    const emptyCardJson = serializeCard(createEmptyCard(now));

    // Preserve any existing user words/cards if upgrading seed version
    const readTx = db.transaction(['words', 'cards'], 'readonly');
    const existingWords = await reqToPromise<WordRecord[]>(readTx.objectStore('words').getAll());
    const existingCards = await reqToPromise<CardRecord[]>(readTx.objectStore('cards').getAll());
    const existingByKey = new Map(existingWords.map((w) => [w.word_key, w]));
    const existingCardById = new Map(existingCards.map((c) => [c.word_id, c]));

    const tx = db.transaction(['words', 'cards', 'meta'], 'readwrite');
    const wStore = tx.objectStore('words');
    const cStore = tx.objectStore('cards');
    const mStore = tx.objectStore('meta');

    for (const raw of seed.words) {
      const key = normalizeWordKey(raw.word);
      const prevW = existingByKey.get(key);
      if (prevW) continue;

      const wordRec: WordRecord = {
        id: raw.id,
        word: raw.word,
        word_key: key,
        phonetic: raw.phonetic ?? '',
        pos: raw.pos ?? '',
        meaning_cn: raw.meaning_cn ?? '',
        meaning_detail: raw.meaning_detail ?? '',
        study_mode: raw.study_mode === 'spelling' ? 'spelling' : 'reading',
        deck: raw.deck ?? '真题大纲',
        tags: Array.isArray(raw.tags) ? raw.tags : [],
        examples: Array.isArray(raw.examples) ? raw.examples : [],
        mnemonic_book: raw.mnemonic_book ?? '',
        mnemonic_ai: '',
        mnemonic_ai_updated_at: '',
        user_note: '',
        synonyms: raw.synonyms ?? '',
        antonyms: raw.antonyms ?? '',
        derivatives: raw.derivatives ?? '',
        phrases: raw.phrases ?? '',
        confusables: raw.confusables ?? '',
        priority: Number(raw.priority ?? 0),
        skimmed_at: '',
        created_at: nowIso,
        updated_at: '',
        is_custom: false,
        user_modified: false,
      };
      wStore.put(wordRec);

      if (!existingCardById.has(raw.id)) {
        const cardRec: CardRecord = {
          word_id: raw.id,
          word_key: key,
          state: 0,
          due_at: nowIso,
          stability: 0,
          difficulty: 0,
          reps: 0,
          lapses: 0,
          last_review_at: null,
          fsrs_card_json: emptyCardJson,
          updated_at: '',
        };
        cStore.put(cardRec);
      }
    }

    mStore.put({ key: 'seed_version', value: CURRENT_SEED_VERSION });
    await txDone(tx);
  }

  private async loadAllIntoMemory(db: IDBDatabase): Promise<void> {
    const tx = db.transaction(
      [
        'words',
        'cards',
        'review_logs',
        'stories',
        'golden_sentences',
        'custom_wallpapers',
        'meta',
      ],
      'readonly'
    );

    const [words, cards, logs, stories, golden, wallpapers, dirtyMeta] = await Promise.all([
      reqToPromise<WordRecord[]>(tx.objectStore('words').getAll()),
      reqToPromise<CardRecord[]>(tx.objectStore('cards').getAll()),
      reqToPromise<ReviewLogRecord[]>(tx.objectStore('review_logs').getAll()),
      reqToPromise<StoryRecord[]>(tx.objectStore('stories').getAll()),
      reqToPromise<GoldenSentenceRecord[]>(tx.objectStore('golden_sentences').getAll()),
      reqToPromise<CustomWallpaperRecord[]>(tx.objectStore('custom_wallpapers').getAll()),
      reqToPromise<{ key: string; value: DirtyQueue } | undefined>(
        tx.objectStore('meta').get('dirty_queue')
      ),
    ]);

    this.wordsById.clear();
    this.wordsByKey.clear();
    this.cardsByWordId.clear();
    this.reviewLogsById.clear();
    this.reviewLogsByClientId.clear();
    this.storiesById.clear();
    this.storiesByClientId.clear();
    this.goldenById.clear();
    this.goldenByClientId.clear();

    let maxId = 9999;
    const nowIso = new Date().toISOString();
    const fallbackCardJson = serializeCard(createEmptyCard(new Date()));

    for (const w of words) {
      this.wordsById.set(w.id, w);
      this.wordsByKey.set(w.word_key, w);
      if (w.id > maxId) maxId = w.id;
    }
    this.nextWordId = maxId + 1;

    for (const c of cards) {
      this.cardsByWordId.set(c.word_id, c);
    }

    // Ensure invariant: every word has a card record in memory
    for (const w of words) {
      if (!this.cardsByWordId.has(w.id)) {
        this.cardsByWordId.set(w.id, {
          word_id: w.id,
          word_key: w.word_key,
          state: 0,
          due_at: nowIso,
          stability: 0,
          difficulty: 0,
          reps: 0,
          lapses: 0,
          last_review_at: null,
          fsrs_card_json: fallbackCardJson,
          updated_at: nowIso,
        });
      }
    }

    for (const l of logs) {
      if (l.id !== undefined) this.reviewLogsById.set(l.id, l);
      this.reviewLogsByClientId.set(l.client_id, l);
    }

    for (const s of stories) {
      if (s.id !== undefined) this.storiesById.set(s.id, s);
      this.storiesByClientId.set(s.client_id, s);
    }

    for (const g of golden) {
      if (g.id !== undefined) this.goldenById.set(g.id, g);
      this.goldenByClientId.set(g.client_id, g);
    }

    this.customWallpapers = wallpapers.sort((a, b) => a.created_at.localeCompare(b.created_at));
    this.dirtyQueue = dirtyMeta?.value
      ? { ...EMPTY_DIRTY_QUEUE, ...dirtyMeta.value }
      : { ...EMPTY_DIRTY_QUEUE };
    this.emitDirty();
  }

  async getMeta<T>(key: string): Promise<T | undefined> {
    const db = await this.openIdb();
    const tx = db.transaction(['meta'], 'readonly');
    const row = await reqToPromise<{ key: string; value: T } | undefined>(
      tx.objectStore('meta').get(key)
    );
    return row?.value;
  }

  async setMeta<T>(key: string, value: T): Promise<void> {
    const db = await this.openIdb();
    const tx = db.transaction(['meta'], 'readwrite');
    tx.objectStore('meta').put({ key, value });
    await txDone(tx);
  }

  private addDirtySet(key: Exclude<keyof DirtyQueue, 'settingsDirty'>, values: string[]): void {
    if (values.length === 0) return;
    const set = new Set(this.dirtyQueue[key]);
    for (const v of values) set.add(v);
    this.dirtyQueue[key] = Array.from(set);
  }

  async saveDirtyQueue(queue?: DirtyQueue): Promise<void> {
    if (queue) this.dirtyQueue = queue;
    await this.setMeta('dirty_queue', this.dirtyQueue);
    this.emitDirty();
  }

  async markSettingsDirty(): Promise<void> {
    this.dirtyQueue.settingsDirty = true;
    await this.saveDirtyQueue();
  }

  async putWordAndCard(
    word: WordRecord,
    card?: CardRecord,
    markWordDirty = true,
    markCardDirty = false
  ): Promise<void> {
    this.wordsById.set(word.id, word);
    this.wordsByKey.set(word.word_key, word);
    if (word.id >= this.nextWordId) this.nextWordId = word.id + 1;
    if (card) this.cardsByWordId.set(word.id, card);

    const db = await this.openIdb();
    const stores = card ? ['words', 'cards', 'meta'] : ['words', 'meta'];
    const tx = db.transaction(stores, 'readwrite');
    tx.objectStore('words').put(word);
    if (card) tx.objectStore('cards').put(card);

    if (markWordDirty) {
      this.dirtyQueue.deletedWordKeys = this.dirtyQueue.deletedWordKeys.filter(
        (k) => k !== word.word_key
      );
      this.addDirtySet('wordKeys', [word.word_key]);
    }
    if (markCardDirty && card) {
      this.addDirtySet('cardKeys', [card.word_key]);
    }
    tx.objectStore('meta').put({ key: 'dirty_queue', value: this.dirtyQueue });
    await txDone(tx);
    this.emitDirty();
  }

  async putWordsBatch(words: WordRecord[], cards: CardRecord[], markDirty = true): Promise<void> {
    const db = await this.openIdb();
    const tx = db.transaction(['words', 'cards', 'meta'], 'readwrite');
    const wStore = tx.objectStore('words');
    const cStore = tx.objectStore('cards');
    const dirtyWKeys: string[] = [];
    const dirtyCKeys: string[] = [];

    for (const w of words) {
      this.wordsById.set(w.id, w);
      this.wordsByKey.set(w.word_key, w);
      if (w.id >= this.nextWordId) this.nextWordId = w.id + 1;
      wStore.put(w);
      if (markDirty) dirtyWKeys.push(w.word_key);
    }
    for (const c of cards) {
      this.cardsByWordId.set(c.word_id, c);
      cStore.put(c);
      if (markDirty) dirtyCKeys.push(c.word_key);
    }
    if (markDirty) {
      this.addDirtySet('wordKeys', dirtyWKeys);
      this.addDirtySet('cardKeys', dirtyCKeys);
      this.dirtyQueue.deletedWordKeys = this.dirtyQueue.deletedWordKeys.filter(
        (k) => !dirtyWKeys.includes(k)
      );
      tx.objectStore('meta').put({ key: 'dirty_queue', value: this.dirtyQueue });
    }
    await txDone(tx);
    if (markDirty) this.emitDirty();
  }

  async deleteWord(wordId: number): Promise<boolean> {
    const w = this.wordsById.get(wordId);
    if (!w) return false;
    this.wordsById.delete(wordId);
    this.wordsByKey.delete(w.word_key);
    this.cardsByWordId.delete(wordId);

    const db = await this.openIdb();
    const tx = db.transaction(['words', 'cards', 'meta'], 'readwrite');
    tx.objectStore('words').delete(wordId);
    tx.objectStore('cards').delete(wordId);
    this.addDirtySet('deletedWordKeys', [w.word_key]);
    this.dirtyQueue.wordKeys = this.dirtyQueue.wordKeys.filter((k) => k !== w.word_key);
    this.dirtyQueue.cardKeys = this.dirtyQueue.cardKeys.filter((k) => k !== w.word_key);
    tx.objectStore('meta').put({ key: 'dirty_queue', value: this.dirtyQueue });
    await txDone(tx);
    this.emitDirty();
    return true;
  }

  async putCardAndLog(
    card: CardRecord,
    log: ReviewLogRecord,
    markDirty = true
  ): Promise<ReviewLogRecord> {
    this.cardsByWordId.set(card.word_id, card);
    const db = await this.openIdb();
    const tx = db.transaction(['cards', 'review_logs', 'meta'], 'readwrite');
    tx.objectStore('cards').put(card);
    const logReq = tx.objectStore('review_logs').put(log);
    const assignedId = Number(await reqToPromise(logReq));
    const savedLog: ReviewLogRecord = { ...log, id: assignedId };
    this.reviewLogsById.set(assignedId, savedLog);
    this.reviewLogsByClientId.set(savedLog.client_id, savedLog);

    if (markDirty) {
      this.addDirtySet('cardKeys', [card.word_key]);
      this.addDirtySet('reviewClientIds', [savedLog.client_id]);
      tx.objectStore('meta').put({ key: 'dirty_queue', value: this.dirtyQueue });
    }
    await txDone(tx);
    if (markDirty) this.emitDirty();
    return savedLog;
  }

  async putLogsBatch(logs: ReviewLogRecord[], markDirty = false): Promise<void> {
    if (logs.length === 0) return;
    const db = await this.openIdb();
    const tx = db.transaction(['review_logs', 'meta'], 'readwrite');
    const store = tx.objectStore('review_logs');
    const addedClientIds: string[] = [];

    for (const l of logs) {
      if (this.reviewLogsByClientId.has(l.client_id)) continue;
      const toPut = { ...l };
      delete toPut.id;
      const assignedId = Number(await reqToPromise(store.add(toPut)));
      const saved = { ...toPut, id: assignedId };
      this.reviewLogsById.set(assignedId, saved);
      this.reviewLogsByClientId.set(saved.client_id, saved);
      if (markDirty) addedClientIds.push(saved.client_id);
    }

    if (markDirty && addedClientIds.length > 0) {
      this.addDirtySet('reviewClientIds', addedClientIds);
      tx.objectStore('meta').put({ key: 'dirty_queue', value: this.dirtyQueue });
    }
    await txDone(tx);
    if (markDirty && addedClientIds.length > 0) this.emitDirty();
  }

  async undoReviewTransaction(logId?: number): Promise<{ undone: ReviewLogRecord; restoredCard: CardRecord } | null> {
    let target: ReviewLogRecord | undefined;
    if (logId) {
      target = this.reviewLogsById.get(logId);
    } else {
      let maxId = -1;
      for (const l of this.reviewLogsById.values()) {
        if ((l.id ?? 0) > maxId) {
          maxId = l.id ?? 0;
          target = l;
        }
      }
    }
    if (!target || target.id === undefined) return null;

    const prevRaw = JSON.parse(target.prev_card_json) as Record<string, unknown>;
    const existingCard = this.cardsByWordId.get(target.word_id);
    const nowIso = new Date().toISOString();
    const restoredCard: CardRecord = {
      word_id: target.word_id,
      word_key: existingCard?.word_key ?? target.word_key,
      state: Number(prevRaw.state ?? 0),
      due_at: prevRaw.due ? String(prevRaw.due) : nowIso,
      stability: Number(prevRaw.stability ?? 0),
      difficulty: Number(prevRaw.difficulty ?? 0),
      reps: Number(prevRaw.reps ?? 0),
      lapses: Number(prevRaw.lapses ?? 0),
      last_review_at: prevRaw.last_review ? String(prevRaw.last_review) : null,
      fsrs_card_json: target.prev_card_json,
      updated_at: nowIso,
    };

    this.cardsByWordId.set(restoredCard.word_id, restoredCard);
    this.reviewLogsById.delete(target.id);
    this.reviewLogsByClientId.delete(target.client_id);

    const db = await this.openIdb();
    const tx = db.transaction(['cards', 'review_logs', 'meta'], 'readwrite');
    tx.objectStore('cards').put(restoredCard);
    tx.objectStore('review_logs').delete(target.id);
    this.addDirtySet('cardKeys', [restoredCard.word_key]);
    const wasUnsynced = this.dirtyQueue.reviewClientIds.includes(target.client_id);
    if (wasUnsynced) {
      this.dirtyQueue.reviewClientIds = this.dirtyQueue.reviewClientIds.filter(
        (cid) => cid !== target!.client_id
      );
    } else {
      this.addDirtySet('deletedReviewClientIds', [target.client_id]);
    }
    tx.objectStore('meta').put({ key: 'dirty_queue', value: this.dirtyQueue });
    await txDone(tx);
    this.emitDirty();

    return { undone: target, restoredCard };
  }

  async putStory(story: StoryRecord, markDirty = true): Promise<StoryRecord> {
    const db = await this.openIdb();
    const tx = db.transaction(['stories', 'meta'], 'readwrite');
    const existing = this.storiesByClientId.get(story.client_id);
    const toStore = { ...story };
    if (existing?.id !== undefined) {
      toStore.id = existing.id;
    } else if (toStore.id === undefined) {
      delete toStore.id;
    }
    const id = Number(await reqToPromise(tx.objectStore('stories').put(toStore)));
    const saved: StoryRecord = { ...toStore, id };
    this.storiesById.set(id, saved);
    this.storiesByClientId.set(saved.client_id, saved);

    if (markDirty) {
      this.addDirtySet('storyClientIds', [saved.client_id]);
      this.dirtyQueue.deletedStoryClientIds = this.dirtyQueue.deletedStoryClientIds.filter(
        (c) => c !== saved.client_id
      );
      tx.objectStore('meta').put({ key: 'dirty_queue', value: this.dirtyQueue });
    }
    await txDone(tx);
    if (markDirty) this.emitDirty();
    return saved;
  }

  async deleteStory(id: number): Promise<boolean> {
    const s = this.storiesById.get(id);
    if (!s) return false;
    this.storiesById.delete(id);
    this.storiesByClientId.delete(s.client_id);

    const db = await this.openIdb();
    const tx = db.transaction(['stories', 'golden_sentences', 'meta'], 'readwrite');
    tx.objectStore('stories').delete(id);
    // Keep golden sentences standalone (detach story_id like SQL ON DELETE SET NULL)
    for (const g of this.goldenById.values()) {
      if (g.story_id === id && g.id !== undefined) {
        const detached = { ...g, story_id: null };
        this.goldenById.set(g.id, detached);
        this.goldenByClientId.set(detached.client_id, detached);
        tx.objectStore('golden_sentences').put(detached);
      }
    }
    this.addDirtySet('deletedStoryClientIds', [s.client_id]);
    this.dirtyQueue.storyClientIds = this.dirtyQueue.storyClientIds.filter(
      (c) => c !== s.client_id
    );
    tx.objectStore('meta').put({ key: 'dirty_queue', value: this.dirtyQueue });
    await txDone(tx);
    this.emitDirty();
    return true;
  }

  async putGoldenSentence(
    item: GoldenSentenceRecord,
    markDirty = true
  ): Promise<GoldenSentenceRecord> {
    const db = await this.openIdb();
    const tx = db.transaction(['golden_sentences', 'meta'], 'readwrite');
    const existing = this.goldenByClientId.get(item.client_id);
    const toStore = { ...item };
    if (existing?.id !== undefined) {
      toStore.id = existing.id;
    } else if (toStore.id === undefined) {
      delete toStore.id;
    }
    const id = Number(await reqToPromise(tx.objectStore('golden_sentences').put(toStore)));
    const saved: GoldenSentenceRecord = { ...toStore, id };
    this.goldenById.set(id, saved);
    this.goldenByClientId.set(saved.client_id, saved);

    if (markDirty) {
      this.addDirtySet('goldenClientIds', [saved.client_id]);
      this.dirtyQueue.deletedGoldenClientIds =
        this.dirtyQueue.deletedGoldenClientIds.filter((c) => c !== saved.client_id);
      tx.objectStore('meta').put({ key: 'dirty_queue', value: this.dirtyQueue });
    }
    await txDone(tx);
    if (markDirty) this.emitDirty();
    return saved;
  }

  async deleteGoldenSentence(id: number): Promise<boolean> {
    const g = this.goldenById.get(id);
    if (!g) return false;
    this.goldenById.delete(id);
    this.goldenByClientId.delete(g.client_id);

    const db = await this.openIdb();
    const tx = db.transaction(['golden_sentences', 'meta'], 'readwrite');
    tx.objectStore('golden_sentences').delete(id);
    this.addDirtySet('deletedGoldenClientIds', [g.client_id]);
    this.dirtyQueue.goldenClientIds = this.dirtyQueue.goldenClientIds.filter(
      (c) => c !== g.client_id
    );
    tx.objectStore('meta').put({ key: 'dirty_queue', value: this.dirtyQueue });
    await txDone(tx);
    this.emitDirty();
    return true;
  }

  async putCustomWallpaper(rec: CustomWallpaperRecord): Promise<void> {
    const db = await this.openIdb();
    const tx = db.transaction(['custom_wallpapers'], 'readwrite');
    tx.objectStore('custom_wallpapers').put(rec);
    await txDone(tx);
    this.customWallpapers = [
      ...this.customWallpapers.filter((w) => w.id !== rec.id),
      rec,
    ];
  }

  async deleteCustomWallpaper(filename: string): Promise<void> {
    const target = this.customWallpapers.find(
      (w) => w.filename === filename || w.id === filename
    );
    if (!target) return;
    const db = await this.openIdb();
    const tx = db.transaction(['custom_wallpapers'], 'readwrite');
    tx.objectStore('custom_wallpapers').delete(target.id);
    await txDone(tx);
    this.customWallpapers = this.customWallpapers.filter((w) => w.id !== target.id);
  }

  async markWordsModifiedForExport(): Promise<WordRecord[]> {
    return Array.from(this.wordsById.values()).filter((w) => {
      const card = this.cardsByWordId.get(w.id);
      return Boolean(
        w.is_custom ||
          w.user_modified ||
          w.skimmed_at ||
          w.mnemonic_ai ||
          w.user_note ||
          (card && (card.reps > 0 || card.state > 0))
      );
    });
  }

  getTodayDate(): string {
    return getLocalDateString();
  }
}

export const localDb = new LocalDatabase();
