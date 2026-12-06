import type {
  AmbiguousLegacyEntry,
  BackupSummary,
  DailyStats,
  DictTuple,
  NoteConflict,
  NoteConflictStrategy,
  PendingLegacyResolution,
  PersistedProgress,
  PreImportSnapshot,
  SrsRecord,
  StudyCheckpoint,
  StudyUndoStep,
  UserOverride,
  VocabWord,
} from '../types';

const STORAGE_KEY = 'bodyig_tibetan_progress_v1';
const PRE_IMPORT_SNAPSHOT_KEY = 'bodyig_tibetan_pre_import_snapshot_v1';
const CURRENT_SCHEMA_VERSION = 2;
export const DAY_ROLLOVER_HOUR = 2;

export function formatDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Canonical stable key for any Tibetan word across Core, Advanced, Reader, Dictionary & Custom banks.
 * Keying progress by canonical Tibetan form guarantees:
 * 1) Mastering a word in Core/Advanced automatically marks it mastered in 《藏文阅读入门》 (zero duplicates)
 * 2) Dataset re-sorting or filtering never shifts/corrupts saved learning progress.
 */
export function wordKey(wordOrTibetan: string | { tibetan: string }): string {
  const raw = typeof wordOrTibetan === 'string' ? wordOrTibetan : wordOrTibetan.tibetan;
  return raw
    .replace(/[།༏༐༑༔༄༅\s]+/g, '')
    .replace(/^་+|་+$/g, '');
}

export function studyRetries(checkpoint: StudyCheckpoint): boolean[] {
  if (checkpoint.retries) return checkpoint.retries;
  const seen = new Set<string>();
  return (checkpoint.queueIds ?? checkpoint.queueKeys).map((id) => {
    const repeat = seen.has(id);
    seen.add(id);
    return repeat && checkpoint.stats.redrills > 0;
  });
}

export function roundPosition(retries: boolean[], index: number, rated = false) {
  let total = 0;
  let current = 0;
  let completed = 0;
  let pending = 0;
  retries.forEach((retry, i) => {
    if (retry) {
      if (i > index || (i === index && !rated)) pending++;
    } else {
      total++;
      if (i <= index) current++;
      if (i < index || (i === index && rated)) completed++;
    }
  });
  return { total, completed, pending, label: current + '/' + total, isRetry: retries[index] === true };
}

export function todayKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  if (d.getHours() < DAY_ROLLOVER_HOUR) {
    d.setDate(d.getDate() - 1);
  }
  return formatDateKey(d);
}

function addStudyDays(offsetDays: number, nowMs = Date.now()): { dueDate: string; due: number } {
  const baseKey = todayKey(nowMs);
  const [y, m, day] = baseKey.split('-').map(Number);
  const target = new Date(y, m - 1, day + offsetDays, DAY_ROLLOVER_HOUR, 0, 0, 0);
  return {
    dueDate: formatDateKey(target),
    due: target.getTime(),
  };
}

export function nextStudyDayStart(nowMs = Date.now()): number {
  return addStudyDays(1, nowMs).due;
}

export function isWordDue(rec: SrsRecord | undefined, nowMs = Date.now()): boolean {
  if (!rec) return false;
  if (rec.dueDate) {
    return rec.dueDate <= todayKey(nowMs);
  }
  return rec.due <= nowMs;
}

/**
 * True ONLY if the learner has genuinely studied/rated this word at least once.
 * Words merely queued via "加入今日复习" (intervalDays=0, reps=0, lapses=0) are DUE today
 * without being falsely counted as already learned!
 */
export function isWordStudied(rec: SrsRecord | undefined): boolean {
  if (!rec) return false;
  return rec.reps > 0 || rec.lapses > 0 || rec.intervalDays > 0;
}

export function daysOverdue(rec: SrsRecord | undefined, nowMs = Date.now()): number {
  if (!rec) return 0;
  const curKey = todayKey(nowMs);
  const dueKey = rec.dueDate ?? formatDateKey(new Date(rec.due));
  if (dueKey >= curKey) return 0;
  const [cy, cm, cd] = curKey.split('-').map(Number);
  const [dy, dm, dd] = dueKey.split('-').map(Number);
  const diffMs = new Date(cy, cm - 1, cd).getTime() - new Date(dy, dm - 1, dd).getTime();
  return Math.max(0, Math.round(diffMs / (24 * 60 * 60 * 1000)));
}

export function sortDueWords<T extends { tibetan: string }>(
  words: T[],
  srsMap: Record<string, SrsRecord>,
  nowMs = Date.now()
): T[] {
  return [...words].sort((a, b) => {
    const ra = srsMap[wordKey(a)];
    const rb = srsMap[wordKey(b)];
    const stabA = ra?.stability ?? ra?.intervalDays ?? 0;
    const stabB = rb?.stability ?? rb?.intervalDays ?? 0;
    if (stabA !== stabB) return stabA - stabB;
    return daysOverdue(rb, nowMs) - daysOverdue(ra, nowMs);
  });
}

export const MIN_SESSION_SIZE = 5;
export const MAX_SESSION_SIZE = 30;

export function normalizeSessionSize(n: number): number {
  if (!Number.isFinite(n)) return 20;
  const rounded = Math.round(n / 5) * 5;
  return Math.min(MAX_SESSION_SIZE, Math.max(MIN_SESSION_SIZE, rounded));
}

export function normalizeDailyGoal(n: number): number {
  if (!Number.isFinite(n)) return 20;
  const rounded = Math.round(n / 5) * 5;
  return Math.min(100, Math.max(5, rounded));
}

