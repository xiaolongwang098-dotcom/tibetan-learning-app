import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Play,
  RefreshCw,
  Search,
  Star,
} from 'lucide-react';
import { LastStudyMeta, PersistedProgress, ReaderDataset, ReaderEntry, VocabWord } from '../types';
import {
  applyOverride,
  isWordDue,
  isWordStudied,
  normalizeSessionSize,
  sortDueWords,
  wordKey,
} from '../lib/srs';
import { getDisplayZhou } from '../lib/tibetanEngine';

export type ReaderSourceFilter = 'all' | 'unlearned' | 'dict';
export type ReaderSortMode = 'page' | 'freq' | 'tier';

interface Props {
  readerData: ReaderDataset | null;
  progress: PersistedProgress;
  selectedChapter: number | null;
  pageIdx: number;
  query: string;
  sourceFilter: ReaderSourceFilter;
  sortMode: ReaderSortMode;
  onSelectChapter: (ch: number | null) => void;
  onChangePage: (page: number) => void;
  onChangeQuery: (q: string) => void;
  onChangeSourceFilter: (f: ReaderSourceFilter) => void;
  onChangeSortMode: (s: ReaderSortMode) => void;
  onScrollTop: (smooth?: boolean) => void;
  onStartStudy: (title: string, words: VocabWord[], meta?: Omit<LastStudyMeta, 'updatedAt'>) => void;
  onStartQuiz: (title: string, words: VocabWord[]) => void;
  onToggleBookmark: (wKey: string) => void;
  onInspectWord: (word: VocabWord) => void;
}

const PAGE_SIZE = 10;

export function readerEntryToVocab(e: ReaderEntry, source = '《藏文阅读入门》'): VocabWord {
  return {
    id: e.id,
    tibetan: e.tibetan,
    zh: e.zh,
    pos: e.pos,
    stage: 100 + e.chapter,
    topic: `第${e.chapter}章 ${e.chapterTitle}`,
    register: '书面阅读',
    wylie: e.wylie,
    zhouBase: e.zhouBase,
    zhouSandhi: e.zhouSandhi,
    sylCount: e.sylCount,
    tier: e.tier,
    syls: e.syls,
    example: e.example ?? null,
    note: e.note,
    dictDef: e.dictDef,
    source,
    chapter: e.chapter,
    chapterTitle: e.chapterTitle,
    page: e.page,
    freq: e.freq,
    hasDictDef: e.hasDictDef,
    modernGloss: e.modernGloss,
  };
}

