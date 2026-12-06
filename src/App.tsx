import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Layers,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import {
  BackupSummary,
  DictTuple,
  FontSizeScale,
  LastStudyMeta,
  NoteConflict,
  NoteConflictStrategy,
  PersistedProgress,
  PreImportSnapshot,
  ReaderDataset,
  SrsRecord,
  StudyCheckpoint,
  UserOverride,
  VocabWord,
} from './types';
import {
  applyOverride,
  applyPendingLegacyResolution,
  clearPreImportSnapshot,
  findNoteConflicts,
  findPendingLegacyNoteConflicts,
  isWordDue,
  isWordStudied,
  LegacyIdMeta,
  loadPreImportSnapshot,
  loadProgress,
  mergeProgressData,
  migrateProgressToTibetanKeys,
  nextStudyDayStart,
  normalizeDailyGoal,
  normalizeSessionSize,
  parseBackupPayload,
  rateWord,
  savePreImportSnapshot,
  saveProgress,
  scheduleDueToday,
  sortDueWords,
  SrsRating,
  todayKey,
  wordKey,
} from './lib/srs';
import { LearnDetailOrigin, LearnPage, LearnSubView, StageTab } from './pages/LearnPage';
import { QuizPage } from './pages/QuizPage';
import {
  ReaderPage,
  readerEntryToVocab,
  ReaderSortMode,
  ReaderSourceFilter,
} from './pages/ReaderPage';
import { PhoneticsPage, PhoneticsRuleTab, PhoneticsToolTab } from './pages/PhoneticsPage';
import { DictionaryPage } from './pages/DictionaryPage';
import { dictTupleToVocab } from './lib/dictionary';
import { MePage, MeSubTab } from './pages/MePage';
import { StudySession } from './components/StudySession';
import { WordDetailSheet } from './components/WordDetailSheet';
import { buildLookupIndex } from './lib/exampleLookup';

// Clean 5-tab navigation: 背词 | 阅读 | 词典 | 拼读 | 我的
type NavTab = 'learn' | 'reader' | 'dictionary' | 'phonetics' | 'me';

const NAV_HOME_SCROLL_KEYS: Record<NavTab, string> = {
  learn: 'learn:home',
  reader: 'reader:chapters',
  dictionary: 'dictionary:0',
  phonetics: 'phonetics:lab',
  me: 'me:hub',
};

type BackAction =
  | { kind: 'tab' }
  | { kind: 'learnView'; prevView: LearnSubView }
  | { kind: 'readerChapter'; prevChapter: number | null }
  | { kind: 'meSubTab'; prevSubTab: MeSubTab }
  | { kind: 'closeWordDetail' }
  | { kind: 'closeDictDetail' }
  | { kind: 'closeStudy' }
  | { kind: 'closeQuiz' }
  | { kind: 'custom'; id: string; onBack: () => void | false };

const UNIT_SIZE = 20;

interface ActiveStudySession {
  id: number;
  title: string;
  words: VocabWord[];
  meta?: Omit<LastStudyMeta, 'updatedAt'>;
  initialCheckpoint?: StudyCheckpoint | null;
}

const FONT_PX_MAP: Record<FontSizeScale, string> = {
  normal: '15.5px',
  large: '16.5px',
  xlarge: '18px',
};