export function defaultProgress(): PersistedProgress {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    srs: {},
    overrides: {},
    customWords: [],
    bookmarks: [],
    wrongIds: [],
    dailyHistory: {},
    dailyGoal: 20,
    sessionSize: 20,
    fontSize: 'large',
    theme: 'light',
    showFrontExampleHint: false,
    activeStage: 1,
    showWylieByDefault: true,
    showBreakdownByDefault: true,
    pendingLegacy: null,
  };
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isValidOverrideEntry(v: unknown): v is UserOverride {
  if (!isPlainObject(v)) return false;
  if (v.zh !== undefined && typeof v.zh !== 'string') return false;
  if (v.zhouBase !== undefined && typeof v.zhouBase !== 'string') return false;
  if (v.zhouSandhi !== undefined && typeof v.zhouSandhi !== 'string') return false;
  if (v.note !== undefined && typeof v.note !== 'string') return false;
  if (v.hidden !== undefined && typeof v.hidden !== 'boolean') return false;
  if (v.updatedAt !== undefined && !isFiniteNum(v.updatedAt)) return false;
  return true;
}

function isValidPendingLegacy(v: unknown): v is PendingLegacyResolution {
  if (!isPlainObject(v)) return false;
  if (!Array.isArray(v.items)) return false;
  for (const it of v.items) {
    if (!isPlainObject(it)) return false;
    if (typeof it.legacyId !== 'string' || !it.legacyId) return false;
    if (typeof it.v1Tibetan !== 'string' || typeof it.v15Tibetan !== 'string') return false;
    if (
      typeof it.hasBookmark !== 'boolean' ||
      typeof it.hasWrong !== 'boolean' ||
      typeof it.hasOverride !== 'boolean'
    ) {
      return false;
    }
    if (it.notePreview !== undefined && typeof it.notePreview !== 'string') return false;
  }
  if (!isPlainObject(v.rawOverrides)) return false;
  for (const ov of Object.values(v.rawOverrides)) {
    if (!isValidOverrideEntry(ov)) return false;
  }
  if (!Array.isArray(v.rawBookmarks) || !v.rawBookmarks.every((x) => typeof x === 'string')) {
    return false;
  }
  if (!Array.isArray(v.rawWrongIds) || !v.rawWrongIds.every((x) => typeof x === 'string')) {
    return false;
  }
  if (v.deferred !== undefined && typeof v.deferred !== 'boolean') return false;
  return true;
}

function sanitizeDailyHistory(raw: unknown): Record<string, DailyStats> {
  if (!isPlainObject(raw)) return {};
  const out: Record<string, DailyStats> = {};
  for (const [date, val] of Object.entries(raw)) {
    if (!isPlainObject(val)) continue;
    const learned = isFiniteNum(val.learned) && val.learned >= 0 ? val.learned : 0;
    const reviewed = isFiniteNum(val.reviewed) && val.reviewed >= 0 ? val.reviewed : 0;
    out[date] = { date: typeof val.date === 'string' ? val.date : date, learned, reviewed };
  }
  return out;
}

function sanitizeStudyUndo(raw: unknown, queue: string[], index: number): StudyUndoStep | undefined {
  if (!isPlainObject(raw) || !isFiniteNum(raw.idx) || raw.idx < 0 ||
      (raw.idx !== index && raw.idx !== index - 1) || queue[raw.idx] !== raw.key ||
      typeof raw.wasWrong !== 'boolean' || typeof raw.wasFailed !== 'boolean' ||
      typeof raw.countedBefore !== 'boolean' || typeof raw.insertedRetry !== 'boolean') return;
  const stats = raw.stats;
  if (!isPlainObject(stats) || !isFiniteNum(stats.passed) || !isFiniteNum(stats.fluent) ||
      !isFiniteNum(stats.known) || !isFiniteNum(stats.redrills)) return;
  const record = raw.previousRecord;
  if (record !== undefined && (!isPlainObject(record) ||
      !isFiniteNum(record.due) || !isFiniteNum(record.lastReviewed) ||
      !isFiniteNum(record.intervalDays) || !isFiniteNum(record.reps) ||
      !isFiniteNum(record.lapses))) return;
  const delta = raw.dailyDelta;
  return {
    idx: raw.idx,
    key: queue[raw.idx],
    wasWrong: raw.wasWrong,
    wasFailed: raw.wasFailed,
    countedBefore: raw.countedBefore,
    insertedRetry: raw.insertedRetry,
    previousRecord: record as SrsRecord | undefined,
    dailyDelta: isPlainObject(delta) && typeof delta.date === 'string' &&
      (delta.kind === 'learned' || delta.kind === 'reviewed')
      ? { date: delta.date, kind: delta.kind } : null,
    stats: { passed: stats.passed, fluent: stats.fluent, known: stats.known, redrills: stats.redrills },
  };
}

