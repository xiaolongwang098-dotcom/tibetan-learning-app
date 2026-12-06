import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Eye,
  EyeOff,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Star,
  StickyNote,
  X,
} from 'lucide-react';
import { UserOverride, VocabWord } from '../types';
import { getDisplayZhou } from '../lib/tibetanEngine';
import { wordKey } from '../lib/srs';
import {
  LookupIndex,
  resolveWordExample,
  segmentTibetanSentence,
} from '../lib/exampleLookup';

interface Props {
  word: VocabWord;
  existingOverride?: UserOverride;
  isBookmarked: boolean;
  isDueToday: boolean;
  defaultShowWylie: boolean;
  lookupIndex: LookupIndex;
  onPushBackStep?: (id: string, onBack: () => void | false) => void;
  onPopBackStep?: (id: string) => void;
  onClose: () => void;
  onSaveOverride: (wKey: string, ov: UserOverride | null) => boolean;
  onSaveQuickNote: (wKey: string, word: VocabWord, note: string) => boolean;
  onToggleBookmark: (wKey: string) => void;
  onQueueReview: (word: VocabWord) => void;
  onSearchInDict: (tibetan: string) => void;
}

export const WordDetailSheet: React.FC<Props> = ({
  word,
  existingOverride,
  isBookmarked,
  isDueToday,
  defaultShowWylie,
  lookupIndex,
  onPushBackStep,
  onPopBackStep,
  onClose,
  onSaveOverride,
  onSaveQuickNote,
  onToggleBookmark,
  onQueueReview,
  onSearchInDict,
}) => {
  const wKey = wordKey(word);
  const defaultPron = getDisplayZhou(word);

  const [showWylie, setShowWylie] = useState(defaultShowWylie);
  const [note, setNote] = useState(existingOverride?.note ?? '');
  const [showNotePanel, setShowNotePanel] = useState(false);
  const [noteStatus, setNoteStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [noteCopied, setNoteCopied] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [zh, setZh] = useState(existingOverride?.zh ?? word.zh);
  const [zhouPron, setZhouPron] = useState(existingOverride?.zhouSandhi ?? defaultPron);
  const [hidden, setHidden] = useState(existingOverride?.hidden ?? false);
  const [activeTokenIdx, setActiveTokenIdx] = useState<number | null>(null);

  const pressTimerRef = useRef<number | null>(null);
  const triggeredLongPressRef = useRef(false);
  const autoSaveTimerRef = useRef<number | null>(null);
  const noteDirtyRef = useRef(false);
  const noteBeforeEditRef = useRef(existingOverride?.note ?? '');
  const noteValRef = useRef(note);
  noteValRef.current = note;
  const wordRef = useRef(word);
  wordRef.current = word;
  const wKeyRef = useRef(wKey);
  wKeyRef.current = wKey;

  const clearAutoSaveTimer = () => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
  };

  const flushPendingNote = useCallback((): boolean => {
    clearAutoSaveTimer();
    if (!noteDirtyRef.current) return true;
    const ok = onSaveQuickNote(wKeyRef.current, wordRef.current, noteValRef.current.trim());
    if (ok) {
      noteDirtyRef.current = false;
      setNoteStatus('saved');
    } else {
      setNoteStatus('error');
    }
    return ok;
  }, [onSaveQuickNote]);

  // Reset only when switching to a DIFFERENT word (not when auto-save updates existingOverride!)
  useEffect(() => {
    clearAutoSaveTimer();
    noteDirtyRef.current = false;
    const initialPersonal = existingOverride?.note ?? '';
    setShowWylie(defaultShowWylie);
    setNote(initialPersonal);
    noteBeforeEditRef.current = initialPersonal;
    setZh(existingOverride?.zh ?? word.zh);
    setZhouPron(existingOverride?.zhouSandhi ?? getDisplayZhou(word));
    setHidden(existingOverride?.hidden ?? false);
    setShowNotePanel(false);
    setShowAdvanced(false);
    setNoteStatus('idle');
    setActiveTokenIdx(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wKey, defaultShowWylie]);

  useEffect(() => {
    return () => {
      flushPendingNote();
      if (pressTimerRef.current) window.clearTimeout(pressTimerRef.current);
    };
  }, [flushPendingNote]);

  const example = useMemo(() => resolveWordExample(word, lookupIndex), [word, lookupIndex]);
  const exampleTokens = useMemo(
    () => (example?.tb ? segmentTibetanSentence(example.tb, lookupIndex) : []),
    [example?.tb, lookupIndex]
  );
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
    triggeredLongPressRef.current = false;
    pressTimerRef.current = window.setTimeout(() => {
      triggeredLongPressRef.current = true;
      setActiveTokenIdx(ti);
    }, 280);
  };

  const handleTokenClick = (ti: number, hasInfo: boolean) => {
    if (!hasInfo) return;
    if (triggeredLongPressRef.current) {
      triggeredLongPressRef.current = false;
      return;
    }
    setActiveTokenIdx((prev) => (prev === ti ? null : ti));
  };

  const handleToggleNotePanel = () => {
    if (showNotePanel) {
      if (!flushPendingNote()) return;
      setShowNotePanel(false);
      onPopBackStep?.('word-note');
      return;
    }
    const curPersonal = existingOverride?.note ?? '';
    noteBeforeEditRef.current = curPersonal;
    setNote(curPersonal);
    setNoteStatus(curPersonal ? 'saved' : 'idle');
    setShowNotePanel(true);
    onPushBackStep?.('word-note', () => {
      if (!flushPendingNote()) return false;
      setShowNotePanel(false);
    });
  };

  const handleNoteChange = (val: string) => {
    setNote(val);
    setNoteCopied(false);
    noteDirtyRef.current = true;
    setNoteStatus('saving');
    clearAutoSaveTimer();
    const targetKey = wKey;
    const targetWord = word;
    autoSaveTimerRef.current = window.setTimeout(() => {
      autoSaveTimerRef.current = null;
      const ok = onSaveQuickNote(targetKey, targetWord, val.trim());
      if (ok) {
        noteDirtyRef.current = false;
        setNoteStatus('saved');
      } else {
        setNoteStatus('error');
      }
    }, 350);
  };

  const handleCopyFailedNote = async () => {
    try {
      await navigator.clipboard.writeText(note);
      setNoteCopied(true);
    } catch {
      setNoteCopied(false);
    }
  };

  const handleCancelNotePanel = () => {
    clearAutoSaveTimer();
    const prevVal = noteBeforeEditRef.current;
    if (!onSaveQuickNote(wKey, word, prevVal.trim())) {
      setNoteStatus('error');
      return;
    }
    noteDirtyRef.current = false;
    setNote(prevVal);
    setZh(existingOverride?.zh ?? word.zh);
    setZhouPron(existingOverride?.zhouSandhi ?? defaultPron);
    setHidden(existingOverride?.hidden ?? false);
    setShowAdvanced(false);
    setShowNotePanel(false);
    setNoteStatus('idle');
    onPopBackStep?.('word-note');
  };

  const handleSave = () => {
    clearAutoSaveTimer();
    const trimmedNote = note.trim();
    const trimmedZh = zh.trim();
    const trimmedPron = zhouPron.trim();

    const zhModified = showAdvanced && trimmedZh !== '' && trimmedZh !== word.zh;
    const pronModified = showAdvanced && trimmedPron !== '' && trimmedPron !== defaultPron;

    const nextZh = zhModified ? trimmedZh : existingOverride?.zh;
    const nextZhouBase = pronModified ? trimmedPron : existingOverride?.zhouBase;
    const nextZhouSandhi = pronModified ? trimmedPron : existingOverride?.zhouSandhi;
    const nextHidden = hidden || undefined;

    let ok = true;
    if (!trimmedNote && !nextZh && !nextZhouBase && !nextZhouSandhi && !nextHidden) {
      ok = onSaveOverride(wKey, null);
    } else {
      const ov: UserOverride = { updatedAt: Date.now() };
      if (trimmedNote) ov.note = trimmedNote;
      if (nextZh) ov.zh = nextZh;
      if (nextZhouBase) ov.zhouBase = nextZhouBase;
      if (nextZhouSandhi) ov.zhouSandhi = nextZhouSandhi;
      if (nextHidden) ov.hidden = true;
      ok = onSaveOverride(wKey, ov);
    }

    if (!ok) {
      noteDirtyRef.current = true;
      setNoteStatus('error');
      return;
    }

    noteDirtyRef.current = false;
    setNoteStatus('saved');
    setShowNotePanel(false);
    onPopBackStep?.('word-note');
  };

  const handleSafeClose = () => {
    if (flushPendingNote()) onClose();
  };

  const personalNoteDisplay = existingOverride?.note?.trim() ?? '';
  const builtInNoteDisplay =
    word.note && word.note.trim() !== personalNoteDisplay ? word.note.trim() : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 backdrop-blur-xs"
      onClick={handleSafeClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-app-warm-border bg-app-canvas shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact 2-Row Full-Width Header for Narrow 320px Screens */}
        <div className="border-b border-app-warm-border bg-app-surface px-4 sm:px-5 py-3 shrink-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="tibetan-display !leading-[1.6] text-3xl sm:text-5xl font-medium text-app-ink break-words min-w-0">
              {word.tibetan}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleToggleNotePanel}
                className={`relative flex h-10 w-10 items-center justify-center rounded-xl border transition ${
                  showNotePanel || existingOverride?.note
                    ? 'border-amber-300 bg-amber-50 text-amber-700'
                    : 'border-app-warm-border bg-app-surface text-app-secondary hover:bg-app-subtle'
                }`}
                title="个人笔记"
                aria-label="个人笔记"
              >
                <StickyNote className="h-4 w-4" />
                {existingOverride?.note && !showNotePanel && (
                  <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-amber-500" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onToggleBookmark(wKey)}
                className={`flex h-10 w-10 items-center justify-center rounded-xl border transition ${
                  isBookmarked
                    ? 'border-amber-300 bg-amber-50 text-amber-500'
                    : 'border-app-warm-border bg-app-surface text-app-secondary hover:bg-app-subtle'
                }`}
                title={isBookmarked ? '取消收藏' : '收藏到生词本'}
                aria-label="收藏"
              >
                <Star className="h-4 w-4" fill={isBookmarked ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                onClick={handleSafeClose}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-app-secondary hover:bg-app-subtle"
                aria-label="关闭"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm">
            {defaultPron && (
              <span className="rounded-lg bg-red-50 px-2 py-0.5 font-mono font-bold text-app-crimson">
                {defaultPron}
              </span>
            )}
            {showWylie && word.wylie && (
              <span className="rounded-lg bg-sky-50 px-2 py-0.5 font-mono text-app-lapis">
                {word.wylie}
              </span>
            )}
            {word.wylie && (
              <button
                type="button"
                onClick={() => setShowWylie((v) => !v)}
                className={`rounded-lg px-2 py-0.5 text-xs font-medium whitespace-nowrap transition ${
                  showWylie
                    ? 'bg-app-subtle text-app-secondary hover:bg-app-warm-border'
                    : 'border border-sky-200 bg-sky-50/70 text-app-lapis hover:bg-sky-100/70'
                }`}
              >
                {showWylie ? '隐转写' : 'Wylie'}
              </button>
            )}
            {word.page && (
              <span className="rounded-lg border border-app-warm-border bg-app-surface px-2 py-0.5 text-xs text-app-secondary whitespace-nowrap">
                p.{word.page}
              </span>
            )}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {/* Keyboard-Safe Auto-Saving Note Editor (NO autoFocus!) */}
          {showNotePanel && (
            <div className="rounded-2xl border border-amber-200 bg-app-surface p-3.5 space-y-2.5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-app-ink">
                  <StickyNote className="h-4 w-4 text-amber-600" />
                  个人笔记
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-xs ${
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
                  {noteStatus === 'saving' && '正在保存…'}
                  {noteStatus === 'idle' && '输入后自动保存'}
                </span>
              </div>

              {noteStatus === 'error' && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-app-crimson">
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

              <textarea
                rows={3}
                value={note}
                onChange={(e) => handleNoteChange(e.target.value)}
                placeholder="点击此处输入助记、口语用法或语法提示（实时自动保存）…"
                className="w-full rounded-xl border border-app-warm-border bg-app-canvas px-3 py-2 text-sm leading-relaxed focus:border-app-crimson focus:bg-app-surface focus:outline-none"
              />

              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="inline-flex items-center gap-1 text-xs text-app-secondary hover:text-app-ink"
              >
                {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                微调释义 / 隐藏
              </button>

              {showAdvanced && (
                <div className="pt-2 border-t border-app-subtle-border space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs text-app-secondary mb-1">修改中文释义</label>
                      <input
                        type="text"
                        value={zh}
                        onChange={(e) => setZh(e.target.value)}
                        className="w-full rounded-xl border border-app-warm-border bg-app-canvas px-3 py-2 text-sm focus:border-app-crimson focus:bg-app-surface focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-app-secondary mb-1">修改周氏拼音</label>
                      <input
                        type="text"
                        value={zhouPron}
                        onChange={(e) => setZhouPron(e.target.value)}
                        className="w-full rounded-xl border border-app-warm-border bg-app-canvas px-3 py-2 font-mono text-sm focus:border-app-crimson focus:bg-app-surface focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setHidden(!hidden)}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium ${
                        hidden ? 'bg-amber-100 text-amber-800' : 'bg-app-subtle text-app-secondary'
                      }`}
                    >
                      {hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {hidden ? '已从队列隐藏' : '隐藏此词'}
                    </button>
                    {existingOverride && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!onSaveOverride(wKey, null)) {
                            setNoteStatus('error');
                            return;
                          }
                          noteDirtyRef.current = false;
                          clearAutoSaveTimer();
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 text-xs text-app-secondary hover:text-app-crimson"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        恢复默认
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Primary Meaning */}
          <div className="rounded-2xl border border-app-warm-border bg-app-surface p-3.5 sm:p-4 space-y-1">
            <div className="text-base sm:text-lg font-bold text-app-ink leading-snug">{word.zh}</div>
            {word.modernGloss && word.modernGloss !== word.zh && (
              <div className="text-sm text-app-lapis">现代用法：{word.modernGloss}</div>
            )}
          </div>

          {/* Example Sentence */}
          {example && example.tb && (
            <div className="rounded-2xl border border-app-warm-border bg-app-surface p-3.5 sm:p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-app-secondary">
                <span className="font-semibold">例句</span>
                <span className="text-app-muted-ink">点词查义</span>
              </div>
              <div
                className="font-tibetan text-2xl sm:text-3xl text-app-ink select-none"
                onContextMenu={(e) => e.preventDefault()}
              >
                {exampleTokens.map((tok, ti) => {
                  const hasInfo = Boolean(tok.info);
                  const isSelected = activeTokenIdx === ti;
                  return (
                    <span
                      key={`${tok.surface}-${ti}`}
                      role={hasInfo ? 'button' : undefined}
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
              <div className="text-sm sm:text-base text-app-secondary">{example.zh}</div>

              {activeToken?.info && (
                <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-sm">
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
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Dictionary Full Definition */}
          {word.dictDef && (
            <div className="rounded-2xl border border-app-warm-border bg-app-surface p-3.5 sm:p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-app-lapis">
                <BookOpen className="h-4 w-4" />
                《藏汉大辞典》详释
              </div>
              <div className="font-tibetan text-base sm:text-lg !leading-[1.85] text-app-ink">
                {word.dictDef}
              </div>
            </div>
          )}

          {/* Personal Note & Built-in Textbook Tip (kept cleanly separated) */}
          {personalNoteDisplay && !showNotePanel && (
            <button
              type="button"
              onClick={handleToggleNotePanel}
              className="w-full flex items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-left text-sm text-amber-950"
            >
              <span className="font-tibetan truncate">笔记：{personalNoteDisplay}</span>
              {noteStatus === 'saved' && (
                <span className="shrink-0 inline-flex items-center gap-1 text-xs text-emerald-700 font-medium">
                  <Check className="h-3.5 w-3.5" /> 已保存
                </span>
              )}
            </button>
          )}

          {builtInNoteDisplay && (
            <div className="rounded-2xl border border-app-warm-border bg-app-surface/80 px-3.5 py-2.5 text-sm sm:text-base !leading-[1.8] text-app-ink font-tibetan">
              提示：{builtInNoteDisplay}
            </div>
          )}
        </div>

        {/* Footer Actions — Single-line crisp labels on 320px; swaps to 取消 / 保存笔记 during note edit */}
        {showNotePanel ? (
          <div className="flex items-center gap-2.5 border-t border-app-warm-border bg-app-surface px-4 sm:px-5 py-3 pb-safe shrink-0">
            <button
              type="button"
              onClick={handleCancelNotePanel}
              className="shrink-0 rounded-2xl border border-app-warm-border bg-app-canvas py-3 px-4 text-sm font-semibold text-app-secondary hover:bg-app-subtle whitespace-nowrap"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl bg-app-action-ink py-3 px-4 text-sm font-semibold text-white hover:bg-app-action-ink-hover whitespace-nowrap"
            >
              <Save className="h-4 w-4" />
              保存笔记
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 border-t border-app-warm-border bg-app-surface px-4 sm:px-5 py-3 pb-safe shrink-0">
            <button
              type="button"
              onClick={() => {
                if (flushPendingNote()) onSearchInDict(word.tibetan);
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl border border-app-warm-border bg-app-canvas py-3 px-3 text-sm font-semibold text-app-ink hover:bg-app-subtle whitespace-nowrap"
            >
              <Search className="h-4 w-4 shrink-0" />
              查词典
            </button>
            <button
              type="button"
              disabled={isDueToday}
              onClick={() => onQueueReview(word)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl py-3 px-3 text-sm font-semibold text-white transition whitespace-nowrap ${
                isDueToday ? 'bg-app-action-green' : 'bg-app-action-crimson hover:bg-app-action-crimson-hover'
              }`}
            >
              <RefreshCw className="h-4 w-4 shrink-0" />
              {isDueToday ? '已待复习' : '今日复习'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