export const ReaderPage: React.FC<Props> = ({
  readerData,
  progress,
  selectedChapter,
  pageIdx,
  query,
  sourceFilter,
  sortMode,
  onSelectChapter,
  onChangePage,
  onChangeQuery,
  onChangeSourceFilter,
  onChangeSortMode,
  onScrollTop,
  onStartStudy,
  onStartQuiz,
  onToggleBookmark,
  onInspectWord,
}) => {
  const [jumpInput, setJumpInput] = useState('');

  const now = Date.now();
  const sessionSize = normalizeSessionSize(progress.sessionSize);
  const readerTitle = readerData?.title ?? '《藏文阅读入门》';

  const allEntries = useMemo(() => {
    if (!readerData) return [];
    return readerData.entries.map((e) => {
      const v = readerEntryToVocab(e, readerTitle);
      return applyOverride(v, progress.overrides[wordKey(v)]);
    });
  }, [readerData, readerTitle, progress.overrides]);

  const byChapter = useMemo(() => {
    const map = new Map<number, VocabWord[]>();
    for (const w of allEntries) {
      if (progress.overrides[wordKey(w)]?.hidden) continue;
      const ch = w.chapter ?? 1;
      const list = map.get(ch) ?? [];
      list.push(w);
      map.set(ch, list);
    }
    return map;
  }, [allEntries, progress.overrides]);

  const allDueReader = useMemo(() => {
    const due = allEntries.filter(
      (w) => !progress.overrides[wordKey(w)]?.hidden && isWordDue(progress.srs[wordKey(w)], now)
    );
    return sortDueWords(due, progress.srs, now);
  }, [allEntries, progress.overrides, progress.srs, now]);

  const totalLearned = useMemo(
    () => allEntries.filter((w) => isWordStudied(progress.srs[wordKey(w)])).length,
    [allEntries, progress.srs]
  );

  if (!readerData) {
    return (
      <div className="rounded-3xl border border-app-warm-border bg-app-surface p-10 text-center text-sm text-app-secondary">
        正在加载阅读词表…
      </div>
    );
  }

  // ==================== LEVEL 1: 10-CHAPTER DIRECTORY ====================
  if (selectedChapter === null) {
    const totalPct = allEntries.length ? Math.round((totalLearned / allEntries.length) * 100) : 0;
    return (
      <div className="w-full min-w-0 mx-auto max-w-2xl flex flex-col gap-3.5">
        <div className="rounded-3xl border border-app-warm-border bg-app-surface p-4 sm:p-5 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-app-ink">{readerTitle}</h1>
              <div className="mt-0.5 text-xs sm:text-sm text-app-secondary">
                已学 {totalLearned} / {allEntries.length} 词（{totalPct}%）
              </div>
            </div>
            {allDueReader.length > 0 && (
              <button
                onClick={() =>
                  onStartStudy(readerTitle + '到期复习', allDueReader.slice(0, sessionSize), {
                    title: readerTitle + '到期复习', kind: 'review', readerReview: true,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-app-action-crimson px-3.5 py-2 text-xs font-semibold text-white hover:bg-app-action-crimson-hover whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                复习 ({allDueReader.length})
              </button>
            )}
          </div>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-app-track">
            <div
              className="h-full rounded-full bg-app-action-lapis transition-all"
              style={{ width: `${totalPct}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {readerData.chapters.map((ch) => {
            const list = byChapter.get(ch.chapter) ?? [];
            const learned = list.filter((w) => isWordStudied(progress.srs[wordKey(w)])).length;
            const due = list.filter((w) => isWordDue(progress.srs[wordKey(w)], now)).length;
            const pct = list.length ? Math.round((learned / list.length) * 100) : 0;
            return (
              <button
                key={ch.chapter}
                onClick={() => onSelectChapter(ch.chapter)}
                className="flex flex-col justify-between rounded-2xl border border-app-warm-border bg-app-surface p-3.5 text-left hover:border-app-crimson/50 transition"
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-app-crimson">第 {ch.chapter} 章</span>
                    {due > 0 ? (
                      <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-app-crimson">
                        复习 {due}
                      </span>
                    ) : (
                      <span className="font-mono text-xs text-app-secondary">
                        {learned}/{list.length}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-base font-normal text-app-ink truncate">{ch.title}</div>
                </div>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-app-track">
                  <div className="h-full rounded-full bg-app-action-lapis" style={{ width: `${pct}%` }} />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== LEVEL 2: SINGLE CHAPTER VIEW (PRESERVED ON TAB SWITCH) ====================
  const chInfo = readerData.chapters.find((c) => c.chapter === selectedChapter);
  const chapterList = byChapter.get(selectedChapter) ?? [];
  const chapterLearned = chapterList.filter((w) => isWordStudied(progress.srs[wordKey(w)])).length;
  const chapterDue = sortDueWords(
    chapterList.filter((w) => isWordDue(progress.srs[wordKey(w)], now)),
    progress.srs,
    now
  );
  const chapterLabel = `第${selectedChapter}章 · ${chInfo?.title ?? ''}`;

  const q = query.trim().toLowerCase();
  let filtered = chapterList.filter((w) => {
    if (sourceFilter === 'dict' && !w.hasDictDef) return false;
    if (sourceFilter === 'unlearned' && isWordStudied(progress.srs[wordKey(w)])) return false;
    if (q) {
      const hay = `${w.tibetan} ${w.zh} ${w.wylie} ${getDisplayZhou(w)} ${w.dictDef ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (sortMode === 'freq') {
    filtered = [...filtered].sort((a, b) => (b.freq ?? 0) - (a.freq ?? 0));
  } else if (sortMode === 'tier') {
    filtered = [...filtered].sort((a, b) => (a.tier || 9) - (b.tier || 9) || (b.freq ?? 0) - (a.freq ?? 0));
  }

  const studyablePool = filtered.filter((w) => !w.tibetan.includes('…'));
  const nextUnlearned = studyablePool.filter((w) => !isWordStudied(progress.srs[wordKey(w)])).slice(0, sessionSize);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(pageIdx, totalPages - 1);
  const pageSlice = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  return (
    <div className="w-full min-w-0 mx-auto max-w-2xl space-y-3">
      {/* Chapter Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={() => onSelectChapter(null)}
          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-app-warm-border bg-app-surface px-3 py-1.5 text-xs font-medium text-app-secondary hover:bg-app-subtle shrink-0 whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          章节目录
        </button>
        <div className="truncate text-base font-normal text-app-ink">{chapterLabel}</div>
        <span className="font-mono text-xs text-app-secondary shrink-0 whitespace-nowrap">
          {chapterLearned}/{chapterList.length}
        </span>
      </div>

      {/* Chapter Action Strip — Crisp single-line labels at 320px */}
      <div className="grid grid-cols-3 gap-2">
        <button
          onClick={() =>
            onStartStudy(
              `${chapterLabel} · ${nextUnlearned.length > 0 ? '新词' : '重温'}`,
              nextUnlearned.length > 0 ? nextUnlearned : studyablePool.slice(0, sessionSize),
              { title: `阅读 · ${chapterLabel}`, kind: 'reader', chapter: selectedChapter }
            )
          }
          disabled={!studyablePool.length}
          className="inline-flex items-center justify-center gap-1 rounded-2xl bg-app-action-crimson py-3 px-2 text-xs sm:text-sm font-semibold text-white hover:bg-app-action-crimson-hover disabled:opacity-45 whitespace-nowrap"
        >
          <Play className="h-3.5 w-3.5 shrink-0" />
          {nextUnlearned.length > 0
            ? `新词 ${nextUnlearned.length}`
            : `重温 ${Math.min(sessionSize, studyablePool.length)}`}
        </button>

        <button
          onClick={() =>
            chapterDue.length > 0 &&
            onStartStudy(`${chapterLabel} · 复习`, chapterDue.slice(0, sessionSize), {
              title: `${chapterLabel} · 复习`,
              kind: 'review', readerReview: true, chapter: selectedChapter,
            })
          }
          disabled={chapterDue.length === 0}
          className={`inline-flex items-center justify-center gap-1 rounded-2xl border py-3 px-2 text-xs sm:text-sm font-semibold transition whitespace-nowrap ${
            chapterDue.length > 0
              ? 'border-app-lapis bg-app-action-lapis text-white'
              : 'border-app-warm-border bg-app-surface text-app-secondary opacity-55'
          }`}
        >
          <RefreshCw className="h-3.5 w-3.5 shrink-0" />
          复习 {chapterDue.length}
        </button>

        <button
          onClick={() => onStartQuiz(`${chapterLabel} 测验`, studyablePool)}
          disabled={!studyablePool.length}
          className="inline-flex items-center justify-center gap-1 rounded-2xl border border-app-warm-border bg-app-surface py-3 px-2 text-xs sm:text-sm font-semibold text-app-ink hover:bg-app-canvas disabled:opacity-45 whitespace-nowrap"
        >
          <GraduationCap className="h-3.5 w-3.5 shrink-0" />
          测验
        </button>
      </div>

      {/* Comfortable-Touch Search & Filter Bar */}
      <div className="rounded-2xl border border-app-warm-border bg-app-surface p-3.5 space-y-2.5">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-app-secondary" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              onChangeQuery(e.target.value);
              onChangePage(0);
            }}
            placeholder="搜索本章藏文、释义或拼音"
            className="w-full rounded-xl border border-app-warm-border bg-app-canvas pl-10 pr-3 py-2.5 text-sm focus:border-app-crimson focus:bg-app-surface focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            {[
              { id: 'all' as ReaderSourceFilter, label: '全部' },
              { id: 'unlearned' as ReaderSourceFilter, label: '未学' },
              { id: 'dict' as ReaderSourceFilter, label: '辞典对照' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => {
                  onChangeSourceFilter(f.id);
                  onChangePage(0);
                }}
                className={`rounded-lg px-2.5 py-1.5 font-medium whitespace-nowrap ${
                  sourceFilter === f.id ? 'bg-app-action-lapis text-white' : 'bg-app-subtle text-app-secondary'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {[
              { id: 'page' as ReaderSortMode, label: '原书' },
              { id: 'freq' as ReaderSortMode, label: '高频' },
              { id: 'tier' as ReaderSortMode, label: '易→难' },
            ].map((s) => (
              <button
                key={s.id}
                onClick={() => onChangeSortMode(s.id)}
                className={`rounded-lg px-2.5 py-1.5 font-medium whitespace-nowrap ${
                  sortMode === s.id ? 'bg-app-action-ink text-white' : 'bg-app-subtle text-app-secondary'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Top Count & Current Page Indicator */}
      <div className="flex items-center justify-between px-1 text-xs text-app-secondary">
        <span>共 {filtered.length} 词</span>
        <span className="font-mono">
          第 {safePage + 1} / {totalPages} 页
        </span>
      </div>

      {/* Paginated Word List */}
      <div className="space-y-2.5">
        {pageSlice.map((w) => {
          const k = wordKey(w);
          const rec = progress.srs[k];
          const studied = isWordStudied(rec);
          const due = isWordDue(rec, now);
          const isBookmarked = progress.bookmarks.includes(k);
          const pron = getDisplayZhou(w);
          return (
            <div
              key={w.id}
              onClick={() => onInspectWord(w)}
              className="cursor-pointer rounded-2xl border border-app-warm-border bg-app-surface p-3.5 space-y-1.5 hover:border-app-crimson/45 transition"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <span className="font-tibetan text-2xl font-medium text-app-ink">{w.tibetan}</span>
                    {pron && <span className="font-mono text-sm font-semibold text-app-crimson">{pron}</span>}
                    {progress.showWylieByDefault && w.wylie && (
                      <span className="font-mono text-sm text-app-lapis">{w.wylie}</span>
                    )}
                  </div>
                  <div className="text-base font-semibold text-app-ink">
                    {w.zh}
                    {w.page && (
                      <span className="ml-1.5 text-xs font-normal text-app-secondary">p.{w.page}</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {(studied || due) && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${
                        studied && rec?.state === 'mastered'
                          ? 'bg-emerald-100 text-emerald-800'
                          : due
                          ? 'bg-red-100 text-app-crimson'
                          : 'bg-sky-100 text-app-lapis'
                      }`}
                    >
                      {studied && rec?.state === 'mastered' ? '已掌握' : due ? '待复习' : '已学'}
                    </span>
                  )}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleBookmark(k);
                    }}
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                      isBookmarked ? 'text-amber-500 bg-amber-50' : 'text-app-secondary hover:bg-app-subtle'
                    }`}
                    aria-label="收藏"
                  >
                    <Star className="h-4 w-4" fill={isBookmarked ? 'currentColor' : 'none'} />
                  </button>
                </div>
              </div>

              {w.dictDef && (
                <div className="rounded-xl bg-app-canvas px-3 py-2 text-xs sm:text-sm text-app-secondary leading-relaxed">
                  <span className="font-semibold text-app-lapis">辞典：</span>
                  <span className="font-tibetan">{w.dictDef}</span>
                </div>
              )}
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="rounded-2xl border border-app-warm-border bg-app-surface p-8 text-center text-sm text-app-secondary">
            当前筛选下暂无词条
          </div>
        )}
      </div>

      {/* Pagination Bar with Direct Page Jump */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-app-warm-border bg-app-surface px-3.5 py-2.5 text-xs">
          <button
            disabled={safePage === 0}
            onClick={() => {
              onChangePage(Math.max(0, safePage - 1));
              onScrollTop(true);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-app-warm-border px-3 py-2 font-medium text-app-secondary disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            上页
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const n = parseInt(jumpInput, 10);
              if (!Number.isNaN(n)) {
                onChangePage(Math.max(0, Math.min(totalPages - 1, n - 1)));
                setJumpInput('');
                onScrollTop(true);
              }
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              inputMode="numeric"
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value.replace(/[^\d]/g, ''))}
              placeholder={String(safePage + 1)}
              aria-label="跳转页码"
              className="w-12 rounded-lg border border-app-warm-border bg-app-canvas px-1.5 py-1.5 text-center font-mono text-xs focus:border-app-crimson focus:bg-app-surface focus:outline-none"
            />
            <span className="font-mono text-app-secondary">/ {totalPages}</span>
            <button
              type="submit"
              className="rounded-lg bg-app-action-ink px-2.5 py-1.5 text-xs font-medium text-white"
            >
              跳转
            </button>
          </form>

          <button
            disabled={safePage + 1 >= totalPages}
            onClick={() => {
              onChangePage(Math.min(totalPages - 1, safePage + 1));
              onScrollTop(true);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-app-warm-border px-3 py-2 font-medium text-app-secondary disabled:opacity-40"
          >
            下页
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