function sanitizeLastStudy(raw: unknown): PersistedProgress['lastStudy'] {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.kind !== 'string' || typeof raw.title !== 'string') return null;
  const updatedAt = isFiniteNum(raw.updatedAt) ? raw.updatedAt : Date.now();
  let checkpoint: NonNullable<PersistedProgress['lastStudy']>['checkpoint'] = null;
  if (isPlainObject(raw.checkpoint)) {
    const cp = raw.checkpoint;
    if (
      Array.isArray(cp.queueKeys) &&
      cp.queueKeys.every((x) => typeof x === 'string') &&
      isFiniteNum(cp.idx) &&
      Array.isArray(cp.failedKeys) &&
      cp.failedKeys.every((x) => typeof x === 'string') &&
      Array.isArray(cp.countedKeys) &&
      cp.countedKeys.every((x) => typeof x === 'string') &&
      isPlainObject(cp.stats) &&
      isFiniteNum(cp.stats.passed) &&
      isFiniteNum(cp.stats.fluent) &&
      isFiniteNum(cp.stats.known) &&
      isFiniteNum(cp.stats.redrills)
    ) {
      checkpoint = {
        queueKeys: cp.queueKeys,
        queueIds: Array.isArray(cp.queueIds) && cp.queueIds.length === cp.queueKeys.length &&
          cp.queueIds.every((id) => typeof id === 'string') ? cp.queueIds : undefined,
        retries: Array.isArray(cp.retries) && cp.retries.length === cp.queueKeys.length &&
          cp.retries.every((retry) => typeof retry === 'boolean') ? cp.retries : undefined,
        idx: Math.max(0, Math.floor(cp.idx)),
        detailRating: cp.detailRating === 1 || cp.detailRating === 2 ? cp.detailRating : undefined,
        lastUndo: sanitizeStudyUndo(cp.lastUndo, cp.queueKeys, cp.idx),
        failedKeys: cp.failedKeys,
        countedKeys: cp.countedKeys,
        stats: {
          passed: cp.stats.passed,
          fluent: cp.stats.fluent,
          known: cp.stats.known,
          redrills: cp.stats.redrills,
        },
      };
    }
  }
  // Older chapter reviews only recorded the chapter in their title.
  const legacyChapter = raw.kind === 'review' ? /^第([0-9]+)章 · .* · 复习$/.exec(raw.title) : null;
  return {
    readerReview: raw.readerReview === true || Boolean(legacyChapter),
    dictionaryEntries: Array.isArray(raw.dictionaryEntries) && raw.dictionaryEntries.every(
      (row): row is DictTuple => Array.isArray(row) && row.length === 6 && row.every((v) => typeof v === 'string')
    ) ? raw.dictionaryEntries : undefined,
    kind: raw.kind as NonNullable<PersistedProgress['lastStudy']>['kind'],
    title: raw.title,
    sessionTitle: typeof raw.sessionTitle === 'string' ? raw.sessionTitle : undefined,
    stage: isFiniteNum(raw.stage) ? raw.stage : undefined,
    topic: typeof raw.topic === 'string' ? raw.topic : undefined,
    unitIdx: isFiniteNum(raw.unitIdx) ? raw.unitIdx : undefined,
    chapter: isFiniteNum(raw.chapter) ? raw.chapter : legacyChapter ? Number(legacyChapter[1]) : undefined,
    updatedAt,
    checkpoint,
  };
}

function validStage(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 12;
}

function validateBackupSchema(parsed: unknown): string | null {
  if (!isPlainObject(parsed)) {
    return '备份格式无效：根节点必须是 JSON 对象';
  }
  if (parsed.activeStage !== undefined && !validStage(parsed.activeStage)) {
    return '备份格式无效，学习阶段 activeStage 必须是 1 至 12 的整数';
  }
  if (!isPlainObject(parsed.srs)) {
    return '备份格式无效：缺少合法的 srs 学习记录对象';
  }
  for (const [k, rec] of Object.entries(parsed.srs)) {
    if (!isPlainObject(rec)) {
      return `备份格式无效：srs["${k}"] 不是合法记录对象`;
    }
    const numFields = ['due', 'intervalDays', 'stability', 'difficulty', 'ease', 'reps', 'lapses', 'lastReviewed'] as const;
    for (const f of numFields) {
      if (rec[f] !== undefined && !isFiniteNum(rec[f])) {
        return `备份格式无效：srs["${k}"].${f} 必须是数字`;
      }
    }
    if (rec.dueDate !== undefined && typeof rec.dueDate !== 'string') {
      return `备份格式无效：srs["${k}"].dueDate 必须是日期字符串`;
    }
    if (rec.state !== undefined && typeof rec.state !== 'string') {
      return `备份格式无效：srs["${k}"].state 必须是字符串`;
    }
  }

  if (parsed.overrides !== undefined) {
    if (!isPlainObject(parsed.overrides)) {
      return '备份格式无效：overrides 必须是对象';
    }
    for (const [k, ov] of Object.entries(parsed.overrides)) {
      if (!isValidOverrideEntry(ov)) {
        return `备份格式无效：overrides["${k}"] 字段类型异常`;
      }
    }
  }

  if (parsed.bookmarks !== undefined) {
    if (!Array.isArray(parsed.bookmarks) || !parsed.bookmarks.every((x) => typeof x === 'string')) {
      return '备份格式无效：bookmarks 必须是字符串数组';
    }
  }

  if (parsed.wrongIds !== undefined) {
    if (!Array.isArray(parsed.wrongIds) || !parsed.wrongIds.every((x) => typeof x === 'string')) {
      return '备份格式无效：wrongIds 必须是字符串数组';
    }
  }

  if (parsed.customWords !== undefined) {
    if (!Array.isArray(parsed.customWords)) {
      return '备份格式无效：customWords 必须是数组';
    }
    for (let i = 0; i < parsed.customWords.length; i++) {
      const cw = parsed.customWords[i];
      if (!isPlainObject(cw) || typeof cw.tibetan !== 'string' || !cw.tibetan.trim() || typeof cw.zh !== 'string') {
        return `备份格式无效：customWords[${i}] 缺少合法的藏文或释义字段`;
      }
    }
  }

  if (parsed.dailyHistory !== undefined) {
    if (!isPlainObject(parsed.dailyHistory)) {
      return '备份格式无效：dailyHistory 必须是对象';
    }
    for (const [date, day] of Object.entries(parsed.dailyHistory)) {
      if (
        !isPlainObject(day) ||
        !isFiniteNum(day.learned) ||
        day.learned < 0 ||
        !isFiniteNum(day.reviewed) ||
        day.reviewed < 0 ||
        (day.date !== undefined && typeof day.date !== 'string')
      ) {
        return `备份格式无效：dailyHistory["${date}"] 中的 learned/reviewed 必须是非负数字`;
      }
    }
  }

  if (parsed.pendingLegacy !== undefined && parsed.pendingLegacy !== null) {
    if (!isValidPendingLegacy(parsed.pendingLegacy)) {
      return '备份格式无效：pendingLegacy 缺少 items/rawOverrides/rawBookmarks/rawWrongIds 合法结构';
    }
  }

  if (parsed.lastStudy !== undefined && parsed.lastStudy !== null) {
    if (!isPlainObject(parsed.lastStudy) || typeof parsed.lastStudy.kind !== 'string' || typeof parsed.lastStudy.title !== 'string') {
      return '备份格式无效：lastStudy 字段结构异常';
    }
  }

  return null;
}

