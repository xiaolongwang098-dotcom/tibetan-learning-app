import React, { useMemo } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flame,
  GraduationCap,
  History,
  Play,
  RefreshCw,
} from 'lucide-react';
import { LastStudyMeta, PersistedProgress, VocabWord } from '../types';
import { CORE_TOPICS, STAGE_METAS } from '../data/phoneticsData';
import {
  roundPosition,
  studyRetries,
  computeStreak,
  isWordDue,
  isWordStudied,
  normalizeSessionSize,
  sortDueWords,
  todayKey,
  wordKey,
} from '../lib/srs';
import { getDisplayZhou } from '../lib/tibetanEngine';

export type LearnSubView = 'home' | 'stages' | 'topics' | 'detail';
export type LearnDetailOrigin = 'home' | 'stages' | 'topics';
export type StageTab = 'core' | 'advanced';

interface Props {
  coreWords: VocabWord[];
  advancedWords: VocabWord[];
  readerWords: VocabWord[];
  progress: PersistedProgress;
  view: LearnSubView;
  detailOrigin: LearnDetailOrigin;
  stageTab: StageTab;
  detailKind: 'stage' | 'topic';
  detailStage: number;
  detailTopic: string;
  unitIdx: number;
  listPage: number;
  onChangeView: (v: LearnSubView) => void;
  onChangeDetailOrigin: (o: LearnDetailOrigin) => void;
  onChangeStageTab: (t: StageTab) => void;
  onChangeDetailKind: (k: 'stage' | 'topic') => void;
  onChangeDetailStage: (s: number) => void;
  onChangeDetailTopic: (t: string) => void;
  onChangeUnitIdx: (u: number) => void;
  onChangeListPage: (p: number) => void;
  onScrollTop: (smooth?: boolean) => void;
  onSelectActiveStage: (stage: number) => void;
  onStartStudy: (title: string, words: VocabWord[], meta?: Omit<LastStudyMeta, 'updatedAt'>) => void;
  onResumeLastStudy: () => void;
  onStartQuiz: (title: string, words: VocabWord[], isWrongBook?: boolean) => void;
  onOpenQuizSetup: () => void;
  onInspectWord: (word: VocabWord) => void;
  onJumpToMe: (subTab?: 'hub' | 'notebook' | 'wrong' | 'notes' | 'settings') => void;
}

const UNIT_SIZE = 20;
const LIST_PAGE_SIZE = 10;

