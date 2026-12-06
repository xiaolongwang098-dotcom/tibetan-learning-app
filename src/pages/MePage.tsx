import { StudyCalendar } from '../components/StudyCalendar';
import { StudyWordList } from '../components/StudyWordList';
import { ProfileAvatar, ProfileEditor } from '../components/ProfileEditor';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  ClipboardPaste,
  Download,
  Flame,
  GraduationCap,
  Minus,
  Moon,
  Play,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  Star,
  StickyNote,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BackupSummary,
  DictTuple,
  FontSizeScale,
  LastStudyMeta,
  NoteConflict,
  NoteConflictStrategy,
  PendingLegacyResolution,
  PersistedProgress,
  PreImportSnapshot,
  VocabWord,
} from '../types';
import {
  computeStreak,
  MAX_SESSION_SIZE,
  MIN_SESSION_SIZE,
  normalizeDailyGoal,
  normalizeSessionSize,
  summarizeProgress,
  wordKey,
} from '../lib/srs';
import { getDisplayZhou } from '../lib/tibetanEngine';
import { loadLocalProfile, saveLocalProfile } from '../lib/localProfile';

export type MeSubTab = 'calendar' | 'hub' | 'profile' | 'learned' | 'mastered' | 'notebook' | 'wrong' | 'notes' | 'settings';

interface Props {
  subTab: MeSubTab;
  onChangeSubTab: (t: MeSubTab) => void;
  allKnownWords: VocabWord[];
  dictionary: DictTuple[] | null;
  dictError: string | null;
  onRetryDictionary: () => void;
  onScrollTop: () => void;
  progress: PersistedProgress;
  pendingLegacy: PendingLegacyResolution | null;
  legacyConflictsByChoice: { legacy2654: NoteConflict[]; current2397: NoteConflict[] };
  preImportSnapshot: PreImportSnapshot | null;
  onPushBackStep?: (id: string, onBack: () => void, replaceId?: string) => void;
  onPopBackStep?: (id: string) => void;
  onResolvePendingLegacy: (
    choice: 'legacy2654' | 'current2397' | 'defer' | 'reopen' | 'discard',
    noteStrategy?: NoteConflictStrategy
  ) => boolean;
  onUpdateSettings: (
    patch: Partial<
      Pick<
        PersistedProgress,
        'sessionSize' | 'dailyGoal' | 'fontSize' | 'theme' | 'showWylieByDefault' | 'showFrontExampleHint'
      >
    >
  ) => void;
  onInspectWord: (w: VocabWord) => void;
  onToggleBookmark: (wKey: string) => void;
  onRemoveWrongWord: (wKey: string) => void;
  onDeleteCustomWord: (wKey: string) => void;
  onStartStudy: (title: string, words: VocabWord[], meta?: Omit<LastStudyMeta, 'updatedAt'>) => void;
  onStartWrongQuiz: (words: VocabWord[]) => void;
  onExportBackup: () => 'native' | 'web';
  onPreviewBackup: (
    jsonStr: string
  ) =>
    | {
        ok: true;
        normalized: PersistedProgress;
        summary: BackupSummary;
        noteConflicts: NoteConflict[];
      }
    | { ok: false; error: string };
  onCommitBackup: (
    normalized: PersistedProgress,
    mode: 'merge' | 'overwrite',
    noteStrategy?: NoteConflictStrategy
  ) => { ok: true; pendingCount: number } | { ok: false; error: string };
  onUndoLastImport: () => { ok: boolean; error?: string };
  onToggleDeferUndoSnapshot: (deferred: boolean) => void;
  onDeleteUndoSnapshot: () => void;
}