export function loadProgress(): PersistedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProgress();
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) return defaultProgress();
    const cleanOverrides: Record<string, UserOverride> = {};
    if (isPlainObject(parsed.overrides)) {
      for (const [k, v] of Object.entries(parsed.overrides)) {
        if (isValidOverrideEntry(v)) cleanOverrides[k] = v;
      }
    }
    const cleanSrs: Record<string, SrsRecord> = {};
    if (isPlainObject(parsed.srs)) {
      for (const [k, v] of Object.entries(parsed.srs)) {
        if (isPlainObject(v)) cleanSrs[k] = v as unknown as SrsRecord;
      }
    }
    return {
      ...defaultProgress(),
      ...(parsed as Partial<PersistedProgress>),
      activeStage: validStage(parsed.activeStage) ? parsed.activeStage : 1,
      srs: cleanSrs,
      overrides: cleanOverrides,
      bookmarks: Array.isArray(parsed.bookmarks)
        ? parsed.bookmarks.filter((x): x is string => typeof x === 'string')
        : [],
      wrongIds: Array.isArray(parsed.wrongIds)
        ? parsed.wrongIds.filter((x): x is string => typeof x === 'string')
        : [],
      customWords: Array.isArray(parsed.customWords)
        ? parsed.customWords.filter(
            (cw): cw is VocabWord =>
              isPlainObject(cw) && typeof cw.tibetan === 'string' && typeof cw.zh === 'string'
          )
        : [],
      dailyHistory: sanitizeDailyHistory(parsed.dailyHistory),
      pendingLegacy: isValidPendingLegacy(parsed.pendingLegacy) ? parsed.pendingLegacy : null,
      lastStudy: sanitizeLastStudy(parsed.lastStudy),
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      sessionSize: normalizeSessionSize(
        isFiniteNum(parsed.sessionSize) ? parsed.sessionSize : 20
      ),
      dailyGoal: normalizeDailyGoal(isFiniteNum(parsed.dailyGoal) ? parsed.dailyGoal : 20),
      schemaVersion: isFiniteNum(parsed.schemaVersion) ? parsed.schemaVersion : 1,
    };
  } catch {
    return defaultProgress();
  }
}

export function saveProgress(p: PersistedProgress): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

export function savePreImportSnapshot(snap: PreImportSnapshot): boolean {
  try {
    localStorage.setItem(PRE_IMPORT_SNAPSHOT_KEY, JSON.stringify(snap));
    return true;
  } catch {
    return false;
  }
}

export function loadPreImportSnapshot(): PreImportSnapshot | null {
  try {
    const raw = localStorage.getItem(PRE_IMPORT_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed) || !isPlainObject(parsed.progress) || !isPlainObject(parsed.progress.srs)) {
      return null;
    }
    return parsed as unknown as PreImportSnapshot;
  } catch {
    return null;
  }
}

export function clearPreImportSnapshot(): void {
  try {
    localStorage.removeItem(PRE_IMPORT_SNAPSHOT_KEY);
  } catch {
    // Ignore
  }
}

export function summarizeProgress(p: PersistedProgress): BackupSummary {
  const srsValues = Object.values(p.srs ?? {});
  const studiedCount = srsValues.filter((r) => isWordStudied(r)).length;
  const masteredCount = srsValues.filter((r) => isWordStudied(r) && r.state === 'mastered').length;
  const noteCount = Object.values(p.overrides ?? {}).filter(
    (ov) => Boolean(ov?.note && ov.note.trim())
  ).length;
  const bookmarkKeys = new Set<string>(p.bookmarks ?? []);
  for (const cw of p.customWords ?? []) {
    const k = wordKey(cw);
    if (k) bookmarkKeys.add(k);
  }
  return {
    studiedCount,
    masteredCount,
    bookmarkCount: bookmarkKeys.size,
    wrongCount: (p.wrongIds ?? []).length,
    noteCount,
    customCount: (p.customWords ?? []).length,
    pendingCount: p.pendingLegacy?.items?.length ?? 0,
  };
}

export function mergePendingLegacy(
  a?: PendingLegacyResolution | null,
  b?: PendingLegacyResolution | null
): PendingLegacyResolution | null {
  if (!a || !a.items.length) return b && b.items.length ? { ...b, deferred: false } : null;
  if (!b || !b.items.length) return a;

  const itemMap = new Map<string, AmbiguousLegacyEntry>();
  for (const it of a.items) itemMap.set(it.legacyId, it);
  for (const it of b.items) {
    const prev = itemMap.get(it.legacyId);
    if (!prev) {
      itemMap.set(it.legacyId, it);
    } else {
      itemMap.set(it.legacyId, {
        ...prev,
        hasBookmark: prev.hasBookmark || it.hasBookmark,
        hasWrong: prev.hasWrong || it.hasWrong,
        hasOverride: prev.hasOverride || it.hasOverride,
        notePreview: prev.notePreview || it.notePreview,
      });
    }
  }

  const rawOverrides: Record<string, UserOverride> = { ...a.rawOverrides };
  for (const [id, ov] of Object.entries(b.rawOverrides)) {
    const cur = rawOverrides[id];
    if (!cur || (ov.updatedAt ?? 0) > (cur.updatedAt ?? 0)) {
      rawOverrides[id] = ov;
    }
  }

  return {
    items: Array.from(itemMap.values()).sort((x, y) => x.legacyId.localeCompare(y.legacyId)),
    rawOverrides,
    rawBookmarks: Array.from(new Set([...a.rawBookmarks, ...b.rawBookmarks])),
    rawWrongIds: Array.from(new Set([...a.rawWrongIds, ...b.rawWrongIds])),
    deferred: false,
  };
}

