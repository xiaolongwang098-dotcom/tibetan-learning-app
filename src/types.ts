export interface SyllablePart {
  r: string;   // raw syllable
  p: string;   // prefix 前加字
  sp: string;  // superscript 上加字
  rt: string;  // root 基字
  sb: string;  // subscripts 下加字
  v: string;   // vowel a/i/u/e/o
  vc: string;  // vowel mark unicode
  sf: string;  // suffix 后加字
  ps: string;  // post-suffix 再后加字
  cl: string;  // clitic 连写助词
  t: string;   // tone f/v/h/w
  z: string;   // zhou base
  w: string;   // wylie
}

export interface VocabWord {
  id: string;
  tibetan: string;
  zh: string;
  pos: string;
  stage: number; // 1..6 core, 7..12 advanced, 0 custom, 100+ reader chapter
  topic: string;
  register: string;
  wylie: string;
  zhouBase: string;
  zhouSandhi: string;
  sylCount: number;
  tier: number;
  syls: SyllablePart[];
  example?: { tb: string; zh: string } | null;
  note?: string;
  dictDef?: string;
  source?: string;
  chapter?: number;
  chapterTitle?: string;
  page?: string;
  freq?: number;
  hasDictDef?: boolean;
  modernGloss?: string;
}

export interface ReaderChapterInfo {
  chapter: number;
  title: string;
  total: number;
  verified: number;
  caution: number;
}

export interface ReaderEntry {
  id: string;
  chapter: number;
  chapterTitle: string;
  tibetan: string;
  zh: string;
  pos: string;
  page: string;
  freq: number;
  wylie: string;
  zhouBase: string;
  zhouSandhi: string;
  sylCount: number;
  tier: number;
  syls: SyllablePart[];
  note: string;
  dictDef: string;
  modernGloss: string;
  hasDictDef: boolean;
  example?: { tb: string; zh: string } | null;
}

export interface ReaderDataset {
  title?: string;
  chapters: ReaderChapterInfo[];
  stats: Record<string, number>;
  entries: ReaderEntry[];
  legacyIdMap?: Record<string, string>; // v1 r0001..r2654 -> canonical Tibetan key
}

// [tibetan, wylie, zhouPron, shortZh, fullDef, source]
export type DictTuple = [string, string, string, string, string, string];

export interface SrsRecord {
  due: number;
  dueDate?: string;     // YYYY-MM-DD (natural study day)
  intervalDays: number;
  stability?: number;   // FSRS-style memory stability in days
  difficulty?: number;  // 1..10
  ease: number;
  reps: number;
  lapses: number;
  lastReviewed: number;
  state: 'learning' | 'review' | 'mastered';
}

export interface UserOverride {
  zh?: string;
  zhouBase?: string;
  zhouSandhi?: string;
  note?: string;
  hidden?: boolean;
  updatedAt: number;
}

export interface DailyStats {
  date: string; // YYYY-MM-DD
  reviewed: number;
  learned: number;
}

export type FontSizeScale = 'normal' | 'large' | 'xlarge';
export type ColorTheme = 'light' | 'dark';

export interface AmbiguousLegacyEntry {
  legacyId: string;
  v1Tibetan: string;   // 2,654-entry earliest build
  v15Tibetan: string;  // 2,397-entry previous build
  hasBookmark: boolean;
  hasWrong: boolean;
  hasOverride: boolean;
  notePreview?: string;
}

export interface PendingLegacyResolution {
  items: AmbiguousLegacyEntry[];
  rawOverrides: Record<string, UserOverride>;
  rawBookmarks: string[];
  rawWrongIds: string[];
  deferred?: boolean; // true when user clicked "稍后处理" (collapsed reminder without deleting data!)
}

export interface BackupSummary {
  studiedCount: number;
  masteredCount: number;
  bookmarkCount: number;
  wrongCount: number;
  noteCount: number;
  customCount: number;
  pendingCount: number;
}

export interface PreImportSnapshot {
  savedAt: number;
  mode: 'merge' | 'overwrite' | 'undo';
  progress: PersistedProgress;
  deferred?: boolean; // true when user clicked "收起" (hides banner without deleting restore point!)
}

export interface NoteConflict {
  key: string;
  localNote: string;
  incomingNote: string;
}

export type NoteConflictStrategy = 'both' | 'newer';

export interface StudyCheckpoint {
  queueKeys: string[];
  queueIds?: string[];
  retries?: boolean[];
  idx: number;
  detailRating?: 1 | 2;
  lastUndo?: StudyUndoStep;
  failedKeys: string[];
  countedKeys: string[];
  stats: { passed: number; fluent: number; known: number; redrills: number };
}

export interface StudyUndoStep {
  idx: number;
  key: string;
  previousRecord?: SrsRecord;
  wasWrong: boolean;
  dailyDelta: { date: string; kind: 'learned' | 'reviewed' } | null;
  wasFailed: boolean;
  countedBefore: boolean;
  insertedRetry: boolean;
  stats: StudyCheckpoint['stats'];
}

export interface LastStudyMeta {
  title: string;
  sessionTitle?: string;
  kind: 'stage' | 'topic' | 'reader' | 'notebook' | 'wrong' | 'notes' | 'review' | 'dict';
  stage?: number;
  topic?: string;
  chapter?: number;
  unitIdx?: number;
  readerReview?: boolean;
  dictionaryEntries?: DictTuple[];
  checkpoint?: StudyCheckpoint | null;
  updatedAt: number;
}

export interface PersistedProgress {
  schemaVersion: number; // 2 = canonical Tibetan-word keyed
  srs: Record<string, SrsRecord>;
  overrides: Record<string, UserOverride>;
  customWords: VocabWord[];
  bookmarks: string[];   // canonical Tibetan keys
  wrongIds: string[];    // canonical Tibetan keys
  dailyHistory: Record<string, DailyStats>;
  dailyGoal: number;
  sessionSize: number;   // words per study group (multiple of 5, default 20)
  fontSize: FontSizeScale;
  theme: ColorTheme;
  showFrontExampleHint: boolean;
  activeStage: number;   // remembers user's current stage (1..12)
  showWylieByDefault: boolean;
  showBreakdownByDefault: boolean;
  pendingLegacy?: PendingLegacyResolution | null;
  lastStudy?: LastStudyMeta | null;
}

export interface StageMeta {
  stage: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  group: 'core' | 'advanced';
  badge: string;
  goal: string;
}