export const MePage: React.FC<Props> = ({
  subTab,
  onChangeSubTab,
  allKnownWords,
  dictionary,
  dictError,
  onRetryDictionary,
  onScrollTop,
  progress,
  pendingLegacy,
  legacyConflictsByChoice,
  preImportSnapshot,
  onPushBackStep,
  onPopBackStep,
  onResolvePendingLegacy,
  onUpdateSettings,
  onInspectWord,
  onToggleBookmark,
  onRemoveWrongWord,
  onDeleteCustomWord,
  onStartStudy,
  onStartWrongQuiz,
  onExportBackup,
  onPreviewBackup,
  onCommitBackup,
  onUndoLastImport,
  onToggleDeferUndoSnapshot,
  onDeleteUndoSnapshot,
}) => {
  const [profile, setProfile] = useState(loadLocalProfile);
  const [importMsg, setImportMsg] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [stagedBackup, setStagedBackup] = useState<{
    sourceLabel: string;
    normalized: PersistedProgress;
    summary: BackupSummary;
    noteConflicts: NoteConflict[];
  } | null>(null);
  const [noteConflictStrategy, setNoteConflictStrategy] = useState<NoteConflictStrategy>('both');
  const [legacyNoteStrategy, setLegacyNoteStrategy] = useState<NoteConflictStrategy>('both');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [confirmDiscardLegacy, setConfirmDiscardLegacy] = useState(false);
  const [confirmUndoAction, setConfirmUndoAction] = useState<'none' | 'undo' | 'delete'>('none');
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!pendingLegacy || pendingLegacy.items.length === 0) {
      setConfirmDiscardLegacy(false);
    }
  }, [pendingLegacy]);

  useEffect(() => {
    if (!preImportSnapshot) {
      setConfirmUndoAction('none');
    }
  }, [preImportSnapshot]);

  const knownByKey = useMemo(() => {
    const map = new Map<string, VocabWord>();
    for (const w of allKnownWords) {
      const k = wordKey(w);
      if (k && !map.has(k)) map.set(k, w);
    }
    return map;
  }, [allKnownWords]);

  const notebookWords = useMemo(() => {
    const res: VocabWord[] = [];
    const seen = new Set<string>();
    for (const cw of progress.customWords) {
      const k = wordKey(cw);
      if (!seen.has(k)) {
        seen.add(k);
        res.push(cw);
      }
    }
    for (const bk of progress.bookmarks) {
      const w = knownByKey.get(bk);
      if (w && !seen.has(bk)) {
        seen.add(bk);
        res.push(w);
      }
    }
    return res;
  }, [knownByKey, progress.bookmarks, progress.customWords]);

  const wrongWords = useMemo(() => {
    return progress.wrongIds
      .map((k) => knownByKey.get(k))
      .filter((x): x is VocabWord => Boolean(x));
  }, [knownByKey, progress.wrongIds]);

  const notedEntries = useMemo(() => {
    const list: Array<{ key: string; word: VocabWord; note: string; updatedAt: number }> = [];
    for (const [k, ov] of Object.entries(progress.overrides)) {
      if (!ov.note || !ov.note.trim()) continue;
      const w = knownByKey.get(k);
      if (w) {
        list.push({ key: k, word: w, note: ov.note.trim(), updatedAt: ov.updatedAt || 0 });
      }
    }
    return list.sort((a, b) => b.updatedAt - a.updatedAt);
  }, [progress.overrides, knownByKey]);

  const localSummary = useMemo(() => summarizeProgress(progress), [progress]);
  const streak = computeStreak(progress.dailyHistory);
  const { studiedCount: learnedTotal, masteredCount: masteredTotal } = localSummary;
  const sessionSize = normalizeSessionSize(progress.sessionSize);
  const dailyGoal = normalizeDailyGoal(progress.dailyGoal);

  const openPasteBox = () => {
    if (showPasteBox) {
      setShowPasteBox(false);
      setPasteText('');
      onPopBackStep?.('me-paste');
    } else {
      setShowPasteBox(true);
      onPushBackStep?.('me-paste', () => {
        setShowPasteBox(false);
        setPasteText('');
      });
    }
  };

  const closeStagedBackup = () => {
    setStagedBackup(null);
    onPopBackStep?.('me-stage');
  };

  const stageJsonForConfirm = (raw: string, sourceLabel: string) => {
    const res = onPreviewBackup(raw);
    if (!res.ok) {
      setStagedBackup(null);
      setImportMsg({ kind: 'err', text: res.error });
      return;
    }
    setImportMsg(null);
    const wasPasteOpen = showPasteBox;
    if (wasPasteOpen) {
      setShowPasteBox(false);
      setPasteText('');
    }
    setNoteConflictStrategy('both');
    setStagedBackup({
      sourceLabel,
      normalized: res.normalized,
      summary: res.summary,
      noteConflicts: res.noteConflicts,
    });
    onPushBackStep?.(
      'me-stage',
      () => {
        setStagedBackup(null);
      },
      wasPasteOpen ? 'me-paste' : undefined
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      stageJsonForConfirm(String(reader.result || ''), file.name);
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleConfirmImport = (mode: 'merge' | 'overwrite') => {
    if (!stagedBackup) return;
    const res = onCommitBackup(stagedBackup.normalized, mode, noteConflictStrategy);
    if (!res.ok) {
      setImportMsg({ kind: 'err', text: res.error });
      return;
    }
    setStagedBackup(null);
    setConfirmUndoAction('none');
    onPopBackStep?.('me-stage');
    const modeLabel = mode === 'merge' ? '已合并恢复' : '已覆盖恢复';
    if (res.pendingCount > 0) {
      setImportMsg({
        kind: 'warn',
        text: `${modeLabel}常规记录；另有 ${res.pendingCount} 条旧编号待确认词库版本`,
      });
    } else {
      setImportMsg({
        kind: 'ok',
        text: `${modeLabel}学习进度、收藏与笔记（如误操作可随时撤销）`,
      });
    }
  };

  const handleCopyBackupText = async () => {
    const json = JSON.stringify(progress);
    try {
      await navigator.clipboard.writeText(json);
      setImportMsg({ kind: 'ok', text: '已复制完整备份文本到剪贴板，可粘贴保存至备忘录' });
    } catch {
      setImportMsg({ kind: 'err', text: '剪贴板不可用，请使用「导出备份」保存文件' });
    }
  };

  const handleTriggerExport = () => {
    const mode = onExportBackup();
    setImportMsg({
      kind: 'ok',
      text: mode === 'native' ? '请在系统文件选择器中保存备份文件' : '已开始下载 JSON 备份文件',
    });
  };

  const renderPendingBanner = () => {
    if (!pendingLegacy || pendingLegacy.items.length === 0) return null;

    if (pendingLegacy.deferred) {
      return (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            <span className="font-medium text-amber-950 truncate">
              有 {pendingLegacy.items.length} 条旧版收藏/笔记待确认
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmDiscardLegacy(false);
              onResolvePendingLegacy('reopen');
            }}
            className="shrink-0 rounded-xl bg-app-action-amber px-3 py-1.5 font-semibold text-white hover:bg-app-action-amber-hover whitespace-nowrap"
          >
            展开恢复
          </button>
        </div>
      );
    }

    return (
      <div className="rounded-3xl border border-amber-300 bg-amber-50/90 p-4 space-y-3">
        <div className="flex items-start gap-2">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
          <div className="space-y-1 text-sm">
            <div className="font-bold text-amber-950">
              有 {pendingLegacy.items.length} 条旧版收藏/笔记待确认词库版本
            </div>
            <p className="text-xs text-amber-900 leading-relaxed">
              这些旧编号在早期 2,654 词版与 2,397 词版中对应不同藏文词。待确认记录已持久保存，请随时选择原版本恢复：
            </p>
          </div>
        </div>

        <div className="max-h-40 overflow-y-auto rounded-2xl border border-amber-200 bg-app-surface p-3 space-y-2 text-xs">
          {pendingLegacy.items.map((it) => (
            <div
              key={it.legacyId}
              className="flex flex-wrap items-center justify-between gap-1.5 border-b border-app-subtle-border pb-1.5 last:border-0 last:pb-0"
            >
              <span className="font-mono font-semibold text-app-secondary">{it.legacyId}</span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-app-canvas px-2 py-0.5">
                  2,654版：<span className="font-tibetan text-base text-app-ink">{it.v1Tibetan}</span>
                </span>
                <span className="rounded bg-sky-50 px-2 py-0.5">
                  2,397版：<span className="font-tibetan text-base text-app-ink">{it.v15Tibetan}</span>
                </span>
              </div>
              {it.notePreview && (
                <div className="w-full text-[11px] text-amber-900 truncate">笔记：{it.notePreview}</div>
              )}
            </div>
          ))}
        </div>

        {(() => {
          const allConflictKeys = Array.from(
            new Set([
              ...legacyConflictsByChoice.legacy2654.map((c) => c.key),
              ...legacyConflictsByChoice.current2397.map((c) => c.key),
            ])
          );
          if (allConflictKeys.length === 0) return null;
          return (
            <div className="rounded-xl border border-amber-300 bg-app-surface p-2.5 space-y-2 text-xs">
              <div className="font-semibold text-amber-950">
                以下目标词在本机已有笔记（{allConflictKeys.slice(0, 3).join('、')}
                {allConflictKeys.length > 3 ? '…' : ''}），恢复时如何处理：
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setLegacyNoteStrategy('both')}
                  className={`rounded-lg border px-2 py-1.5 font-medium transition ${
                    legacyNoteStrategy === 'both'
                      ? 'border-app-action-amber bg-app-action-amber text-white'
                      : 'border-amber-200 bg-amber-50/50 text-amber-900'
                  }`}
                >
                  保留两份（推荐）
                </button>
                <button
                  type="button"
                  onClick={() => setLegacyNoteStrategy('newer')}
                  className={`rounded-lg border px-2 py-1.5 font-medium transition ${
                    legacyNoteStrategy === 'newer'
                      ? 'border-app-ink bg-app-action-ink text-white'
                      : 'border-amber-200 bg-amber-50/50 text-amber-900'
                  }`}
                >
                  仅留较新一份
                </button>
              </div>
            </div>
          );
        })()}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              const ok = onResolvePendingLegacy('legacy2654', legacyNoteStrategy);
              setImportMsg(
                ok
                  ? { kind: 'ok', text: '已按最早 2,654 词版完整恢复' }
                  : { kind: 'err', text: '本机存储空间不足，旧编号恢复失败' }
              );
            }}
            className="rounded-2xl bg-app-action-crimson py-2.5 px-3 text-xs font-semibold text-white hover:bg-app-action-crimson-hover"
          >
            按最早版（2,654 词）恢复
          </button>
          <button
            type="button"
            onClick={() => {
              const ok = onResolvePendingLegacy('current2397', legacyNoteStrategy);
              setImportMsg(
                ok
                  ? { kind: 'ok', text: '已按 2,397 词版完整恢复' }
                  : { kind: 'err', text: '本机存储空间不足，旧编号恢复失败' }
              );
            }}
            className="rounded-2xl bg-app-action-lapis py-2.5 px-3 text-xs font-semibold text-white hover:bg-app-action-lapis-hover"
          >
            按 2,397 词版恢复
          </button>
        </div>

        {!confirmDiscardLegacy ? (
          <div className="flex items-center justify-between gap-2 pt-1 text-xs">
            <button
              type="button"
              onClick={() => onResolvePendingLegacy('defer')}
              className="rounded-xl border border-amber-300 bg-app-surface px-3 py-1.5 font-medium text-amber-900 hover:bg-amber-100/60 whitespace-nowrap"
            >
              稍后处理（保留记录）
            </button>
            <button
              type="button"
              onClick={() => setConfirmDiscardLegacy(true)}
              className="px-2 py-1.5 text-amber-900/70 hover:text-app-crimson hover:underline whitespace-nowrap"
            >
              永久舍弃
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-red-200 bg-red-50/90 p-3 space-y-2 text-xs">
            <div className="font-semibold text-app-crimson">
              确认永久舍弃这 {pendingLegacy.items.length} 条旧编号？舍弃后只能重新导入原备份文件找回。
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscardLegacy(false)}
                className="rounded-xl border border-app-warm-border bg-app-surface px-3 py-1.5 font-medium text-app-secondary whitespace-nowrap"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscardLegacy(false);
                  onResolvePendingLegacy('discard');
                  setImportMsg({ kind: 'warn', text: '已舍弃待确认的旧编号记录' });
                }}
                className="rounded-xl bg-app-action-crimson px-3 py-1.5 font-semibold text-white whitespace-nowrap"
              >
                确认永久舍弃
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderBackupCard = () => {
    const snapSummary = preImportSnapshot ? summarizeProgress(preImportSnapshot.progress) : null;
    const snapTime = preImportSnapshot
      ? new Date(preImportSnapshot.savedAt).toLocaleTimeString('zh-CN', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';
    const isReverseUndo = preImportSnapshot?.mode === 'undo';

    return (
      <div className="rounded-3xl border border-app-warm-border bg-app-surface p-4 sm:p-5 space-y-3 shadow-xs">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-4.5 w-4.5 text-app-lapis" />
              <h3 className="text-base font-bold text-app-ink">数据备份与恢复</h3>
            </div>
            <p className="mt-0.5 text-xs text-app-secondary">
              本机已存：已学 {localSummary.studiedCount} · 收藏 {localSummary.bookmarkCount} · 笔记{' '}
              {localSummary.noteCount}
            </p>
          </div>
        </div>

        {/* Action Buttons — Clean symmetric 2x2 grid on mobile, 4-col on sm+ */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={handleTriggerExport}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-app-action-ink px-3 py-2.5 text-xs font-semibold text-white hover:bg-app-action-ink-hover whitespace-nowrap"
          >
            <Download className="h-4 w-4 shrink-0" />
            导出备份
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-app-warm-border bg-app-canvas px-3 py-2.5 text-xs font-semibold text-app-ink hover:bg-app-subtle whitespace-nowrap"
          >
            <Upload className="h-4 w-4 shrink-0" />
            导入备份
          </button>
          <button
            type="button"
            onClick={handleCopyBackupText}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-app-warm-border bg-app-surface px-3 py-2.5 text-xs font-medium text-app-secondary hover:bg-app-canvas whitespace-nowrap"
            title="复制 JSON 备份到剪贴板"
          >
            <ClipboardCopy className="h-3.5 w-3.5 shrink-0" />
            复制文本
          </button>
          <button
            type="button"
            onClick={openPasteBox}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium whitespace-nowrap transition ${
              showPasteBox
                ? 'border-app-lapis bg-sky-50 text-app-lapis'
                : 'border-app-warm-border bg-app-surface text-app-secondary hover:bg-app-canvas'
            }`}
          >
            <ClipboardPaste className="h-3.5 w-3.5 shrink-0" />
            粘贴导入
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json,text/plain"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>

        {/* Paste Text Import Fallback */}
        {showPasteBox && (
          <div className="rounded-2xl border border-app-warm-border bg-app-canvas p-3 space-y-2">
            <textarea
              rows={3}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="在此粘贴之前复制的 JSON 备份文本…"
              className="w-full rounded-xl border border-app-warm-border bg-app-surface px-3 py-2 font-mono text-xs focus:border-app-crimson focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={openPasteBox}
                className="rounded-xl px-3 py-1.5 text-xs text-app-secondary hover:bg-app-warm-border/60 whitespace-nowrap"
              >
                取消
              </button>
              <button
                type="button"
                disabled={!pasteText.trim()}
                onClick={() => stageJsonForConfirm(pasteText, '粘贴的备份文本')}
                className="rounded-xl bg-app-action-lapis px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-45 whitespace-nowrap"
              >
                解析并预览
              </button>
            </div>
          </div>
        )}

        {/* Safe Pre-Import Diff, Note Conflict Option & Non-Wrapping Cancel */}
        {stagedBackup && (
          <div className="rounded-2xl border border-app-lapis/40 bg-sky-50/60 p-3.5 space-y-3">
            <div className="text-xs sm:text-sm font-bold text-app-ink break-words">
              确认恢复备份
              <span className="ml-1 font-normal text-xs text-app-secondary">
                （{stagedBackup.sourceLabel}）
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl border border-app-warm-border bg-app-surface p-2.5 space-y-1">
                <div className="font-semibold text-app-secondary">本机当前</div>
                <div>已学：{localSummary.studiedCount} 词</div>
                <div>收藏：{localSummary.bookmarkCount} 词</div>
                <div>错题：{localSummary.wrongCount} 词</div>
                <div>笔记：{localSummary.noteCount} 条</div>
              </div>
              <div className="rounded-xl border border-sky-200 bg-app-surface p-2.5 space-y-1">
                <div className="font-semibold text-app-lapis">备份文件</div>
                <div>已学：{stagedBackup.summary.studiedCount} 词</div>
                <div>收藏：{stagedBackup.summary.bookmarkCount} 词</div>
                <div>错题：{stagedBackup.summary.wrongCount} 词</div>
                <div>笔记：{stagedBackup.summary.noteCount} 条</div>
                {stagedBackup.summary.pendingCount > 0 && (
                  <div className="text-amber-800 font-medium">
                    旧编号待确认：{stagedBackup.summary.pendingCount} 条
                  </div>
                )}
              </div>
            </div>

            {/* Same-Word Note Conflict Guard */}
            {stagedBackup.noteConflicts.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-2.5 space-y-2 text-xs">
                <div className="font-semibold text-amber-950">
                  发现 {stagedBackup.noteConflicts.length} 个词存在不同笔记（
                  {stagedBackup.noteConflicts
                    .slice(0, 3)
                    .map((c) => c.key)
                    .join('、')}
                  {stagedBackup.noteConflicts.length > 3 ? '…' : ''}）
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNoteConflictStrategy('both')}
                    className={`rounded-lg border px-2 py-1.5 font-medium transition ${
                      noteConflictStrategy === 'both'
                        ? 'border-app-action-amber bg-app-action-amber text-white'
                        : 'border-amber-200 bg-app-surface text-amber-900'
                    }`}
                  >
                    保留两份（推荐）
                  </button>
                  <button
                    type="button"
                    onClick={() => setNoteConflictStrategy('newer')}
                    className={`rounded-lg border px-2 py-1.5 font-medium transition ${
                      noteConflictStrategy === 'newer'
                        ? 'border-app-ink bg-app-action-ink text-white'
                        : 'border-amber-200 bg-app-surface text-amber-900'
                    }`}
                  >
                    仅留较新一份
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleConfirmImport('merge')}
                  className="rounded-xl bg-app-action-lapis py-2.5 px-3 text-xs font-semibold text-white hover:bg-app-action-lapis-hover"
                >
                  合并恢复（推荐 · 保留本机）
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmImport('overwrite')}
                  className="rounded-xl border border-red-200 bg-red-50 py-2.5 px-3 text-xs font-semibold text-app-crimson hover:bg-red-100"
                >
                  覆盖恢复（替换本机）
                </button>
              </div>
              <button
                type="button"
                onClick={closeStagedBackup}
                className="w-full rounded-xl border border-app-warm-border bg-app-surface py-2 text-xs font-medium text-app-secondary hover:bg-app-canvas whitespace-nowrap"
              >
                取消导入
              </button>
            </div>
            <div className="text-[11px] text-app-secondary leading-relaxed">
              导入前会自动保存一份本机恢复点，随时可安全回退。
            </div>
          </div>
        )}

        {/* Persistent Reversible Restore Point Banner (Separate 收起 vs 删除恢复点 + 2-Step Undo Confirm!) */}
        {preImportSnapshot && snapSummary && (
          preImportSnapshot.deferred ? (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs">
              <span className="text-emerald-900 truncate">
                已保留 {snapTime} 的{isReverseUndo ? '撤销前本机副本' : '导入前恢复点'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setConfirmUndoAction('none');
                  onToggleDeferUndoSnapshot(false);
                }}
                className="shrink-0 rounded-lg bg-app-action-green px-2.5 py-1 font-semibold text-white whitespace-nowrap"
              >
                展开
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 space-y-2.5 text-xs">
              <div className="space-y-0.5 text-emerald-950">
                <div className="font-semibold">
                  {isReverseUndo
                    ? `${snapTime} 已撤销导入（已保留撤销前的本机副本）`
                    : `${snapTime} 执行了${preImportSnapshot.mode === 'merge' ? '合并' : '覆盖'}导入`}
                </div>
                <div className="text-[11px] text-emerald-800/90">
                  恢复点内容：已学 {snapSummary.studiedCount} · 收藏 {snapSummary.bookmarkCount} · 笔记{' '}
                  {snapSummary.noteCount}
                </div>
              </div>

              {confirmUndoAction === 'none' && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmUndoAction('undo')}
                    className="inline-flex items-center gap-1 rounded-xl bg-app-action-green px-3 py-1.5 font-semibold text-white hover:bg-app-action-green-hover whitespace-nowrap"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                    {isReverseUndo ? '恢复撤销前数据' : '撤销导入'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleDeferUndoSnapshot(true)}
                    className="rounded-xl border border-emerald-200 bg-app-surface px-3 py-1.5 font-medium text-emerald-900 hover:bg-emerald-50 whitespace-nowrap"
                  >
                    收起
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmUndoAction('delete')}
                    className="ml-auto px-2 py-1.5 text-emerald-900/70 hover:text-app-crimson hover:underline whitespace-nowrap"
                  >
                    删除恢复点
                  </button>
                </div>
              )}

              {confirmUndoAction === 'undo' && (
                <div className="rounded-xl border border-amber-300 bg-app-surface p-3 space-y-2">
                  <div className="font-semibold text-app-ink leading-relaxed">
                    确认回退到 {snapTime} 的恢复点？
                  </div>
                  <div className="text-[11px] text-app-secondary leading-relaxed">
                    当前本机记录（已学 {localSummary.studiedCount} · 收藏 {localSummary.bookmarkCount} · 笔记{' '}
                    {localSummary.noteCount}）将被自动另存为可恢复副本，稍后仍可一键切回，不会丢失新写笔记。
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmUndoAction('none')}
                      className="rounded-xl border border-app-warm-border bg-app-canvas px-3 py-1.5 font-medium text-app-secondary whitespace-nowrap"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmUndoAction('none');
                        const res = onUndoLastImport();
                        if (res.ok) {
                          setImportMsg({
                            kind: 'ok',
                            text: isReverseUndo
                              ? '已切回撤销前的本机学习数据'
                              : '已回退到导入前快照，撤销前的本机数据也已保留副本',
                          });
                        } else {
                          setImportMsg({
                            kind: 'err',
                            text: res.error || '回退失败，请检查本机存储空间',
                          });
                        }
                      }}
                      className="rounded-xl bg-app-action-green px-3 py-1.5 font-semibold text-white whitespace-nowrap"
                    >
                      确认回退
                    </button>
                  </div>
                </div>
              )}

              {confirmUndoAction === 'delete' && (
                <div className="rounded-xl border border-red-200 bg-red-50/90 p-3 space-y-2">
                  <div className="font-semibold text-app-crimson">
                    确认永久删除此恢复点？删除后将无法一键回退此次导入。
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmUndoAction('none')}
                      className="rounded-xl border border-app-warm-border bg-app-surface px-3 py-1.5 font-medium text-app-secondary whitespace-nowrap"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmUndoAction('none');
                        onDeleteUndoSnapshot();
                        setImportMsg({ kind: 'warn', text: '已删除本机恢复点' });
                      }}
                      className="rounded-xl bg-app-action-crimson px-3 py-1.5 font-semibold text-white whitespace-nowrap"
                    >
                      确认删除
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        )}

        {importMsg && (
          <div
            className={`rounded-xl px-3 py-2 text-xs font-medium ${
              importMsg.kind === 'ok'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : importMsg.kind === 'warn'
                ? 'bg-amber-50 text-amber-900 border border-amber-200'
                : 'bg-red-50 text-app-crimson border border-red-200'
            }`}
          >
            {importMsg.text}
          </div>
        )}
      </div>
    );
  };

  // ==================== HUB OVERVIEW ====================
  if (subTab === 'calendar') {
    return <StudyCalendar history={progress.dailyHistory} onBack={() => onChangeSubTab('hub')} />;
  }

  if (subTab === 'hub') {
    const fontLabel =
      progress.fontSize === 'normal' ? '较小' : progress.fontSize === 'xlarge' ? '较大' : '标准';

    return (
      <div className="w-full min-w-0 mx-auto max-w-2xl flex flex-col gap-3.5 sm:gap-4">
        <button type="button" onClick={() => onChangeSubTab('profile')}
          className="flex min-w-0 items-center gap-3 rounded-3xl border border-app-warm-border bg-app-surface px-4 py-3 text-left shadow-xs hover:bg-app-canvas">
          <ProfileAvatar avatar={profile.avatar} className="h-12 w-12" />
          <span className="min-w-0 flex-1 truncate text-base font-semibold text-app-ink">
            {profile.nickname || '个人资料'}
          </span>
          <span className="shrink-0 text-xs font-medium text-app-secondary">编辑资料</span>
          <ChevronRight className="h-4 w-4 shrink-0 text-app-secondary" aria-hidden="true" />
        </button>
        {/* Personal Stats Overview */}
        <div className="shrink-0 grid grid-cols-3 gap-2 rounded-3xl border border-app-warm-border bg-app-surface p-4 sm:p-5 text-center shadow-xs">
          <button onClick={() => onChangeSubTab('calendar')} title="查看打卡日历">
            <div className="inline-flex items-center gap-1 text-xs sm:text-sm text-app-secondary">
              <Flame className="h-4 w-4 text-amber-500" />
              连续打卡<ChevronRight className="w-3 h-3" />
            </div>
            <div className="mt-1 text-2xl font-bold text-app-ink">{streak} 天</div>
          </button>
          <button type="button" onClick={() => onChangeSubTab('learned')} className="border-x border-app-subtle-border">
            <div className="inline-flex items-center gap-1 text-xs sm:text-sm text-app-secondary">
              累计已学<ChevronRight className="w-3 h-3 shrink-0" />
            </div>
            <div className="mt-1 text-2xl font-bold text-app-crimson">{learnedTotal}</div>
          </button>
          <button type="button" onClick={() => onChangeSubTab('mastered')}>
            <div className="inline-flex items-center gap-1 text-xs sm:text-sm text-app-secondary">
              已掌握<ChevronRight className="w-3 h-3 shrink-0" />
            </div>
            <div className="mt-1 text-2xl font-bold text-app-lapis">{masteredTotal}</div>
          </button>
        </div>

        {renderPendingBanner()}

        {/* 2x2 Natural-Height Hub Cards */}
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => onChangeSubTab('notebook')}
            className="flex flex-col justify-between rounded-3xl border border-app-warm-border bg-app-surface p-4 text-left hover:border-amber-400 transition active:scale-[0.98]"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-50 text-amber-500">
                <Star className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4.5 w-4.5 text-app-secondary" />
            </div>
            <div className="mt-3">
              <div className="text-base sm:text-lg font-bold text-app-ink">生词本</div>
              <div className="mt-0.5 text-xs sm:text-sm text-app-secondary">{notebookWords.length} 词收藏</div>
            </div>
          </button>

          <button
            onClick={() => onChangeSubTab('wrong')}
            className="flex flex-col justify-between rounded-3xl border border-app-warm-border bg-app-surface p-4 text-left hover:border-red-300 transition active:scale-[0.98]"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-50 text-app-crimson">
                <AlertCircle className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4.5 w-4.5 text-app-secondary" />
            </div>
            <div className="mt-3">
              <div className="text-base sm:text-lg font-bold text-app-ink">错题本</div>
              <div className="mt-0.5 text-xs sm:text-sm text-app-secondary">
                {wrongWords.length > 0 ? `${wrongWords.length} 词待巩固` : '暂无错题'}
              </div>
            </div>
          </button>

          <button
            onClick={() => onChangeSubTab('notes')}
            className="flex flex-col justify-between rounded-3xl border border-app-warm-border bg-app-surface p-4 text-left hover:border-app-lapis/50 transition active:scale-[0.98]"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 text-app-lapis">
                <StickyNote className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4.5 w-4.5 text-app-secondary" />
            </div>
            <div className="mt-3">
              <div className="text-base sm:text-lg font-bold text-app-ink">我的笔记</div>
              <div className="mt-0.5 text-xs sm:text-sm text-app-secondary">{notedEntries.length} 条记录</div>
            </div>
          </button>

          <button
            onClick={() => onChangeSubTab('settings')}
            className="flex flex-col justify-between rounded-3xl border border-app-warm-border bg-app-surface p-4 text-left hover:border-app-ink/40 transition active:scale-[0.98]"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-app-subtle text-app-ink">
                <Settings className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4.5 w-4.5 text-app-secondary" />
            </div>
            <div className="mt-3">
              <div className="text-base sm:text-lg font-bold text-app-ink">学习设置</div>
              <div className="mt-0.5 text-xs sm:text-sm text-app-secondary whitespace-nowrap truncate">
                每组 {sessionSize} 词 · {fontLabel}
              </div>
            </div>
          </button>
        </div>

      </div>
    );
  }

  // ==================== SHARED SUB-PAGE HEADER ====================
  const renderSubHeader = (title: string, right?: React.ReactNode) => (
    <div className="flex items-center justify-between gap-2">
      <button
        onClick={() => onChangeSubTab('hub')}
        className="inline-flex items-center gap-1 rounded-xl border border-app-warm-border bg-app-surface px-3 py-2 text-xs font-medium text-app-secondary hover:bg-app-subtle"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        我的
      </button>
      <h1 className="text-base sm:text-lg font-bold text-app-ink">{title}</h1>
      <div className="min-w-[4rem] flex justify-end">{right}</div>
    </div>
  );

  if (subTab === 'profile') {
    return (
      <div className="mx-auto w-full min-w-0 max-w-2xl space-y-3">
        {renderSubHeader('个人资料')}
        <ProfileEditor initial={profile} onSave={(next) => {
          if (!saveLocalProfile(next)) return false;
          setProfile(next);
          onChangeSubTab('hub');
          return true;
        }} />
      </div>
    );
  }

  if (subTab === 'learned' || subTab === 'mastered') {
    const masteredOnly = subTab === 'mastered';
    return (
      <div className="w-full min-w-0 mx-auto max-w-2xl space-y-3">
        {renderSubHeader(masteredOnly ? '已掌握' : '累计已学')}
        <StudyWordList key={subTab} masteredOnly={masteredOnly} progress={progress}
          knownByKey={knownByKey} dictionary={dictionary} dictError={dictError}
          onRetryDictionary={onRetryDictionary} onInspectWord={onInspectWord} onScrollTop={onScrollTop} />
      </div>
    );
  }

  // ==================== SUB-PAGE 1: 生词本 ====================
  if (subTab === 'notebook') {
    return (
      <div className="w-full min-w-0 mx-auto max-w-2xl space-y-4">
        {renderSubHeader(
          `生词本 (${notebookWords.length})`,
          notebookWords.length > 0 ? (
            <button
              onClick={() =>
                onStartStudy('生词本', notebookWords.slice(0, sessionSize), {
                  title: '生词本',
                  kind: 'notebook',
                })
              }
              className="inline-flex items-center gap-1 rounded-xl bg-app-action-crimson px-3 py-2 text-xs font-semibold text-white hover:bg-app-action-crimson-hover"
            >
              <Play className="h-3.5 w-3.5" />
              背词
            </button>
          ) : null
        )}

        <div className="rounded-3xl border border-app-warm-border bg-app-surface p-4 sm:p-5 space-y-3.5">
          {notebookWords.length === 0 ? (
            <div className="rounded-2xl bg-app-canvas p-8 text-center text-sm text-app-secondary">
              点击任意单词右上角的五角星，即可收藏到生词本
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {notebookWords.map((w) => {
                const k = wordKey(w);
                const isCustom = w.id.startsWith('u_') || w.id.startsWith('d_');
                return (
                  <div
                    key={k}
                    onClick={() => onInspectWord(w)}
                    className="cursor-pointer rounded-2xl border border-app-warm-border bg-app-canvas/60 p-3.5 hover:border-app-crimson/45 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-tibetan text-2xl font-medium text-app-ink">{w.tibetan}</span>
                      {isCustom ? (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteCustomWord(k);
                          }}
                          className="rounded-xl p-2 text-red-600 hover:bg-red-50"
                          aria-label="删除"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleBookmark(k);
                          }}
                          className="rounded-xl p-2 text-amber-500 hover:bg-amber-50"
                          aria-label="取消收藏"
                        >
                          <Star className="h-4 w-4" fill="currentColor" />
                        </button>
                      )}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-app-crimson">
                      {getDisplayZhou(w)}
                      {progress.showWylieByDefault && w.wylie && (
                        <span className="font-normal text-sm text-app-lapis"> · {w.wylie}</span>
                      )}
                    </div>
                    <div className="mt-0.5 text-sm font-medium text-app-ink">{w.zh}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== SUB-PAGE 2: 错题本 ====================
  if (subTab === 'wrong') {
    return (
      <div className="w-full min-w-0 mx-auto max-w-2xl space-y-4">
        {renderSubHeader(`错题本 (${wrongWords.length})`)}

        {wrongWords.length > 0 && (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() =>
                onStartStudy('错题本复习', wrongWords.slice(0, sessionSize), {
                  title: '错题本复习',
                  kind: 'wrong',
                })
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-app-action-crimson py-3.5 px-3 text-sm font-semibold text-white hover:bg-app-action-crimson-hover"
            >
              <Play className="h-4 w-4" />
              背词巩固 ({Math.min(sessionSize, wrongWords.length)})
            </button>
            <button
              onClick={() => onStartWrongQuiz(wrongWords)}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-app-action-lapis py-3.5 px-3 text-sm font-semibold text-white hover:bg-app-action-lapis-hover"
            >
              <GraduationCap className="h-4 w-4" />
              错题测验 ({wrongWords.length})
            </button>
          </div>
        )}

        <div className="rounded-3xl border border-app-warm-border bg-app-surface p-4 sm:p-5 space-y-2.5">
          {wrongWords.length === 0 ? (
            <div className="rounded-2xl bg-app-canvas p-8 text-center text-sm text-app-secondary leading-relaxed">
              暂无错题。背词中点「记错了」、复习时遗忘或测验答错的单词都会自动收录在这里，重新掌握后自动移出。
            </div>
          ) : (
            wrongWords.map((w) => {
              const k = wordKey(w);
              return (
                <div
                  key={k}
                  onClick={() => onInspectWord(w)}
                  className="cursor-pointer flex items-center justify-between gap-3 rounded-2xl border border-app-warm-border bg-app-canvas/60 p-3.5 hover:border-app-crimson/45 transition"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-tibetan text-2xl font-medium text-app-ink">{w.tibetan}</span>
                      <span className="font-mono text-sm font-semibold text-app-crimson">
                        {getDisplayZhou(w)}
                      </span>
                      {progress.showWylieByDefault && w.wylie && (
                        <span className="font-mono text-sm text-app-lapis">{w.wylie}</span>
                      )}
                    </div>
                    <div className="mt-0.5 text-sm font-medium text-app-ink truncate">{w.zh}</div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveWrongWord(k);
                    }}
                    className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    title="标记已掌握并移出错题本"
                  >
                    <Check className="h-3.5 w-3.5" />
                    移出
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // ==================== SUB-PAGE 3: 我的笔记 ====================
  if (subTab === 'notes') {
    return (
      <div className="w-full min-w-0 mx-auto max-w-2xl space-y-4">
        {renderSubHeader(
          `我的笔记 (${notedEntries.length})`,
          notedEntries.length > 0 ? (
            <button
              onClick={() =>
                onStartStudy(
                  '我的笔记词汇',
                  notedEntries.map((n) => n.word).slice(0, sessionSize),
                  { title: '我的笔记词汇', kind: 'notes' }
                )
              }
              className="inline-flex items-center gap-1 rounded-xl bg-app-action-crimson px-3 py-2 text-xs font-semibold text-white hover:bg-app-action-crimson-hover"
            >
              <Play className="h-3.5 w-3.5" />
              复习
            </button>
          ) : null
        )}

        <div className="rounded-3xl border border-app-warm-border bg-app-surface p-4 sm:p-5 space-y-2.5">
          {notedEntries.length === 0 ? (
            <div className="rounded-2xl bg-app-canvas p-8 text-center text-sm text-app-secondary">
              在任意单词详情页点击右上角「笔记」记录的内容都会汇总在这里
            </div>
          ) : (
            notedEntries.map((item) => (
              <div
                key={item.key}
                onClick={() => onInspectWord(item.word)}
                className="cursor-pointer rounded-2xl border border-app-warm-border bg-app-canvas/60 p-3.5 space-y-2 hover:border-app-crimson/45 transition"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-tibetan text-2xl font-medium text-app-ink">
                      {item.word.tibetan}
                    </span>
                    <span className="font-mono text-sm font-semibold text-app-crimson">
                      {getDisplayZhou(item.word)}
                    </span>
                    {progress.showWylieByDefault && item.word.wylie && (
                      <span className="font-mono text-sm text-app-lapis">{item.word.wylie}</span>
                    )}
                  </div>
                  <span className="text-sm font-medium text-app-secondary">{item.word.zh}</span>
                </div>
                <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-sm text-amber-950 font-tibetan whitespace-pre-line">
                  {item.note}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // ==================== SUB-PAGE 4: 学习设置与数据备份 ====================
  return (
    <div className="w-full min-w-0 mx-auto max-w-2xl space-y-4">
      {renderSubHeader('学习设置')}

      {renderPendingBanner()}

      {/* Study Preferences */}
      <div className="rounded-3xl border border-app-warm-border bg-app-surface p-4 sm:p-5 space-y-5">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="whitespace-nowrap text-sm sm:text-base font-semibold text-app-ink">每组学习词数</div>
            <div className="inline-flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={sessionSize <= MIN_SESSION_SIZE}
                onClick={() => onUpdateSettings({ sessionSize: normalizeSessionSize(sessionSize - 5) })}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-app-warm-border bg-app-canvas text-app-ink disabled:opacity-40"
                aria-label="减少每组词数"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-8 text-center font-mono text-base font-bold text-app-crimson">
                {sessionSize}
              </span>
              <button
                type="button"
                disabled={sessionSize >= MAX_SESSION_SIZE}
                onClick={() => onUpdateSettings({ sessionSize: normalizeSessionSize(sessionSize + 5) })}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-app-warm-border bg-app-canvas text-app-ink disabled:opacity-40"
                aria-label="增加每组词数"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div role="group" aria-label="每组学习词数预设" className="grid grid-cols-4 gap-1.5">
            {[MIN_SESSION_SIZE, 10, 20, MAX_SESSION_SIZE].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => onUpdateSettings({ sessionSize: n })}
                aria-pressed={sessionSize === n}
                className={`min-h-9 rounded-xl px-1 text-xs font-semibold whitespace-nowrap transition ${
                  sessionSize === n
                    ? 'bg-app-action-crimson text-white'
                    : 'bg-app-subtle text-app-secondary hover:bg-app-warm-border'
                }`}
              >
                {n} 词
              </button>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-app-subtle-border space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="whitespace-nowrap text-sm sm:text-base font-semibold text-app-ink">每日学习目标</div>
            <div className="inline-flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={dailyGoal <= 5}
                onClick={() => onUpdateSettings({ dailyGoal: normalizeDailyGoal(dailyGoal - 5) })}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-app-warm-border bg-app-canvas text-app-ink disabled:opacity-40"
                aria-label="减少每日目标"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-8 text-center font-mono text-base font-bold text-app-lapis">
                {dailyGoal}
              </span>
              <button
                type="button"
                disabled={dailyGoal >= 100}
                onClick={() => onUpdateSettings({ dailyGoal: normalizeDailyGoal(dailyGoal + 5) })}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-app-warm-border bg-app-canvas text-app-ink disabled:opacity-40"
                aria-label="增加每日目标"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div role="group" aria-label="每日学习目标预设" className="grid grid-cols-4 gap-1.5">
            {[10, 20, 30, 50].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => onUpdateSettings({ dailyGoal: n })}
                aria-pressed={dailyGoal === n}
                className={`min-h-9 rounded-xl px-1 text-xs font-semibold whitespace-nowrap transition ${
                  dailyGoal === n
                    ? 'bg-app-action-lapis text-white'
                    : 'bg-app-subtle text-app-secondary hover:bg-app-warm-border'
                }`}
              >
                {n} 词
              </button>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-app-subtle-border flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm sm:text-base font-semibold text-app-ink">全局正文字号</div>
            <div className="text-xs text-app-secondary">调整界面整体阅读大小</div>
          </div>
          <div className="inline-flex rounded-xl border border-app-warm-border bg-app-canvas p-1 text-xs font-medium">
            {(
              [
                { id: 'normal', label: '较小' },
                { id: 'large', label: '标准' },
                { id: 'xlarge', label: '较大' },
              ] as Array<{ id: FontSizeScale; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ fontSize: opt.id })}
                aria-pressed={progress.fontSize === opt.id}
                className={`rounded-lg px-3 py-1.5 transition ${
                  progress.fontSize === opt.id
                    ? 'bg-app-action-ink text-white'
                    : 'text-app-secondary hover:bg-app-surface'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-app-subtle-border flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm sm:text-base font-semibold text-app-ink">显示模式</div>
          <div className="inline-flex rounded-xl border border-app-warm-border bg-app-canvas p-1 text-xs font-medium">
            {([{ id: 'light', label: '白天', icon: Sun }, { id: 'dark', label: '夜间', icon: Moon }] as const).map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" aria-pressed={progress.theme === id}
                onClick={() => onUpdateSettings({ theme: id })}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 transition ${
                  progress.theme === id ? 'bg-app-action-ink text-white' : 'text-app-secondary hover:bg-app-surface'
                }`}>
                <Icon size={15} aria-hidden="true" />{label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-app-subtle-border flex items-center justify-between gap-3">
          <div>
            <div className="text-sm sm:text-base font-semibold text-app-ink">详情页默认显示威利转写</div>
            <div className="text-xs text-app-secondary">关闭后只展示周氏拼音，词卡与详情内仍可临时切换</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={progress.showWylieByDefault}
            onClick={() =>
              onUpdateSettings({ showWylieByDefault: !progress.showWylieByDefault })
            }
            className={`relative h-7 w-12 shrink-0 rounded-full transition ${
              progress.showWylieByDefault ? 'bg-app-action-crimson' : 'bg-app-muted-border'
            }`}
          >
            <span
              className={`block h-5 w-5 rounded-full bg-app-surface shadow-xs transition-transform ${
                progress.showWylieByDefault ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="pt-4 border-t border-app-subtle-border flex items-center justify-between gap-3">
          <div className="text-sm sm:text-base font-semibold text-app-ink">单词正面提供藏文例句提示</div>
          <button
            type="button"
            role="switch"
            aria-checked={progress.showFrontExampleHint}
            onClick={() =>
              onUpdateSettings({ showFrontExampleHint: !progress.showFrontExampleHint })
            }
            className={`relative h-7 w-12 shrink-0 rounded-full transition ${
              progress.showFrontExampleHint ? 'bg-app-action-crimson' : 'bg-app-muted-border'
            }`}
          >
            <span
              className={`block h-5 w-5 rounded-full bg-app-surface shadow-xs transition-transform ${
                progress.showFrontExampleHint ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      <details className="group rounded-2xl border border-app-warm-border bg-app-surface">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 py-2.5 text-sm font-semibold text-app-secondary [&::-webkit-details-marker]:hidden">
          <span className="mr-auto">数据管理</span>
          {preImportSnapshot && (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800">有恢复点</span>
          )}
          <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="px-2 pb-2">{renderBackupCard()}</div>
      </details>
    </div>
  );
};