export function parseBackupPayload(
  jsonStr: string,
  idToTibetan: Record<string, string>,
  legacyReaderIdMap: Record<string, string> = {},
  idToMeta: Record<string, LegacyIdMeta> = {}
): { ok: true; normalized: PersistedProgress; summary: BackupSummary } | { ok: false; error: string } {
  try {
    const trimmed = jsonStr.trim();
    if (!trimmed) return { ok: false, error: '备份内容为空' };
    const parsed = JSON.parse(trimmed);
    const schemaErr = validateBackupSchema(parsed);
    if (schemaErr) {
      return { ok: false, error: schemaErr };
    }

    const base: PersistedProgress = {
      ...defaultProgress(),
      ...parsed,
      srs: parsed.srs,
      overrides: parsed.overrides ?? {},
      customWords: parsed.customWords ?? [],
      bookmarks: parsed.bookmarks ?? [],
      wrongIds: parsed.wrongIds ?? [],
      dailyHistory: sanitizeDailyHistory(parsed.dailyHistory),
      lastStudy: sanitizeLastStudy(parsed.lastStudy),
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      sessionSize: normalizeSessionSize(parsed.sessionSize ?? 20),
      dailyGoal: normalizeDailyGoal(parsed.dailyGoal ?? 20),
      schemaVersion: typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : 1,
      pendingLegacy: isValidPendingLegacy(parsed.pendingLegacy) ? parsed.pendingLegacy : null,
    };

    const { migrated, pending } = migrateProgressToTibetanKeys(
      base,
      idToTibetan,
      legacyReaderIdMap,
      idToMeta
    );
    const finalPending =
      pending ?? (base.pendingLegacy ? { ...base.pendingLegacy, deferred: false } : null);
    const normalized: PersistedProgress = {
      ...migrated,
      pendingLegacy: finalPending,
    };
    return {
      ok: true,
      normalized,
      summary: summarizeProgress(normalized),
    };
  } catch {
    return { ok: false, error: '备份文件解析失败，请检查 JSON 是否完整' };
  }
}

const NOTE_SEPARATOR = '\n---\n';

function missingNoteSections(note: string, existingNote: string): string[] {
  const splitNote = (value: string) => value.replace(/\r\n/g, '\n').split(NOTE_SEPARATOR).map(section => section.trim());
  const existingSections = new Set(splitNote(existingNote));
  return [...new Set(splitNote(note))].filter(section => section && !existingSections.has(section));
}

function notesConflict(localNote: string, incomingNote: string): boolean {
  return missingNoteSections(incomingNote, localNote).length > 0 &&
    missingNoteSections(localNote, incomingNote).length > 0;
}

export function mergeOverridePair(
  cur: UserOverride,
  inc: UserOverride,
  noteStrategy: NoteConflictStrategy = 'both'
): UserOverride {
  const incNewer = (inc.updatedAt ?? 0) > (cur.updatedAt ?? 0);
  const primary = incNewer ? inc : cur;
  const secondary = incNewer ? cur : inc;
  const curNote = cur.note?.trim() ?? '';
  const incNote = inc.note?.trim() ?? '';
  let mergedNote: string | undefined;
  let synthesizedCombinedNote = false;
  if (curNote && incNote) {
    const addedSections = missingNoteSections(incNote, curNote);
    if (addedSections.length === 0) {
      mergedNote = curNote;
    } else if (missingNoteSections(curNote, incNote).length === 0) {
      mergedNote = incNote;
    } else if (noteStrategy === 'both') {
      mergedNote = [curNote, ...addedSections].join(NOTE_SEPARATOR);
      synthesizedCombinedNote = true;
    } else {
      mergedNote = primary.note?.trim() || secondary.note?.trim();
    }
  } else if (curNote || incNote) {
    mergedNote = curNote || incNote;
  }
  const baseUpdatedAt = Math.max(cur.updatedAt ?? 0, inc.updatedAt ?? 0);
  return {
    ...secondary,
    ...primary,
    ...(mergedNote !== undefined ? { note: mergedNote } : {}),
    updatedAt: synthesizedCombinedNote ? Math.max(baseUpdatedAt, Date.now()) : baseUpdatedAt,
  };
}

export function findNoteConflicts(
  current: PersistedProgress,
  incoming: PersistedProgress
): NoteConflict[] {
  const conflicts: NoteConflict[] = [];
  for (const [k, inc] of Object.entries(incoming.overrides ?? {})) {
    const incNote = inc?.note?.trim() ?? '';
    if (!incNote) continue;
    const curNote = current.overrides?.[k]?.note?.trim() ?? '';
    if (!curNote) continue;
    if (notesConflict(curNote, incNote)) {
      conflicts.push({ key: k, localNote: curNote, incomingNote: incNote });
    }
  }
  return conflicts;
}

export function findPendingLegacyNoteConflicts(
  progress: PersistedProgress,
  pending: PendingLegacyResolution,
  choice: 'legacy2654' | 'current2397',
  idToTibetan: Record<string, string>,
  legacyReaderIdMap: Record<string, string>
): NoteConflict[] {
  const conflicts: NoteConflict[] = [];
  const seen = new Set<string>();
  for (const [id, ov] of Object.entries(pending.rawOverrides ?? {})) {
    const raw = choice === 'legacy2654' ? legacyReaderIdMap[id] : idToTibetan[id];
    const tk = raw ? wordKey(raw) : '';
    if (!tk || seen.has(tk)) continue;
    const incNote = ov?.note?.trim() ?? '';
    const curNote = progress.overrides?.[tk]?.note?.trim() ?? '';
    if (!incNote || !curNote) continue;
    if (notesConflict(curNote, incNote)) {
      seen.add(tk);
      conflicts.push({ key: tk, localNote: curNote, incomingNote: incNote });
    }
  }
  return conflicts;
}