export const LearnPage: React.FC<Props> = ({
  coreWords,
  advancedWords,
  readerWords,
  progress,
  view,
  detailOrigin,
  stageTab,
  detailKind,
  detailStage,
  detailTopic,
  unitIdx,
  listPage,
  onChangeView,
  onChangeDetailOrigin,
  onChangeStageTab,
  onChangeDetailKind,
  onChangeDetailStage,
  onChangeDetailTopic,
  onChangeUnitIdx,
  onChangeListPage,
  onScrollTop,
  onSelectActiveStage,
  onStartStudy,
  onResumeLastStudy,
  onStartQuiz,
  onOpenQuizSetup,
  onInspectWord,
  onJumpToMe,
}) => {
  const now = Date.now();
  const activeStage = STAGE_METAS.find((m) => m.stage === progress.activeStage)?.stage ?? 1;
  const sessionSize = normalizeSessionSize(progress.sessionSize);

  const allUniqueWords = useMemo(() => {
    const map = new Map<string, VocabWord>();
    for (const w of [...coreWords, ...advancedWords, ...progress.customWords, ...readerWords]) {
      const k = wordKey(w);
      if (!k || progress.overrides[k]?.hidden) continue;
      if (!map.has(k)) map.set(k, w);
    }
    return map;
  }, [coreWords, advancedWords, readerWords, progress.customWords, progress.overrides]);

  const dueWords = useMemo(() => {
    const due = Array.from(allUniqueWords.values()).filter((w) => isWordDue(progress.srs[wordKey(w)], now));
    return sortDueWords(due, progress.srs, now);
  }, [allUniqueWords, progress.srs, now]);

  const wordsByStage = useMemo(() => {
    const map = new Map<number, VocabWord[]>();
    for (const w of [...coreWords, ...advancedWords]) {
      if (progress.overrides[wordKey(w)]?.hidden) continue;
      const list = map.get(w.stage) ?? [];
      list.push(w);
      map.set(w.stage, list);
    }
    return map;
  }, [coreWords, advancedWords, progress.overrides]);

  const wordsByTopic = useMemo(() => {
    const map = new Map<string, VocabWord[]>();
    for (const w of coreWords) {
      if (progress.overrides[wordKey(w)]?.hidden) continue;
      const list = map.get(w.topic) ?? [];
      list.push(w);
      map.set(w.topic, list);
    }
    return map;
  }, [coreWords, progress.overrides]);

  const activeStageMeta = STAGE_METAS.find((m) => m.stage === activeStage) ?? STAGE_METAS[0];
  const activeStageWords = wordsByStage.get(activeStage) ?? [];
  const activeStageUnlearned = useMemo(
    () => activeStageWords.filter((w) => !isWordStudied(progress.srs[wordKey(w)])),
    [activeStageWords, progress.srs]
  );

  const learnedTotal = useMemo(
    () => Object.values(progress.srs).filter((r) => isWordStudied(r)).length,
    [progress.srs]
  );
  const masteredTotal = useMemo(
    () => Object.values(progress.srs).filter((r) => isWordStudied(r) && r.state === 'mastered').length,
    [progress.srs]
  );
  const todayStats = progress.dailyHistory[todayKey()] ?? { date: todayKey(), learned: 0, reviewed: 0 };
  const todayTotal = todayStats.learned + todayStats.reviewed;
  const todayPct = Math.min(100, Math.round((todayTotal / Math.max(1, progress.dailyGoal)) * 100));
  const streak = computeStreak(progress.dailyHistory);

  const calcProgress = (list: VocabWord[]) => {
    if (!list.length) return { learned: 0, mastered: 0, pct: 0 };
    let learned = 0;
    let mastered = 0;
    for (const w of list) {
      const r = progress.srs[wordKey(w)];
      if (isWordStudied(r)) {
        learned++;
        if (r.state === 'mastered') mastered++;
      }
    }
    return { learned, mastered, pct: Math.round((learned / list.length) * 100) };
  };

  // ==================== VIEW 1: FULL-VIEWPORT BALANCED MOBILE HOME ====================
  if (view === 'home') {
    const activeProg = calcProgress(activeStageWords);
    const nextBatch = activeStageUnlearned.slice(0, sessionSize);
    const emptyReviewLabel = todayStats.reviewed > 0 ? '今日已完成' : '暂无待复习';
    const noteCount = Object.values(progress.overrides).filter((ov) => Boolean(ov.note?.trim())).length;
    const lastStudy = progress.lastStudy ?? null;
    const checkpoint = lastStudy?.checkpoint;
    const resumePosition = checkpoint && roundPosition(
      studyRetries(checkpoint), checkpoint.idx, Boolean(checkpoint.detailRating)
    );
    const canResumeLast =
      Boolean(lastStudy) &&
      !(lastStudy?.kind === 'wrong' && !checkpoint && progress.wrongIds.length === 0) &&
      !(lastStudy?.kind === 'notebook' && !checkpoint && progress.bookmarks.length === 0 && progress.customWords.length === 0) &&
      !(lastStudy?.kind === 'notes' && !checkpoint && noteCount === 0) &&
      !(lastStudy?.kind === 'review' && !lastStudy.checkpoint &&
        (lastStudy.readerReview
          ? !readerWords.some((w) => (!lastStudy.chapter || w.chapter === lastStudy.chapter) &&
              !progress.overrides[wordKey(w)]?.hidden && isWordDue(progress.srs[wordKey(w)], now))
          : dueWords.length === 0)) &&
      !(lastStudy?.kind === 'dict' && !lastStudy?.checkpoint);

    return (
      <div className="learn-home flex-1 w-full min-w-0 mx-auto max-w-xl flex flex-col gap-4">
        {/* Status Row */}
        <div className="home-status shrink-0 flex items-center justify-between rounded-2xl border border-app-warm-border bg-app-surface px-4 py-4 shadow-xs">
          <div className="flex items-center gap-2 shrink-0">
            <Flame className="h-5 w-5 text-amber-500" />
            <div>
              <div className="text-xs text-app-secondary">连续</div>
              <div className="text-lg font-bold text-app-ink leading-tight whitespace-nowrap">{streak} 天</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onJumpToMe('settings')}
            className="flex-1 mx-3.5 text-left group min-w-0"
            title="前往设置调整每日目标"
          >
            <div className="flex items-center justify-between text-xs sm:text-sm mb-1.5">
              <span className="font-medium text-app-secondary group-hover:text-app-crimson">今日目标</span>
              <span className="font-mono font-bold text-app-ink">
                {todayTotal}/{progress.dailyGoal}
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-app-track">
              <div
                className="h-full rounded-full bg-app-action-crimson transition-all"
                style={{ width: `${todayPct}%` }}
              />
            </div>
          </button>

          <div className="text-right shrink-0">
            <div className="text-xs text-app-secondary">已掌握</div>
            <div className="text-lg font-bold text-app-lapis leading-tight whitespace-nowrap">
              {learnedTotal === 0 ? (
                <>
                  0 <span className="text-xs font-normal text-app-secondary">词</span>
                </>
              ) : (
                <>
                  {masteredTotal}
                  <span className="text-xs font-normal text-app-secondary">/{learnedTotal}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Main Current Stage Card — Flexes gently to fill tall phone viewports naturally */}
        <div className="home-stage flex-1 max-h-[410px] flex flex-col justify-between rounded-3xl border border-app-warm-border bg-gradient-to-b from-app-surface to-app-paper p-5 sm:p-6 shadow-xs gap-5">
          <div className="home-stage-intro space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-block rounded-lg bg-red-50 px-2.5 py-1 text-xs sm:text-sm font-semibold text-app-crimson">
                正在学习 · {activeStageMeta.badge}
              </span>
              <button
                onClick={() => {
                  onChangeStageTab(activeStage <= 6 ? 'core' : 'advanced');
                  onChangeView('stages');
                }}
                className="shrink-0 inline-flex items-center gap-0.5 rounded-xl border border-app-warm-border bg-app-surface px-3 py-1.5 text-xs sm:text-sm font-semibold text-app-lapis hover:bg-sky-50/70"
              >
                切换阶段
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-app-ink leading-snug pt-0.5">
              {activeStageMeta.title}
            </h1>
            <p className="text-sm sm:text-base text-app-secondary leading-relaxed">{activeStageMeta.goal}</p>
          </div>

          <div>
            <div className="flex items-center justify-between text-sm text-app-secondary mb-2">
              <span>
                本阶进度 <strong className="text-app-ink">{activeProg.learned}</strong> / {activeStageWords.length} 词
              </span>
              <button
                onClick={() => {
                  onChangeDetailOrigin('home');
                  onChangeDetailKind('stage');
                  onChangeDetailStage(activeStage);
                  onChangeUnitIdx(0);
                  onChangeListPage(0);
                  onChangeView('detail');
                }}
                className="font-semibold text-app-crimson hover:underline"
              >
                选单元 / 词表 ›
              </button>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-app-track">
              <div
                className="h-full rounded-full bg-app-action-crimson transition-all"
                style={{ width: `${activeProg.pct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() =>
                onStartStudy(
                  `${activeStageMeta.title} · 新词`,
                  nextBatch.length > 0 ? nextBatch : activeStageWords.slice(0, sessionSize),
                  { title: activeStageMeta.title, kind: 'stage', stage: activeStage }
                )
              }
              className="flex flex-col items-center justify-center rounded-2xl bg-app-action-crimson py-5 px-3 text-white shadow-sm hover:bg-app-action-crimson-hover transition active:scale-[0.98]"
            >
              <div className="flex items-center gap-1.5 text-lg font-bold">
                <Play className="h-4.5 w-4.5" />
                学新词
              </div>
              <div className="mt-1 text-xs sm:text-sm opacity-90">
                {nextBatch.length > 0 ? `本组 ${nextBatch.length} 词` : '本阶已学完 · 重温'}
              </div>
            </button>

            <button
              onClick={() => {
                if (dueWords.length > 0) {
                  const batch = dueWords.slice(0, sessionSize);
                  onStartStudy(`今日复习（${batch.length} 词）`, batch, {
                    title: '今日复习',
                    kind: 'review',
                  });
                }
              }}
              disabled={dueWords.length === 0}
              className={`flex flex-col items-center justify-center rounded-2xl border py-5 px-3 transition active:scale-[0.98] ${
                dueWords.length > 0
                  ? 'border-app-lapis bg-app-action-lapis text-white shadow-sm hover:bg-app-action-lapis-hover'
                  : 'border-app-warm-border bg-app-canvas text-app-secondary opacity-80'
              }`}
            >
              <div className="flex items-center gap-1.5 text-lg font-bold">
                <RefreshCw className="h-4.5 w-4.5" />
                复习
              </div>
              <div className="mt-1 text-xs sm:text-sm opacity-90">
                {dueWords.length > 0 ? `待复习 ${dueWords.length} 词` : emptyReviewLabel}
              </div>
            </button>
          </div>
        </div>

        {/* Focused Secondary Study Entries */}
        <div className="home-tools shrink-0 grid grid-cols-2 gap-3.5">
          <button
            onClick={() => onChangeView('topics')}
            className="flex flex-col justify-between rounded-3xl border border-app-warm-border bg-app-surface p-5 text-left hover:border-app-crimson/50 transition active:scale-[0.98]"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-50 text-app-crimson">
                <Compass className="h-5.5 w-5.5" />
              </div>
            </div>
            <div className="mt-4">
              <div className="font-bold text-lg text-app-ink">生活专题</div>
              <div className="mt-0.5 text-xs sm:text-sm text-app-secondary">12 个高频场景</div>
            </div>
          </button>

          <button
            onClick={onOpenQuizSetup}
            className="flex flex-col justify-between rounded-3xl border border-app-warm-border bg-app-surface p-5 text-left hover:border-app-lapis/50 transition active:scale-[0.98]"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-50 text-app-lapis">
                <GraduationCap className="h-5.5 w-5.5" />
              </div>
            </div>
            <div className="mt-4">
              <div className="font-bold text-lg text-app-ink">互动测验</div>
              <div className="mt-0.5 text-xs sm:text-sm text-app-secondary">4 种题型自测</div>
            </div>
          </button>
        </div>

        {/* Bottom Anchor Strip: Continue Last Study (or Clean Personal Quick Summary) */}
        {canResumeLast && lastStudy ? (
          <button
            onClick={onResumeLastStudy}
            className="home-resume shrink-0 flex items-center gap-2.5 rounded-2xl border border-app-warm-border bg-app-surface px-4 py-3.5 text-left hover:border-app-lapis/50 transition active:scale-[0.99]"
          >
            <div className="home-resume-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <History className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-app-secondary">继续上次学习</div>
              <div className="font-bold text-sm sm:text-base text-app-ink truncate">
                {lastStudy.title}
              </div>
            </div>
            {resumePosition && (
              <span className="shrink-0 text-right text-xs font-semibold text-app-lapis">
                <span className="block font-mono">{resumePosition.label}</span>
                {resumePosition.pending > 0 && <span>待重练 {resumePosition.pending}</span>}
              </span>
            )}
            <ChevronRight className="h-4 w-4 shrink-0 text-app-lapis" />
          </button>
        ) : (
          <div className="home-quick shrink-0 grid grid-cols-3 gap-2 rounded-2xl border border-app-warm-border bg-app-surface px-3 py-3 text-center">
            <button
              type="button"
              onClick={() => onJumpToMe('notebook')}
              className="rounded-xl py-1 hover:bg-app-canvas transition"
            >
              <div className="text-base font-bold text-app-ink">{progress.bookmarks.length}</div>
              <div className="text-xs text-app-secondary">生词本</div>
            </button>
            <button
              type="button"
              onClick={() => onJumpToMe('wrong')}
              className="rounded-xl py-1 border-x border-app-subtle-border hover:bg-app-canvas transition"
            >
              <div className="text-base font-bold text-app-crimson">{progress.wrongIds.length}</div>
              <div className="text-xs text-app-secondary">错题本</div>
            </button>
            <button
              type="button"
              onClick={() => onJumpToMe('notes')}
              className="rounded-xl py-1 hover:bg-app-canvas transition"
            >
              <div className="text-base font-bold text-app-lapis">{noteCount}</div>
              <div className="text-xs text-app-secondary">笔记</div>
            </button>
          </div>
        )}
      </div>
    );
  }

  // ==================== VIEW 2A: 1-12 STAGE LADDER ====================
  if (view === 'stages') {
    const ladderTotal = coreWords.length + advancedWords.length;
    const ladderLearned = calcProgress([...coreWords, ...advancedWords]).learned;

    return (
      <div className="flex-1 w-full min-w-0 mx-auto max-w-2xl flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => onChangeView('home')}
            className="inline-flex items-center gap-1 rounded-xl border border-app-warm-border bg-app-surface px-3 py-2 text-xs font-medium text-app-secondary hover:bg-app-subtle"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回首页
          </button>
          <h2 className="text-base font-bold text-app-ink">切换学习阶段</h2>
          <span className="font-mono text-xs text-app-secondary whitespace-nowrap">
            {ladderLearned}/{ladderTotal}
          </span>
        </div>

        <div className="grid grid-cols-2 rounded-2xl border border-app-warm-border bg-app-surface p-1 text-sm font-medium">
          {[
            { id: 'core' as StageTab, label: '入门 1–6 阶' },
            { id: 'advanced' as StageTab, label: '进阶 7–12 阶' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => onChangeStageTab(t.id)}
              className={`rounded-xl py-2.5 transition ${
                stageTab === t.id ? 'bg-app-action-ink text-white' : 'text-app-secondary hover:bg-app-canvas'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {STAGE_METAS.filter((m) => m.group === stageTab).map((m) => {
            const list = wordsByStage.get(m.stage) ?? [];
            const st = calcProgress(list);
            const isCurrent = activeStage === m.stage;
            return (
              <button
                key={m.stage}
                onClick={() => {
                  onSelectActiveStage(m.stage);
                  onChangeDetailOrigin('stages');
                  onChangeDetailKind('stage');
                  onChangeDetailStage(m.stage);
                  onChangeUnitIdx(0);
                  onChangeListPage(0);
                  onChangeView('detail');
                }}
                className={`rounded-2xl border p-4 text-left transition ${
                  isCurrent
                    ? 'border-app-crimson bg-red-50/30 shadow-xs'
                    : 'border-app-warm-border bg-app-surface hover:bg-app-canvas'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-base text-app-ink">{m.title}</span>
                  <span className="shrink-0 rounded-md bg-app-subtle px-2 py-0.5 text-xs font-medium text-app-secondary">
                    {list.length} 词
                  </span>
                </div>
                <div className="mt-1 text-sm text-app-secondary">{m.subtitle}</div>
                <div className="mt-2.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-app-track">
                    <div
                      className={`h-full rounded-full ${stageTab === 'core' ? 'bg-app-action-crimson' : 'bg-app-action-lapis'}`}
                      style={{ width: `${st.pct}%` }}
                    />
                  </div>
                  <span className="font-mono text-xs text-app-secondary">
                    {st.learned}/{list.length}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== VIEW 2B: INDEPENDENT LIFE TOPICS ====================
  if (view === 'topics') {
    return (
      <div className="flex-1 w-full min-w-0 mx-auto max-w-2xl flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => onChangeView('home')}
            className="inline-flex items-center gap-1 rounded-xl border border-app-warm-border bg-app-surface px-3 py-2 text-xs font-medium text-app-secondary hover:bg-app-subtle"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回首页
          </button>
          <h2 className="text-base font-bold text-app-ink">生活专题</h2>
          <span className="w-16" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 content-start">
          {CORE_TOPICS.map((t) => {
            const list = wordsByTopic.get(t.key) ?? [];
            const st = calcProgress(list);
            return (
              <button
                key={t.key}
                onClick={() => {
                  onChangeDetailOrigin('topics');
                  onChangeDetailKind('topic');
                  onChangeDetailTopic(t.key);
                  onChangeUnitIdx(0);
                  onChangeListPage(0);
                  onChangeView('detail');
                }}
                className="rounded-2xl border border-app-warm-border bg-app-surface p-4 text-left hover:border-app-crimson/50 transition"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xl">{t.icon}</span>
                  <span className="font-mono text-xs text-app-secondary">
                    {st.learned}/{list.length}
                  </span>
                </div>
                <div className="mt-2 font-bold text-base text-app-ink">{t.key}</div>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-app-track">
                  <div className="h-full rounded-full bg-app-action-crimson" style={{ width: `${st.pct}%` }} />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== VIEW 3: STAGE / TOPIC UNIT & PAGINATED LIST ====================
  const isStage = detailKind === 'stage';
  const stageMeta = STAGE_METAS.find((m) => m.stage === detailStage) ?? STAGE_METAS[0];
  const detailWords = isStage ? wordsByStage.get(detailStage) ?? [] : wordsByTopic.get(detailTopic) ?? [];
  const units: VocabWord[][] = [];
  for (let i = 0; i < detailWords.length; i += UNIT_SIZE) {
    units.push(detailWords.slice(i, i + UNIT_SIZE));
  }
  const safeUnitIdx = Math.min(unitIdx, Math.max(0, units.length - 1));
  const unitWords = units[safeUnitIdx] ?? [];
  const unitUnlearned = unitWords.filter((w) => !isWordStudied(progress.srs[wordKey(w)]));

  const totalPages = Math.max(1, Math.ceil(unitWords.length / LIST_PAGE_SIZE));
  const safePage = Math.min(listPage, totalPages - 1);
  const pageSlice = unitWords.slice(safePage * LIST_PAGE_SIZE, (safePage + 1) * LIST_PAGE_SIZE);
  const headerTitle = isStage ? stageMeta.title : `专题 · ${detailTopic}`;
  const backLabel =
    detailOrigin === 'home' ? '首页' : detailOrigin === 'stages' ? '阶段列表' : '专题列表';

  return (
    <div className="w-full min-w-0 mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={() => onChangeView(detailOrigin)}
          className="inline-flex items-center gap-1 rounded-xl border border-app-warm-border bg-app-surface px-3 py-2 text-xs font-medium text-app-secondary hover:bg-app-subtle shrink-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {backLabel}
        </button>
        <div className="truncate text-base font-bold text-app-ink">{headerTitle}</div>
        {detailOrigin !== 'home' ? (
          <button
            onClick={() => onChangeView('home')}
            className="rounded-xl px-2.5 py-2 text-xs font-medium text-app-lapis hover:bg-sky-50 shrink-0"
          >
            首页
          </button>
        ) : (
          <span className="w-12 shrink-0" />
        )}
      </div>

      <div className="rounded-3xl border border-app-warm-border bg-app-surface p-4 space-y-3.5">
        {units.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {units.map((u, ui) => {
              const done = u.filter((w) => isWordStudied(progress.srs[wordKey(w)])).length;
              const allDone = done === u.length && u.length > 0;
              return (
                <button
                  key={ui}
                  onClick={() => {
                    onChangeUnitIdx(ui);
                    onChangeListPage(0);
                  }}
                  className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                    safeUnitIdx === ui
                      ? 'border-app-ink bg-app-action-ink text-white'
                      : allDone
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-app-warm-border bg-app-canvas text-app-secondary'
                  }`}
                >
                  {allDone && <CheckCircle2 className="h-3 w-3" />}
                  第{ui + 1}单元
                  <span className="font-mono text-[11px] opacity-80">
                    {done}/{u.length}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={() =>
              onStartStudy(
                `${headerTitle} · 第${safeUnitIdx + 1}单元`,
                unitUnlearned.length > 0 ? unitUnlearned : unitWords,
                isStage
                  ? { title: `${headerTitle} · 第${safeUnitIdx + 1}单元`, kind: 'stage', stage: detailStage, unitIdx: safeUnitIdx }
                  : { title: `${headerTitle} · 第${safeUnitIdx + 1}单元`, kind: 'topic', topic: detailTopic, unitIdx: safeUnitIdx }
              )
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-app-action-crimson py-3 px-3 text-sm font-semibold text-white hover:bg-app-action-crimson-hover"
          >
            <Play className="h-4 w-4" />
            {unitUnlearned.length > 0 && unitUnlearned.length < unitWords.length
              ? `继续未学 (${unitUnlearned.length})`
              : `背本单元 (${unitWords.length} 词)`}
          </button>
          <button
            onClick={() => onStartQuiz(`${headerTitle} · 第${safeUnitIdx + 1}单元`, unitWords)}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-app-warm-border bg-app-canvas py-3 px-3 text-sm font-semibold text-app-ink hover:bg-app-subtle"
          >
            <GraduationCap className="h-4 w-4" />
            测验本单元
          </button>
        </div>

        <div className="divide-y divide-app-subtle-border">
          {pageSlice.map((w) => {
            const k = wordKey(w);
            const rec = progress.srs[k];
            const studied = isWordStudied(rec);
            const due = isWordDue(rec, now);
            return (
              <div
                key={w.id}
                onClick={() => onInspectWord(w)}
                className="flex items-center justify-between gap-3 py-3 cursor-pointer hover:bg-app-canvas/70 rounded-xl px-2 -mx-2 transition"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <span className="font-tibetan text-2xl font-medium text-app-ink">{w.tibetan}</span>
                    <span className="font-mono text-sm font-semibold text-app-crimson">
                      {getDisplayZhou(w)}
                    </span>
                    {progress.showWylieByDefault && w.wylie && (
                      <span className="font-mono text-xs text-app-lapis/80">{w.wylie}</span>
                    )}
                  </div>
                  <div className="text-sm sm:text-base text-app-secondary truncate">{w.zh}</div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                    !studied
                      ? due
                        ? 'bg-red-100 text-app-crimson'
                        : 'bg-app-subtle text-app-secondary'
                      : rec?.state === 'mastered'
                      ? 'bg-emerald-100 text-emerald-800'
                      : due
                      ? 'bg-red-100 text-app-crimson'
                      : 'bg-sky-100 text-app-lapis'
                  }`}
                >
                  {!studied
                    ? due
                      ? '待复习'
                      : '未学'
                    : rec?.state === 'mastered'
                    ? '已掌握'
                    : due
                    ? '待复习'
                    : '已学'}
                </span>
              </div>
            );
          })}
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-2.5 border-t border-app-subtle-border text-xs">
            <button
              disabled={safePage === 0}
              onClick={() => {
                onChangeListPage(Math.max(0, safePage - 1));
                onScrollTop(true);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-app-warm-border px-3 py-2 font-medium text-app-secondary disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              上一页
            </button>
            <span className="font-mono text-sm text-app-secondary">
              {safePage + 1} / {totalPages}
            </span>
            <button
              disabled={safePage + 1 >= totalPages}
              onClick={() => {
                onChangeListPage(Math.min(totalPages - 1, safePage + 1));
                onScrollTop(true);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-app-warm-border px-3 py-2 font-medium text-app-secondary disabled:opacity-40"
            >
              下一页
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
