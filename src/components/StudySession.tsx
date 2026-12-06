import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCopy,
  MessageSquareQuote,
  RotateCcw,
  Save,
  Star,
  StickyNote,
  Undo2,
  X,
} from 'lucide-react';
import { SrsRecord, StudyCheckpoint, StudyUndoStep, UserOverride, VocabWord } from '../types';
import { isWordStudied, roundPosition, SrsRating, studyRetries, wordKey } from '../lib/srs';
import { getDisplayZhou } from '../lib/tibetanEngine';
import {
  LookupIndex,
  resolveWordExample,
  segmentTibetanSentence,
  SentenceToken,
} from '../lib/exampleLookup';

type DailyDelta = { date: string; kind: 'learned' | 'reviewed' } | null;

interface Props {
  title: string;
  words: VocabWord[];
  dailyGoalReached: boolean;
  initialCheckpoint?: StudyCheckpoint | null;
  nextRoundCount?: number;
  onContinueNextRound?: () => void;
  onSyncCheckpoint?: (cp: StudyCheckpoint | null) => void;
  srsMap: Record<string, SrsRecord>;
  overrides: Record<string, UserOverride>;
  bookmarks: string[];
  wrongIds: string[];
  defaultShowWylie: boolean;
  showFrontExampleHint: boolean;
  lookupIndex: LookupIndex;
  onPushBackStep?: (id: string, onBack: () => void | false) => void;
  onPopBackStep?: (id: string) => void;
  onRate: (
    wKey: string,
    rating: SrsRating,
    failedInSession: boolean,
    countDaily: boolean
  ) => DailyDelta;
  onRestoreStep: (wKey: string, prevRec: SrsRecord | undefined, dailyDelta?: DailyDelta) => void;
  onRecordWrong: (wKey: string, isWrong: boolean) => void;
  onSaveQuickNote: (wKey: string, word: VocabWord, note: string) => boolean;
  onToggleBookmark: (wKey: string) => void;
  onExit: () => void;
}

interface StudyCard {
  word: VocabWord;
  retry: boolean;
}

