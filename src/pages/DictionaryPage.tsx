import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Filter,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  Star,
  TrendingUp,
  X,
} from 'lucide-react';
import { DictTuple, LastStudyMeta, PersistedProgress, VocabWord } from '../types';
import { dictTupleToVocab } from '../lib/dictionary';
import { analyzeWord } from '../lib/tibetanEngine';
import { isWordDue, isWordStudied, normalizeSessionSize, wordKey } from '../lib/srs';

interface Props {
  dictionary: DictTuple[] | null;
  loadingDict: boolean;
  dictError: string | null;
  query: string;
  sourceFilter: string;
  letterFilter: string;
  pageIdx: number;
  selectedEntry: DictTuple | null;
  onChangeQuery: (q: string) => void;
  onChangeSourceFilter: (s: string) => void;
  onChangeLetterFilter: (l: string) => void;
  onChangePageIdx: (p: number) => void;
  onSelectEntry: (e: DictTuple | null) => void;
  onScrollTop: (smooth?: boolean) => void;
  progress: PersistedProgress;
  onRetryDict: () => void;
  onAddWordAndQueueReview: (w: VocabWord) => void;
  onStartStudy: (title: string, words: VocabWord[], meta?: Omit<LastStudyMeta, 'updatedAt'>) => void;
}

const RESULTS_PER_PAGE = 12;
const TIBETAN_INITIALS = [
  'ཀ', 'ཁ', 'ག', 'ང', 'ཅ', 'ཆ', 'ཇ', 'ཉ', 'ཏ', 'ཐ', 'ད', 'ན',
  'པ', 'ཕ', 'བ', 'མ', 'ཙ', 'ཚ', 'ཛ', 'ཝ', 'ཞ', 'ཟ', 'འ', 'ཡ',
  'ར', 'ལ', 'ཤ', 'ས', 'ཧ', 'ཨ',
];

const SRC_DIFFICULTY_RANK: Record<string, number> = {
  核心词库: 0,
  进阶词库: 1,
  现代藏语词典: 2,
  藏汉大辞典: 3,
};

function approxDifficultyScore(entry: DictTuple): number {
  const tb = entry[0].replace(/[་།\s]+$/g, '');
  const srcRank = SRC_DIFFICULTY_RANK[entry[5]] ?? 4;
  const sylCount = tb ? tb.split('་').filter(Boolean).length : 1;
  let stackCount = 0;
  for (let i = 0; i < tb.length; i++) {
    const code = tb.charCodeAt(i);
    if (code >= 0x0f90 && code <= 0x0fbc) stackCount++;
  }
  return (
    srcRank * 1000 +
    Math.min(sylCount, 6) * 100 +
    Math.min(stackCount, 9) * 10 +
    Math.min(tb.length, 30)
  );
}

