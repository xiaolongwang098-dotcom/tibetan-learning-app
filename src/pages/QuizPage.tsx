import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  RotateCcw,
  Trophy,
  AlertCircle,
  ArrowRight,
  Keyboard,
  ArrowLeft,
} from 'lucide-react';
import { PersistedProgress, VocabWord } from '../types';
import { STAGE_METAS } from '../data/phoneticsData';
import { getDisplayZhou } from '../lib/tibetanEngine';
import { isWordStudied, wordKey } from '../lib/srs';

type QuizMode = 'tb2zh' | 'zh2tb' | 'phonetics' | 'wylie';

interface ActiveQuizSpec {
  title: string;
  targetPool: VocabWord[];
  distractorPool: VocabWord[];
  isWrongBook?: boolean;
}

interface Props {
  coreWords: VocabWord[];
  advancedWords: VocabWord[];
  readerWords: VocabWord[];
  progress: PersistedProgress;
  initialSession?: { title: string; words: VocabWord[]; isWrongBook?: boolean } | null;
  onPushBackStep?: (id: string, onBack: () => void) => void;
  onPopBackStep?: (id: string) => void;
  onClearInitial: () => void;
  onRecordWrong: (wKey: string, isWrong: boolean) => void;
  onExitQuiz?: () => void;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const QuizPage: React.FC<Props> = ({
  coreWords,
  advancedWords,
  readerWords,
  progress,
  initialSession,
  onPushBackStep,
  onPopBackStep,
  onClearInitial,
  onRecordWrong,
  onExitQuiz,
}) => {
  const [quizMode, setQuizMode] = useState<QuizMode>('tb2zh');
  const [sourceKey, setSourceKey] = useState<string>('stage-1');
  const [questionCount, setQuestionCount] = useState<number>(12);
  const [emptyNotice, setEmptyNotice] = useState<string>('');

  const [activeSpec, setActiveSpec] = useState<ActiveQuizSpec | null>(null);
  const [questions, setQuestions] = useState<VocabWord[]>([]);
  const [qIdx, setQIdx] = useState(0);
  const [wrongTriedOpts, setWrongTriedOpts] = useState<string[]>([]);
  const [solved, setSolved] = useState(false);
  const [wylieInput, setWylieInput] = useState('');
  const [wylieChecked, setWylieChecked] = useState<boolean | null>(null);
  const wylieInputRef = useRef<HTMLInputElement>(null);
  const [score, setScore] = useState(0);
  const [missed, setMissed] = useState<VocabWord[]>([]);
  const [recentCleanKeys, setRecentCleanKeys] = useState<Set<string>>(() => new Set());
  const [done, setDone] = useState(false);

  const allUniqueMap = useMemo(() => {
    const map = new Map<string, VocabWord>();
    for (const w of [...coreWords, ...advancedWords, ...progress.customWords, ...readerWords]) {
      const k = wordKey(w);
      if (k && !map.has(k)) map.set(k, w);
    }
    return map;
  }, [coreWords, advancedWords, readerWords, progress.customWords]);

  const wrongWords = useMemo(() => {
    return progress.wrongIds
      .map((k) => allUniqueMap.get(k))
      .filter((x): x is VocabWord => Boolean(x));
  }, [allUniqueMap, progress.wrongIds]);

  const learnedWords = useMemo(() => {
    return Object.entries(progress.srs)
      .filter(([, rec]) => isWordStudied(rec))
      .map(([k]) => allUniqueMap.get(k))
      .filter((x): x is VocabWord => Boolean(x));
  }, [allUniqueMap, progress.srs]);

  const launchSpec = (
    spec: ActiveQuizSpec,
    mode: QuizMode,
    maxCount: number,
    avoidKeys?: Set<string>
  ) => {
    let validPool = spec.targetPool.filter(
      (w) => !progress.overrides[wordKey(w)]?.hidden && !w.tibetan.includes('…')
    );
    if (mode === 'wylie') {
      validPool = validPool.filter((w) => Boolean(w.wylie && w.wylie.trim()));
    } else if (mode === 'phonetics') {
      validPool = validPool.filter((w) => /[a-z]/i.test(getDisplayZhou(w)));
    }

    const dedup: VocabWord[] = [];
    const seen = new Set<string>();
    for (const w of validPool) {
      const k = wordKey(w);
      if (!seen.has(k)) {
        seen.add(k);
        dedup.push(w);
      }
    }

    if (dedup.length === 0) {
      setEmptyNotice('当前范围内暂无可用词条，请切换范围或题型。');
      return;
    }

    // Prefer fresh unquizzed words when replaying a larger deck
    let pickPool = dedup;
    if (avoidKeys && avoidKeys.size > 0) {
      const fresh = dedup.filter((w) => !avoidKeys.has(wordKey(w)));
      if (fresh.length > 0) {
        pickPool = [...shuffle(fresh), ...shuffle(dedup.filter((w) => avoidKeys.has(wordKey(w))))];
      } else {
        pickPool = shuffle(dedup);
      }
    } else {
      pickPool = shuffle(dedup);
    }

    setEmptyNotice('');
    setActiveSpec({
      title: spec.title,
      targetPool: dedup,
      distractorPool: spec.distractorPool.length >= 12 ? spec.distractorPool : coreWords,
      isWrongBook: spec.isWrongBook,
    });
    setQuestions(pickPool.slice(0, Math.min(maxCount, dedup.length)));
    setQIdx(0);
    setWrongTriedOpts([]);
    setSolved(false);
    setWylieInput('');
    setWylieChecked(null);
    setScore(0);
    setMissed([]);
    setRecentCleanKeys(new Set());
    setDone(false);
    if (!initialSession) {
      onPushBackStep?.('quiz-round', () => {
        setQuestions([]);
        setActiveSpec(null);
        setDone(false);
        onClearInitial();
      });
    }
  };

  useEffect(() => {
    if (!initialSession || !initialSession.words.length) return;
    launchSpec(
      {
        title: initialSession.title,
        targetPool: initialSession.words,
        distractorPool: initialSession.words.length >= 12 ? initialSession.words : coreWords,
        isWrongBook: initialSession.isWrongBook,
      },
      quizMode,
      12
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSession]);

  const startFromConfig = () => {
    if (sourceKey === 'learned') {
      launchSpec(
        { title: '已学词库测验', targetPool: learnedWords, distractorPool: learnedWords },
        quizMode,
        questionCount
      );
    } else if (sourceKey === 'wrong') {
      launchSpec(
        { title: '错题本测验', targetPool: wrongWords, distractorPool: coreWords, isWrongBook: true },
        quizMode,
        questionCount
      );
    } else if (sourceKey.startsWith('stage-')) {
      const st = Number(sourceKey.replace('stage-', ''));
      const pool = [...coreWords, ...advancedWords].filter((w) => w.stage === st);
      const meta = STAGE_METAS.find((m) => m.stage === st);
      launchSpec(
        { title: meta ? `${meta.title}` : `第 ${st} 阶`, targetPool: pool, distractorPool: pool },
        quizMode,
        questionCount
      );
    } else if (sourceKey === 'reader-all') {
      launchSpec(
        { title: '阅读词汇测验', targetPool: readerWords, distractorPool: readerWords },
        quizMode,
        questionCount
      );
    }
  };

  const replayCurrentSpec = () => {
    if (!activeSpec) {
      startFromConfig();
      return;
    }
    // For wrong-book quizzes, strictly pull live remaining wrongWords (never re-quiz cleared words!)
    if (activeSpec.isWrongBook) {
      if (wrongWords.length === 0) return;
      launchSpec(
        {
          title: activeSpec.title,
          targetPool: wrongWords,
          distractorPool: coreWords,
          isWrongBook: true,
        },
        quizMode,
        Math.min(questionCount, wrongWords.length)
      );
      return;
    }
    launchSpec(activeSpec, quizMode, Math.max(questionCount, questions.length), recentCleanKeys);
  };

  const current = questions[qIdx];
  const canEnterWylie = quizMode === 'wylie' && Boolean(current) && !done && wylieChecked === null;

  useLayoutEffect(() => {
    const input = wylieInputRef.current;
    if (!canEnterWylie || !input) return;
    input.focus({ preventScroll: true });
    if (document.activeElement !== input) return;
    window.BodyigNative?.setQuizKeyboardVisible?.(true);

    const revealInput = () => {
      if (document.activeElement === input) input.scrollIntoView({ block: 'nearest' });
    };
    const frame = window.requestAnimationFrame(revealInput);
    const viewport = window.visualViewport;
    viewport?.addEventListener('resize', revealInput);
    window.addEventListener('resize', revealInput);
    return () => {
      window.cancelAnimationFrame(frame);
      viewport?.removeEventListener('resize', revealInput);
      window.removeEventListener('resize', revealInput);
      window.BodyigNative?.setQuizKeyboardVisible?.(false);
    };
  }, [canEnterWylie, qIdx, questions]);

  const options = useMemo(() => {
    if (!current || quizMode === 'wylie') return [];
    const getVal = (w: VocabWord) =>
      quizMode === 'tb2zh'
        ? w.zh
        : quizMode === 'zh2tb'
        ? w.tibetan
        : getDisplayZhou(w);

    const curKey = wordKey(current);
    const distractors: VocabWord[] = [];
    const seen = new Set<string>([getVal(current)]);
    const seenKeys = new Set([curKey]);
    const dPool = activeSpec?.distractorPool ?? coreWords;
    const candidates = shuffle([...dPool, ...(dPool.length < 20 ? coreWords : [])]);

    for (const c of candidates) {
      const key = wordKey(c);
      if (seenKeys.has(key)) continue;
      const val = getVal(c);
      if (!val || seen.has(val)) continue;
      if (quizMode === 'phonetics' && !/[a-z]/i.test(val)) continue;
      seen.add(val);
      seenKeys.add(key);
      distractors.push(c);
      if (distractors.length === 3) break;
    }
    return shuffle([current, ...distractors]);
  }, [current, quizMode, activeSpec, coreWords]);

  // Retry-until-correct: wrong choices turn red & disable while letting the learner keep trying!
  const handleChooseOption = (opt: VocabWord) => {
    if (solved || !current) return;
    const optKey = wordKey(opt);
    if (wrongTriedOpts.includes(optKey)) return;

    const curKey = wordKey(current);
    const isRight = optKey === curKey;

    if (isRight) {
      setSolved(true);
      if (wrongTriedOpts.length === 0) {
        setScore((s) => s + 1);
        setRecentCleanKeys((prev) => new Set(prev).add(curKey));
        onRecordWrong(curKey, false);
      }
    } else {
      if (wrongTriedOpts.length === 0) {
        setMissed((m) => [...m, current]);
        onRecordWrong(curKey, true);
      }
      setWrongTriedOpts((prev) => [...prev, optKey]);
    }
  };

  const handleCheckWylie = (e: React.FormEvent) => {
    e.preventDefault();
    if (!current || wylieChecked !== null || !wylieInput.trim()) return;
    const curKey = wordKey(current);
    const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
    const ok = norm(wylieInput) === norm(current.wylie);
    setWylieChecked(ok);
    if (ok) {
      setScore((s) => s + 1);
      setRecentCleanKeys((prev) => new Set(prev).add(curKey));
      onRecordWrong(curKey, false);
    } else {
      setMissed((m) => [...m, current]);
      onRecordWrong(curKey, true);
    }
  };

  const handleNext = () => {
    setWrongTriedOpts([]);
    setSolved(false);
    setWylieInput('');
    setWylieChecked(null);
    if (qIdx + 1 >= questions.length) {
      setDone(true);
    } else {
      setQIdx((i) => i + 1);
    }
  };

  const resetToSetup = () => {
    setQuestions([]);
    setActiveSpec(null);
    setDone(false);
    onClearInitial();
    onPopBackStep?.('quiz-round');
  };

  // ==================== SETUP SCREEN ====================
  if (!questions.length) {
    return (
      <div className="flex-1 w-full min-w-0 mx-auto max-w-2xl flex flex-col gap-3.5">
        <div className="flex-1 flex flex-col justify-between rounded-3xl border border-app-warm-border bg-app-surface p-4 sm:p-6 shadow-xs gap-5">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2">
              {onExitQuiz ? (
                <button
                  onClick={onExitQuiz}
                  className="inline-flex items-center gap-1 rounded-xl border border-app-warm-border bg-app-canvas px-3 py-1.5 text-xs font-medium text-app-secondary hover:bg-app-subtle"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  返回
                </button>
              ) : (
                <span />
              )}
              <h1 className="text-lg sm:text-xl font-bold text-app-ink">互动测验</h1>
              <span className="w-12" />
            </div>

            <div>
              <div className="mb-2 text-sm font-semibold text-app-secondary">题型</div>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { id: 'tb2zh' as QuizMode, title: '看藏选义' },
                  { id: 'zh2tb' as QuizMode, title: '看义选藏' },
                  { id: 'phonetics' as QuizMode, title: '周氏读音辨析' },
                  { id: 'wylie' as QuizMode, title: '威利拼写' },
                ].map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setQuizMode(m.id)}
                    className={`rounded-2xl border py-3.5 px-3 text-center text-base font-semibold transition ${
                      quizMode === m.id
                        ? 'border-app-crimson bg-red-50/50 text-app-crimson'
                        : 'border-app-warm-border bg-app-canvas/60 text-app-ink hover:bg-app-canvas'
                    }`}
                  >
                    {m.title}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 text-sm font-semibold text-app-secondary">出题范围</div>
              <div className="flex flex-wrap gap-2">
                {STAGE_METAS.map((m) => (
                  <button
                    key={m.stage}
                    onClick={() => setSourceKey(`stage-${m.stage}`)}
                    className={`rounded-xl border px-3 py-2 text-xs sm:text-sm font-medium transition ${
                      sourceKey === `stage-${m.stage}`
                        ? 'border-app-ink bg-app-action-ink text-white'
                        : 'border-app-warm-border bg-app-canvas text-app-secondary'
                    }`}
                  >
                    第{m.stage}阶
                  </button>
                ))}
                <button
                  onClick={() => setSourceKey('learned')}
                  disabled={learnedWords.length < 1}
                  className={`rounded-xl border px-3 py-2 text-xs sm:text-sm font-medium transition disabled:opacity-45 ${
                    sourceKey === 'learned'
                      ? 'border-app-lapis bg-app-action-lapis text-white'
                      : 'border-sky-200 bg-sky-50 text-app-lapis'
                  }`}
                >
                  已学 ({learnedWords.length})
                </button>
                <button
                  onClick={() => setSourceKey('wrong')}
                  disabled={wrongWords.length < 1}
                  className={`rounded-xl border px-3 py-2 text-xs sm:text-sm font-medium transition disabled:opacity-45 ${
                    sourceKey === 'wrong'
                      ? 'border-app-crimson bg-app-action-crimson text-white'
                      : 'border-red-200 bg-red-50 text-app-crimson'
                  }`}
                >
                  错题本 ({wrongWords.length})
                </button>
                <button
                  onClick={() => setSourceKey('reader-all')}
                  className={`rounded-xl border px-3 py-2 text-xs sm:text-sm font-medium transition ${
                    sourceKey === 'reader-all'
                      ? 'border-app-action-amber bg-app-action-amber text-white'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  阅读入门
                </button>
              </div>
            </div>

            {emptyNotice && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
                {emptyNotice}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-app-subtle-border pt-4">
            <div className="flex items-center gap-1.5 text-sm text-app-secondary">
              <span>题量</span>
              {[8, 12, 20].map((n) => (
                <button
                  key={n}
                  onClick={() => setQuestionCount(n)}
                  className={`rounded-xl px-3 py-1.5 text-sm font-semibold ${
                    questionCount === n ? 'bg-app-action-ink text-white' : 'bg-app-subtle text-app-secondary'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
            <button
              onClick={startFromConfig}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-app-action-crimson px-6 py-3.5 text-base font-semibold text-white shadow-xs hover:bg-app-action-crimson-hover"
            >
              开始测验
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {wrongWords.length > 0 && (
          <div className="flex items-center justify-between rounded-2xl border border-red-200/80 bg-app-surface px-4 py-3.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-app-crimson">
              <AlertCircle className="h-4 w-4" />
              错题本 · {wrongWords.length} 词
            </div>
            <button
              onClick={() =>
                launchSpec(
                  { title: '错题本专项测验', targetPool: wrongWords, distractorPool: coreWords, isWrongBook: true },
                  quizMode,
                  Math.min(12, wrongWords.length)
                )
              }
              className="rounded-xl bg-app-action-crimson px-4 py-2 text-xs font-semibold text-white"
            >
              立即重练
            </button>
          </div>
        )}
      </div>
    );
  }

  // ==================== RESULT SCREEN ====================
  if (done || !current) {
    const pct = Math.round((score / Math.max(1, questions.length)) * 100);
    const wrongBookCleared = Boolean(activeSpec?.isWrongBook && wrongWords.length === 0);

    return (
      <div className="w-full mx-auto max-w-xl py-4">
        <div className="rounded-3xl border border-app-warm-border bg-app-surface p-6 sm:p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Trophy className="h-8 w-8" />
          </div>
          <h2 className="text-2xl font-bold text-app-ink">
            {wrongBookCleared ? '错题已全部清空！' : `一次答对率 ${pct}%`}
          </h2>
          <p className="mt-1 text-sm text-app-secondary">
            {activeSpec?.title} · 一次答对 {score} / {questions.length}
          </p>

          {missed.length > 0 && (
            <div className="mt-5 rounded-2xl border border-red-100 bg-red-50/50 p-4 text-left space-y-2">
              <div className="text-sm font-semibold text-app-crimson">本轮失误词（已留在错题本）</div>
              {missed.map((w) => (
                <div
                  key={wordKey(w)}
                  className="flex items-center justify-between gap-2 text-sm border-b border-red-100/80 pb-1.5 last:border-0"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-tibetan text-2xl text-app-ink">{w.tibetan}</span>
                    <span className="font-mono font-semibold text-app-crimson">{getDisplayZhou(w)}</span>
                  </div>
                  <span className="font-medium text-app-ink shrink-0">{w.zh}</span>
                </div>
              ))}
            </div>
          )}

          <div className="mt-6 flex items-center justify-center gap-3">
            {!wrongBookCleared && (
              <button
                onClick={replayCurrentSpec}
                className="inline-flex items-center gap-1.5 rounded-xl border border-app-warm-border bg-app-surface px-4 py-2.5 text-sm font-medium text-app-secondary hover:bg-app-canvas"
              >
                <RotateCcw className="h-4 w-4" />
                {activeSpec?.isWrongBook ? `重测剩余错题 (${wrongWords.length})` : '再测一组'}
              </button>
            )}
            <button
              onClick={onExitQuiz ?? resetToSetup}
              className="rounded-xl bg-app-action-crimson px-6 py-2.5 text-sm font-semibold text-white hover:bg-app-action-crimson-hover"
            >
              返回
            </button>
          </div>
        </div>
      </div>
    );
  }

  const finishedQuestion = solved || wylieChecked !== null;

  return (
    <div className="w-full min-w-0 mx-auto max-w-2xl space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={() => {
            if (initialSession && onExitQuiz) onExitQuiz();
            else resetToSetup();
          }}
          className="shrink-0 inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-app-warm-border bg-app-surface px-3 py-1.5 text-xs font-medium text-app-secondary hover:bg-app-subtle"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          返回
        </button>
        <div className="flex min-w-0 flex-1 items-center gap-2 text-app-secondary">
          <span className="min-w-0 flex-1 truncate text-sm font-medium" title={activeSpec?.title}>
            {activeSpec?.title}
          </span>
          <span className="shrink-0 whitespace-nowrap text-xs tabular-nums">
            {qIdx + 1}/{questions.length} · 得分 {score}
          </span>
        </div>
      </div>

      <div className="rounded-3xl border border-app-warm-border bg-app-surface p-5 sm:p-6 shadow-sm">
        <div className={`text-center pb-5 border-b border-app-subtle-border ${quizMode === 'wylie' ? 'quiz-wylie-prompt' : ''}`}>
          <div className="text-sm text-app-secondary mb-2">
            {quizMode === 'tb2zh' && '选择正确的中文释义'}
            {quizMode === 'zh2tb' && '选择对应的藏文单词'}
            {quizMode === 'phonetics' && '选择正确的周氏拼音'}
            {quizMode === 'wylie' && '输入威利转写（Wylie）'}
          </div>

          {quizMode === 'zh2tb' ? (
            <div className="text-3xl sm:text-4xl font-bold text-app-ink py-2">{current.zh}</div>
          ) : (
            <div lang="bo" className="tibetan-display wrap-anywhere text-5xl sm:text-6xl font-medium text-app-ink">
              {current.tibetan}
            </div>
          )}

          {!finishedQuestion && wrongTriedOpts.length > 0 && (
            <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-red-50 px-3 py-1 text-xs font-medium text-app-crimson">
              <XCircle className="h-3.5 w-3.5" />
              不对，请继续选择正确答案
            </div>
          )}
        </div>

        {quizMode === 'wylie' ? (
          <form onSubmit={handleCheckWylie} className="mt-5 space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Keyboard className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-app-secondary" />
                <input
                  ref={wylieInputRef}
                  type="text"
                  lang="en"
                  inputMode="text"
                  enterKeyHint="done"
                  autoCapitalize="none"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-label="输入威利转写"
                  value={wylieInput}
                  disabled={wylieChecked !== null}
                  onChange={(e) => setWylieInput(e.target.value)}
                  placeholder="例如：bkra shis"
                  className="quiz-wylie-input w-full rounded-2xl border border-app-warm-border bg-app-canvas pl-10 pr-4 py-3 font-mono text-base focus:border-app-crimson focus:bg-app-surface focus:outline-none"
                />
              </div>
              {wylieChecked === null && (
                <button
                  type="submit"
                  disabled={!wylieInput.trim()}
                  className="shrink-0 rounded-2xl bg-app-action-crimson px-5 py-3 text-base font-semibold text-white disabled:opacity-55"
                >
                  提交
                </button>
              )}
            </div>
            {wylieChecked !== null && (
              <div
                className={`rounded-2xl p-3.5 text-sm sm:text-base flex items-center justify-between gap-2 ${
                  wylieChecked
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-red-50 text-app-crimson border border-red-200'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  {wylieChecked ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                  {wylieChecked ? '拼写正确' : `答案：${current.wylie}`}
                </span>
                <span className="text-sm text-app-secondary">{current.zh}</span>
              </div>
            )}
          </form>
        ) : (
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {options.map((opt) => {
              const optKey = wordKey(opt);
              const isRight = optKey === wordKey(current);
              const isWrongTried = wrongTriedOpts.includes(optKey);

              let cls =
                'border-app-warm-border bg-app-canvas/60 hover:border-app-crimson/50 hover:bg-app-surface text-app-ink';
              if (solved) {
                if (isRight) cls = 'border-emerald-500 bg-emerald-50 text-emerald-900';
                else if (isWrongTried) cls = 'border-red-300 bg-red-50/70 text-app-crimson/80 line-through';
                else cls = 'border-app-warm-border bg-app-canvas/40 text-app-secondary/55';
              } else if (isWrongTried) {
                cls = 'border-red-300 bg-red-50 text-app-crimson line-through opacity-75';
              }

              return (
                <button
                  key={optKey}
                  disabled={solved || isWrongTried}
                  onClick={() => handleChooseOption(opt)}
                  className={`rounded-2xl border p-4 text-center transition active:scale-[0.98] ${cls}`}
                >
                  {quizMode === 'zh2tb' ? (
                    <div className="font-tibetan text-3xl sm:text-4xl">{opt.tibetan}</div>
                  ) : quizMode === 'phonetics' ? (
                    <div className="font-mono text-xl font-bold">{getDisplayZhou(opt)}</div>
                  ) : (
                    <div className="text-lg font-semibold">{opt.zh}</div>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {finishedQuestion && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-app-subtle-border pt-4">
            <div className="text-sm sm:text-base text-app-secondary">
              <span className="font-bold text-app-ink">{current.zh}</span> ·{' '}
              <span className="font-mono font-bold text-app-crimson">{getDisplayZhou(current)}</span>
              {(progress.showWylieByDefault || quizMode === 'wylie') && current.wylie && (
                <>
                  {' · '}
                  <span className="font-mono text-app-lapis">{current.wylie}</span>
                </>
              )}
            </div>
            <button
              onClick={handleNext}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-2xl bg-app-action-ink px-6 py-3 text-sm font-semibold text-white"
            >
              {qIdx + 1 >= questions.length ? '查看成绩' : '下一题'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