export function mergeProgressData(
  current: PersistedProgress,
  incoming: PersistedProgress,
  noteStrategy: NoteConflictStrategy = 'both'
): PersistedProgress {
  // 1. Merge SRS records: never downgrade studied progress; keep fresher lastReviewed / higher reps
  const nextSrs: Record<string, SrsRecord> = { ...current.srs };
  for (const [k, inc] of Object.entries(incoming.srs)) {
    const cur = nextSrs[k];
    if (!cur) {
      nextSrs[k] = inc;
      continue;
    }
    const curStudied = isWordStudied(cur);
    const incStudied = isWordStudied(inc);
    if (curStudied && !incStudied) continue;
    if (!curStudied && incStudied) {
      nextSrs[k] = inc;
      continue;
    }
    if (
      (inc.lastReviewed ?? 0) > (cur.lastReviewed ?? 0) ||
      ((inc.lastReviewed ?? 0) === (cur.lastReviewed ?? 0) &&
        ((inc.reps ?? 0) > (cur.reps ?? 0) || (inc.intervalDays ?? 0) > (cur.intervalDays ?? 0)))
    ) {
      nextSrs[k] = inc;
    }
  }

  // 2. Merge overrides & notes: supports keeping BOTH conflicting notes or newer-wins (without inflating updatedAt on identical merges!)
  const nextOverrides: Record<string, UserOverride> = { ...current.overrides };
  for (const [k, inc] of Object.entries(incoming.overrides)) {
    const cur = nextOverrides[k];
    if (!cur) {
      nextOverrides[k] = inc;
      continue;
    }
    nextOverrides[k] = mergeOverridePair(cur, inc, noteStrategy);
  }

  // 3. Union bookmarks, wrongIds, customWords
  const nextBookmarks = Array.from(new Set([...current.bookmarks, ...incoming.bookmarks]));
  const nextWrongIds = Array.from(new Set([...current.wrongIds, ...incoming.wrongIds]));

  const customSeen = new Set<string>();
  const nextCustomWords: VocabWord[] = [];
  for (const cw of [...current.customWords, ...incoming.customWords]) {
    const k = wordKey(cw);
    if (!k || customSeen.has(k)) continue;
    customSeen.add(k);
    nextCustomWords.push(cw);
  }

  // 4. Merge dailyHistory keeping the higher counts per day
  const nextDailyHistory: Record<string, DailyStats> = { ...current.dailyHistory };
  for (const [date, incDay] of Object.entries(incoming.dailyHistory)) {
    const curDay = nextDailyHistory[date];
    if (!curDay) {
      nextDailyHistory[date] = incDay;
    } else {
      nextDailyHistory[date] = {
        date,
        learned: Math.max(curDay.learned, incDay.learned),
        reviewed: Math.max(curDay.reviewed, incDay.reviewed),
      };
    }
  }

  // 5. Merge pendingLegacy if either side has unresolved legacy IDs
  const nextPendingLegacy = mergePendingLegacy(current.pendingLegacy, incoming.pendingLegacy);

  return {
    ...current,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    srs: nextSrs,
    overrides: nextOverrides,
    customWords: nextCustomWords,
    bookmarks: nextBookmarks,
    wrongIds: nextWrongIds,
    dailyHistory: nextDailyHistory,
    pendingLegacy: nextPendingLegacy,
  };
}

function isLegacyPositionalKey(k: string): boolean {
  return /^[car]\d{4}$/.test(k) || /^[du]_/.test(k);
}

export interface LegacyIdMeta {
  tibetan: string;
  zh?: string;
  zhouBase?: string;
  zhouSandhi?: string;
}

/**
 * Safely migrate v1 positional IDs (c0001, a0001, r0001, u_..., d_...) to canonical Tibetan word keys.
 * Disambiguates v1 (2,654-entry SM-2 schema) vs v1.5 (2,397-entry FSRS schema) using:
 * 1) Out-of-range r-IDs (> 2397)
 * 2) Presence of FSRS fields (dueDate / stability) in srs records
 * 3) Override content matching (zh / zhouBase / zhouSandhi) when srs is empty
 * 4) If shifted r-ID version is still genuinely ambiguous, refuses to guess (prevents misbinding to wrong word)
 */