export const DictionaryPage: React.FC<Props> = ({
  dictionary,
  loadingDict,
  dictError,
  query,
  sourceFilter,
  letterFilter,
  pageIdx,
  selectedEntry,
  onChangeQuery,
  onChangeSourceFilter,
  onChangeLetterFilter,
  onChangePageIdx,
  onSelectEntry,
  onScrollTop,
  progress,
  onRetryDict,
  onAddWordAndQueueReview,
  onStartStudy,
}) => {
  const [openFilterPanel, setOpenFilterPanel] = useState<'none' | 'source' | 'letter'>('none');
  const [jumpInput, setJumpInput] = useState('');
  const [showDetailWylie, setShowDetailWylie] = useState<boolean>(progress.showWylieByDefault);

  const sessionSize = normalizeSessionSize(progress.sessionSize);

  useEffect(() => {
    setShowDetailWylie(progress.showWylieByDefault);
  }, [selectedEntry, progress.showWylieByDefault]);

  const searchResults = useMemo(() => {
    if (!dictionary) return [];
    const q = query.trim().toLowerCase();

    if (!q) {
      return dictionary.filter((item) => {
        if (sourceFilter !== 'all' && item[5] !== sourceFilter) return false;
        if (letterFilter && !item[0].startsWith(letterFilter)) return false;
        return true;
      });
    }

    const exact: DictTuple[] = [];
    const prefix: DictTuple[] = [];
    const contains: DictTuple[] = [];

    for (let i = 0; i < dictionary.length; i++) {
      const item = dictionary[i];
      if (sourceFilter !== 'all' && item[5] !== sourceFilter) continue;
      if (letterFilter && !item[0].startsWith(letterFilter)) continue;
      const [tb, wy, zhPh, shortZh, fullDef] = item;
      const tbL = tb.toLowerCase();
      const wyL = wy.toLowerCase();
      const zhL = shortZh.toLowerCase();
      if (tbL === q || wyL === q || zhL === q) {
        exact.push(item);
      } else if (tbL.startsWith(q) || wyL.startsWith(q) || zhL.startsWith(q)) {
        prefix.push(item);
      } else if (
        tbL.includes(q) ||
        wyL.includes(q) ||
        zhPh.toLowerCase().includes(q) ||
        zhL.includes(q) ||
        fullDef.toLowerCase().includes(q)
      ) {
        contains.push(item);
      }
      if (exact.length + prefix.length + contains.length >= 2000) break;
    }
    return [...exact, ...prefix, ...contains];
  }, [dictionary, query, sourceFilter, letterFilter]);

  const totalPages = Math.max(1, Math.ceil(searchResults.length / RESULTS_PER_PAGE));
  const safePage = Math.min(pageIdx, totalPages - 1);
  const pageSlice = searchResults.slice(safePage * RESULTS_PER_PAGE, (safePage + 1) * RESULTS_PER_PAGE);

  const selectedAnalysis = useMemo(
    () => (selectedEntry ? analyzeWord(selectedEntry[0]) : null),
    [selectedEntry]
  );

  const savedKeySet = useMemo(() => {
    const set = new Set<string>(progress.bookmarks);
    for (const cw of progress.customWords) set.add(wordKey(cw));
    return set;
  }, [progress.bookmarks, progress.customWords]);

  const handleSaveDictToNotebook = (entry: DictTuple) => {
    const word = dictTupleToVocab(entry, Date.now());
    onAddWordAndQueueReview(word);
  };

  const handleStartDictStudy = (mode: 'random' | 'progressive') => {
    if (!searchResults.length) return;
    const unlearned = searchResults.filter(
      (d) => d[3] && d[3].trim().length > 0 && !isWordStudied(progress.srs[wordKey(d[0])])
    );
    const pool = unlearned.length > 0 ? unlearned : searchResults.filter((d) => d[3] && d[3].trim().length > 0);
    const activePool = pool.length > 0 ? pool : searchResults;
    const target = Math.min(sessionSize, activePool.length);

    let picked: DictTuple[];
    if (mode === 'progressive') {
      picked = [...activePool]
        .sort((a, b) => approxDifficultyScore(a) - approxDifficultyScore(b))
        .slice(0, target);
    } else {
      picked = [];
      const usedIdx = new Set<number>();
      while (picked.length < target && usedIdx.size < activePool.length) {
        const r = Math.floor(Math.random() * activePool.length);
        if (!usedIdx.has(r)) {
          usedIdx.add(r);
          picked.push(activePool[r]);
        }
      }
    }

    const label = [
      sourceFilter === 'all' ? '大词典' : sourceFilter,
      letterFilter ? `${letterFilter} 部` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const modeLabel = mode === 'progressive' ? '由浅入深' : '随机拓展';
    onStartStudy(
      `${label} ${modeLabel}（${picked.length} 词）`,
      picked.map(dictTupleToVocab),
      { title: `${label} ${modeLabel}（${picked.length} 词）`, kind: 'dict', dictionaryEntries: picked }
    );
  };

  const handleJumpPage = (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseInt(jumpInput, 10);
    if (!Number.isNaN(n)) {
      onChangePageIdx(Math.max(0, Math.min(totalPages - 1, n - 1)));
      setJumpInput('');
      onScrollTop(true);
    }
  };

  const renderDetailCard = (entry: DictTuple, showCloseBtn = false) => {
    const k = wordKey(entry[0]);
    const isDueToday = isWordDue(progress.srs[k]);
    const isSavedAndDue = savedKeySet.has(k) && isDueToday;
    const pron =
      selectedAnalysis && selectedAnalysis.valid
        ? selectedAnalysis.sylCount === 2
          ? selectedAnalysis.zhouSandhi
          : selectedAnalysis.zhouBase
        : entry[2];
    return (
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="tibetan-display !leading-[1.7] text-4xl sm:text-5xl font-medium text-app-ink break-words">
              {entry[0]}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm">
              {pron && (
                <span className="rounded-lg bg-red-50 px-2.5 py-0.5 font-mono font-bold text-app-crimson">
                  {pron}
                </span>
              )}
              {showDetailWylie && entry[1] && (
                <span className="rounded-lg bg-sky-50 px-2.5 py-0.5 font-mono text-app-lapis">
                  {entry[1]}
                </span>
              )}
              {entry[1] && (
                <button
                  type="button"
                  onClick={() => setShowDetailWylie((v) => !v)}
                  className={`rounded-lg px-2 py-0.5 text-xs font-medium whitespace-nowrap transition ${
                    showDetailWylie
                      ? 'bg-app-subtle text-app-secondary'
                      : 'border border-sky-200 bg-sky-50/70 text-app-lapis'
                  }`}
                >
                  {showDetailWylie ? '隐转写' : 'Wylie'}
                </button>
              )}
              <span className="rounded-lg bg-app-subtle px-2 py-0.5 text-xs font-medium text-app-secondary whitespace-nowrap">
                {entry[5]}
              </span>
            </div>
          </div>
          {showCloseBtn && (
            <button
              onClick={() => onSelectEntry(null)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-app-secondary hover:bg-app-subtle"
              aria-label="关闭详情"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="text-base sm:text-lg font-bold text-app-ink leading-snug">{entry[3]}</div>

        {entry[4] && (
          <div className="rounded-2xl border border-app-warm-border bg-app-canvas p-4 text-base sm:text-lg !leading-[1.85] text-app-ink">
            <div className="text-xs font-semibold text-app-lapis mb-1">辞典详释</div>
            <div className="font-tibetan">{entry[4]}</div>
          </div>
        )}

        <button
          onClick={() => handleSaveDictToNotebook(entry)}
          disabled={isSavedAndDue}
          className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-app-action-crimson py-3.5 text-sm font-semibold text-white hover:bg-app-action-crimson-hover disabled:bg-app-action-green transition"
        >
          <Star className="h-4 w-4" fill={isSavedAndDue ? 'currentColor' : 'none'} />
          {isSavedAndDue ? '已收藏 · 今日待复习' : '收藏并排入今日复习'}
        </button>
      </div>
    );
  };

  return (
    <div className="w-full min-w-0 mx-auto max-w-4xl space-y-3">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
        {/* Left: Search FIRST, Non-Wrapping Filter Bar, Full 32,000 Pagination */}
        <div className="lg:col-span-7 min-w-0 space-y-3">
          <div className="rounded-2xl border border-app-warm-border bg-app-surface p-3.5 space-y-2.5">
            {/* Search Box AT VERY TOP */}
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-app-secondary" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  onChangeQuery(e.target.value);
                  onChangePageIdx(0);
                }}
                placeholder="搜藏文、中文或转写"
                className="w-full rounded-xl border border-app-warm-border bg-app-canvas pl-10 pr-9 py-2.5 text-sm sm:text-base focus:border-app-crimson focus:bg-app-surface focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeQuery('');
                    onChangePageIdx(0);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-app-secondary hover:bg-app-warm-border/60"
                  aria-label="清空搜索"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Clean Filter Row + Dedicated 2-Mode Study Bar (Zero wrapping even on 320px!) */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setOpenFilterPanel((p) => (p === 'source' ? 'none' : 'source'))
                }
                className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium whitespace-nowrap transition ${
                  sourceFilter !== 'all' || openFilterPanel === 'source'
                    ? 'border-app-ink bg-app-action-ink text-white'
                    : 'border-app-warm-border bg-app-canvas text-app-secondary'
                }`}
              >
                <Filter className="h-3.5 w-3.5 shrink-0" />
                <span>{sourceFilter === 'all' ? '来源' : sourceFilter}</span>
                {openFilterPanel === 'source' ? (
                  <ChevronUp className="h-3 w-3 shrink-0" />
                ) : (
                  <ChevronDown className="h-3 w-3 shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setOpenFilterPanel((p) => (p === 'letter' ? 'none' : 'letter'))
                }
                className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium whitespace-nowrap transition ${
                  letterFilter || openFilterPanel === 'letter'
                    ? 'border-app-crimson bg-app-action-crimson text-white'
                    : 'border-app-warm-border bg-app-canvas text-app-secondary'
                }`}
              >
                {letterFilter ? (
                  <>
                    <span>首字</span>
                    <span className="font-tibetan !leading-none !pt-0 text-sm">{letterFilter}</span>
                  </>
                ) : (
                  <span>首字</span>
                )}
                {openFilterPanel === 'letter' ? (
                  <ChevronUp className="h-3 w-3 shrink-0" />
                ) : (
                  <ChevronDown className="h-3 w-3 shrink-0" />
                )}
              </button>

              <span className="ml-auto text-xs font-mono text-app-secondary whitespace-nowrap">
                {searchResults.length.toLocaleString()} 词
              </span>
            </div>

            {searchResults.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleStartDictStudy('progressive')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-app-action-crimson px-2.5 py-2 text-xs font-semibold text-white hover:bg-app-action-crimson-hover whitespace-nowrap transition"
                >
                  <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                  <span>由浅入深 {sessionSize}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleStartDictStudy('random')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-app-action-lapis px-2.5 py-2 text-xs font-semibold text-white hover:bg-app-action-lapis-hover whitespace-nowrap transition"
                >
                  <Shuffle className="h-3.5 w-3.5 shrink-0" />
                  <span>随机背 {sessionSize}</span>
                </button>
              </div>
            )}

            {/* Expandable Source Filter Panel */}
            {openFilterPanel === 'source' && (
              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-app-subtle-border text-xs">
                {['all', '核心词库', '进阶词库', '现代藏语词典', '藏汉大辞典'].map((src) => (
                  <button
                    key={src}
                    onClick={() => {
                      onChangeSourceFilter(src);
                      onChangePageIdx(0);
                      setOpenFilterPanel('none');
                    }}
                    className={`rounded-xl px-3 py-2 font-medium whitespace-nowrap ${
                      sourceFilter === src
                        ? 'bg-app-action-ink text-white'
                        : 'bg-app-subtle text-app-secondary'
                    }`}
                  >
                    {src === 'all' ? '全部词源' : src}
                  </button>
                ))}
              </div>
            )}

            {/* Expandable 30-Letter Grid */}
            {openFilterPanel === 'letter' && (
              <div className="pt-2 border-t border-app-subtle-border space-y-2">
                <div className="flex items-center justify-between text-xs text-app-secondary">
                  <span>按藏文首字浏览</span>
                  {letterFilter && (
                    <button
                      onClick={() => {
                        onChangeLetterFilter('');
                        onChangePageIdx(0);
                        setOpenFilterPanel('none');
                      }}
                      className="text-app-crimson font-medium"
                    >
                      清除筛选
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5">
                  {TIBETAN_INITIALS.map((ch) => (
                    <button
                      key={ch}
                      onClick={() => {
                        onChangeLetterFilter(letterFilter === ch ? '' : ch);
                        onChangePageIdx(0);
                        setOpenFilterPanel('none');
                      }}
                      className={`rounded-xl py-1.5 font-tibetan text-xl leading-normal text-center ${
                        letterFilter === ch
                          ? 'bg-app-action-crimson text-white'
                          : 'bg-app-canvas border border-app-warm-border text-app-ink'
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {dictError ? (
            <div className="rounded-2xl border border-red-200 bg-app-surface p-6 text-center space-y-3">
              <AlertTriangle className="mx-auto h-7 w-7 text-app-crimson" />
              <div className="text-sm font-medium text-app-ink">{dictError}</div>
              <button
                onClick={onRetryDict}
                className="inline-flex items-center gap-1.5 rounded-xl bg-app-action-crimson px-4 py-2 text-xs font-semibold text-white hover:bg-app-action-crimson-hover"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                重新加载词典
              </button>
            </div>
          ) : loadingDict && !dictionary ? (
            <div className="rounded-2xl border border-app-warm-border bg-app-surface p-8 text-center text-sm text-app-secondary">
              正在加载词典索引…
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1 text-xs text-app-secondary">
                <span>
                  共 {searchResults.length.toLocaleString()} 条
                  {letterFilter && `（首字 ${letterFilter}）`}
                </span>
                {totalPages > 1 && (
                  <span className="font-mono">
                    第 {safePage + 1} / {totalPages.toLocaleString()} 页
                  </span>
                )}
              </div>

              {pageSlice.map((entry, idx) => {
                const [tb, wy, zhou, shortZh, , src] = entry;
                const active = selectedEntry?.[0] === tb;
                return (
                  <button
                    key={`${tb}-${idx}`}
                    onClick={() => onSelectEntry(entry)}
                    className={`w-full rounded-2xl border p-3.5 text-left transition ${
                      active
                        ? 'border-app-crimson bg-red-50/40'
                        : 'border-app-warm-border bg-app-surface hover:bg-app-canvas'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-w-0">
                        <span className="font-tibetan text-2xl font-medium text-app-ink">{tb}</span>
                        {zhou && <span className="font-mono text-sm font-semibold text-app-crimson">{zhou}</span>}
                        {progress.showWylieByDefault && wy && (
                          <span className="font-mono text-sm text-app-lapis">{wy}</span>
                        )}
                      </div>
                      <span className="shrink-0 rounded-md bg-app-subtle px-2 py-0.5 text-[11px] text-app-secondary whitespace-nowrap">
                        {src}
                      </span>
                    </div>
                    <div className="mt-1 text-base text-app-ink truncate">{shortZh}</div>
                  </button>
                );
              })}

              {searchResults.length === 0 && (
                <div className="rounded-2xl border border-app-warm-border bg-app-surface p-8 text-center text-sm text-app-secondary">
                  未找到匹配词条
                </div>
              )}

              {totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-app-warm-border bg-app-surface px-3 py-2.5 text-xs">
                  <button
                    disabled={safePage === 0}
                    onClick={() => {
                      onChangePageIdx(Math.max(0, safePage - 1));
                      onScrollTop(true);
                    }}
                    className="inline-flex items-center gap-0.5 rounded-xl border border-app-warm-border px-3 py-2 font-medium text-app-secondary disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    上页
                  </button>

                  <form onSubmit={handleJumpPage} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={jumpInput}
                      onChange={(e) => setJumpInput(e.target.value.replace(/[^\d]/g, ''))}
                      placeholder={String(safePage + 1)}
                      aria-label="输入跳转页码"
                      className="w-14 rounded-lg border border-app-warm-border bg-app-canvas px-1.5 py-1.5 text-center font-mono text-xs focus:border-app-crimson focus:bg-app-surface focus:outline-none"
                    />
                    <span className="font-mono text-app-secondary">/ {totalPages.toLocaleString()}</span>
                    <button
                      type="submit"
                      className="rounded-lg bg-app-action-ink px-2.5 py-1.5 text-xs font-medium text-white hover:bg-app-action-ink-hover"
                    >
                      跳转
                    </button>
                  </form>

                  <button
                    disabled={safePage + 1 >= totalPages}
                    onClick={() => {
                      onChangePageIdx(Math.min(totalPages - 1, safePage + 1));
                      onScrollTop(true);
                    }}
                    className="inline-flex items-center gap-0.5 rounded-xl border border-app-warm-border px-3 py-2 font-medium text-app-secondary disabled:opacity-40"
                  >
                    下页
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Desktop Detail Panel */}
        <div className="hidden lg:block lg:col-span-5">
          {selectedEntry ? (
            <div className="sticky top-6 rounded-3xl border border-app-warm-border bg-app-surface p-5 shadow-xs">
              {renderDetailCard(selectedEntry, false)}
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed border-app-muted-border bg-app-surface/60 p-10 text-center text-sm text-app-secondary">
              <Sparkles className="mx-auto mb-2 h-6 w-6 text-app-saffron" />
              点击词条查看释义
            </div>
          )}
        </div>

        {/* Mobile Bottom-Sheet Detail Drawer */}
        {selectedEntry && (
          <div
            className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/45 backdrop-blur-xs"
            onClick={() => onSelectEntry(null)}
          >
            <div
              className="w-full max-h-[82vh] overflow-y-auto rounded-t-3xl border-t border-app-warm-border bg-app-surface p-5 pb-safe shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {renderDetailCard(selectedEntry, true)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