export default function App() {
  const [tab, setTab] = useState<NavTab>('learn');

  // Persisted Learn browsing state across tab switches
  const [learnView, setLearnView] = useState<LearnSubView>('home');
  const [learnDetailOrigin, setLearnDetailOrigin] = useState<LearnDetailOrigin>('home');
  const [learnStageTab, setLearnStageTab] = useState<StageTab>('core');
  const [learnDetailKind, setLearnDetailKind] = useState<'stage' | 'topic'>('stage');
  const [learnDetailStage, setLearnDetailStage] = useState<number>(1);
  const [learnDetailTopic, setLearnDetailTopic] = useState<string>('寒暄礼貌');
  const [learnUnitIdx, setLearnUnitIdx] = useState<number>(0);
  const [learnListPage, setLearnListPage] = useState<number>(0);

  // Persisted Reader browsing state across tab switches
  const [readerChapter, setReaderChapter] = useState<number | null>(null);
  const [readerPage, setReaderPage] = useState<number>(0);
  const [readerQuery, setReaderQuery] = useState<string>('');
  const [readerSourceFilter, setReaderSourceFilter] = useState<ReaderSourceFilter>('all');
  const [readerSortMode, setReaderSortMode] = useState<ReaderSortMode>('page');
  const readerBrowsing = useRef(new Map<number, {
    page: number;
    query: string;
    source: ReaderSourceFilter;
    sort: ReaderSortMode;
  }>());
  useLayoutEffect(() => {
    if (readerChapter === null) return;
    readerBrowsing.current.set(readerChapter, {
      page: readerPage,
      query: readerQuery,
      source: readerSourceFilter,
      sort: readerSortMode,
    });
  }, [readerChapter, readerPage, readerQuery, readerSourceFilter, readerSortMode]);

  // Persisted Dictionary browsing state across tab switches
  const [dictQuery, setDictQuery] = useState<string>('');
  const [dictSourceFilter, setDictSourceFilter] = useState<string>('all');
  const [dictLetterFilter, setDictLetterFilter] = useState<string>('');
  const [dictPageIdx, setDictPageIdx] = useState<number>(0);
  const [dictSelectedEntry, setDictSelectedEntry] = useState<DictTuple | null>(null);

  // Persisted Phonetics browsing state across tab switches
  const [phoneticsToolTab, setPhoneticsToolTab] = useState<PhoneticsToolTab>('lab');
  const [phoneticsLabInput, setPhoneticsLabInput] = useState<string>('བསྒྲུབས');
  const [phoneticsConsonant, setPhoneticsConsonant] = useState<string>('ཀ');
  const [phoneticsVowel, setPhoneticsVowel] = useState<string>('');
  const [phoneticsRuleTab, setPhoneticsRuleTab] = useState<PhoneticsRuleTab>('suffix');

  // Persisted Me browsing state
  const [meSubTab, setMeSubTab] = useState<MeSubTab>('hub');

  const [coreRaw, setCoreRaw] = useState<VocabWord[]>([]);
  const [advancedRaw, setAdvancedRaw] = useState<VocabWord[]>([]);
  const [readerData, setReaderData] = useState<ReaderDataset | null>(null);
  const [dictionary, setDictionary] = useState<DictTuple[] | null>(null);
  const [loadingCore, setLoadingCore] = useState(true);
  const [loadingDict, setLoadingDict] = useState(false);
  const [dictError, setDictError] = useState<string | null>(null);

  const [progress, setProgress] = useState<PersistedProgress>(() => loadProgress());
  const [studyDay, setStudyDay] = useState(todayKey);
  const progressRef = useRef<PersistedProgress>(progress);
  progressRef.current = progress;
  const [storageError, setStorageError] = useState(false);

  const [preImportSnapshot, setPreImportSnapshot] = useState<PreImportSnapshot | null>(() =>
    loadPreImportSnapshot()
  );
  const studySessionIdRef = useRef(1);
  const [studySession, setStudySession] = useState<ActiveStudySession | null>(null);
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizInitial, setQuizInitial] = useState<{
    title: string;
    words: VocabWord[];
    isWrongBook?: boolean;
  } | null>(null);
  const [detailWord, setDetailWord] = useState<VocabWord | null>(null);

  // Scroll container & per-view scroll position restoration
  const mainRef = useRef<HTMLElement | null>(null);
  const scrollMapRef = useRef<Record<string, number>>({});

  // Unified 1-to-1 user-activated navigation stack (matches window.history.state.depth on Web!)
  const isCapacitorNative = typeof window !== 'undefined' && Boolean(window.Capacitor);
  const navStackRef = useRef<BackAction[]>([]);
  const historyDepthRef = useRef<number>(0);

  // Refs to latest state for safe fallback inside popstate / Android Back
  const stateRef = useRef({
    tab,
    learnView,
    learnDetailOrigin,
    readerChapter,
    meSubTab,
    detailWord,
    dictSelectedEntry,
    studySession,
    quizOpen,
  });
  stateRef.current = {
    tab,
    learnView,
    learnDetailOrigin,
    readerChapter,
    meSubTab,
    detailWord,
    dictSelectedEntry,
    studySession,
    quizOpen,
  };

  const pendingLegacy = progress.pendingLegacy ?? null;

  useEffect(() => {
    setLearnDetailStage(progress.activeStage || 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const ok = saveProgress(progress);
    setStorageError(!ok);
  }, [progress]);

  useLayoutEffect(() => {
    document.documentElement.style.fontSize = FONT_PX_MAP[progress.fontSize ?? 'large'] ?? '16.5px';
    document.documentElement.dataset.theme = progress.theme ?? 'light';
    window.BodyigNative?.setDarkAppearance?.(progress.theme === 'dark');
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      'content', progress.theme === 'dark' ? '#201c19' : '#A93226'
    );
  }, [progress.fontSize, progress.theme]);

  useEffect(() => {
    let timer: number;
    const refresh = () => {
      window.clearTimeout(timer);
      setStudyDay(todayKey());
      timer = window.setTimeout(refresh, Math.max(100, nextStudyDayStart() - Date.now() + 25));
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  // ==================== 1-TO-1 USER-ACTIVATED HISTORY STACK HELPERS ====================
  const pushNavAction = useCallback(
    (action: BackAction) => {
      navStackRef.current.push(action);
      if (!isCapacitorNative) {
        historyDepthRef.current += 1;
        window.history.pushState({ bodyig: true, depth: historyDepthRef.current }, '');
      }
    },
    [isCapacitorNative]
  );

  // Unwind a specific step when user clicks an in-app Back/Close button (keeps browser history 100% synced)
  const unwindNavAction = useCallback(
    (matcher: (a: BackAction) => boolean) => {
      const stack = navStackRef.current;
      for (let i = stack.length - 1; i >= 0; i--) {
        if (matcher(stack[i])) {
          stack.splice(i, 1);
          if (!isCapacitorNative && historyDepthRef.current > 0) {
            historyDepthRef.current -= 1;
            window.history.go(-1);
          }
          return true;
        }
      }
      return false;
    },
    [isCapacitorNative]
  );

  // Unwind ALL entries matching matcher (e.g. closing an overlay + its inner editor, or jumping detail -> home)
  const unwindNavAll = useCallback(
    (matcher: (a: BackAction) => boolean) => {
      const stack = navStackRef.current;
      let removed = 0;
      for (let i = stack.length - 1; i >= 0; i--) {
        if (matcher(stack[i])) {
          stack.splice(i, 1);
          removed++;
        }
      }
      if (removed > 0 && !isCapacitorNative && historyDepthRef.current > 0) {
        const drop = Math.min(removed, historyDepthRef.current);
        historyDepthRef.current -= drop;
        window.history.go(-drop);
      }
      return removed;
    },
    [isCapacitorNative]
  );

  const replaceOrPushNavAction = useCallback(
    (oldMatcher: (a: BackAction) => boolean, nextAction: BackAction) => {
      const stack = navStackRef.current;
      for (let i = stack.length - 1; i >= 0; i--) {
        if (oldMatcher(stack[i])) {
          stack[i] = nextAction;
          return;
        }
      }
      pushNavAction(nextAction);
    },
    [pushNavAction]
  );

  const switchNavBranch = useCallback((actions: BackAction[]) => {
    navStackRef.current = actions;
    if (!isCapacitorNative) {
      const previousDepth = historyDepthRef.current;
      historyDepthRef.current = actions.length;
      if (actions.length < previousDepth) {
        window.history.go(actions.length - previousDepth);
      } else {
        for (let depth = previousDepth + 1; depth <= actions.length; depth++) {
          window.history.pushState({ bodyig: true, depth }, '');
        }
      }
    }
  }, [isCapacitorNative]);

  const registerCustomBackStep = useCallback(
    (id: string, onBack: () => void | false, replaceId?: string) => {
      const existing = navStackRef.current.find((a) => a.kind === 'custom' && a.id === id);
      if (existing && existing.kind === 'custom') {
        existing.onBack = onBack;
        return;
      }
      if (replaceId) {
        replaceOrPushNavAction(
          (a) => a.kind === 'custom' && a.id === replaceId,
          { kind: 'custom', id, onBack }
        );
        return;
      }
      pushNavAction({ kind: 'custom', id, onBack });
    },
    [pushNavAction, replaceOrPushNavAction]
  );

  const unregisterCustomBackStep = useCallback(
    (id: string) => {
      unwindNavAction((a) => a.kind === 'custom' && a.id === id);
    },
    [unwindNavAction]
  );

  const executeOneBackStep = useCallback((): boolean => {
    const stack = navStackRef.current;
    if (stack.length > 0) {
      const action = stack.pop()!;
      switch (action.kind) {
        case 'custom':
          if (action.onBack() === false) stack.push(action);
          return true;
        case 'closeWordDetail':
          setDetailWord(null);
          return true;
        case 'closeDictDetail':
          setDictSelectedEntry(null);
          return true;
        case 'closeStudy':
          setStudySession(null);
          return true;
        case 'closeQuiz':
          setQuizOpen(false);
          setQuizInitial(null);
          return true;
        case 'learnView':
          setLearnView(action.prevView);
          return true;
        case 'readerChapter':
          setReaderChapter(action.prevChapter);
          return true;
        case 'meSubTab':
          setMeSubTab(action.prevSubTab);
          return true;
        case 'tab':
          setLearnView('home');
          setTab('learn');
          return true;
      }
    }

    // Defensive fallback if stack ever emptied while still on a non-Home screen
    const s = stateRef.current;
    if (s.detailWord) {
      setDetailWord(null);
      return true;
    }
    if (s.dictSelectedEntry) {
      setDictSelectedEntry(null);
      return true;
    }
    if (s.studySession) {
      setStudySession(null);
      return true;
    }
    if (s.quizOpen) {
      setQuizOpen(false);
      setQuizInitial(null);
      return true;
    }
    if (s.tab === 'learn' && s.learnView !== 'home') {
      setLearnView(s.learnView === 'detail' ? s.learnDetailOrigin : 'home');
      return true;
    }
    if (s.tab === 'reader' && s.readerChapter !== null) {
      setReaderChapter(null);
      return true;
    }
    if (s.tab === 'me' && s.meSubTab !== 'hub') {
      setMeSubTab('hub');
      return true;
    }
    if (s.tab !== 'learn') {
      setTab('learn');
      setLearnView('home');
      return true;
    }
    return false;
  }, []);

  // Expose native Android back hook for MainActivity.java
  useEffect(() => {
    window.__bodyigHandleBack = () => executeOneBackStep();
    return () => {
      delete window.__bodyigHandleBack;
    };
  }, [executeOneBackStep]);

  // Browser / Mobile Web / PWA popstate listener — ZERO pushState inside popstate!
  useEffect(() => {
    if (isCapacitorNative) return;
    window.history.replaceState({ bodyig: true, depth: 0 }, '');
    historyDepthRef.current = 0;

    const onPopState = (e: PopStateEvent) => {
      const targetDepth =
        typeof e.state?.depth === 'number' && e.state?.bodyig ? e.state.depth : 0;
      const curDepth = historyDepthRef.current;

      // Ignore our own programmatic history.go(-n) calls (targetDepth === curDepth)
      if (targetDepth >= curDepth) {
        historyDepthRef.current = targetDepth;
        return;
      }

      const steps = curDepth - targetDepth;
      historyDepthRef.current = targetDepth;
      for (let i = 0; i < steps; i++) {
        const previousSize = navStackRef.current.length;
        executeOneBackStep();
        if (previousSize > 0 && navStackRef.current.length === previousSize) {
          for (let depth = targetDepth + 1; depth <= previousSize; depth++) {
            window.history.pushState({ bodyig: true, depth }, '');
          }
          historyDepthRef.current = previousSize;
          break;
        }
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [isCapacitorNative, executeOneBackStep]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('./data/core_vocab.json').then((r) => {
        if (!r.ok) throw new Error('core_vocab load failed');
        return r.json();
      }),
      fetch('./data/advanced_vocab.json').then((r) => {
        if (!r.ok) throw new Error('advanced_vocab load failed');
        return r.json();
      }),
      fetch('./data/reader_vocab.json').then((r) => {
        if (!r.ok) throw new Error('reader_vocab load failed');
        return r.json();
      }),
    ])
      .then(([core, adv, reader]: [VocabWord[], VocabWord[], ReaderDataset]) => {
        if (!active) return;
        setCoreRaw(core);
        setAdvancedRaw(adv);
        setReaderData(reader);

        const idMap: Record<string, string> = {};
        const metaMap: Record<string, LegacyIdMeta> = {};
        for (const w of core) idMap[w.id] = w.tibetan;
        for (const w of adv) idMap[w.id] = w.tibetan;
        for (const e of reader.entries) {
          idMap[e.id] = e.tibetan;
          metaMap[e.id] = {
            tibetan: e.tibetan,
            zh: e.zh,
            zhouBase: e.zhouBase,
            zhouSandhi: e.zhouSandhi,
          };
        }

        setProgress((prev) => {
          const { migrated, changed } = migrateProgressToTibetanKeys(
            prev,
            idMap,
            reader.legacyIdMap ?? {},
            metaMap
          );
          return changed ? migrated : prev;
        });

        setLoadingCore(false);
      })
      .catch((err) => {
        console.error('Failed loading vocab datasets:', err);
        if (active) setLoadingCore(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchDictionary = useCallback(() => {
    setLoadingDict(true);
    setDictError(null);
    fetch('./data/dictionary.json')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d: DictTuple[]) => {
        setDictionary(d);
        setLoadingDict(false);
      })
      .catch(() => {
        setDictError('离线词典加载失败，请检查网络或刷新重试');
        setLoadingDict(false);
      });
  }, []);

  useEffect(() => {
    const needsDictionary = tab === 'dictionary' ||
      (tab === 'me' && (meSubTab === 'learned' || meSubTab === 'mastered'));
    if (!needsDictionary || dictionary || loadingDict || dictError) return;
    fetchDictionary();
  }, [tab, meSubTab, dictionary, loadingDict, dictError, fetchDictionary]);

  const coreWords = useMemo(
    () => coreRaw.map((w) => applyOverride(w, progress.overrides[wordKey(w)])),
    [coreRaw, progress.overrides]
  );

  const advancedWords = useMemo(
    () => advancedRaw.map((w) => applyOverride(w, progress.overrides[wordKey(w)])),
    [advancedRaw, progress.overrides]
  );

  const readerWords = useMemo(
    () =>
      readerData
        ? readerData.entries.map((e) => {
            const v = readerEntryToVocab(e, readerData.title);
            return applyOverride(v, progress.overrides[wordKey(v)]);
          })
        : [],
    [readerData, progress.overrides]
  );

  const allKnownWords = useMemo(
    () => [...coreWords, ...advancedWords, ...progress.customWords, ...readerWords],
    [coreWords, advancedWords, progress.customWords, readerWords]
  );

  const lookupIndex = useMemo(
    () => buildLookupIndex(allKnownWords, dictionary),
    [allKnownWords, dictionary]
  );

  const idToTibetanMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const w of coreRaw) m[w.id] = w.tibetan;
    for (const w of advancedRaw) m[w.id] = w.tibetan;
    if (readerData) {
      for (const e of readerData.entries) m[e.id] = e.tibetan;
    }
    return m;
  }, [coreRaw, advancedRaw, readerData]);

  const idToMetaMap = useMemo(() => {
    const m: Record<string, LegacyIdMeta> = {};
    if (readerData) {
      for (const e of readerData.entries) {
        m[e.id] = {
          tibetan: e.tibetan,
          zh: e.zh,
          zhouBase: e.zhouBase,
          zhouSandhi: e.zhouSandhi,
        };
      }
    }
    return m;
  }, [readerData]);

  // Unique key for saving & restoring scroll position per view/page
  const viewScrollKey = useMemo(() => {
    if (studySession) return 'session:study';
    if (quizOpen) return 'session:quiz';
    if (tab === 'learn') {
      if (learnView === 'detail') {
        return `learn:detail:${learnDetailKind}:${
          learnDetailKind === 'stage' ? learnDetailStage : learnDetailTopic
        }:${learnUnitIdx}:${learnListPage}`;
      }
      return `learn:${learnView}`;
    }
    if (tab === 'reader') return readerChapter === null ? 'reader:chapters' : `reader:${readerChapter}:${readerPage}`;
    if (tab === 'dictionary') return `dictionary:${dictPageIdx}`;
    if (tab === 'phonetics') return `phonetics:${phoneticsToolTab}`;
    return `me:${meSubTab}`;
  }, [
    studySession,
    quizOpen,
    tab,
    learnView,
    learnDetailKind,
    learnDetailStage,
    learnDetailTopic,
    learnUnitIdx,
    learnListPage,
    readerChapter,
    readerPage,
    dictPageIdx,
    phoneticsToolTab,
    meSubTab,
  ]);

  const viewScrollKeyRef = useRef(viewScrollKey);
  viewScrollKeyRef.current = viewScrollKey;

  const isDesktopViewport = () =>
    typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;

  const scrollMainToTop = useCallback((smooth = false) => {
    const key = viewScrollKeyRef.current;
    scrollMapRef.current[key] = 0;
    const behavior: ScrollBehavior = smooth ? 'smooth' : 'auto';
    if (mainRef.current) {
      mainRef.current.scrollTo({ top: 0, behavior });
    }
    window.scrollTo({ top: 0, behavior });
  }, []);

  useEffect(() => {
    const onWinScroll = () => {
      if (isDesktopViewport() && !viewScrollKeyRef.current.startsWith('session:')) {
        scrollMapRef.current[viewScrollKeyRef.current] = window.scrollY;
      }
    };
    window.addEventListener('scroll', onWinScroll, { passive: true });
    return () => window.removeEventListener('scroll', onWinScroll);
  }, []);

  useLayoutEffect(() => {
    if (viewScrollKey.startsWith('session:')) {
      if (mainRef.current) mainRef.current.scrollTop = 0;
      window.scrollTo({ top: 0 });
      return;
    }
    const target = scrollMapRef.current[viewScrollKey] ?? 0;
    const apply = () => {
      if (isDesktopViewport()) {
        window.scrollTo({ top: target });
      } else if (mainRef.current) {
        mainRef.current.scrollTop = target;
      }
    };
    apply();
    const raf = window.requestAnimationFrame(apply);
    return () => window.cancelAnimationFrame(raf);
  }, [viewScrollKey]);

  const handleMainScroll = () => {
    if (!isDesktopViewport() && mainRef.current && !viewScrollKeyRef.current.startsWith('session:')) {
      scrollMapRef.current[viewScrollKeyRef.current] = mainRef.current.scrollTop;
    }
  };

  // ==================== NAVIGATION WRAPPERS (SYNCED WITH HISTORY STACK) ====================
  const handleChangeLearnView = (nextView: LearnSubView) => {
    if (nextView === learnView) return;
    if (nextView === 'home') {
      setLearnView('home');
      unwindNavAll((a) => a.kind === 'learnView');
      return;
    }
    const isGoingBack =
      learnView === 'detail' && (nextView === 'stages' || nextView === 'topics');
    if (isGoingBack) {
      setLearnView(nextView);
      unwindNavAction((a) => a.kind === 'learnView');
    } else {
      pushNavAction({ kind: 'learnView', prevView: learnView });
      setLearnView(nextView);
    }
  };

  const handleSelectReaderChapter = (ch: number | null) => {
    if (ch === readerChapter) return;
    if (ch !== null) {
      if (readerChapter === null) {
        pushNavAction({ kind: 'readerChapter', prevChapter: null });
      }
      const saved = readerBrowsing.current.get(ch);
      setReaderPage(saved?.page ?? 0);
      setReaderQuery(saved?.query ?? '');
      setReaderSourceFilter(saved?.source ?? 'all');
      setReaderSortMode(saved?.sort ?? 'page');
      setReaderChapter(ch);
    } else {
      setReaderChapter(null);
      unwindNavAction((a) => a.kind === 'readerChapter');
    }
  };

  const handleChangeMeSubTab = (next: MeSubTab) => {
    if (next === meSubTab) return;
    if (next !== 'hub') {
      if (meSubTab === 'hub') {
        pushNavAction({ kind: 'meSubTab', prevSubTab: 'hub' });
      }
      setMeSubTab(next);
    } else {
      setMeSubTab('hub');
      unwindNavAction((a) => a.kind === 'meSubTab');
    }
  };

  const handleOpenDetailWord = (w: VocabWord) => {
    if (!detailWord) {
      pushNavAction({ kind: 'closeWordDetail' });
    }
    setDetailWord(w);
  };

  const handleCloseDetailWord = () => {
    setDetailWord(null);
    unwindNavAll((a) => a.kind === 'closeWordDetail' || (a.kind === 'custom' && a.id === 'word-note'));
  };

  const handleSelectDictEntry = (entry: DictTuple | null) => {
    const isMobile = !isDesktopViewport();
    if (entry && !dictSelectedEntry && isMobile) {
      pushNavAction({ kind: 'closeDictDetail' });
    } else if (!entry && dictSelectedEntry) {
      unwindNavAction((a) => a.kind === 'closeDictDetail');
    }
    setDictSelectedEntry(entry);
  };

  const openStudySession = (
    title: string,
    words: VocabWord[],
    meta?: Omit<LastStudyMeta, 'updatedAt'>,
    initialCheckpoint?: StudyCheckpoint | null
  ) => {
    if (!words.length) return;
    if (quizOpen) {
      setQuizOpen(false);
      replaceOrPushNavAction((a) => a.kind === 'closeQuiz', { kind: 'closeStudy' });
    } else if (!studySession) {
      pushNavAction({ kind: 'closeStudy' });
    }
    const cleanMeta = meta ? { ...meta, sessionTitle: title } : undefined;
    if (cleanMeta) {
      const startCheckpoint: StudyCheckpoint = initialCheckpoint ?? {
        queueKeys: words.map((w) => wordKey(w)),
        queueIds: words.map((w) => w.id),
        retries: words.map(() => false),
        idx: 0,
        failedKeys: [],
        countedKeys: [],
        stats: { passed: 0, fluent: 0, known: 0, redrills: 0 },
      };
      setProgress((prev) => ({
        ...prev,
        lastStudy: { ...cleanMeta, checkpoint: startCheckpoint, updatedAt: Date.now() },
      }));
    }
    studySessionIdRef.current += 1;
    setStudySession({
      id: studySessionIdRef.current,
      title,
      words,
      meta: cleanMeta,
      initialCheckpoint: initialCheckpoint ?? null,
    });
  };

  const handleStartStudy = (
    title: string,
    words: VocabWord[],
    meta?: Omit<LastStudyMeta, 'updatedAt'>
  ) => {
    const last = progress.lastStudy;
    if (last?.checkpoint && meta && meta.kind !== 'dict' &&
        last.kind === meta.kind && last.stage === meta.stage && last.topic === meta.topic &&
        last.chapter === meta.chapter && last.unitIdx === meta.unitIdx &&
        Boolean(last.readerReview) === Boolean(meta.readerReview) && resumeCheckpoint(last)) return;
    openStudySession(title, words, meta);
  };

  const handleSyncStudyCheckpoint = useCallback((cp: StudyCheckpoint | null) => {
    setProgress((prev) => {
      if (!prev.lastStudy) return prev;
      return {
        ...prev,
        lastStudy: {
          ...prev.lastStudy,
          checkpoint: cp,
          updatedAt: Date.now(),
        },
      };
    });
  }, []);

  const handleExitStudy = () => {
    setStudySession(null);
    unwindNavAll((a) => a.kind === 'closeStudy' || (a.kind === 'custom' && a.id === 'study-note'));
  };

  const handleStartQuiz = (title: string, words: VocabWord[], isWrongBook = false) => {
    if (!words.length) return;
    if (studySession) {
      setStudySession(null);
      replaceOrPushNavAction((a) => a.kind === 'closeStudy', { kind: 'closeQuiz' });
    } else if (!quizOpen) {
      pushNavAction({ kind: 'closeQuiz' });
    }
    setQuizInitial({ title, words, isWrongBook });
    setQuizOpen(true);
  };

  const handleOpenQuizSetup = () => {
    if (!quizOpen) {
      pushNavAction({ kind: 'closeQuiz' });
    }
    setQuizInitial(null);
    setQuizOpen(true);
  };

  const handleExitQuiz = () => {
    setQuizOpen(false);
    setQuizInitial(null);
    unwindNavAll((a) => a.kind === 'closeQuiz' || (a.kind === 'custom' && a.id === 'quiz-round'));
  };

  const activateTab = (next: NavTab, sub: MeSubTab = 'hub') => {
    setStudySession(null);
    setQuizOpen(false);
    setQuizInitial(null);
    setDetailWord(null);
    setDictSelectedEntry(null);
    setLearnView('home');
    if (next === 'reader') setReaderChapter(null);
    if (next === 'phonetics') setPhoneticsToolTab('lab');
    if (next === 'me') setMeSubTab(sub);
    const branch: BackAction[] = next === 'learn' ? [] : [{ kind: 'tab' }];
    if (next === 'me' && sub !== 'hub') {
      branch.push({ kind: 'meSubTab', prevSubTab: 'hub' });
    }
    setTab(next);
    switchNavBranch(branch);
  };

  const handleSearchInDict = (tibetan: string) => {
    activateTab('dictionary');
    setDictQuery(tibetan.trim());
    setDictSourceFilter('all');
    setDictLetterFilter('');
    setDictPageIdx(0);
    scrollMapRef.current['dictionary:0'] = 0;
    if (tab === 'dictionary') scrollMainToTop();
  };

  const handleJumpToMe = (sub: MeSubTab = 'hub') => {
    activateTab('me', sub);
  };

  const handleSwitchNav = (nextTab: NavTab) => {
    if (nextTab === 'dictionary') {
      setDictQuery('');
      setDictSourceFilter('all');
      setDictLetterFilter('');
      setDictPageIdx(0);
    }
    const homeKey = NAV_HOME_SCROLL_KEYS[nextTab];
    scrollMapRef.current[homeKey] = 0;
    if (viewScrollKey === homeKey) scrollMainToTop();
    activateTab(nextTab);
  };

  const knownByKeyMap = useMemo(() => {
    const map = new Map<string, VocabWord>();
    for (const w of allKnownWords) {
      const k = wordKey(w);
      if (k && !map.has(k)) map.set(k, w);
    }
    return map;
  }, [allKnownWords]);

  const getNotebookWords = useCallback(
    (p: PersistedProgress): VocabWord[] => {
      const res: VocabWord[] = [];
      const seen = new Set<string>();
      for (const cw of p.customWords) {
        const k = wordKey(cw);
        if (k && !seen.has(k)) {
          seen.add(k);
          res.push(applyOverride(cw, p.overrides[k]));
        }
      }
      for (const bk of p.bookmarks) {
        const w = knownByKeyMap.get(bk);
        if (w && !seen.has(bk)) {
          seen.add(bk);
          res.push(w);
        }
      }
      return res;
    },
    [knownByKeyMap]
  );

  const getScopePool = useCallback(
    (meta: Omit<LastStudyMeta, 'updatedAt'>, p: PersistedProgress): VocabWord[] => {
      if (meta.kind === 'reader' && meta.chapter) {
        return readerWords.filter(
          (w) =>
            w.chapter === meta.chapter &&
            !p.overrides[wordKey(w)]?.hidden &&
            !w.tibetan.includes('…')
        );
      }
      if (meta.kind === 'topic' && meta.topic) {
        const all = coreWords.filter(
          (w) => w.topic === meta.topic && !p.overrides[wordKey(w)]?.hidden
        );
        return typeof meta.unitIdx === 'number'
          ? all.slice(meta.unitIdx * UNIT_SIZE, (meta.unitIdx + 1) * UNIT_SIZE)
          : all;
      }
      if (meta.kind === 'stage' && meta.stage) {
        const all = [...coreWords, ...advancedWords].filter(
          (w) => w.stage === meta.stage && !p.overrides[wordKey(w)]?.hidden
        );
        return typeof meta.unitIdx === 'number'
          ? all.slice(meta.unitIdx * UNIT_SIZE, (meta.unitIdx + 1) * UNIT_SIZE)
          : all;
      }
      if (meta.kind === 'wrong') {
        return p.wrongIds
          .map((k) => knownByKeyMap.get(k))
          .filter((x): x is VocabWord => Boolean(x));
      }
      if (meta.kind === 'notebook') {
        return getNotebookWords(p);
      }
      if (meta.kind === 'notes') {
        return Object.entries(p.overrides)
          .filter(([, ov]) => Boolean(ov.note?.trim()))
          .map(([k]) => knownByKeyMap.get(k))
          .filter((x): x is VocabWord => Boolean(x));
      }
      if (meta.kind === 'review') {
        const due: VocabWord[] = [];
        const seen = new Set<string>();
        const now = Date.now();
        const source = meta.readerReview ? readerWords : allKnownWords;
        for (const w of source) {
          if (meta.readerReview && meta.chapter && w.chapter !== meta.chapter) continue;
          const k = wordKey(w);
          if (!k || seen.has(k) || p.overrides[k]?.hidden) continue;
          if (isWordDue(p.srs[k], now)) {
            seen.add(k);
            due.push(w);
          }
        }
        return sortDueWords(due, p.srs, now);
      }
      return [];
    },
    [allKnownWords, advancedWords, coreWords, getNotebookWords, knownByKeyMap, readerWords]
  );

  const resumeCheckpoint = (ls: LastStudyMeta): boolean => {
    const cp = ls.checkpoint;
    if (cp && cp.queueKeys.length > 0 && cp.idx < cp.queueKeys.length) {
      // A shared spelling identifies progress, but the original entry identifies the card.
      // Resolve old checkpoints within their source before falling back to a global match.
      const source = ls.kind === 'dict' ? (ls.dictionaryEntries ?? []).map(dictTupleToVocab)
        : ls.kind === 'reader' || ls.readerReview
          ? readerWords.filter((w) => !ls.chapter || w.chapter === ls.chapter)
          : allKnownWords;
      const byId = new Map(source.map((w) => [w.id, w]));
      const bySpelling = new Map<string, VocabWord>();
      for (const w of source) {
        const k = wordKey(w);
        if (!bySpelling.has(k)) bySpelling.set(k, w);
      }
      const resolvedWords = cp.queueKeys
        .map((k, i) => {
          const original = byId.get(cp.queueIds?.[i] ?? '');
          return original && wordKey(original) === k ? original : bySpelling.get(k);
        })
        .filter((x): x is VocabWord => Boolean(x));
      if (resolvedWords.length === cp.queueKeys.length) {
        openStudySession(ls.sessionTitle ?? ls.title, resolvedWords, ls, cp);
        return true;
      }
    }
    return false;
  };

  const handleResumeLastStudy = () => {
    const ls = progress.lastStudy;
    if (!ls || resumeCheckpoint(ls)) return;
    const sessionSize = normalizeSessionSize(progress.sessionSize);
    const pool = getScopePool(ls, progress);
    if (!pool.length) return;
    if (ls.kind === 'wrong' || ls.kind === 'review') {
      openStudySession(ls.sessionTitle ?? ls.title, pool.slice(0, sessionSize), ls);
      return;
    }
    const unlearned = pool
      .filter((w) => !isWordStudied(progress.srs[wordKey(w)]))
      .slice(0, sessionSize);
    const batch = unlearned.length > 0 ? unlearned : pool.slice(0, sessionSize);
    if (batch.length > 0) {
      openStudySession(ls.sessionTitle ?? ls.title, batch, ls);
    }
  };

  // Compute remaining unlearned/due/wrong words for the current study session so "再来一轮" ONLY appears when more words remain!
  const nextRoundBatch = useMemo(() => {
    if (!studySession?.meta) return [];
    const sessionSize = normalizeSessionSize(progress.sessionSize);
    const meta = studySession.meta;
    const pool = getScopePool(meta, progress);
    if (!pool.length) return [];
    if (meta.kind === 'wrong' || meta.kind === 'review') {
      return pool.slice(0, sessionSize);
    }
    return pool.filter((w) => !isWordStudied(progress.srs[wordKey(w)])).slice(0, sessionSize);
  }, [getScopePool, progress, studyDay, studySession?.meta]);

  const handleContinueNextRound = () => {
    if (!studySession?.meta || nextRoundBatch.length === 0) return;
    openStudySession(studySession.title, nextRoundBatch, {
      ...studySession.meta,
      checkpoint: null,
    });
  };

  // ==================== SRS & DATA HANDLERS ====================
  const handleRateWord = (
    wKey: string,
    rating: SrsRating,
    failedInSession: boolean,
    countDaily: boolean
  ): { date: string; kind: 'learned' | 'reviewed' } | null => {
    const existingRec = progress.srs[wKey];
    const wasNew = !isWordStudied(existingRec);
    const tk = todayKey();
    const kind: 'learned' | 'reviewed' = wasNew ? 'learned' : 'reviewed';

    setProgress((prev) => {
      const prevRec = prev.srs[wKey];
      const nextRec = rateWord(prevRec, rating, failedInSession);
      const prevDay = prev.dailyHistory[tk] ?? { date: tk, learned: 0, reviewed: 0 };
      return {
        ...prev,
        srs: { ...prev.srs, [wKey]: nextRec },
        dailyHistory: countDaily
          ? {
              ...prev.dailyHistory,
              [tk]: {
                date: tk,
                learned: prevDay.learned + (kind === 'learned' ? 1 : 0),
                reviewed: prevDay.reviewed + (kind === 'reviewed' ? 1 : 0),
              },
            }
          : prev.dailyHistory,
      };
    });

    return countDaily ? { date: tk, kind } : null;
  };

  const handleRestoreStep = (
    wKey: string,
    prevRec: SrsRecord | undefined,
    dailyDelta?: { date: string; kind: 'learned' | 'reviewed' } | null
  ) => {
    setProgress((prev) => {
      const nextSrs = { ...prev.srs };
      if (prevRec) nextSrs[wKey] = prevRec;
      else delete nextSrs[wKey];

      let nextHistory = prev.dailyHistory;
      if (dailyDelta) {
        const day = prev.dailyHistory[dailyDelta.date];
        if (day) {
          nextHistory = {
            ...prev.dailyHistory,
            [dailyDelta.date]: {
              ...day,
              learned: Math.max(0, day.learned - (dailyDelta.kind === 'learned' ? 1 : 0)),
              reviewed: Math.max(0, day.reviewed - (dailyDelta.kind === 'reviewed' ? 1 : 0)),
            },
          };
        }
      }

      return { ...prev, srs: nextSrs, dailyHistory: nextHistory };
    });
  };

  const handleToggleBookmark = (wKey: string) => {
    setProgress((prev) => {
      const has = prev.bookmarks.includes(wKey);
      return {
        ...prev,
        bookmarks: has
          ? prev.bookmarks.filter((id) => id !== wKey)
          : [wKey, ...prev.bookmarks],
      };
    });
  };

  const handleSaveOverride = useCallback((wKey: string, ov: UserOverride | null): boolean => {
    const prev = progressRef.current;
    const nextOv = { ...prev.overrides };
    if (ov === null) delete nextOv[wKey];
    else nextOv[wKey] = ov;
    const nextProgress: PersistedProgress = { ...prev, overrides: nextOv };
    const ok = saveProgress(nextProgress);
    setStorageError(!ok);
    if (!ok) return false;
    progressRef.current = nextProgress;
    setProgress(nextProgress);
    return true;
  }, []);

  const handleSaveQuickNote = useCallback(
    (wKey: string, _word: VocabWord, note: string): boolean => {
      const prev = progressRef.current;
      const existing = prev.overrides[wKey];
      const trimmed = note.trim();
      let nextProgress: PersistedProgress | null = null;

      if (
        !trimmed &&
        !existing?.zh &&
        !existing?.zhouBase &&
        !existing?.zhouSandhi &&
        !existing?.hidden
      ) {
        if (!existing) return true;
        const nextOv = { ...prev.overrides };
        delete nextOv[wKey];
        nextProgress = { ...prev, overrides: nextOv };
      } else if ((existing?.note ?? '').trim() === trimmed) {
        return true;
      } else {
        const nextOv: UserOverride = {
          ...existing,
          note: trimmed || undefined,
          updatedAt: Date.now(),
        };
        nextProgress = {
          ...prev,
          overrides: { ...prev.overrides, [wKey]: nextOv },
        };
      }

      const ok = saveProgress(nextProgress);
      setStorageError(!ok);
      if (!ok) return false;
      progressRef.current = nextProgress;
      setProgress(nextProgress);
      return true;
    },
    []
  );

  const handleAddWordAndQueueReview = (word: VocabWord) => {
    const k = wordKey(word);
    setProgress((prev) => {
      const isAlreadyKnown =
        coreRaw.some((w) => wordKey(w) === k) ||
        advancedRaw.some((w) => wordKey(w) === k) ||
        Boolean(readerData?.entries.some((e) => wordKey(e.tibetan) === k));
      const existsCustom = prev.customWords.some((cw) => wordKey(cw) === k);
      const nextCustom = isAlreadyKnown || existsCustom ? prev.customWords : [word, ...prev.customWords];
      const nextBookmarks = prev.bookmarks.includes(k) ? prev.bookmarks : [k, ...prev.bookmarks];
      const nextSrs = {
        ...prev.srs,
        [k]: scheduleDueToday(prev.srs[k]),
      };
      return {
        ...prev,
        customWords: nextCustom,
        bookmarks: nextBookmarks,
        srs: nextSrs,
      };
    });
  };

  const handleDeleteCustomWord = (wKey: string) => {
    setProgress((prev) => ({
      ...prev,
      customWords: prev.customWords.filter((w) => wordKey(w) !== wKey),
      bookmarks: prev.bookmarks.filter((k) => k !== wKey),
    }));
  };

  const handleRecordWrong = (wKey: string, isWrong: boolean) => {
    setProgress((prev) => {
      const has = prev.wrongIds.includes(wKey);
      if (isWrong && !has) return { ...prev, wrongIds: [wKey, ...prev.wrongIds] };
      if (!isWrong && has) return { ...prev, wrongIds: prev.wrongIds.filter((k) => k !== wKey) };
      return prev;
    });
  };

  const handleUpdateSettings = (
    patch: Partial<
      Pick<
        PersistedProgress,
        'sessionSize' | 'dailyGoal' | 'fontSize' | 'theme' | 'showWylieByDefault' | 'showFrontExampleHint'
      >
    >
  ) => {
    setProgress((prev) => ({
      ...prev,
      ...patch,
      sessionSize:
        patch.sessionSize !== undefined
          ? normalizeSessionSize(patch.sessionSize)
          : prev.sessionSize,
      dailyGoal:
        patch.dailyGoal !== undefined ? normalizeDailyGoal(patch.dailyGoal) : prev.dailyGoal,
    }));
  };

  // ==================== SAFE BACKUP EXPORT, CONFLICT MERGE, REVERSIBLE UNDO ====================
  const handleExportBackup = (): 'native' | 'web' => {
    const filename = `bodyig-backup-${todayKey()}.json`;
    const json = JSON.stringify(progress, null, 2);
    if (typeof window !== 'undefined' && window.BodyigNative?.exportBackupFile) {
      window.BodyigNative.exportBackupFile(filename, json);
      return 'native';
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    return 'web';
  };

  const handlePreviewBackup = (
    jsonStr: string
  ):
    | {
        ok: true;
        normalized: PersistedProgress;
        summary: BackupSummary;
        noteConflicts: NoteConflict[];
      }
    | { ok: false; error: string } => {
    const res = parseBackupPayload(
      jsonStr,
      idToTibetanMap,
      readerData?.legacyIdMap ?? {},
      idToMetaMap
    );
    if (!res.ok) return res;
    const noteConflicts = findNoteConflicts(progress, res.normalized);
    return { ...res, noteConflicts };
  };

  const handleCommitBackup = (
    normalized: PersistedProgress,
    mode: 'merge' | 'overwrite',
    noteStrategy: NoteConflictStrategy = 'both'
  ): { ok: true; pendingCount: number } | { ok: false; error: string } => {
    const prevSnapshot = preImportSnapshot;
    const snapshot: PreImportSnapshot = {
      savedAt: Date.now(),
      mode,
      progress: progressRef.current,
      deferred: false,
    };

    // Write restore point FIRST — abort immediately if localStorage cannot persist it!
    if (!savePreImportSnapshot(snapshot)) {
      setStorageError(true);
      return {
        ok: false,
        error: '本机存储空间不足，无法创建导入前恢复点，已中止本次导入以保护本机数据',
      };
    }

    const nextProgress =
      mode === 'merge'
        ? mergeProgressData(progressRef.current, normalized, noteStrategy)
        : normalized;

    if (!saveProgress(nextProgress)) {
      // Roll back snapshot if main progress write failed
      if (prevSnapshot) savePreImportSnapshot(prevSnapshot);
      else clearPreImportSnapshot();
      setStorageError(true);
      return {
        ok: false,
        error: '本机存储空间不足，无法写入新数据，已保持原有学习记录不变',
      };
    }

    setStorageError(false);
    setPreImportSnapshot(snapshot);
    progressRef.current = nextProgress;
    setProgress(nextProgress);
    return { ok: true, pendingCount: nextProgress.pendingLegacy?.items?.length ?? 0 };
  };

  // Reversible Undo: swaps current progress into the restore point so post-import edits are NEVER lost!
  const handleUndoLastImport = (): { ok: boolean; error?: string } => {
    if (!preImportSnapshot) return { ok: false, error: '没有可用的恢复点' };
    const prevSnapshot = preImportSnapshot;
    const targetToRestore = preImportSnapshot.progress;
    const reverseSnapshot: PreImportSnapshot = {
      savedAt: Date.now(),
      mode: 'undo',
      progress: progressRef.current,
      deferred: false,
    };

    if (!savePreImportSnapshot(reverseSnapshot)) {
      setStorageError(true);
      return { ok: false, error: '本机存储空间不足，无法保存撤销副本，回退已取消' };
    }
    if (!saveProgress(targetToRestore)) {
      savePreImportSnapshot(prevSnapshot);
      setStorageError(true);
      return { ok: false, error: '本机存储空间不足，无法回退数据，已保持当前状态' };
    }

    setStorageError(false);
    setPreImportSnapshot(reverseSnapshot);
    progressRef.current = targetToRestore;
    setProgress(targetToRestore);
    return { ok: true };
  };

  const handleToggleDeferUndoSnapshot = (deferred: boolean) => {
    if (!preImportSnapshot) return;
    const updated: PreImportSnapshot = { ...preImportSnapshot, deferred };
    if (savePreImportSnapshot(updated)) {
      setPreImportSnapshot(updated);
    } else {
      setStorageError(true);
    }
  };

  const handleDeleteUndoSnapshot = () => {
    clearPreImportSnapshot();
    setPreImportSnapshot(null);
  };

  const legacyConflictsByChoice = useMemo(() => {
    if (!pendingLegacy || pendingLegacy.items.length === 0) {
      return { legacy2654: [] as NoteConflict[], current2397: [] as NoteConflict[] };
    }
    const legMap = readerData?.legacyIdMap ?? {};
    return {
      legacy2654: findPendingLegacyNoteConflicts(
        progress,
        pendingLegacy,
        'legacy2654',
        idToTibetanMap,
        legMap
      ),
      current2397: findPendingLegacyNoteConflicts(
        progress,
        pendingLegacy,
        'current2397',
        idToTibetanMap,
        legMap
      ),
    };
  }, [idToTibetanMap, pendingLegacy, progress, readerData?.legacyIdMap]);

  const handleResolvePendingLegacy = (
    choice: 'legacy2654' | 'current2397' | 'defer' | 'reopen' | 'discard',
    noteStrategy: NoteConflictStrategy = 'both'
  ): boolean => {
    const prev = progressRef.current;
    const currentPending = prev.pendingLegacy;
    if (!currentPending) return true;
    let nextProgress: PersistedProgress;
    if (choice === 'defer') {
      nextProgress = { ...prev, pendingLegacy: { ...currentPending, deferred: true } };
    } else if (choice === 'reopen') {
      nextProgress = { ...prev, pendingLegacy: { ...currentPending, deferred: false } };
    } else if (choice === 'discard') {
      nextProgress = { ...prev, pendingLegacy: null };
    } else {
      nextProgress = applyPendingLegacyResolution(
        prev,
        currentPending,
        choice,
        idToTibetanMap,
        readerData?.legacyIdMap ?? {},
        noteStrategy
      );
    }
    const ok = saveProgress(nextProgress);
    setStorageError(!ok);
    if (!ok) return false;
    progressRef.current = nextProgress;
    setProgress(nextProgress);
    return true;
  };

  const activeStudyWords = useMemo(() => {
    if (!studySession) return [];
    return studySession.words.map((w) => applyOverride(w, progress.overrides[wordKey(w)]));
  }, [studySession, progress.overrides]);

  const activeDetailWord = useMemo(
    () => (detailWord ? applyOverride(detailWord, progress.overrides[wordKey(detailWord)]) : null),
    [detailWord, progress.overrides]
  );

  // Clean 5-tab bar: 背词 | 阅读 | 词典 | 拼读 | 我的
  const navItems: Array<{ id: NavTab; label: string; short: string; icon: React.ReactNode }> = [
    { id: 'learn', label: '背词', short: '背词', icon: <Layers className="h-4 w-4" /> },
    { id: 'reader', label: '阅读入门', short: '阅读', icon: <BookOpen className="h-4 w-4" /> },
    { id: 'dictionary', label: '词典', short: '词典', icon: <Search className="h-4 w-4" /> },
    { id: 'phonetics', label: '拼读工坊', short: '拼读', icon: <Sparkles className="h-4 w-4" /> },
    { id: 'me', label: '我的', short: '我的', icon: <User className="h-4 w-4" /> },
  ];

  const isInStudyMode = Boolean(studySession);
  const dailyStats = progress.dailyHistory[studyDay];
  const showMobileBrandHeader =
    !studySession &&
    !quizOpen &&
    ((tab === 'learn' && learnView === 'home') ||
      (tab === 'reader' && readerChapter === null) ||
      tab === 'dictionary' ||
      tab === 'phonetics' ||
      (tab === 'me' && meSubTab === 'hub'));

  return (
    <div className="min-h-[100dvh] h-[100dvh] lg:h-auto flex flex-col lg:flex-row bg-app-canvas text-app-ink overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 border-r border-app-warm-border bg-app-surface/95">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-app-subtle-border">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-app-action-crimson text-white shadow-xs">
            <span className="font-tibetan text-xl leading-normal pt-0.5">བོད</span>
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-app-ink">雪域阶梯</div>
            <div className="text-[11px] text-app-secondary">藏语拉萨音学习</div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const active = tab === item.id && !studySession && !quizOpen;
            return (
              <button
                key={item.id}
                onClick={() => handleSwitchNav(item.id)}
                className={`w-full flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition ${
                  active
                    ? 'bg-app-action-crimson text-white shadow-xs'
                    : 'text-app-secondary hover:bg-app-canvas hover:text-app-ink'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Mobile Top Brand Header — Shown cleanly across all 5 main bottom-nav pages */}
      {showMobileBrandHeader && (
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between border-b border-app-warm-border bg-app-surface/95 backdrop-blur-xs px-4 py-2 pt-safe shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-app-action-crimson text-white">
              <span className="font-tibetan text-base leading-normal pt-0.5">བོད</span>
            </div>
            <span className="font-bold text-base text-app-ink">雪域阶梯</span>
          </div>
          <span className="text-xs font-medium text-app-secondary">藏语学习</span>
        </header>
      )}

      {/* Main Content */}
      <main
        ref={mainRef}
        onScroll={handleMainScroll}
        className={`flex-1 min-w-0 min-h-0 flex flex-col lg:pl-60 ${
          isInStudyMode
            ? 'pb-1 lg:pb-6 overflow-hidden'
            : `${showMobileBrandHeader ? '' : 'pt-safe lg:pt-0'} lg:pb-10 overflow-y-auto`
        }`}
      >
        {storageError && (
          <div className="shrink-0 flex items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-3.5 py-2 text-xs text-app-crimson">
            <div className="flex items-center gap-1.5 min-w-0">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span className="truncate font-medium">
                本机存储空间不足，最新改动可能未保存，请尽快导出备份
              </span>
            </div>
            <button
              type="button"
              onClick={() => setStorageError(false)}
              className="shrink-0 rounded-lg p-1 hover:bg-red-100"
              aria-label="关闭存储警告"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {loadingCore ? (
          <div className="flex flex-1 items-center justify-center">
            <div className="text-center space-y-2">
              <div className="font-tibetan text-4xl text-app-crimson animate-pulse">བཀྲ་ཤིས་བདེ་ལེགས</div>
              <div className="text-xs text-app-secondary">加载词库中…</div>
            </div>
          </div>
        ) : studySession ? (
          <StudySession
            key={studySession.id}
            title={studySession.title}
            words={activeStudyWords}
            dailyGoalReached={(dailyStats?.learned ?? 0) + (dailyStats?.reviewed ?? 0) >= progress.dailyGoal}
            initialCheckpoint={studySession.initialCheckpoint}
            nextRoundCount={nextRoundBatch.length}
            onContinueNextRound={handleContinueNextRound}
            onSyncCheckpoint={studySession.meta ? handleSyncStudyCheckpoint : undefined}
            srsMap={progress.srs}
            overrides={progress.overrides}
            bookmarks={progress.bookmarks}
            wrongIds={progress.wrongIds}
            defaultShowWylie={progress.showWylieByDefault}
            showFrontExampleHint={progress.showFrontExampleHint}
            lookupIndex={lookupIndex}
            onPushBackStep={registerCustomBackStep}
            onPopBackStep={unregisterCustomBackStep}
            onRate={handleRateWord}
            onRestoreStep={handleRestoreStep}
            onRecordWrong={handleRecordWrong}
            onSaveQuickNote={handleSaveQuickNote}
            onToggleBookmark={handleToggleBookmark}
            onExit={handleExitStudy}
          />
        ) : quizOpen ? (
          <div className="flex-1 min-w-0 flex flex-col w-full mx-auto max-w-5xl px-3.5 sm:px-6 py-3.5 sm:py-6">
            <QuizPage
              coreWords={coreWords}
              advancedWords={advancedWords}
              readerWords={readerWords}
              progress={progress}
              initialSession={quizInitial}
              onPushBackStep={registerCustomBackStep}
              onPopBackStep={unregisterCustomBackStep}
              onClearInitial={() => setQuizInitial(null)}
              onRecordWrong={handleRecordWrong}
              onExitQuiz={handleExitQuiz}
            />
          </div>
        ) : (
          <div className={`flex-1 min-w-0 flex flex-col w-full mx-auto max-w-5xl px-3.5 sm:px-6 py-3.5 sm:py-6 ${tab === 'learn' && learnView === 'home' ? 'home-frame' : ''}`}>
            {tab === 'learn' && (
              <LearnPage
                coreWords={coreWords}
                advancedWords={advancedWords}
                readerWords={readerWords}
                progress={progress}
                view={learnView}
                detailOrigin={learnDetailOrigin}
                stageTab={learnStageTab}
                detailKind={learnDetailKind}
                detailStage={learnDetailStage}
                detailTopic={learnDetailTopic}
                unitIdx={learnUnitIdx}
                listPage={learnListPage}
                onChangeView={handleChangeLearnView}
                onChangeDetailOrigin={setLearnDetailOrigin}
                onChangeStageTab={setLearnStageTab}
                onChangeDetailKind={setLearnDetailKind}
                onChangeDetailStage={setLearnDetailStage}
                onChangeDetailTopic={setLearnDetailTopic}
                onChangeUnitIdx={setLearnUnitIdx}
                onChangeListPage={setLearnListPage}
                onScrollTop={scrollMainToTop}
                onSelectActiveStage={(st) => setProgress((p) => ({ ...p, activeStage: st }))}
                onStartStudy={handleStartStudy}
                onResumeLastStudy={handleResumeLastStudy}
                onStartQuiz={handleStartQuiz}
                onOpenQuizSetup={handleOpenQuizSetup}
                onInspectWord={handleOpenDetailWord}
                onJumpToMe={handleJumpToMe}
              />
            )}
            {tab === 'reader' && (
              <ReaderPage
                readerData={readerData}
                progress={progress}
                selectedChapter={readerChapter}
                pageIdx={readerPage}
                query={readerQuery}
                sourceFilter={readerSourceFilter}
                sortMode={readerSortMode}
                onSelectChapter={handleSelectReaderChapter}
                onChangePage={setReaderPage}
                onChangeQuery={setReaderQuery}
                onChangeSourceFilter={setReaderSourceFilter}
                onChangeSortMode={setReaderSortMode}
                onScrollTop={scrollMainToTop}
                onStartStudy={handleStartStudy}
                onStartQuiz={(title, words) => handleStartQuiz(title, words, false)}
                onToggleBookmark={handleToggleBookmark}
                onInspectWord={handleOpenDetailWord}
              />
            )}
            {tab === 'dictionary' && (
              <DictionaryPage
                dictionary={dictionary}
                loadingDict={loadingDict}
                dictError={dictError}
                query={dictQuery}
                sourceFilter={dictSourceFilter}
                letterFilter={dictLetterFilter}
                pageIdx={dictPageIdx}
                selectedEntry={dictSelectedEntry}
                onChangeQuery={setDictQuery}
                onChangeSourceFilter={setDictSourceFilter}
                onChangeLetterFilter={setDictLetterFilter}
                onChangePageIdx={setDictPageIdx}
                onSelectEntry={handleSelectDictEntry}
                onScrollTop={scrollMainToTop}
                progress={progress}
                onRetryDict={fetchDictionary}
                onAddWordAndQueueReview={handleAddWordAndQueueReview}
                onStartStudy={handleStartStudy}
              />
            )}
            {tab === 'phonetics' && (
              <PhoneticsPage
                toolTab={phoneticsToolTab}
                labInput={phoneticsLabInput}
                activeConsonant={phoneticsConsonant}
                activeVowel={phoneticsVowel}
                ruleTab={phoneticsRuleTab}
                onChangeToolTab={setPhoneticsToolTab}
                onChangeLabInput={setPhoneticsLabInput}
                onChangeConsonant={setPhoneticsConsonant}
                onChangeVowel={setPhoneticsVowel}
                onChangeRuleTab={setPhoneticsRuleTab}
              />
            )}
            {tab === 'me' && (
              <MePage
                subTab={meSubTab}
                onChangeSubTab={handleChangeMeSubTab}
                allKnownWords={allKnownWords}
                dictionary={dictionary}
                dictError={dictError}
                onRetryDictionary={fetchDictionary}
                onScrollTop={scrollMainToTop}
                progress={progress}
                pendingLegacy={pendingLegacy}
                legacyConflictsByChoice={legacyConflictsByChoice}
                preImportSnapshot={preImportSnapshot}
                onPushBackStep={registerCustomBackStep}
                onPopBackStep={unregisterCustomBackStep}
                onResolvePendingLegacy={handleResolvePendingLegacy}
                onUpdateSettings={handleUpdateSettings}
                onInspectWord={handleOpenDetailWord}
                onToggleBookmark={handleToggleBookmark}
                onRemoveWrongWord={(k) => handleRecordWrong(k, false)}
                onDeleteCustomWord={handleDeleteCustomWord}
                onStartStudy={handleStartStudy}
                onStartWrongQuiz={(words) => handleStartQuiz('错题本测验', words, true)}
                onExportBackup={handleExportBackup}
                onPreviewBackup={handlePreviewBackup}
                onCommitBackup={handleCommitBackup}
                onUndoLastImport={handleUndoLastImport}
                onToggleDeferUndoSnapshot={handleToggleDeferUndoSnapshot}
                onDeleteUndoSnapshot={handleDeleteUndoSnapshot}
              />
            )}
          </div>
        )}
      </main>

      {/* Mobile Bottom Nav — Hidden during active StudySession so 320x568 rating buttons are NEVER covered! */}
      {!isInStudyMode && (
        <nav className="mobile-nav lg:hidden z-30 shrink-0 grid grid-cols-5 border-t border-app-warm-border bg-app-surface/95 backdrop-blur-xs pb-safe">
          {navItems.map((item) => {
            const active = tab === item.id && !quizOpen;
            return (
              <button
                key={item.id}
                onClick={() => handleSwitchNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-11 flex-col items-center justify-center gap-0.5 py-1 text-xs font-medium ${
                  active ? 'text-app-crimson' : 'text-app-secondary'
                }`}
              >
                {item.icon}
                <span>{item.short}</span>
                {item.id === 'me' && pendingLegacy && pendingLegacy.items.length > 0 && (
                  <span className="absolute top-1 right-4 h-2 w-2 rounded-full bg-amber-500" />
                )}
              </button>
            );
          })}
        </nav>
      )}

      {/* Universal Word Detail Sheet */}
      {activeDetailWord && (
        <WordDetailSheet
          word={activeDetailWord}
          existingOverride={progress.overrides[wordKey(activeDetailWord)]}
          isBookmarked={progress.bookmarks.includes(wordKey(activeDetailWord))}
          isDueToday={isWordDue(progress.srs[wordKey(activeDetailWord)])}
          defaultShowWylie={progress.showWylieByDefault}
          lookupIndex={lookupIndex}
          onPushBackStep={registerCustomBackStep}
          onPopBackStep={unregisterCustomBackStep}
          onClose={handleCloseDetailWord}
          onSaveOverride={handleSaveOverride}
          onSaveQuickNote={handleSaveQuickNote}
          onToggleBookmark={handleToggleBookmark}
          onQueueReview={handleAddWordAndQueueReview}
          onSearchInDict={handleSearchInDict}
        />
      )}
    </div>
  );
}