export function migrateProgressToTibetanKeys(
  prev: PersistedProgress,
  idToTibetan: Record<string, string>,
  legacyReaderIdMap: Record<string, string> = {},
  idToMeta: Record<string, LegacyIdMeta> = {},
  forcedReaderSchema?: 'legacy2654' | 'current2397'
): { migrated: PersistedProgress; changed: boolean; pending: PendingLegacyResolution | null } {
  const hasLegacyKeys =
    (prev.schemaVersion ?? 1) < CURRENT_SCHEMA_VERSION ||
    Object.keys(prev.srs).some(isLegacyPositionalKey) ||
    Object.keys(prev.overrides).some(isLegacyPositionalKey) ||
    prev.bookmarks.some(isLegacyPositionalKey) ||
    prev.wrongIds.some(isLegacyPositionalKey);

  if (!hasLegacyKeys) {
    return { migrated: prev, changed: false, pending: null };
  }

  const customIdMap: Record<string, string> = {};
  for (const cw of prev.customWords) {
    customIdMap[cw.id] = wordKey(cw.tibetan);
  }

  const metaByTibetan: Record<string, LegacyIdMeta> = {};
  for (const m of Object.values(idToMeta)) {
    const tk = wordKey(m.tibetan);
    if (tk && !metaByTibetan[tk]) metaByTibetan[tk] = m;
  }

  const allRIds = [
    ...Object.keys(prev.srs),
    ...Object.keys(prev.overrides),
    ...prev.bookmarks,
    ...prev.wrongIds,
  ].filter((k) => /^r\d{4}$/.test(k));

  const hasOutOfRangeR = allRIds.some((k) => !idToTibetan[k] && Boolean(legacyReaderIdMap[k]));
  const srsValues = Object.values(prev.srs);
  const hasFsrsFields = srsValues.some(
    (r) => typeof r?.dueDate === 'string' || typeof r?.stability === 'number'
  );

  let readerSchema: 'legacy2654' | 'current2397' | 'unknown' = forcedReaderSchema ?? 'unknown';
  if (!forcedReaderSchema) {
    if (hasOutOfRangeR) {
      readerSchema = 'legacy2654';
    } else if (srsValues.length > 0) {
      readerSchema = hasFsrsFields ? 'current2397' : 'legacy2654';
    } else if (allRIds.length > 0) {
      let legScore = 0;
      let curScore = 0;
      const norm = (s?: string) => (s ?? '').trim().toLowerCase();
      for (const [k, ov] of Object.entries(prev.overrides)) {
        if (!/^r\d{4}$/.test(k)) continue;
        const curTb = idToTibetan[k];
        const legTb = legacyReaderIdMap[k];
        if (!curTb || !legTb || wordKey(curTb) === wordKey(legTb)) continue;
        const curMeta = idToMeta[k];
        const legMeta = metaByTibetan[wordKey(legTb)];
        const matchMeta = (m?: LegacyIdMeta) => {
          if (!m) return 0;
          let sc = 0;
          if (ov.zh && m.zh && (norm(ov.zh) === norm(m.zh) || norm(m.zh).includes(norm(ov.zh)) || norm(ov.zh).includes(norm(m.zh)))) sc += 2;
          if (ov.zhouBase && m.zhouBase && norm(ov.zhouBase) === norm(m.zhouBase)) sc += 2;
          if (ov.zhouSandhi && m.zhouSandhi && norm(ov.zhouSandhi) === norm(m.zhouSandhi)) sc += 2;
          return sc;
        };
        curScore += matchMeta(curMeta);
        legScore += matchMeta(legMeta);
      }
      if (legScore > curScore) readerSchema = 'legacy2654';
      else if (curScore > legScore) readerSchema = 'current2397';
    }
  }

  const ambiguousSet = new Set<string>();
  const resolveKey = (k: string): string | null => {
    if (!isLegacyPositionalKey(k)) return wordKey(k) || k;
    if (k.startsWith('r')) {
      const curTb = idToTibetan[k];
      const legTb = legacyReaderIdMap[k];
      if (curTb && legTb && wordKey(curTb) === wordKey(legTb)) return wordKey(curTb);
      if (readerSchema === 'legacy2654') return legTb ? wordKey(legTb) : null;
      if (readerSchema === 'current2397') return curTb ? wordKey(curTb) : null;
      if (curTb && legTb) {
        ambiguousSet.add(k);
      }
      return null;
    }
    if (customIdMap[k]) return customIdMap[k];
    if (idToTibetan[k]) return wordKey(idToTibetan[k]);
    return null;
  };

  const nextSrs: Record<string, SrsRecord> = {};
  for (const [k, rec] of Object.entries(prev.srs)) {
    const tk = resolveKey(k);
    if (!tk) continue;
    const existing = nextSrs[tk];
    if (!existing || rec.lastReviewed > existing.lastReviewed) {
      nextSrs[tk] = rec;
    }
  }

  const nextOverrides: Record<string, UserOverride> = {};
  for (const [k, ov] of Object.entries(prev.overrides)) {
    const tk = resolveKey(k);
    if (!tk) continue;
    const existing = nextOverrides[tk];
    if (!existing) {
      nextOverrides[tk] = ov;
    } else {
      nextOverrides[tk] = mergeOverridePair(existing, ov, 'both');
    }
  }

  const nextBookmarks = Array.from(
    new Set(prev.bookmarks.map(resolveKey).filter((x): x is string => Boolean(x)))
  );

  const nextWrongIds = Array.from(
    new Set(prev.wrongIds.map(resolveKey).filter((x): x is string => Boolean(x)))
  );

  let pending: PendingLegacyResolution | null = null;
  if (ambiguousSet.size > 0) {
    const items: AmbiguousLegacyEntry[] = Array.from(ambiguousSet)
      .sort()
      .map((legacyId) => ({
        legacyId,
        v1Tibetan: legacyReaderIdMap[legacyId] ?? '',
        v15Tibetan: idToTibetan[legacyId] ?? '',
        hasBookmark: prev.bookmarks.includes(legacyId),
        hasWrong: prev.wrongIds.includes(legacyId),
        hasOverride: Boolean(prev.overrides[legacyId]),
        notePreview: prev.overrides[legacyId]?.note,
      }));
    const rawOverrides: Record<string, UserOverride> = {};
    for (const id of ambiguousSet) {
      if (prev.overrides[id]) rawOverrides[id] = prev.overrides[id];
    }
    pending = {
      items,
      rawOverrides,
      rawBookmarks: prev.bookmarks.filter((id) => ambiguousSet.has(id)),
      rawWrongIds: prev.wrongIds.filter((id) => ambiguousSet.has(id)),
    };
  }

  return {
    migrated: {
      ...prev,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      srs: nextSrs,
      overrides: nextOverrides,
      bookmarks: nextBookmarks,
      wrongIds: nextWrongIds,
      pendingLegacy: pending,
    },
    changed: true,
    pending,
  };
}

/**
 * Resolve pending ambiguous legacy items after the user picks which dataset version they came from.
 */
export function applyPendingLegacyResolution(
  progress: PersistedProgress,
  pending: PendingLegacyResolution,
  choice: 'legacy2654' | 'current2397',
  idToTibetan: Record<string, string>,
  legacyReaderIdMap: Record<string, string>,
  noteStrategy: NoteConflictStrategy = 'both'
): PersistedProgress {
  const mapKey = (id: string): string | null => {
    const raw = choice === 'legacy2654' ? legacyReaderIdMap[id] : idToTibetan[id];
    return raw ? wordKey(raw) : null;
  };

  const nextOverrides = { ...progress.overrides };
  for (const [id, ov] of Object.entries(pending.rawOverrides)) {
    const tk = mapKey(id);
    if (!tk) continue;
    const existing = nextOverrides[tk];
    if (!existing) {
      nextOverrides[tk] = ov;
    } else {
      nextOverrides[tk] = mergeOverridePair(existing, ov, noteStrategy);
    }
  }

  const nextBookmarks = Array.from(
    new Set([
      ...progress.bookmarks,
      ...pending.rawBookmarks.map(mapKey).filter((x): x is string => Boolean(x)),
    ])
  );

  const nextWrongIds = Array.from(
    new Set([
      ...progress.wrongIds,
      ...pending.rawWrongIds.map(mapKey).filter((x): x is string => Boolean(x)),
    ])
  );

  return {
    ...progress,
    overrides: nextOverrides,
    bookmarks: nextBookmarks,
    wrongIds: nextWrongIds,
    pendingLegacy: null,
  };
}

