import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { DictTuple, PersistedProgress, VocabWord } from '../types';
import { dictTupleToVocab } from '../lib/dictionary';
import { applyOverride, isWordStudied, wordKey } from '../lib/srs';
import { getDisplayZhou } from '../lib/tibetanEngine';

const PAGE_SIZE = 24;

interface Props {
  masteredOnly: boolean;
  progress: PersistedProgress;
  knownByKey: ReadonlyMap<string, VocabWord>;
  dictionary: DictTuple[] | null;
  dictError: string | null;
  onRetryDictionary: () => void;
  onInspectWord: (word: VocabWord) => void;
  onScrollTop: () => void;
}

export function StudyWordList({
  masteredOnly, progress, knownByKey, dictionary, dictError, onRetryDictionary, onInspectWord, onScrollTop,
}: Props) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const { srs, overrides, showWylieByDefault } = progress;

  const records = useMemo(() => {
    const entries = Object.entries(srs)
      .filter(([, rec]) => isWordStudied(rec) && (!masteredOnly || rec.state === 'mastered'))
      .sort(([, a], [, b]) => (b.lastReviewed ?? 0) - (a.lastReviewed ?? 0));
    const missing = new Set(entries.map(([key]) => key).filter((key) => !knownByKey.has(key)));
    const dictionaryWords = new Map<string, VocabWord>();
    for (const [idx, tuple] of (dictionary ?? []).entries()) {
      if (missing.size === 0) break;
      const key = wordKey(tuple[0]);
      if (missing.delete(key)) dictionaryWords.set(key, dictTupleToVocab(tuple, idx));
    }
    return entries.map(([key, rec]) => {
      const base = knownByKey.get(key) ?? dictionaryWords.get(key);
      return { key, rec, word: base && applyOverride(base, overrides[key]) };
    });
  }, [masteredOnly, srs, knownByKey, dictionary, overrides]);

  if (records.length === 0) {
    return <p className="rounded-2xl border border-app-warm-border bg-app-surface p-5 text-center text-sm text-app-secondary">
      {masteredOnly ? '暂无已掌握的单词' : '暂无学习记录'}
    </p>;
  }

  const needle = query.trim().toLowerCase();
  const tibetanQuery = wordKey(needle);
  const matches = needle ? records.filter(({ key, word }) =>
    (tibetanQuery !== '' && key.includes(tibetanQuery)) ||
    [word?.zh, word?.wylie, word && getDisplayZhou(word)].some((field) => field?.toLowerCase().includes(needle))
  ) : records;
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);

  const changePage = (next: number) => {
    setPage(next);
    onScrollTop();
  };

  return <>
    <input type="search" value={query} aria-label="搜索学习记录"
      placeholder="搜藏文、中文或转写"
      onChange={(e) => { setQuery(e.target.value); setPage(0); }}
      className="w-full min-h-11 rounded-2xl border border-app-warm-border bg-app-surface px-3.5 py-2 text-sm focus:outline-2 focus:outline-app-crimson/50"
    />
    {!dictionary && records.some(({ word }) => !word) && (
      <div className="flex items-center justify-between gap-2 text-xs text-app-secondary">
        <span role="status">{dictError ? '部分释义暂时无法读取' : '正在读取词典释义…'}</span>
        {dictError && <button type="button" className="min-h-10 px-2 font-semibold text-app-lapis"
          onClick={onRetryDictionary}>重新加载</button>}
      </div>
    )}
    <p aria-live="polite" className="px-1 text-xs text-app-secondary">
      {matches.length === 0 ? '没有匹配的单词' : `共 ${matches.length} 词`}
    </p>
    <ul className="overflow-hidden rounded-2xl border border-app-warm-border bg-app-surface divide-y divide-app-subtle-border empty:hidden">
      {matches.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map(({ key, rec, word }) => {
        const details = <>
          <div className="flex items-start justify-between gap-2">
            <span lang="bo" className="font-tibetan min-w-0 wrap-anywhere !leading-[1.65] text-2xl font-medium text-app-ink">
              {word?.tibetan ?? key}
            </span>
            {!masteredOnly && rec.state === 'mastered' && (
              <span className="shrink-0 rounded-md bg-sky-50 px-2 py-1 text-xs font-medium text-app-lapis">已掌握</span>
            )}
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
            <span className="wrap-anywhere text-app-ink">{word?.zh || '暂无释义'}</span>
            {word && showWylieByDefault && word.wylie && (
              <span className="wrap-anywhere font-mono text-xs text-app-lapis">{word.wylie}</span>
            )}
          </div>
        </>;
        return <li key={key}>
          {word ? (
            <button type="button" onClick={() => onInspectWord(word)}
              className="flex w-full min-w-0 items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-app-canvas">
              <div className="min-w-0 flex-1">{details}</div>
              <ChevronRight size={16} className="shrink-0 text-app-secondary" aria-hidden="true" />
            </button>
          ) : <div className="px-3.5 py-2.5">{details}</div>}
        </li>;
      })}
    </ul>
    {pages > 1 && (
      <div className="flex items-center justify-between gap-2 text-sm">
        <button type="button" disabled={currentPage === 0} onClick={() => changePage(currentPage - 1)}
          className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-app-warm-border bg-app-surface px-3 disabled:opacity-40">
          <ChevronLeft size={16} />上页
        </button>
        <span className="text-xs text-app-secondary">第 {currentPage + 1} / {pages} 页</span>
        <button type="button" disabled={currentPage + 1 >= pages} onClick={() => changePage(currentPage + 1)}
          className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-app-warm-border bg-app-surface px-3 disabled:opacity-40">
          下页<ChevronRight size={16} />
        </button>
      </div>
    )}
  </>;
}