export const StudySession: React.FC<Props> = ({
  title,
  words,
  dailyGoalReached,
  initialCheckpoint,
  nextRoundCount = 0,
  onContinueNextRound,
  onSyncCheckpoint,
  srsMap,
  overrides,
  bookmarks,
  wrongIds,
  defaultShowWylie,
  showFrontExampleHint,
  lookupIndex,
  onPushBackStep,
  onPopBackStep,
  onRate,
  onRestoreStep,
  onRecordWrong,
  onSaveQuickNote,
  onToggleBookmark,
  onExit,
}) => {
  const [queue, setQueue] = useState<StudyCard[]>(() => {
    const retries = initialCheckpoint ? studyRetries(initialCheckpoint) : [];
    return words.map((word, i) => ({ word, retry: retries[i] ?? false }));
  });
  const [idx, setIdx] = useState(() =>
    initialCheckpoint ? Math.min(initialCheckpoint.idx, Math.max(0, words.length - 1)) : 0
  );
  const [pickedRating, setPickedRating] = useState<StudyCheckpoint['detailRating']>(
    initialCheckpoint?.detailRating
  );
  const phase = pickedRating ? 'detail' : 'front';
  const [showWylie, setShowWylie] = useState(defaultShowWylie);
  const [showFrontHint, setShowFrontHint] = useState(false);
  const [showDictDef, setShowDictDef] = useState(false);
  const [showNoteEditor, setShowNoteEditor] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteStatus, setNoteStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [noteCopied, setNoteCopied] = useState(false);
  const [markedWrongNotice, setMarkedWrongNotice] = useState(false);
  const [activeTokenIdx, setActiveTokenIdx] = useState<number | null>(null);
  const [failedInSession, setFailedInSession] = useState<Set<string>>(
    () => new Set(initialCheckpoint?.failedKeys ?? [])
  );
  const [countedKeys, setCountedKeys] = useState<Set<string>>(
    () => new Set(initialCheckpoint?.countedKeys ?? [])
  );
  const [stats, setStats] = useState(() =>
    initialCheckpoint
      ? { ...initialCheckpoint.stats }
      : { passed: 0, fluent: 0, known: 0, redrills: 0 }
  );
  const [history, setHistory] = useState<StudyUndoStep[]>(() =>
    initialCheckpoint?.lastUndo ? [initialCheckpoint.lastUndo] : []
  );
  const [finished, setFinished] = useState(false);

  const pressTimerRef = useRef<number | null>(null);
  const triggeredByLongPressRef = useRef(false);
  const autoSaveTimerRef = useRef<number | null>(null);
  const noteBeforeEditRef = useRef<string>('');
  const noteDirtyRef = useRef<boolean>(false);

  useEffect(() => {
    const byKey = new Map(words.map((w) => [w.id, w]));
    setQueue((prev) => prev.map((card) => ({ ...card, word: byKey.get(card.word.id) ?? card.word })));
  }, [words]);

  // Continuously persist live breakpoint checkpoint (exact queue, redrills & index)
  useEffect(() => {
    if (!onSyncCheckpoint) return;
    if (finished || idx >= queue.length) {
      onSyncCheckpoint(null);
      return;
    }
    onSyncCheckpoint({
      queueKeys: queue.map(({ word }) => wordKey(word)),
      queueIds: queue.map(({ word }) => word.id),
      retries: queue.map(({ retry }) => retry),
      idx,
      detailRating: pickedRating,
      lastUndo: history.at(-1),
      failedKeys: Array.from(failedInSession),
      countedKeys: Array.from(countedKeys),
      stats: { ...stats },
    });
  }, [
    countedKeys,
    failedInSession,
    finished,
    history,
    idx,
    onSyncCheckpoint,
    pickedRating,
    queue,
    stats,
  ]);

  const current = queue[idx]?.word;
  const curKey = current ? wordKey(current) : '';
  const isBookmarked = curKey ? bookmarks.includes(curKey) : false;
  const hasFailedBefore = curKey ? failedInSession.has(curKey) : false;
  const savedUserNote = curKey ? overrides[curKey]?.note?.trim() ?? '' : '';
  const builtInNote =
    current?.note && current.note.trim() !== savedUserNote ? current.note.trim() : '';

  const currentRef = useRef(current);
  currentRef.current = current;
  const curKeyRef = useRef(curKey);
  curKeyRef.current = curKey;
  const noteDraftRef = useRef(noteDraft);
  noteDraftRef.current = noteDraft;

  const clearAutoSaveTimer = () => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
  };

  const flushPendingNote = useCallback((): boolean => {
    clearAutoSaveTimer();
    if (!noteDirtyRef.current) return true;
    const w = currentRef.current;
    const k = curKeyRef.current;
    if (w && k) {
      const ok = onSaveQuickNote(k, w, noteDraftRef.current.trim());
      if (ok) {
        noteDirtyRef.current = false;
        setNoteStatus('saved');
      } else {
        setNoteStatus('error');
      }
      return ok;
    }
    noteDirtyRef.current = false;
    return true;
  }, [onSaveQuickNote]);

  useEffect(() => {
    clearAutoSaveTimer();
    noteDirtyRef.current = false;
    setActiveTokenIdx(null);
    setShowFrontHint(false);
    setShowDictDef(false);
    setShowNoteEditor(false);
    setMarkedWrongNotice(false);
    const personal = overrides[curKey]?.note ?? '';
    setNoteDraft(personal);
    noteBeforeEditRef.current = personal;
    setNoteStatus('idle');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, curKey]);

  useEffect(() => {
    return () => {
      flushPendingNote();
      if (pressTimerRef.current) window.clearTimeout(pressTimerRef.current);
    };
  }, [flushPendingNote]);

  const resolvedExample = useMemo(
    () => (current ? resolveWordExample(current, lookupIndex) : undefined),
    [current, lookupIndex]
  );

  const exampleTokens: SentenceToken[] = useMemo(() => {
    if (!resolvedExample?.tb) return [];
    return segmentTibetanSentence(resolvedExample.tb, lookupIndex);
  }, [resolvedExample?.tb, lookupIndex]);

  const activeToken =
    activeTokenIdx !== null && exampleTokens[activeTokenIdx]?.info
      ? exampleTokens[activeTokenIdx]
      : null;

  const clearPressTimer = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  const handleTokenPointerDown = (ti: number, hasInfo: boolean) => {
    if (!hasInfo) return;
    clearPressTimer();
    triggeredByLongPressRef.current = false;
    pressTimerRef.current = window.setTimeout(() => {
      triggeredByLongPressRef.current = true;
      setActiveTokenIdx(ti);
    }, 280);
  };

  const handleTokenClick = (ti: number, hasInfo: boolean) => {
    if (!hasInfo) return;
    if (triggeredByLongPressRef.current) {
      triggeredByLongPressRef.current = false;
      return;
    }
    setActiveTokenIdx((prev) => (prev === ti ? null : ti));
  };

  const handleOpenNoteEditor = () => {
    if (showNoteEditor) {
      if (!flushPendingNote()) return;
      setShowNoteEditor(false);
      onPopBackStep?.('study-note');
      return;
    }
    const personal = overrides[curKey]?.note ?? '';
    noteBeforeEditRef.current = personal;
    setNoteDraft(personal);
    setNoteStatus(personal ? 'saved' : 'idle');
    setShowNoteEditor(true);
    onPushBackStep?.('study-note', () => {
      if (!flushPendingNote()) return false;
      setShowNoteEditor(false);
    });
  };

  const handleNoteChange = (val: string) => {
    setNoteDraft(val);
    setNoteCopied(false);
    noteDirtyRef.current = true;
    setNoteStatus('saving');
    clearAutoSaveTimer();
    const targetWord = current;
    const targetKey = curKey;
    autoSaveTimerRef.current = window.setTimeout(() => {
      autoSaveTimerRef.current = null;
      if (targetWord && targetKey) {
        const ok = onSaveQuickNote(targetKey, targetWord, val.trim());
        if (ok) {
          noteDirtyRef.current = false;
          setNoteStatus('saved');
        } else {
          setNoteStatus('error');
        }
      }
    }, 350);
  };

  const handleSaveInlineNote = () => {
    clearAutoSaveTimer();
    if (current && curKey) {
      const ok = onSaveQuickNote(curKey, current, noteDraft.trim());
      if (!ok) {
        noteDirtyRef.current = true;
        setNoteStatus('error');
        return;
      }
    }
    noteDirtyRef.current = false;
    setNoteStatus('saved');
    setShowNoteEditor(false);
    onPopBackStep?.('study-note');
  };

  const handleCopyFailedNote = async () => {
    try {
      await navigator.clipboard.writeText(noteDraft);
      setNoteCopied(true);
    } catch {
      setNoteCopied(false);
    }
  };

  const handleCancelInlineNote = () => {
    clearAutoSaveTimer();
    const prevVal = noteBeforeEditRef.current;
    if (current && curKey && !onSaveQuickNote(curKey, current, prevVal.trim())) {
      setNoteStatus('error');
      return;
    }
    noteDirtyRef.current = false;
    setNoteDraft(prevVal);
    setNoteStatus('idle');
    setShowNoteEditor(false);
    onPopBackStep?.('study-note');
  };

  const handlePickFront = (rating: SrsRating) => {
    if (!current) return;
    const key = wordKey(current);
    const firstTouch = !countedKeys.has(key);
    const prevSrs = srsMap[key];
    const wasWrongBefore = wrongIds.includes(key);
    const wasLearnedBefore = isWordStudied(prevSrs);
    const dailyDelta = onRate(key, rating, hasFailedBefore, firstTouch);

    const snap: StudyUndoStep = {
      idx,
      key,
      previousRecord: prevSrs,
      wasWrong: wasWrongBefore,
      dailyDelta,
      wasFailed: hasFailedBefore,
      countedBefore: !firstTouch,
      insertedRetry: rating === 1,
      stats: { ...stats },
    };
    setHistory((prev) => [...prev.slice(-29), snap]);

    if (firstTouch) {
      setCountedKeys((prev) => new Set(prev).add(key));
    }

    if (rating === 3) {
      if (wasWrongBefore && !hasFailedBefore) {
        onRecordWrong(key, false);
      }
      setStats((s) => ({ ...s, passed: s.passed + 1, fluent: s.fluent + 1 }));
      if (idx + 1 >= queue.length) {
        setFinished(true);
      } else {
        setIdx((i) => i + 1);
      }
      return;
    }

    if (rating === 1) {
      if (wasLearnedBefore || hasFailedBefore) {
        onRecordWrong(key, true);
        setMarkedWrongNotice(true);
      } else {
        setMarkedWrongNotice(false);
      }
      setFailedInSession((prev) => new Set(prev).add(key));
      setStats((s) => ({ ...s, redrills: s.redrills + 1 }));
      setQueue((prev) => {
        const next = [...prev];
        const insertAt = Math.min(idx + 4, next.length);
        next.splice(insertAt, 0, { word: current, retry: true });
        return next;
      });
    } else {
      if (wasWrongBefore && !hasFailedBefore) {
        onRecordWrong(key, false);
      }
      setMarkedWrongNotice(false);
      setStats((s) => ({ ...s, passed: s.passed + 1, known: s.known + 1 }));
    }

    setPickedRating(rating);
  };

  const handleDowngradeToFuzzy = () => {
    if (!current || pickedRating !== 2 || !flushPendingNote()) return;
    const key = wordKey(current);
    const lastSnap = history.at(-1);
    if (lastSnap?.key === key) {
      onRestoreStep(key, lastSnap.previousRecord, null);
      setHistory((prev) => [...prev.slice(0, -1), { ...lastSnap, insertedRetry: true }]);
    }
    onRate(key, 1, hasFailedBefore, false);
    onRecordWrong(key, true);
    setMarkedWrongNotice(true);
    setFailedInSession((prev) => new Set(prev).add(key));
    setStats((s) => ({
      ...s,
      passed: Math.max(0, s.passed - 1),
      known: Math.max(0, s.known - 1),
      redrills: s.redrills + 1,
    }));
    setQueue((prev) => {
      const next = [...prev];
      const insertAt = Math.min(idx + 4, next.length);
      next.splice(insertAt, 0, { word: current, retry: true });
      return next;
    });
    setPickedRating(1);
  };

  const handleAdvanceFromDetail = () => {
    if (!flushPendingNote()) return;
    setPickedRating(undefined);
    setMarkedWrongNotice(false);
    setActiveTokenIdx(null);
    setShowDictDef(false);
    setShowNoteEditor(false);
    if (idx + 1 >= queue.length) {
      setFinished(true);
    } else {
      setIdx((i) => i + 1);
    }
  };

  const handleUndoPrev = () => {
    const last = history.at(-1);
    if (!last || !flushPendingNote()) return;
    setHistory((prev) => prev.slice(0, -1));
    onRestoreStep(last.key, last.previousRecord, last.dailyDelta);
    onRecordWrong(last.key, last.wasWrong);
    if (last.insertedRetry) {
      const retryIndex = Math.min(last.idx + 4, queue.length - 1);
      setQueue((prev) => prev.filter((_, i) => i !== retryIndex));
    }
    setIdx(last.idx);
    if (!last.wasFailed) {
      setFailedInSession((prev) => new Set([...prev].filter((key) => key !== last.key)));
    }
    if (!last.countedBefore) {
      setCountedKeys((prev) => new Set([...prev].filter((key) => key !== last.key)));
    }
    setStats(last.stats);
    setFinished(false);
    setPickedRating(undefined);
    setMarkedWrongNotice(false);
    setActiveTokenIdx(null);
    setShowNoteEditor(false);
  };

  const handleSafeExit = () => {
    if (flushPendingNote()) onExit();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (finished || !current || e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.target instanceof HTMLElement) {
        if (e.target.isContentEditable || e.target.closest('input, textarea, select')) return;
        if ((e.code === 'Space' || e.key === 'Enter') && e.target.closest('button, a[href], [role="button"]')) return;
      }
      if (phase === 'front') {
        if (e.key === '1') handlePickFront(1);
        else if (e.key === '2') handlePickFront(2);
        else if (e.key === '3') handlePickFront(3);
        else if ((e.key === 'Backspace' || e.key === 'ArrowLeft') && history.length > 0) {
          e.preventDefault();
          handleUndoPrev();
        }
      } else if (!showNoteEditor) {
        if (e.code === 'Space' || e.key === 'Enter' || e.key === 'ArrowRight') {
          e.preventDefault();
          handleAdvanceFromDetail();
        } else if (e.key.toLowerCase() === 'w') {
          setShowWylie((w) => !w);
        } else if (e.key === '1' && pickedRating === 2) {
          handleDowngradeToFuzzy();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (finished || !current) {
    return (
      <div className="flex-1 flex items-center justify-center px-4 py-6">
        <div className="w-full max-w-xl rounded-3xl border border-app-warm-border bg-app-surface p-6 sm:p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-app-ink">本轮学习完成</h2>
          <p className="mt-1 text-sm text-app-secondary">{title}</p>
          {dailyGoalReached && <p className="mt-2 text-xs font-semibold text-emerald-700">今日目标已达成</p>}

          <div className="mt-5 grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-emerald-50 p-3">
              <div className="text-xl font-bold text-emerald-700">{stats.fluent}</div>
              <div className="text-xs text-emerald-700/80">熟练</div>
            </div>
            <div className="rounded-2xl bg-sky-50 p-3">
              <div className="text-xl font-bold text-app-lapis">{stats.known}</div>
              <div className="text-xs text-app-lapis/80">认识</div>
            </div>
            <div className="rounded-2xl bg-amber-50 p-3">
              <div className="text-xl font-bold text-amber-700">{stats.redrills}</div>
              <div className="text-xs text-amber-700/80">模糊重练</div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {history.length > 0 && (
              <button
                onClick={handleUndoPrev}
                className="inline-flex items-center gap-1.5 rounded-xl border border-app-warm-border bg-app-surface px-3.5 py-2.5 text-sm font-medium text-app-secondary hover:bg-app-canvas"
              >
                <Undo2 className="h-4 w-4" />
                回上一词
              </button>
            )}
            {nextRoundCount > 0 && onContinueNextRound && (
              <button
                onClick={onContinueNextRound}
                className="inline-flex items-center gap-1.5 rounded-xl border border-app-warm-border bg-app-surface px-4 py-2.5 text-sm font-medium text-app-lapis hover:bg-sky-50/70"
              >
                <RotateCcw className="h-4 w-4" />
                再来一轮（余 {nextRoundCount} 词）
              </button>
            )}
            <button
              onClick={handleSafeExit}
              className="inline-flex items-center gap-1.5 rounded-xl bg-app-action-crimson px-5 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-app-action-crimson-hover"
            >
              返回
            </button>
          </div>
          {nextRoundCount === 0 && (
            <p className="mt-3 text-xs text-emerald-700 font-medium">本组词汇已全部学完</p>
          )}
        </div>
      </div>
    );
  }

  const position = roundPosition(queue.map(({ retry }) => retry), idx, phase === 'detail');
  const progressPct = Math.round(position.completed / Math.max(position.total, 1) * 100);
  const displayPron = getDisplayZhou(current);
  const milestone = dailyGoalReached ? '今日目标已达成' :
    position.total >= 5 && position.completed >= Math.ceil(position.total / 2) ? '本组已过半' : '';

  return (
    <div data-front={phase === 'front'} className="study-shell flex-1 flex flex-col w-full min-w-0 min-h-0 mx-auto max-w-2xl px-3 sm:px-4 pt-safe pb-safe">
      <header className="study-toolbar shrink-0">
        <div className="flex items-center gap-2">
            <button
              onClick={handleSafeExit}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-app-warm-border bg-app-surface px-2.5 text-xs font-medium text-app-secondary hover:bg-app-subtle"
            >
              <ArrowLeft className="h-4 w-4" />
              返回
            </button>
          <div className="min-w-0 flex-1 px-1">
            <div className="flex items-center justify-between gap-1 pb-1 text-xs">
              <span className="font-mono font-semibold text-app-ink">{position.label}</span>
              {position.pending > 0 && (
                <span className="whitespace-nowrap font-semibold text-amber-700">待重练 {position.pending}</span>
              )}
            </div>
            <div role="progressbar" aria-label="本组原词进度" aria-valuenow={progressPct}
              aria-valuetext={`已评分 ${position.completed} 词，共 ${position.total} 词，待重练 ${position.pending} 词`}
              className="h-1.5 overflow-hidden rounded-full bg-app-warm-border">
              <div className="h-full rounded-full bg-app-action-crimson transition-all duration-300"
                style={{ width: `${progressPct}%` }} />
            </div>
          </div>

          <button
            onClick={handleUndoPrev}
            disabled={!history.length || showNoteEditor}
            className="shrink-0 flex h-11 w-11 items-center justify-center rounded-xl border border-app-warm-border bg-app-surface text-app-lapis hover:bg-sky-50 disabled:opacity-40"
            title="上一词（撤销评分）"
            aria-label="上一词"
          >
            <Undo2 className="h-4.5 w-4.5" />
          </button>
          <button
            onClick={() => onToggleBookmark(curKey)}
            className={`shrink-0 flex h-11 w-11 items-center justify-center rounded-xl border transition ${
              isBookmarked
                ? 'border-amber-300 bg-amber-50 text-amber-500'
                : 'border-app-warm-border bg-app-surface text-app-secondary hover:bg-app-subtle'
            }`}
            title={isBookmarked ? '取消收藏' : '收藏到生词本'}
            aria-label="收藏"
            aria-pressed={isBookmarked}
          >
            <Star className="h-4.5 w-4.5" fill={isBookmarked ? 'currentColor' : 'none'} />
          </button>
        </div>

        <div className="flex gap-2 items-center justify-center text-xs font-medium text-app-secondary px-1">
          <span className="min-w-0 truncate" title={title}>{title}</span>
          {position.isRetry && <span className="shrink-0 rounded-md bg-amber-100 px-2 text-amber-800">重练</span>}
          <span aria-live="polite" className="shrink-0 font-semibold text-emerald-700 empty:hidden">
            {showNoteEditor ? '' : milestone}
          </span>
        </div>
      </header>

      {/* Main Card — Flex-1 + min-h-0 guarantees bottom buttons NEVER fall off 320x568 or 320x305 screens */}
      <div className="flex-1 min-h-0 flex flex-col justify-between rounded-3xl border border-app-warm-border bg-app-surface shadow-sm overflow-hidden">
        {/* Clean Minimal Card Header */}
        {phase === 'detail' && !showNoteEditor && (
          <div className="flex items-center justify-between gap-2 border-b border-app-subtle-border bg-app-canvas/60 px-3.5 py-1.5 text-xs shrink-0">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {markedWrongNotice && (
                <span className="rounded-md bg-red-50 px-2 py-0.5 font-semibold text-app-crimson">
                  已加入错题本
                </span>
              )}
              {current.page && (
                <span className="rounded-md bg-app-surface border border-app-warm-border px-2 py-0.5 text-app-secondary">
                  p.{current.page}
                </span>
              )}
            </div>

            {phase === 'detail' && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenNoteEditor}
                  className={`relative inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    savedUserNote
                      ? 'bg-amber-50 text-amber-800'
                      : 'text-app-secondary hover:bg-app-subtle'
                  }`}
                  title="个人笔记"
                >
                  <StickyNote className="h-3.5 w-3.5" />
                  笔记
                  {savedUserNote && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
                </button>
                <button
                  type="button"
                  onClick={() => setShowWylie((w) => !w)}
                  className={`inline-flex items-center rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    showWylie ? 'bg-sky-50 text-app-lapis' : 'text-app-secondary hover:bg-app-subtle'
                  }`}
                >
                  Wylie
                </button>
              </div>
            )}
          </div>
        )}

        {/* Center Content Area */}
        {phase === 'front' ? (
          <div className="recall-face flex-1 min-h-0 bg-gradient-to-b from-app-surface via-app-paper-light to-app-paper/55 px-3 text-center overflow-y-auto">
            <div className="recall-word">
              <div lang="bo" className="study-word-text tibetan-display font-medium text-app-ink select-text">
                {current.tibetan}
              </div>
            </div>

            <div className="recall-hints">
              <p className="recall-prompt">回想读音和词义，再选择熟悉程度</p>
            {showFrontExampleHint && resolvedExample && resolvedExample.tb && (
              <div className="mt-2">
                {!showFrontHint ? (
                  <button
                    type="button"
                    onClick={() => setShowFrontHint(true)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-app-canvas border border-app-warm-border px-3.5 py-1.5 text-xs font-medium text-app-secondary hover:bg-app-subtle transition"
                  >
                    <MessageSquareQuote className="h-3.5 w-3.5 text-app-crimson" />
                    查看藏文例句语境
                  </button>
                ) : (
                  <div className="font-tibetan text-2xl text-app-secondary leading-relaxed px-2">
                    {resolvedExample.tb}
                  </div>
                )}
              </div>
            )}
            </div>
          </div>
        ) : showNoteEditor ? (
          /* Dedicated Keyboard-Safe Note Editing Mode — fits completely even at 320x305 with xlarge font! */
          <div className="flex-1 min-h-0 flex flex-col p-3 sm:p-4 gap-2 bg-app-canvas/50 overflow-y-auto">
            <div className="flex items-center justify-between gap-2 px-0.5 text-xs shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <StickyNote className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span className="font-semibold text-app-ink shrink-0">笔记</span>
                <span className="font-tibetan !leading-none !pt-0 text-base text-app-ink truncate">
                  {current.tibetan}
                </span>
                <span className="text-app-secondary truncate">{current.zh}</span>
              </div>
              <span
                className={`shrink-0 inline-flex items-center gap-1 text-xs whitespace-nowrap ${
                  noteStatus === 'error'
                    ? 'text-app-crimson font-semibold'
                    : noteStatus === 'saved'
                    ? 'text-emerald-700 font-medium'
                    : noteStatus === 'saving'
                    ? 'text-amber-700'
                    : 'text-app-muted-ink'
                }`}
              >
                {noteStatus === 'error' && (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5" /> 保存失败
                  </>
                )}
                {noteStatus === 'saved' && (
                  <>
                    <Check className="h-3.5 w-3.5" /> 已自动保存
                  </>
                )}
                {noteStatus === 'saving' && '保存中…'}
                {noteStatus === 'idle' && '自动保存'}
              </span>
            </div>

            {noteStatus === 'error' && (
              <div className="shrink-0 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-app-crimson">
                <span className="min-w-0 truncate">本机存储空间不足，笔记未能写入</span>
                <button
                  type="button"
                  onClick={handleCopyFailedNote}
                  className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-app-surface border border-red-200 px-2 py-1 font-semibold text-app-crimson hover:bg-red-100 whitespace-nowrap"
                >
                  <ClipboardCopy className="h-3 w-3" />
                  {noteCopied ? '已复制' : '复制草稿'}
                </button>
              </div>
            )}

            {/* NO autoFocus per design rule — user taps textarea intentionally */}
            <textarea
              rows={3}
              value={noteDraft}
              onChange={(e) => handleNoteChange(e.target.value)}
              placeholder="点击此处输入助记、口语用法或语法提示（实时自动保存至「我的 → 笔记」）…"
              className="flex-1 min-h-[72px] w-full resize-none rounded-2xl border border-app-warm-border bg-app-surface px-3 py-2 text-sm leading-relaxed focus:border-app-crimson focus:outline-none"
            />
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto">
            <div className="px-4 sm:px-6 pt-2.5 pb-2.5 [@media(min-height:700px)]:py-5 text-center bg-app-surface">
              <div lang="bo" className="study-word-text tibetan-display font-medium text-app-ink select-text">
                {current.tibetan}
              </div>

              <div className="mt-1 [@media(min-height:700px)]:mt-2.5 flex flex-wrap items-center justify-center gap-1.5 [@media(min-height:700px)]:gap-2">
                {displayPron && (
                  <span className="rounded-xl bg-app-canvas border border-app-warm-border px-3 py-0.5 [@media(min-height:700px)]:px-3.5 [@media(min-height:700px)]:py-1 font-mono text-base [@media(min-height:700px)]:text-xl font-bold text-app-crimson">
                    {displayPron}
                  </span>
                )}
                {showWylie && current.wylie && (
                  <span className="rounded-xl bg-sky-50/80 border border-sky-200/80 px-2.5 py-0.5 [@media(min-height:700px)]:px-3 [@media(min-height:700px)]:py-1 font-mono text-sm [@media(min-height:700px)]:text-base font-medium text-app-lapis">
                    {current.wylie}
                  </span>
                )}
              </div>
            </div>

            {/* Revealed Meaning, Example & Dict */}
            <div className="border-t border-app-warm-border bg-app-canvas/60 px-3.5 sm:px-6 py-3 [@media(min-height:700px)]:py-5 space-y-3 [@media(min-height:700px)]:space-y-4">
              <div className="text-center">
                <div className="text-lg [@media(min-height:700px)]:text-xl font-bold text-app-ink leading-snug">
                  {current.zh}
                </div>
                {current.modernGloss && current.modernGloss !== current.zh && (
                  <div className="mt-1 text-sm text-app-lapis">现代用法：{current.modernGloss}</div>
                )}
              </div>

              {resolvedExample && resolvedExample.tb && (
                <div className="rounded-2xl border border-app-warm-border bg-app-surface px-3.5 py-3 [@media(min-height:700px)]:px-4 [@media(min-height:700px)]:py-4 text-left space-y-1 [@media(min-height:700px)]:space-y-2">
                  <div
                    className="font-tibetan !leading-[1.9] text-xl [@media(min-height:700px)]:text-3xl text-app-ink select-none"
                    onContextMenu={(e) => e.preventDefault()}
                  >
                    {exampleTokens.map((tok, ti) => {
                      const hasInfo = Boolean(tok.info);
                      const isSelected = activeTokenIdx === ti;
                      return (
                        <span
                          key={`${tok.surface}-${ti}`}
                          role={hasInfo ? 'button' : undefined}
                          tabIndex={hasInfo ? 0 : undefined}
                          onPointerDown={() => handleTokenPointerDown(ti, hasInfo)}
                          onPointerUp={clearPressTimer}
                          onPointerLeave={clearPressTimer}
                          onPointerCancel={clearPressTimer}
                          onClick={() => handleTokenClick(ti, hasInfo)}
                          className={
                            hasInfo
                              ? `cursor-pointer touch-manipulation rounded px-0.5 transition ${
                                  isSelected
                                    ? 'bg-amber-100 text-app-crimson'
                                    : 'underline decoration-app-muted-border decoration-dotted underline-offset-4 hover:bg-app-canvas'
                                }`
                              : ''
                          }
                        >
                          {tok.surface}
                        </span>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-sm text-app-secondary">
                    <span>{resolvedExample.zh}</span>
                    {!activeToken && (
                      <span className="shrink-0 text-xs text-app-muted-ink">点词查义</span>
                    )}
                  </div>

                  {activeToken?.info && (
                    <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="font-tibetan text-xl font-semibold text-app-ink">
                              {activeToken.info.tibetan}
                            </span>
                            {activeToken.info.zhou && (
                              <span className="font-mono font-bold text-app-crimson">
                                {activeToken.info.zhou}
                              </span>
                            )}
                            {showWylie && activeToken.info.wylie && (
                              <span className="font-mono text-xs text-app-lapis">
                                {activeToken.info.wylie}
                              </span>
                            )}
                          </div>
                          <div className="font-medium text-app-ink">{activeToken.info.zh}</div>
                          {activeToken.info.grammarNote && (
                            <div className="text-xs text-app-secondary font-tibetan">
                              构词：{activeToken.info.grammarNote}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTokenIdx(null)}
                          className="shrink-0 rounded-lg p-1 text-app-secondary hover:bg-amber-100"
                          aria-label="关闭释义"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {current.dictDef && (
                <div className="rounded-xl border border-app-warm-border bg-app-surface/90 overflow-hidden">
                  <button
                    onClick={() => setShowDictDef((d) => !d)}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-sm font-medium text-app-lapis hover:bg-sky-50/50"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <BookOpen className="h-4 w-4" />
                      《藏汉大辞典》释义
                    </span>
                    <span className="text-xs">{showDictDef ? '收起' : '展开'}</span>
                  </button>
                  {showDictDef && (
                    <div className="border-t border-app-subtle-border px-3.5 py-3 text-base !leading-[1.85] text-app-ink font-tibetan">
                      {current.dictDef}
                    </div>
                  )}
                </div>
              )}

              {savedUserNote && (
                <button
                  type="button"
                  onClick={handleOpenNoteEditor}
                  className="w-full flex items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-left text-sm text-amber-950"
                >
                  <span className="font-tibetan truncate">笔记：{savedUserNote}</span>
                  {noteStatus === 'saved' && (
                    <span className="shrink-0 inline-flex items-center gap-0.5 text-xs text-emerald-700 font-medium">
                      <Check className="h-3.5 w-3.5" /> 已保存
                    </span>
                  )}
                </button>
              )}

              {builtInNote && (
                <div className="rounded-xl border border-app-warm-border bg-app-surface/80 px-3 py-2 text-sm sm:text-base !leading-[1.8] text-app-ink font-tibetan">
                  提示：{builtInNote}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Fixed Card Footer Actions */}
        {phase === 'front' ? (
          <div className="study-actions study-word-actions border-t border-app-subtle-border bg-app-canvas/80 px-3.5 sm:px-5 shrink-0">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handlePickFront(1)}
                className="rounded-2xl border border-amber-200 bg-amber-50/90 px-2 text-base font-bold text-amber-800 hover:bg-amber-100 transition active:scale-[0.97]"
              >
                模糊
              </button>
              <button
                type="button"
                onClick={() => handlePickFront(2)}
                className="rounded-2xl border border-sky-200 bg-sky-50/90 px-2 text-base font-bold text-app-lapis hover:bg-sky-100 transition active:scale-[0.97]"
              >
                认识
              </button>
              <button
                type="button"
                onClick={() => handlePickFront(3)}
                className="rounded-2xl border border-emerald-200 bg-emerald-50/90 px-2 text-base font-bold text-emerald-800 hover:bg-emerald-100 transition active:scale-[0.97]"
              >
                熟练
              </button>
            </div>
          </div>
        ) : showNoteEditor ? (
          /* Keyboard-Friendly Note Footer: replaces 记错了/下一词 to prevent mis-taps & save vertical room */
          <div className="study-actions flex items-center gap-2.5 border-t border-app-warm-border bg-app-surface px-3.5 sm:px-5 shrink-0">
            <button
              type="button"
              onClick={handleCancelInlineNote}
              className="shrink-0 rounded-2xl border border-app-warm-border bg-app-canvas px-4 py-2.5 text-sm font-semibold text-app-secondary hover:bg-app-subtle"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSaveInlineNote}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl bg-app-action-ink py-2.5 px-4 text-sm font-semibold text-white shadow-xs hover:bg-app-action-ink-hover"
            >
              <Save className="h-4 w-4" />
              保存笔记
            </button>
          </div>
        ) : (
          <div className="study-actions study-word-actions flex items-center gap-2.5 border-t border-app-warm-border bg-app-surface px-3.5 sm:px-5 shrink-0">
            {pickedRating === 2 && (
              <button
                onClick={handleDowngradeToFuzzy}
                className="shrink-0 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800 hover:bg-amber-100 transition active:scale-[0.97]"
              >
                记错了
              </button>
            )}
            <button
              onClick={handleAdvanceFromDetail}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl bg-app-action-ink py-3 px-5 text-base font-semibold text-white shadow-xs hover:bg-app-action-ink-hover transition active:scale-[0.98]"
            >
              {idx + 1 >= queue.length ? '完成本轮' : '下一词'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