/**
 * Create or pull an SRS record forward to TODAY so "加入今日复习" ALWAYS makes the word immediately due.
 */
export function createImmediateReviewRecord(nowMs = Date.now()): SrsRecord {
  return {
    due: nowMs,
    dueDate: todayKey(nowMs),
    intervalDays: 0,
    stability: 1,
    difficulty: 5.0,
    ease: 2.5,
    reps: 0,
    lapses: 0,
    lastReviewed: 0,
    state: 'learning',
  };
}

export function scheduleDueToday(prev: SrsRecord | undefined, nowMs = Date.now()): SrsRecord {
  if (!prev) return createImmediateReviewRecord(nowMs);
  return {
    ...prev,
    due: nowMs,
    dueDate: todayKey(nowMs),
  };
}

export type SrsRating = 1 | 2 | 3; // 1=模糊, 2=认识, 3=熟练

function computeNextSchedule(
  prev: SrsRecord | undefined,
  rating: SrsRating,
  failedInSession: boolean
): { intervalDays: number; stability: number; difficulty: number; reps: number; lapses: number } {
  const prevStab = prev?.stability ?? (prev?.intervalDays && prev.intervalDays > 0 ? prev.intervalDays : 0);
  const prevDiff = prev?.difficulty ?? 5.0;
  const prevReps = prev?.reps ?? 0;
  const prevLapses = prev?.lapses ?? 0;

  const goodFactor = Math.max(1.75, 2.55 - (prevDiff - 1) * 0.085);

  // 1 = 模糊：本轮稍后重练，次日巩固
  if (rating === 1) {
    return {
      intervalDays: 1,
      stability: 1,
      difficulty: Math.min(10, Number((prevDiff + 0.8).toFixed(2))),
      reps: 0,
      lapses: prevLapses + (prevReps > 0 ? 1 : 0),
    };
  }

  // 本轮曾点过「模糊」重练后再次通过：保守排在 1–2 天后巩固
  if (failedInSession) {
    const days = rating === 3 ? 2 : 1;
    return {
      intervalDays: days,
      stability: days,
      difficulty: prevDiff,
      reps: Math.max(1, prevReps),
      lapses: prevLapses,
    };
  }

  // 2 = 认识：1 → 3 → 7 → 16 → 36 → 81 天递增
  if (rating === 2) {
    let days: number;
    if (prevReps === 0 || prevStab <= 0) days = 1;
    else if (prevReps === 1 || prevStab <= 1.5) days = 3;
    else if (prevReps === 2 || prevStab <= 4) days = 7;
    else days = Math.min(180, Math.max(prevStab + 2, Math.round(prevStab * goodFactor)));

    return {
      intervalDays: days,
      stability: days,
      difficulty: Math.max(1, Number((prevDiff - 0.1).toFixed(2))),
      reps: prevReps + 1,
      lapses: prevLapses,
    };
  }

  // 3 = 熟练：7 → 21 天快速拉长间隔并进入已掌握
  let days: number;
  if (prevReps === 0 || prevStab <= 0) days = 7;
  else if (prevReps === 1 || prevStab <= 7) days = 21;
  else days = Math.min(240, Math.max(prevStab + 7, Math.round(prevStab * (goodFactor + 0.6))));

  return {
    intervalDays: days,
    stability: days,
    difficulty: Math.max(1, Number((prevDiff - 0.55).toFixed(2))),
    reps: prevReps + 1,
    lapses: prevLapses,
  };
}

export function previewIntervals(
  prev: SrsRecord | undefined,
  failedInSession: boolean
): Record<SrsRating, string> {
  const fmt = (d: number) => (d === 1 ? '明天复习' : `${d}天后`);
  return {
    1: '本轮再练',
    2: fmt(computeNextSchedule(prev, 2, failedInSession).intervalDays),
    3: fmt(computeNextSchedule(prev, 3, failedInSession).intervalDays),
  };
}

export function rateWord(
  prev: SrsRecord | undefined,
  rating: SrsRating,
  failedInSession = false,
  nowMs = Date.now()
): SrsRecord {
  const next = computeNextSchedule(prev, rating, failedInSession);
  const { dueDate, due } = addStudyDays(next.intervalDays, nowMs);

  let state: SrsRecord['state'] = 'learning';
  if (next.intervalDays >= 21) state = 'mastered';
  else if (next.intervalDays >= 7) state = 'review';

  return {
    due,
    dueDate,
    intervalDays: next.intervalDays,
    stability: next.stability,
    difficulty: next.difficulty,
    ease: Number((2.5 - (next.difficulty - 5) * 0.1).toFixed(2)),
    reps: next.reps,
    lapses: next.lapses,
    lastReviewed: nowMs,
    state,
  };
}

export function computeStreak(history: Record<string, DailyStats>, nowMs = Date.now()): number {
  let streak = 0;
  const d = new Date(nowMs);
  if (d.getHours() < DAY_ROLLOVER_HOUR) d.setDate(d.getDate() - 1);
  for (let i = 0; ; i++) {
    const key = formatDateKey(d);
    const entry = history[key];
    if (entry && entry.learned + entry.reviewed > 0) {
      streak++;
      d.setDate(d.getDate() - 1);
    } else if (i === 0) {
      d.setDate(d.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export function applyOverride(word: VocabWord, ov?: UserOverride): VocabWord {
  if (!ov) return word;
  return {
    ...word,
    zh: ov.zh ?? word.zh,
    zhouBase: ov.zhouBase ?? word.zhouBase,
    zhouSandhi: ov.zhouSandhi ?? word.zhouSandhi,
    note: ov.note !== undefined ? ov.note : word.note,
  };
}
