import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { ArrowUpCircle, Flame, Lock, Moon, RefreshCw, Settings, Smartphone, Sun, WifiOff, X } from 'lucide-react';
import { BottomNav, type TabId } from './components/BottomNav';
import { ImageZoomModal } from './components/ImageZoomModal';
import { QuizSession } from './components/QuizSession';
import { loadAllQuestions, loadIdMap, loadManifest, loadSpecialtyQuestions, loadVideosIndex } from './lib/dataLoader';
import {
  resolveFeedbackWebhookUrl,
  sendFeedbackToSheet,
  validateFeedbackWebhookUrl,
} from './lib/feedback';
import { isQuestionQuizEligible, matchesCategoryFilter } from './lib/mindflow';
import { migrateProgress } from './lib/migrate';
import { ENTRANCE_QUESTIONS_PER_SPECIALTY } from './lib/motivation';
import {
  checkAndApplyPwaUpdate,
  checkRemotePwaVersion,
  getPwaState,
  isNativeApp,
  subscribePwaState,
  triggerPwaInstall,
  type PwaState,
  type RemoteVersionMeta,
} from './lib/pwa';
import {
  getDueIds,
  pickSmartMixQuestions,
  shuffleArray,
  updateSRSRecord,
  type SRSRating,
} from './lib/srs';
import { loadProgress, nextStreak, saveProgress, todayISO, defaultProgress } from './lib/storage';
import {
  APP_VERSION,
  checkForAppUpdate,
  shouldAutoCheck,
  type UpdateCheckResult,
} from './lib/updater';
import {
  toggleFullVideoInProgress,
  toggleVideoSegmentInProgress,
} from './lib/studyPlanner';
import type {
  Flashcard,
  IdMapData,
  ManifestData,
  PlannerVideoSegment,
  QuestionFeedbackRecord,
  QuestionQualityFilter,
  QuizSessionConfig,
  SRSRecord,
  StudyPlanConfig,
  StudySubtopic,
  UserProgress,
  VideoItem,
} from './lib/types';
import { HomePage } from './pages/HomePage';
import { LibraryPage } from './pages/LibraryPage';
import {
  PlannerPage,
  type EndlessDrillLaunchOpts,
  type PlannerQuizLaunchOpts,
} from './pages/PlannerPage';
import { QuizHubPage } from './pages/QuizHubPage';
import { SettingsPage } from './pages/SettingsPage';
import { StatsPage } from './pages/StatsPage';

const ACCESS_KEY = 'ws_access_ok_v1';
const SEEN_VERSION_KEY = 'studypro_seen_version';

export default function App() {
  const [unlocked, setUnlocked] = useState<boolean>(() => localStorage.getItem(ACCESS_KEY) === '1');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);
  const [manifest, setManifest] = useState<ManifestData | null>(null);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [videosLoading, setVideosLoading] = useState(false);
  const [loadError, setLoadError] = useState<string>('');
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [tabHistory, setTabHistory] = useState<TabId[]>(['home']);
  const [showSettings, setShowSettings] = useState(false);
  const [session, setSession] = useState<QuizSessionConfig | null>(null);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<UpdateCheckResult | null>(null);
  const [availablePwaUpdate, setAvailablePwaUpdate] = useState<RemoteVersionMeta | null>(null);
  const [applyingPwaUpdate, setApplyingPwaUpdate] = useState(false);
  const [pwaBannerMsg, setPwaBannerMsg] = useState('');
  const [pwaState, setPwaState] = useState<PwaState>(() => getPwaState());
  const [installBannerDismissed, setInstallBannerDismissed] = useState(false);
  const [exitToast, setExitToast] = useState(false);
  const [showVersionToast, setShowVersionToast] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const idMapRef = useRef<IdMapData | null>(null);
  const modalBackHandlerRef = useRef<(() => boolean) | null>(null);
  const lastBackPressRef = useRef(0);
  const lastPwaAutoCheckRef = useRef(0);
  const sessionRef = useRef(session);
  const showSettingsRef = useRef(showSettings);
  const tabHistoryRef = useRef(tabHistory);
  const activeTabRef = useRef(activeTab);
  const zoomImageUrlRef = useRef(zoomImageUrl);
  const progressRef = useRef(progress);
  const syncingFeedbackRef = useRef(false);
  const lastAutoSyncKeyRef = useRef('');
  const deepLinkHandledRef = useRef(false);
  const endlessDrillSeenRef = useRef<Set<string>>(new Set());
  const lastEndlessDrillOptsRef = useRef<EndlessDrillLaunchOpts | null>(null);

  useEffect(() => {
    sessionRef.current = session;
    showSettingsRef.current = showSettings;
    tabHistoryRef.current = tabHistory;
    activeTabRef.current = activeTab;
    zoomImageUrlRef.current = zoomImageUrl;
    progressRef.current = progress;
  }, [session, showSettings, tabHistory, activeTab, zoomImageUrl, progress]);

  useEffect(() => subscribePwaState(setPwaState), []);

  const registerModalBackHandler = useCallback((fn: (() => boolean) | null) => {
    modalBackHandlerRef.current = fn;
  }, []);

  const navigateTab = useCallback((tab: TabId) => {
    setShowSettings(false);
    setActiveTab((prev) => {
      if (prev !== tab) {
        setTabHistory((hist) => [...hist.slice(-9), tab]);
      }
      return tab;
    });
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Android hardware / gesture Back button navigation
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handlePromise = CapacitorApp.addListener('backButton', () => {
      if (zoomImageUrlRef.current) {
        setZoomImageUrl(null);
        return;
      }
      if (modalBackHandlerRef.current && modalBackHandlerRef.current()) {
        return;
      }
      if (session) {
        setSession(null);
        return;
      }
      if (showSettings) {
        setShowSettings(false);
        return;
      }
      if (tabHistory.length > 1) {
        const nextHist = tabHistory.slice(0, -1);
        setTabHistory(nextHist);
        setActiveTab(nextHist[nextHist.length - 1]);
        return;
      }
      if (activeTab !== 'home') {
        setTabHistory(['home']);
        setActiveTab('home');
        return;
      }
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        CapacitorApp.exitApp();
      } else {
        lastBackPressRef.current = now;
        setExitToast(true);
        setTimeout(() => setExitToast(false), 2000);
      }
    });
    return () => {
      handlePromise.then((h) => h.remove()).catch(() => {});
    };
  }, [session, showSettings, tabHistory, activeTab]);

  // Web / Chrome PWA Android hardware Back button navigation via history guard
  useEffect(() => {
    if (Capacitor.isNativePlatform() || !unlocked) return;

    const ensureGuard = () => {
      if (!window.history.state?.studyProGuard) {
        window.history.pushState({ studyProGuard: true }, '');
      }
    };
    ensureGuard();

    let allowingExit = false;
    const onPopState = () => {
      if (allowingExit) return;

      if (zoomImageUrlRef.current) {
        setZoomImageUrl(null);
        window.history.pushState({ studyProGuard: true }, '');
        return;
      }
      if (modalBackHandlerRef.current && modalBackHandlerRef.current()) {
        window.history.pushState({ studyProGuard: true }, '');
        return;
      }
      if (sessionRef.current) {
        setSession(null);
        window.history.pushState({ studyProGuard: true }, '');
        return;
      }
      if (showSettingsRef.current) {
        setShowSettings(false);
        window.history.pushState({ studyProGuard: true }, '');
        return;
      }
      if (tabHistoryRef.current.length > 1) {
        const nextHist = tabHistoryRef.current.slice(0, -1);
        setTabHistory(nextHist);
        setActiveTab(nextHist[nextHist.length - 1]);
        window.history.pushState({ studyProGuard: true }, '');
        return;
      }
      if (activeTabRef.current !== 'home') {
        setTabHistory(['home']);
        setActiveTab('home');
        window.history.pushState({ studyProGuard: true }, '');
        return;
      }

      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        allowingExit = true;
        window.history.back();
      } else {
        lastBackPressRef.current = now;
        setExitToast(true);
        setTimeout(() => setExitToast(false), 2000);
        window.history.pushState({ studyProGuard: true }, '');
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [unlocked]);

  useEffect(() => {
    if (!unlocked) return;
    loadManifest()
      .then(setManifest)
      .catch((err) => setLoadError(String(err)));
    setVideosLoading(true);
    loadVideosIndex()
      .then((vidx) => setVideos(vidx.videos || []))
      .catch(() => {})
      .finally(() => setVideosLoading(false));
    loadIdMap().then((map) => {
      if (!map) return;
      idMapRef.current = map;
      setProgress((p) => migrateProgress(p, map));
    });
    const seen = localStorage.getItem(SEEN_VERSION_KEY);
    if (seen && seen !== APP_VERSION) {
      setShowVersionToast(true);
    } else if (!seen) {
      localStorage.setItem(SEEN_VERSION_KEY, APP_VERSION);
    }
  }, [unlocked]);

  useEffect(() => {
    if (!unlocked || !manifest || deepLinkHandledRef.current) return;
    const raw = new URLSearchParams(window.location.search).get('q');
    if (!raw) return;
    const ids = Array.from(
      new Set(
        raw
          .split(',')
          .map((s) => s.trim())
          .filter((s) => /^[A-Z0-9][A-Z0-9_-]{3,40}$/i.test(s))
      )
    );
    if (ids.length === 0) {
      deepLinkHandledRef.current = true;
      return;
    }

    let cancelled = false;
    setLoadingQuiz(true);
    Promise.all([
      loadAllQuestions(
        manifest.specialties.map((s) => s.id),
        true
      ),
      loadIdMap().catch(() => null),
    ])
      .then(([allQ, idMap]) => {
        if (cancelled) return;
        deepLinkHandledRef.current = true;
        const byId = new Map(allQ.map((q) => [q.id, q]));
        const qAliases = idMap?.aliases?.q || {};
        const seenResolved = new Set<string>();
        const found: typeof allQ = [];
        for (const rawId of ids) {
          let curId = rawId;
          let resolvedQ = byId.get(curId);
          for (let hop = 0; hop < 4; hop += 1) {
            const nextFromMerge = resolvedQ?.mergedInto;
            const nextFromAlias = !resolvedQ ? qAliases[curId] : undefined;
            const nextId =
              nextFromMerge && nextFromMerge !== curId
                ? nextFromMerge
                : nextFromAlias && nextFromAlias !== curId
                  ? nextFromAlias
                  : undefined;
            if (!nextId) break;
            const candidate = byId.get(nextId);
            if (!candidate) break;
            curId = nextId;
            resolvedQ = candidate;
          }
          if (resolvedQ && !seenResolved.has(resolvedQ.id)) {
            seenResolved.add(resolvedQ.id);
            found.push(resolvedQ);
          }
        }
        if (found.length > 0) {
          setSession({
            title: `Tinjau Soal (${found.length})`,
            subtitle: found.map((q) => q.id).slice(0, 3).join(' • '),
            questions: found,
            mode: 'practice',
            activeRecallFirst: false,
          });
        }
        window.history.replaceState(
          window.history.state,
          '',
          `${window.location.pathname}${window.location.hash}`
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingQuiz(false);
      });
    return () => {
      cancelled = true;
    };
  }, [unlocked, manifest]);

  useEffect(() => {
    if (!isNativeApp()) return;
    if (!unlocked || !isOnline || !progress.settings.autoCheckUpdates || !shouldAutoCheck(progress.settings.autoCheckUpdates)) return;
    checkForAppUpdate().then((res) => {
      if (res.status === 'update_available') {
        setAvailableUpdate(res);
      }
    });
  }, [unlocked, isOnline, progress.settings.autoCheckUpdates]);

  useEffect(() => {
    if (isNativeApp() || !unlocked || !isOnline) return;
    let cancelled = false;
    const runCheck = () => {
      const now = Date.now();
      if (now - lastPwaAutoCheckRef.current < 10 * 60 * 1000) return;
      lastPwaAutoCheckRef.current = now;
      void checkRemotePwaVersion().then((meta) => {
        if (!cancelled && meta) {
          setAvailablePwaUpdate(meta);
        }
      });
    };
    runCheck();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') runCheck();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [unlocked, isOnline]);

  // O01 + B04: Debounce localStorage writes (400ms), flag quota errors, and flush on hide/unload
  useEffect(() => {
    document.documentElement.classList.toggle('dark', progress.settings.darkMode);
    const timer = window.setTimeout(() => {
      const ok = saveProgress(progressRef.current);
      setSaveFailed(!ok);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [progress]);

  useEffect(() => {
    const flushNow = () => {
      const ok = saveProgress(progressRef.current);
      setSaveFailed(!ok);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('beforeunload', flushNow);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // B03: Trigger in-app scheduled notification safely via ServiceWorkerRegistration (Chrome Android forbids bare constructor)
  useEffect(() => {
    if (!progress.planConfig.notificationsEnabled || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    const today = todayISO();
    const answered = progress.dailyLogs[today]?.answered || 0;
    if (answered === 0) {
      const [hh, mm] = progress.planConfig.reminderTime.split(':').map(Number);
      const now = new Date();
      if (now.getHours() > hh || (now.getHours() === hh && now.getMinutes() >= mm)) {
        const key = `notified_${today}`;
        if (!sessionStorage.getItem(key)) {
          sessionStorage.setItem(key, '1');
          const title = 'UKMPPD Active Mastery';
          const opts = { body: 'Misi belajar hari ini belum disentuh! Yuk 5 soal Active Recall sekarang.' };
          void (async () => {
            try {
              if ('serviceWorker' in navigator) {
                const reg = await navigator.serviceWorker.getRegistration();
                if (reg && 'showNotification' in reg) {
                  await reg.showNotification(title, opts);
                  return;
                }
              }
              new Notification(title, opts);
            } catch {
              // Chrome Android blocks window.Notification constructor when SW reg is absent
            }
          })();
        }
      }
    }
  }, [progress.planConfig, progress.dailyLogs]);

  const handleRecordAnswer = (
    questionId: string,
    specialty: string,
    isCorrect: boolean,
    rating: SRSRating,
    elapsedSec: number
  ) => {
    const today = todayISO();
    setProgress((prev) => {
      const prevRec = prev.srs[questionId];
      const nextRec = updateSRSRecord(prevRec, questionId, specialty, rating, isCorrect);
      const prevLog = prev.dailyLogs[today] || {
        date: today,
        answered: 0,
        correct: 0,
        flashcards: 0,
        minutes: 0,
        xp: 0,
      };
      const xpGain = isCorrect ? 15 : 6;
      const streak = nextStreak(prev.lastStudyDate, prev.streakDays, today);

      return {
        ...prev,
        xp: prev.xp + xpGain,
        streakDays: streak,
        lastStudyDate: today,
        srs: { ...prev.srs, [questionId]: nextRec },
        dailyLogs: {
          ...prev.dailyLogs,
          [today]: {
            ...prevLog,
            answered: prevLog.answered + 1,
            correct: prevLog.correct + (isCorrect ? 1 : 0),
            minutes: prevLog.minutes + Math.max(1, Math.round(elapsedSec / 60)),
            xp: prevLog.xp + xpGain,
          },
        },
      };
    });
  };

  const handleAdjustSrsRating = (
    questionId: string,
    specialty: string,
    isCorrect: boolean,
    rating: SRSRating,
    prevSnapshot?: SRSRecord,
    prevCorrect?: boolean
  ) => {
    const today = todayISO();
    setProgress((prev) => {
      // BUG-L01 + N01: compute SRS from pre-answer snapshot and reconcile dailyLogs/xp delta if correctness flipped
      const nextRec = updateSRSRecord(prevSnapshot, questionId, specialty, rating, isCorrect);
      let nextXp = prev.xp;
      let nextLogs = prev.dailyLogs;
      if (prevCorrect !== undefined && prevCorrect !== isCorrect) {
        const correctDelta = isCorrect ? 1 : -1;
        const xpDelta = isCorrect ? 10 : -10;
        const curLog = prev.dailyLogs[today] || {
          date: today,
          answered: 0,
          correct: 0,
          flashcards: 0,
          minutes: 0,
          xp: 0,
        };
        nextXp = Math.max(0, prev.xp + xpDelta);
        nextLogs = {
          ...prev.dailyLogs,
          [today]: {
            ...curLog,
            correct: Math.max(0, curLog.correct + correctDelta),
            xp: Math.max(0, curLog.xp + xpDelta),
          },
        };
      }
      return {
        ...prev,
        xp: nextXp,
        dailyLogs: nextLogs,
        srs: { ...prev.srs, [questionId]: nextRec },
      };
    });
  };

  const handleRateFlashcard = (fc: Flashcard, easy: boolean) => {
    const today = todayISO();
    setProgress((prev) => {
      const nextRec = updateSRSRecord(
        prev.flashcardSrs[fc.id],
        fc.id,
        fc.specialty,
        easy ? 'easy' : 'again',
        easy
      );
      const prevLog = prev.dailyLogs[today] || {
        date: today,
        answered: 0,
        correct: 0,
        flashcards: 0,
        minutes: 0,
        xp: 0,
      };
      return {
        ...prev,
        xp: prev.xp + 8,
        streakDays: nextStreak(prev.lastStudyDate, prev.streakDays, today),
        lastStudyDate: today,
        flashcardSrs: { ...prev.flashcardSrs, [fc.id]: nextRec },
        dailyLogs: {
          ...prev.dailyLogs,
          [today]: {
            ...prevLog,
            flashcards: prevLog.flashcards + 1,
            xp: prevLog.xp + 8,
          },
        },
      };
    });
  };

  const resolvedFeedbackWebhookUrl = resolveFeedbackWebhookUrl(progress.settings);
  const webhookCheck = validateFeedbackWebhookUrl(resolvedFeedbackWebhookUrl);
  const validFeedbackWebhookUrl =
    webhookCheck.valid && webhookCheck.normalized ? webhookCheck.normalized : '';
  const hasUnsyncedFeedback = (progress.feedbackQueue || []).some((fb) => fb.status !== 'sent');

  const handleSubmitFeedback = useCallback(
    async (record: QuestionFeedbackRecord): Promise<QuestionFeedbackRecord> => {
      setProgress((prev) => ({
        ...prev,
        feedbackQueue: [record, ...(prev.feedbackQueue || [])],
      }));

      const currentUrl = resolveFeedbackWebhookUrl(progressRef.current.settings);
      const check = validateFeedbackWebhookUrl(currentUrl);

      if (!check.valid || !check.normalized) {
        const queued: QuestionFeedbackRecord = {
          ...record,
          status: 'pending',
          lastError: check.error || 'URL Web App Google Apps Script belum dipasang di Pengaturan.',
        };
        setProgress((prev) => ({
          ...prev,
          feedbackQueue: (prev.feedbackQueue || []).map((item) =>
            item.id === queued.id ? queued : item
          ),
        }));
        return queued;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const offlineRec: QuestionFeedbackRecord = {
          ...record,
          status: 'pending',
          lastError: 'Perangkat sedang offline — akan otomatis terkirim saat online.',
        };
        setProgress((prev) => ({
          ...prev,
          feedbackQueue: (prev.feedbackQueue || []).map((item) =>
            item.id === offlineRec.id ? offlineRec : item
          ),
        }));
        return offlineRec;
      }

      const res = await sendFeedbackToSheet(record, check.normalized);
      const updated: QuestionFeedbackRecord = res.ok
        ? {
            ...record,
            status: 'sent',
            syncedAt: new Date().toISOString(),
            sheetRow: res.row,
            lastError: undefined,
          }
        : {
            ...record,
            status: 'failed',
            lastError: res.error || 'Gagal menghubungi Google Sheets.',
          };

      setProgress((prev) => ({
        ...prev,
        feedbackQueue: (prev.feedbackQueue || []).map((item) =>
          item.id === updated.id ? updated : item
        ),
      }));
      return updated;
    },
    []
  );

  const handleSyncPendingFeedbacks = useCallback(async (): Promise<{
    attempted: number;
    sent: number;
    failed: number;
  }> => {
    if (syncingFeedbackRef.current) {
      return { attempted: 0, sent: 0, failed: 0 };
    }
    const currentUrl = resolveFeedbackWebhookUrl(progressRef.current.settings);
    const check = validateFeedbackWebhookUrl(currentUrl);
    if (!check.valid || !check.normalized) {
      return { attempted: 0, sent: 0, failed: 0 };
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { attempted: 0, sent: 0, failed: 0 };
    }

    const pendingItems = (progressRef.current.feedbackQueue || []).filter(
      (fb) => fb.status !== 'sent'
    );
    if (pendingItems.length === 0) {
      return { attempted: 0, sent: 0, failed: 0 };
    }

    syncingFeedbackRef.current = true;
    let sent = 0;
    let failed = 0;

    try {
      for (const item of pendingItems) {
        const res = await sendFeedbackToSheet(item, check.normalized);
        const nextItem: QuestionFeedbackRecord = res.ok
          ? {
              ...item,
              status: 'sent',
              syncedAt: new Date().toISOString(),
              sheetRow: res.row,
              lastError: undefined,
            }
          : {
              ...item,
              status: 'failed',
              lastError: res.error || 'Gagal mengirim ke Google Sheets.',
            };

        if (res.ok) sent += 1;
        else failed += 1;

        setProgress((prev) => ({
          ...prev,
          feedbackQueue: (prev.feedbackQueue || []).map((cur) =>
            cur.id === nextItem.id ? nextItem : cur
          ),
        }));
      }
      return { attempted: pendingItems.length, sent, failed };
    } finally {
      syncingFeedbackRef.current = false;
    }
  }, []);

  const handleDeleteFeedback = useCallback((id: string) => {
    setProgress((prev) => ({
      ...prev,
      feedbackQueue: (prev.feedbackQueue || []).filter((fb) => fb.id !== id),
    }));
  }, []);

  const handleClearSentFeedbacks = useCallback(() => {
    setProgress((prev) => ({
      ...prev,
      feedbackQueue: (prev.feedbackQueue || []).filter((fb) => fb.status !== 'sent'),
    }));
  }, []);

  const handleToggleHideQuestion = useCallback((questionId: string) => {
    setProgress((prev) => {
      const cur = prev.hiddenQuestionIds || [];
      const exists = cur.includes(questionId);
      return {
        ...prev,
        hiddenQuestionIds: exists ? cur.filter((id) => id !== questionId) : [...cur, questionId],
      };
    });
  }, []);

  const handleClearHiddenQuestions = useCallback(() => {
    setProgress((prev) => ({
      ...prev,
      hiddenQuestionIds: [],
    }));
  }, []);

  useEffect(() => {
    if (!unlocked || !isOnline || !validFeedbackWebhookUrl || !hasUnsyncedFeedback) return;
    const syncKey = `${unlocked}:${isOnline}:${validFeedbackWebhookUrl}`;
    if (lastAutoSyncKeyRef.current === syncKey) return;
    lastAutoSyncKeyRef.current = syncKey;
    void handleSyncPendingFeedbacks();
  }, [unlocked, isOnline, validFeedbackWebhookUrl, hasUnsyncedFeedback, handleSyncPendingFeedbacks]);

  const launchRandomQuiz = async (opts: {
    count: number;
    filter: 'smart' | 'all' | 'unseen' | 'wrong' | 'bookmarked';
    activeRecall: boolean;
    qualityFilter?: QuestionQualityFilter;
    title?: string;
  }) => {
    if (!manifest) return;
    setLoadingQuiz(true);
    try {
      const allQ = await loadAllQuestions(
        manifest.specialties.map((s) => s.id),
        Boolean(progress.settings.includeExtra2025)
      );
      const qFilter: QuestionQualityFilter = opts.qualityFilter || 'eligible';
      const hiddenIds = progress.hiddenQuestionIds || [];
      const eligible = allQ.filter((q) =>
        isQuestionQuizEligible(q, { mode: 'practice', qualityFilter: qFilter, hiddenIds })
      );
      let pool = eligible;
      if (opts.filter === 'unseen') {
        pool = shuffleArray(pool.filter((q) => !progress.srs[q.id]));
      } else if (opts.filter === 'wrong') {
        pool = shuffleArray(pool.filter((q) => progress.srs[q.id] && !progress.srs[q.id].lastCorrect));
      } else if (opts.filter === 'bookmarked') {
        pool = shuffleArray(allQ.filter((q) => progress.bookmarks.includes(q.id)));
      } else if (opts.filter === 'smart') {
        pool = pickSmartMixQuestions(
          eligible,
          progress,
          manifest.specialties,
          opts.count,
          qFilter !== 'all'
        );
      } else {
        pool = shuffleArray(pool);
      }

      setSession({
        title: opts.title || 'Latihan Random UKMPPD',
        subtitle: `${Math.min(opts.count, pool.length)} Soal`,
        questions: pool.slice(0, opts.count),
        mode: 'practice',
        activeRecallFirst: opts.activeRecall,
      });
    } finally {
      setLoadingQuiz(false);
    }
  };

  const launchSpecialtyQuiz = async (opts: {
    specialtyId: string;
    count: number;
    categoryFilter: string;
    activeRecall: boolean;
    qualityFilter?: QuestionQualityFilter;
  }) => {
    if (!manifest) return;
    setLoadingQuiz(true);
    try {
      const qs = await loadSpecialtyQuestions(
        opts.specialtyId,
        Boolean(progress.settings.includeExtra2025)
      );
      const qFilter: QuestionQualityFilter = opts.qualityFilter || 'eligible';
      const hiddenIds = progress.hiddenQuestionIds || [];
      let pool = qs.filter((q) =>
        isQuestionQuizEligible(q, { mode: 'practice', qualityFilter: qFilter, hiddenIds })
      );
      let filterLabel = opts.categoryFilter;
      if (opts.categoryFilter === 'extra_2025') {
        pool = pool.filter((q) => matchesCategoryFilter(q, 'extra_2025'));
        filterLabel = 'Extra Materi 2025';
      } else if (opts.categoryFilter === 'intensive_feb27') {
        pool = pool.filter((q) => matchesCategoryFilter(q, 'intensive_feb27'));
        filterLabel = 'Intensive UKDI Feb 27';
      } else if (opts.categoryFilter.startsWith('provider:')) {
        const provName = opts.categoryFilter.slice('provider:'.length);
        pool = pool.filter((q) => matchesCategoryFilter(q, opts.categoryFilter));
        filterLabel = `Penyedia: ${provName}`;
      } else if (opts.categoryFilter !== 'all') {
        pool = pool.filter((q) => matchesCategoryFilter(q, opts.categoryFilter));
      } else {
        filterLabel = 'Semua Sumber';
      }
      const picked =
        pool.length > 0
          ? pickSmartMixQuestions(pool, progress, manifest.specialties, opts.count, false)
          : [];
      const specName = manifest.specialties.find((s) => s.id === opts.specialtyId)?.shortName || opts.specialtyId;
      setSession({
        title: `Bidang ${specName}`,
        subtitle: filterLabel,
        questions: picked,
        mode: 'practice',
        activeRecallFirst: opts.activeRecall,
      });
    } finally {
      setLoadingQuiz(false);
    }
  };

  const toggleStudiedSubtopic = useCallback((subtopicId: string) => {
    setProgress((p) => {
      const cur = { ...(p.studiedSubtopics || {}) };
      if (cur[subtopicId]) {
        delete cur[subtopicId];
      } else {
        cur[subtopicId] = todayISO();
      }
      return { ...p, studiedSubtopics: cur };
    });
  }, []);

  const launchSubtopicQuiz = async (specialty: string, subtopic: StudySubtopic) => {
    if (!manifest) return;
    setLoadingQuiz(true);
    try {
      const includeExtra = Boolean(progress.settings.includeExtra2025);
      const hiddenIds = progress.hiddenQuestionIds || [];
      const idSet = new Set(subtopic.questionIds || []);
      const primaryQs = await loadSpecialtyQuestions(specialty, includeExtra);
      const eligiblePrimary = primaryQs.filter((q) =>
        isQuestionQuizEligible(q, { mode: 'practice', qualityFilter: 'eligible', hiddenIds })
      );
      let pool = eligiblePrimary.filter((q) => idSet.has(q.id) || q.studySubtopicId === subtopic.id);

      // Load remaining specialties if cross-specialty questions are linked to this subtopic
      if (pool.length < Math.min(subtopic.questionCount, 10)) {
        const allQs = await loadAllQuestions(
          manifest.specialties.map((s) => s.id),
          includeExtra
        );
        const eligibleAll = allQs.filter((q) =>
          isQuestionQuizEligible(q, { mode: 'practice', qualityFilter: 'eligible', hiddenIds })
        );
        const crossPool = eligibleAll.filter(
          (q) => idSet.has(q.id) || q.studySubtopicId === subtopic.id
        );
        if (crossPool.length > pool.length) {
          pool = crossPool;
        }
      }

      if (pool.length === 0) {
        pool = eligiblePrimary.filter((q) => q.answerVerified).slice(0, 15);
      }
      const specName = manifest.specialties.find((s) => s.id === specialty)?.shortName || specialty;
      setSession({
        title: `Latih: ${subtopic.title}`,
        subtitle: `${specName} • ${pool.length} Soal`,
        questions: shuffleArray(pool),
        mode: 'practice',
        activeRecallFirst: progress.settings.activeRecallDefault,
        subtopicId: subtopic.id,
        subtopicTitle: subtopic.title,
      });
    } finally {
      setLoadingQuiz(false);
    }
  };

  const launchDueSrsQuiz = async () => {
    if (!manifest) return;
    const dueIds = new Set(getDueIds(progress.srs));
    if (dueIds.size === 0) {
      return launchRandomQuiz({
        count: 10,
        filter: 'smart',
        activeRecall: progress.settings.activeRecallDefault,
        title: 'Smart Mix Anti-Lupa',
      });
    }
    setLoadingQuiz(true);
    try {
      const allQ = await loadAllQuestions(
        manifest.specialties.map((s) => s.id),
        Boolean(progress.settings.includeExtra2025)
      );
      const hiddenIds = progress.hiddenQuestionIds || [];
      const dueQs = shuffleArray(
        allQ.filter(
          (q) =>
            dueIds.has(q.id) &&
            isQuestionQuizEligible(q, { mode: 'practice', qualityFilter: 'eligible', hiddenIds })
        )
      ).slice(0, 20);
      setSession({
        title: 'Review Spaced Repetition',
        subtitle: `${dueQs.length} soal jatuh tempo`,
        questions: dueQs,
        mode: 'practice',
        activeRecallFirst: progress.settings.activeRecallDefault,
      });
    } finally {
      setLoadingQuiz(false);
    }
  };

  const launchEntranceTest = async (forceNew = false) => {
    if (!manifest) return;
    setLoadingQuiz(true);
    try {
      const allQ = await loadAllQuestions(
        manifest.specialties.map((s) => s.id),
        false
      );
      const byId = new Map(allQ.map((q) => [q.id, q]));
      const existing = progress.entranceTest;
      const expectedTotal = manifest.specialties.length * ENTRANCE_QUESTIONS_PER_SPECIALTY;
      const existingAnsweredCount = Object.keys(existing?.answers || {}).length;
      const shouldResume =
        !forceNew &&
        existing &&
        !existing.completedAt &&
        Array.isArray(existing.questionIds) &&
        existing.questionIds.length > 0 &&
        (existingAnsweredCount > 0 || existing.questionIds.length === expectedTotal);

      if (shouldResume && existing) {
        const resumed = existing.questionIds
          .map((id) => byId.get(id))
          .filter((q): q is NonNullable<typeof q> => Boolean(q));
        if (resumed.length > 0) {
          setSession({
            title: 'Entrance Test Baseline',
            subtitle: `${ENTRANCE_QUESTIONS_PER_SPECIALTY} Soal × ${manifest.specialties.length} Bidang`,
            questions: resumed,
            mode: 'cbt',
            activeRecallFirst: false,
            isEntranceTest: true,
            initialAnswers: existing.answers || {},
          });
          return;
        }
      }

      const hiddenIds = progress.hiddenQuestionIds || [];
      const picked: typeof allQ = [];
      for (const s of manifest.specialties) {
        const verified = allQ.filter(
          (q) =>
            q.specialty === s.id &&
            isQuestionQuizEligible(q, { mode: 'cbt', hiddenIds })
        );
        const pool =
          verified.length >= ENTRANCE_QUESTIONS_PER_SPECIALTY
            ? verified
            : allQ.filter(
                (q) =>
                  q.specialty === s.id &&
                  isQuestionQuizEligible(q, { mode: 'practice', qualityFilter: 'eligible', hiddenIds })
              );
        picked.push(...shuffleArray(pool).slice(0, ENTRANCE_QUESTIONS_PER_SPECIALTY));
      }
      const shuffled = shuffleArray(picked);
      const qIds = shuffled.map((q) => q.id);

      setProgress((prev) => ({
        ...prev,
        entranceTest: {
          startedAt: todayISO(),
          questionIds: qIds,
          answers: {},
        },
      }));

      setSession({
        title: 'Entrance Test Baseline',
        subtitle: `${ENTRANCE_QUESTIONS_PER_SPECIALTY} Soal × ${manifest.specialties.length} Bidang`,
        questions: shuffled,
        mode: 'cbt',
        activeRecallFirst: false,
        isEntranceTest: true,
        initialAnswers: {},
      });
    } finally {
      setLoadingQuiz(false);
    }
  };

  const handleEntranceAnswer = (questionId: string, letter: string) => {
    setProgress((prev) => {
      const cur = prev.entranceTest;
      if (!cur || cur.completedAt) return prev;
      return {
        ...prev,
        entranceTest: {
          ...cur,
          answers: { ...cur.answers, [questionId]: letter },
        },
      };
    });
  };

  const handleCompleteEntranceTest = (payload: {
    answers: Array<{ questionId: string; specialty: string; isCorrect: boolean }>;
    baselineAccuracy: number;
    baselineBySpecialty: Record<string, number>;
  }) => {
    const today = todayISO();
    setProgress((prev) => {
      const nextSrs = { ...prev.srs };
      let correctCount = 0;
      let xpGain = 0;

      for (const item of payload.answers) {
        if (item.isCorrect) correctCount += 1;
        xpGain += item.isCorrect ? 15 : 6;
        nextSrs[item.questionId] = updateSRSRecord(
          nextSrs[item.questionId],
          item.questionId,
          item.specialty,
          item.isCorrect ? 'good' : 'again',
          item.isCorrect
        );
      }

      const prevLog = prev.dailyLogs[today] || {
        date: today,
        answered: 0,
        correct: 0,
        flashcards: 0,
        minutes: 0,
        xp: 0,
      };
      const streak = nextStreak(prev.lastStudyDate, prev.streakDays, today);

      const curEntrance = prev.entranceTest || {
        startedAt: today,
        questionIds: payload.answers.map((a) => a.questionId),
        answers: {},
      };

      return {
        ...prev,
        xp: prev.xp + xpGain,
        streakDays: streak,
        lastStudyDate: today,
        srs: nextSrs,
        dailyLogs: {
          ...prev.dailyLogs,
          [today]: {
            ...prevLog,
            answered: prevLog.answered + payload.answers.length,
            correct: prevLog.correct + correctCount,
            minutes: prevLog.minutes + Math.max(5, Math.round(payload.answers.length * 0.5)),
            xp: prevLog.xp + xpGain,
          },
        },
        entranceTest: {
          ...curEntrance,
          completedAt: today,
          baselineAccuracy: payload.baselineAccuracy,
          baselineBySpecialty: payload.baselineBySpecialty,
        },
      };
    });
  };

  const launchCbt = async (count: number) => {
    if (!manifest) return;
    setLoadingQuiz(true);
    try {
      const allQ = await loadAllQuestions(
        manifest.specialties.map((s) => s.id),
        Boolean(progress.settings.includeExtra2025)
      );
      const hiddenIds = progress.hiddenQuestionIds || [];
      const verified = allQ.filter((q) =>
        isQuestionQuizEligible(q, { mode: 'cbt', hiddenIds })
      );
      // Proportional blueprint sampling using normalized weights & largest remainder (T10)
      const specs = manifest.specialties;
      const totalWeight = specs.reduce((acc, s) => acc + s.weight, 0) || 100;
      const rawQuotas = specs.map((s) => {
        const exact = (s.weight / totalWeight) * count;
        return { s, quota: Math.floor(exact), rem: exact - Math.floor(exact) };
      });
      let remaining = count - rawQuotas.reduce((acc, q) => acc + q.quota, 0);
      rawQuotas
        .slice()
        .sort((a, b) => b.rem - a.rem)
        .forEach((item) => {
          if (remaining > 0) {
            item.quota += 1;
            remaining -= 1;
          }
        });

      let picked: typeof verified = [];
      for (const { s, quota } of rawQuotas) {
        if (quota <= 0) continue;
        const specPool = shuffleArray(verified.filter((q) => q.specialty === s.id));
        picked.push(...specPool.slice(0, quota));
      }
      picked = shuffleArray(picked).slice(0, count);
      setSession({
        title: `Simulasi CBT (${count} Soal)`,
        subtitle: 'Mode Ujian',
        questions: picked,
        mode: 'cbt',
        activeRecallFirst: false,
        timeLimitSec: count * 60,
      });
    } finally {
      setLoadingQuiz(false);
    }
  };

  const toggleVideoSegment = useCallback((seg: PlannerVideoSegment) => {
    setProgress((p) => toggleVideoSegmentInProgress(p, seg, todayISO()));
  }, []);

  const toggleFullVideo = useCallback((videoId: string, durationSec: number) => {
    setProgress((p) => toggleFullVideoInProgress(p, videoId, durationSec, todayISO()));
  }, []);

  const launchPlannerQuiz = async (opts: PlannerQuizLaunchOpts) => {
    if (!manifest) return;
    setLoadingQuiz(true);
    try {
      const specsToLoad =
        opts.specialties.length > 0
          ? opts.specialties
          : manifest.specialties.map((s) => s.id);
      const qs = await loadAllQuestions(
        specsToLoad,
        Boolean(progress.settings.includeExtra2025)
      );
      const hiddenIds = progress.hiddenQuestionIds || [];
      const mode = opts.quizStyle === 'cbt_timed' ? 'cbt' : 'practice';
      const eligible = qs.filter((q) =>
        isQuestionQuizEligible(q, {
          mode,
          qualityFilter: 'eligible',
          hiddenIds,
        })
      );
      const picked = pickSmartMixQuestions(
        eligible,
        progress,
        manifest.specialties,
        opts.count,
        true
      );
      const mpq = opts.minutesPerQuestion || progress.planConfig.minutesPerQuestion || 2;
      setSession({
        sessionKey: `planner-${Date.now()}`,
        title: opts.title || 'Misi Study Planner',
        subtitle: opts.subtitle || `${picked.length} soal`,
        questions: picked,
        mode,
        activeRecallFirst: opts.quizStyle === 'active_recall',
        timeLimitSec:
          mode === 'cbt' ? Math.max(300, Math.round(picked.length * mpq * 60)) : undefined,
        minutesPerQuestion: mpq,
        autoBreakEveryQuestions: opts.autoBreakEveryQuestions,
      });
    } finally {
      setLoadingQuiz(false);
    }
  };

  const launchEndlessDrill = async (opts: EndlessDrillLaunchOpts) => {
    if (!manifest) return;
    const round = opts.round || 1;
    if (round === 1) {
      endlessDrillSeenRef.current = new Set();
    }
    lastEndlessDrillOptsRef.current = { ...opts, round };

    setLoadingQuiz(true);
    try {
      const specsToLoad =
        opts.strategy === 'custom_specs' && opts.specialties && opts.specialties.length > 0
          ? opts.specialties
          : manifest.specialties.map((s) => s.id);
      const allQ = await loadAllQuestions(
        specsToLoad,
        Boolean(progress.settings.includeExtra2025)
      );
      const hiddenIds = progress.hiddenQuestionIds || [];
      const mode = opts.quizStyle === 'cbt_timed' ? 'cbt' : 'practice';
      const eligible = allQ.filter((q) =>
        isQuestionQuizEligible(q, {
          mode,
          qualityFilter: 'eligible',
          hiddenIds,
        })
      );

      const seenInMarathon = endlessDrillSeenRef.current;
      let freshPool = eligible.filter((q) => !seenInMarathon.has(q.id));
      if (freshPool.length < opts.batchSize && eligible.length > 0) {
        // Wrap around cleanly only after exhausting all unseen questions in this marathon
        endlessDrillSeenRef.current = new Set();
        freshPool = eligible;
      }

      const curSrs = progressRef.current.srs;
      let picked: typeof eligible = [];

      if (opts.strategy === 'unseen_all' || opts.strategy === 'custom_specs') {
        const neverAnswered = shuffleArray(freshPool.filter((q) => !curSrs[q.id]));
        const previouslyAnswered = shuffleArray(freshPool.filter((q) => Boolean(curSrs[q.id])));
        picked = [...neverAnswered, ...previouslyAnswered].slice(0, opts.batchSize);
      } else if (opts.strategy === 'wrong_and_srs') {
        const dueSet = new Set(getDueIds(curSrs));
        const wrongOrDue = shuffleArray(
          freshPool.filter((q) => {
            const rec = curSrs[q.id];
            return Boolean(rec && (!rec.lastCorrect || dueSet.has(q.id)));
          })
        );
        const remainder = pickSmartMixQuestions(
          freshPool.filter((q) => !wrongOrDue.some((w) => w.id === q.id)),
          progressRef.current,
          manifest.specialties,
          Math.max(0, opts.batchSize - wrongOrDue.length),
          true
        );
        picked = [...wrongOrDue, ...remainder].slice(0, opts.batchSize);
      } else {
        picked = pickSmartMixQuestions(
          freshPool,
          progressRef.current,
          manifest.specialties,
          opts.batchSize,
          true
        );
      }

      for (const q of picked) {
        endlessDrillSeenRef.current.add(q.id);
      }

      const strategyName =
        opts.strategy === 'unseen_all'
          ? 'Soal Baru 18 Stase'
          : opts.strategy === 'wrong_and_srs'
          ? 'Soal Salah & SRS'
          : opts.strategy === 'custom_specs'
          ? 'Stase Pilihan'
          : 'Smart Mix Blueprint';

      setSession({
        sessionKey: `endless-${round}-${Date.now()}`,
        title: `Latihan Tanpa Batas • Ronde #${round}`,
        subtitle: `${strategyName} • ${picked.length} Soal`,
        questions: picked,
        mode,
        activeRecallFirst: opts.quizStyle === 'active_recall',
        timeLimitSec:
          mode === 'cbt'
            ? Math.max(300, Math.round(picked.length * opts.minutesPerQuestion * 60))
            : undefined,
        isEndlessDrill: true,
        drillRound: round,
        drillBatchSize: opts.batchSize,
        drillStrategy: opts.strategy,
        drillSpecialties: opts.specialties,
        minutesPerQuestion: opts.minutesPerQuestion,
        autoBreakEveryQuestions: opts.autoBreakEveryQuestions,
      });
    } finally {
      setLoadingQuiz(false);
    }
  };

  const launchMission = async (specs: string[], count: number) => {
    const cfg = progress.planConfig;
    const quizStyle = cfg.quizStyle || (progress.settings.activeRecallDefault ? 'active_recall' : 'instant_review');
    const mpq = cfg.minutesPerQuestion || 2;
    const autoBreakEveryQuestions =
      cfg.autoBreakEnabled !== false
        ? Math.max(8, Math.round((cfg.breakIntervalMinutes || 50) / mpq))
        : undefined;
    await launchPlannerQuiz({
      specialties: specs,
      count,
      quizStyle,
      title: 'Misi Study Planner Hari Ini',
      subtitle: `${count} soal (${mpq} mnt/soal)`,
      minutesPerQuestion: mpq,
      autoBreakEveryQuestions,
    });
  };

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const expectedPin = localStorage.getItem('ws_pin_v1') || '2611';
    if (pinInput.trim() === expectedPin) {
      localStorage.setItem(ACCESS_KEY, '1');
      setPinError(false);
      setUnlocked(true);
    } else {
      setPinError(true);
    }
  };

  if (!unlocked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-100">
        <form
          onSubmit={handleUnlockSubmit}
          className="w-full max-w-xs space-y-4 rounded-3xl border border-slate-800 bg-slate-900 p-6 text-center shadow-2xl"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800 text-slate-300">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold tracking-tight">Workspace Sync</h1>
            <p className="mt-1 text-xs text-slate-400">Masukkan kode akses untuk membuka sesi lokal</p>
          </div>
          <input
            type="password"
            inputMode="numeric"
            maxLength={8}
            value={pinInput}
            onChange={(e) => {
              setPinInput(e.target.value);
              setPinError(false);
            }}
            placeholder="••••"
            autoFocus
            className="w-full rounded-xl border border-slate-700 bg-slate-950 py-3 text-center text-lg font-bold tracking-[0.4em] text-white focus:border-emerald-500 focus:outline-none"
          />
          {pinError && <p className="text-xs font-semibold text-rose-400">Kode tidak sesuai</p>}
          <button
            type="submit"
            className="w-full rounded-xl bg-emerald-600 py-3 text-xs font-extrabold text-white active:scale-[0.98]"
          >
            Buka Sesi
          </button>
        </form>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-center text-slate-200">
        <div>
          <p className="text-base font-bold text-rose-400">Gagal memuat data Bank Soal</p>
          <p className="mt-2 text-xs text-slate-400">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!manifest) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-200">
        <div className="text-center space-y-2">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-emerald-500 border-t-transparent" />
          <p className="text-xs font-semibold text-slate-400">Menyiapkan UKMPPD Active Mastery...</p>
        </div>
      </div>
    );
  }

  if (session) {
    return (
      <QuizSession
        key={session.sessionKey || session.title}
        config={session}
        specialties={manifest.specialties}
        progress={progress}
        onRecordAnswer={handleRecordAnswer}
        onAdjustSrsRating={handleAdjustSrsRating}
        onToggleBookmark={(id) =>
          setProgress((p) => ({
            ...p,
            bookmarks: p.bookmarks.includes(id)
              ? p.bookmarks.filter((b) => b !== id)
              : [...p.bookmarks, id],
          }))
        }
        onToggleHideQuestion={handleToggleHideQuestion}
        onSaveNote={(id, note) =>
          setProgress((p) => ({
            ...p,
            notes: { ...p.notes, [id]: note },
          }))
        }
        onToggleStudied={toggleStudiedSubtopic}
        onSubmitFeedback={handleSubmitFeedback}
        feedbackWebhookConfigured={Boolean(validFeedbackWebhookUrl)}
        onEntranceAnswer={handleEntranceAnswer}
        onCompleteEntranceTest={handleCompleteEntranceTest}
        onContinueEndlessDrill={
          session.isEndlessDrill && lastEndlessDrillOptsRef.current
            ? () => {
                const prev = lastEndlessDrillOptsRef.current;
                if (!prev) return;
                void launchEndlessDrill({ ...prev, round: (prev.round || 1) + 1 });
              }
            : undefined
        }
        registerBackHandler={registerModalBackHandler}
        onExit={() => setSession(null)}
      />
    );
  }

  const dark = progress.settings.darkMode;
  const dueCount = getDueIds(progress.srs).length;

  return (
    <div
      className={`min-h-screen pb-24 ${
        dark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'
      }`}
    >
      {/* Top App Bar */}
      <header
        className={`sticky top-0 z-30 border-b px-4 py-3 backdrop-blur-lg ${
          dark ? 'border-slate-800 bg-slate-950/90' : 'border-slate-200 bg-white/90'
        }`}
      >
        <div className="mx-auto flex max-w-lg items-center justify-between">
          <div>
            <h1 className="text-base font-black tracking-tight">
              UKMPPD <span className="text-emerald-400">Active Mastery</span>
            </h1>
          </div>
          <div className="flex items-center gap-2">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                <WifiOff className="h-3 w-3" /> Offline
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/15 px-2.5 py-1 text-xs font-extrabold text-orange-400">
              <Flame className="h-3.5 w-3.5" /> {progress.streakDays}
            </span>
            <button
              onClick={() =>
                setProgress((p) => ({
                  ...p,
                  settings: { ...p.settings, darkMode: !p.settings.darkMode },
                }))
              }
              className={`rounded-xl p-1.5 ${dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-200 text-slate-700'}`}
              title="Ganti Tema"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              onClick={() => setShowSettings((v) => !v)}
              className={`rounded-xl p-1.5 ${
                showSettings
                  ? 'bg-emerald-600 text-white'
                  : dark
                  ? 'bg-slate-800 text-slate-300'
                  : 'bg-slate-200 text-slate-700'
              }`}
              title="Pengaturan"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-lg px-4 pt-4">
        {saveFailed && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-rose-500/60 bg-rose-600/20 px-3.5 py-2.5 text-xs text-rose-100">
            <span className="font-bold">
              ⚠️ Progres gagal disimpan (penyimpanan penuh). Segera ekspor backup JSON agar data aman!
            </span>
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="shrink-0 rounded-lg bg-rose-600 px-2.5 py-1 font-extrabold text-white"
            >
              Backup
            </button>
          </div>
        )}
        {!isNativeApp() && !pwaState.isStandalone && pwaState.canInstall && !installBannerDismissed && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Smartphone className="h-4 w-4 shrink-0 text-cyan-400" />
              <span className="font-bold text-cyan-200 truncate">
                Pasang Study Pro di Layar Utama (tanpa APK)
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  triggerPwaInstall();
                }}
                className="rounded-lg bg-emerald-600 px-2.5 py-1 font-extrabold text-white"
              >
                Install
              </button>
              <button
                type="button"
                onClick={() => setInstallBannerDismissed(true)}
                className="rounded-lg p-1 text-slate-400 hover:text-white"
                aria-label="Tutup banner install"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {showVersionToast && (
          <div
            className={`mb-4 flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs ${
              dark
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-emerald-300 bg-emerald-50 text-emerald-900'
            }`}
          >
            <span className="font-bold">
              Update v{APP_VERSION} aktif — cek Riwayat Update!
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem(SEEN_VERSION_KEY, APP_VERSION);
                  setShowVersionToast(false);
                  setShowSettings(true);
                }}
                className="rounded-lg bg-emerald-600 px-2.5 py-1 font-extrabold text-white"
              >
                Lihat
              </button>
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem(SEEN_VERSION_KEY, APP_VERSION);
                  setShowVersionToast(false);
                }}
                className={`rounded-lg p-1 ${
                  dark ? 'text-slate-300 hover:text-white' : 'text-slate-500 hover:text-slate-900'
                }`}
                aria-label="Tutup notifikasi update"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {!isNativeApp() && availablePwaUpdate && (
          <div
            className={`mb-4 flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs ${
              dark
                ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-100'
                : 'border-cyan-300 bg-cyan-50 text-cyan-950'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <ArrowUpCircle className={`h-4 w-4 shrink-0 ${dark ? 'text-cyan-400' : 'text-cyan-700'}`} />
              <div className="min-w-0">
                <p className="font-extrabold truncate">
                  Update v{availablePwaUpdate.version} tersedia!
                </p>
                {pwaBannerMsg && (
                  <p className={`text-[10px] truncate ${dark ? 'text-cyan-200/90' : 'text-cyan-800'}`}>
                    {pwaBannerMsg}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={applyingPwaUpdate}
                onClick={async () => {
                  setApplyingPwaUpdate(true);
                  const res = await checkAndApplyPwaUpdate((step) => setPwaBannerMsg(step));
                  setPwaBannerMsg(res.message);
                  if (res.status !== 'updated') {
                    setApplyingPwaUpdate(false);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2.5 py-1 font-extrabold text-white disabled:opacity-60 active:scale-[0.98]"
              >
                <RefreshCw className={`h-3 w-3 ${applyingPwaUpdate ? 'animate-spin' : ''}`} />
                {applyingPwaUpdate ? 'Memuat...' : 'Terapkan'}
              </button>
              <button
                type="button"
                disabled={applyingPwaUpdate}
                onClick={() => setAvailablePwaUpdate(null)}
                className={`rounded-lg p-1 ${
                  dark ? 'text-slate-300 hover:text-white' : 'text-slate-500 hover:text-slate-900'
                }`}
                aria-label="Tutup banner update web"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {availableUpdate && availableUpdate.status === 'update_available' && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <ArrowUpCircle className="h-4 w-4 shrink-0 text-emerald-400" />
              <span className="font-bold text-emerald-200 truncate">
                Update APK v{availableUpdate.latestVersion} tersedia!
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href={availableUpdate.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg bg-emerald-600 px-2.5 py-1 font-extrabold text-white"
              >
                Update
              </a>
              <button
                onClick={() => setAvailableUpdate(null)}
                className="rounded-lg p-1 text-slate-400 hover:text-white"
                aria-label="Tutup banner update"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {loadingQuiz && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
            <div className="rounded-2xl bg-slate-900 px-6 py-4 text-center border border-slate-800">
              <div className="mx-auto h-7 w-7 animate-spin rounded-full border-3 border-emerald-500 border-t-transparent" />
              <p className="mt-2 text-xs font-bold text-slate-200">Meracik soal Active Recall...</p>
            </div>
          </div>
        )}

        {showSettings ? (
          <SettingsPage
            manifest={manifest}
            progress={progress}
            onUpdateSettings={(patch) =>
              setProgress((p) => ({ ...p, settings: { ...p.settings, ...patch } }))
            }
            onImportProgress={(next) =>
              setProgress(idMapRef.current ? migrateProgress(next, idMapRef.current) : next)
            }
            onResetProgress={() => {
              const fresh = defaultProgress();
              setProgress(fresh);
            }}
            onLockNow={() => {
              localStorage.removeItem(ACCESS_KEY);
              setPinInput('');
              setShowSettings(false);
              setUnlocked(false);
            }}
            onSyncFeedbackQueue={handleSyncPendingFeedbacks}
            onDeleteFeedback={handleDeleteFeedback}
            onClearSentFeedbacks={handleClearSentFeedbacks}
            onClearHiddenQuestions={handleClearHiddenQuestions}
            registerBackHandler={registerModalBackHandler}
            onBack={() => setShowSettings(false)}
          />
        ) : (
          <>
            {activeTab === 'home' && (
              <HomePage
                manifest={manifest}
                progress={progress}
                videos={videos}
                onStartQuick5={() =>
                  launchRandomQuiz({
                    count: 5,
                    filter: 'smart',
                    activeRecall: progress.settings.activeRecallDefault,
                    title: '5 Menit Aja! (Kilat)',
                  })
                }
                onStartRandom={(count) =>
                  launchRandomQuiz({
                    count,
                    filter: 'smart',
                    activeRecall: progress.settings.activeRecallDefault,
                  })
                }
                onStartDueSrs={launchDueSrsQuiz}
                onStartWeakest={(specId) =>
                  launchSpecialtyQuiz({
                    specialtyId: specId,
                    count: 15,
                    categoryFilter: 'all',
                    activeRecall: progress.settings.activeRecallDefault,
                  })
                }
                onStartTodayMission={launchMission}
                onStartEntranceTest={() => launchEntranceTest(false)}
                onOpenTab={(t) => navigateTab(t)}
              />
            )}

            {activeTab === 'quiz' && (
              <QuizHubPage
                manifest={manifest}
                progress={progress}
                onToggleActiveRecall={(nextVal) =>
                  setProgress((p) => ({
                    ...p,
                    settings: { ...p.settings, activeRecallDefault: nextVal },
                  }))
                }
                onStartRandom={launchRandomQuiz}
                onStartSpecialty={launchSpecialtyQuiz}
                onStartCbt={launchCbt}
                onStartEntranceTest={() => launchEntranceTest(false)}
              />
            )}

            {activeTab === 'planner' && (
              <PlannerPage
                manifest={manifest}
                progress={progress}
                videos={videos}
                videosLoading={videosLoading}
                onUpdatePlan={(cfg: StudyPlanConfig) =>
                  setProgress((p) => ({
                    ...p,
                    planConfig: {
                      ...cfg,
                      planAnchorDate: cfg.planAnchorDate || p.planConfig.planAnchorDate || todayISO(),
                    },
                  }))
                }
                onRebalance={() =>
                  setProgress((p) => ({
                    ...p,
                    scheduleOffsetDays: (p.scheduleOffsetDays || 0) + 1,
                    planConfig: {
                      ...p.planConfig,
                      recalculateSkipTodayCompleted: todayISO(),
                    },
                  }))
                }
                onToggleShiftToday={(shift: boolean) =>
                  setProgress((p) => ({
                    ...p,
                    planConfig: {
                      ...p.planConfig,
                      skipRestOfTodayDate: shift ? todayISO() : undefined,
                    },
                  }))
                }
                onToggleVideoSegment={toggleVideoSegment}
                onToggleFullVideo={toggleFullVideo}
                onStartPlannerQuiz={launchPlannerQuiz}
                onStartEndlessDrill={launchEndlessDrill}
                onStartCbtMock={launchCbt}
                onOpenLibrary={() => navigateTab('library')}
              />
            )}

            {activeTab === 'library' && (
              <LibraryPage
                manifest={manifest}
                progress={progress}
                onRateFlashcard={handleRateFlashcard}
                onToggleStudied={toggleStudiedSubtopic}
                onPracticeSubtopic={launchSubtopicQuiz}
                onZoomImage={(src) => setZoomImageUrl(src)}
                registerBackHandler={registerModalBackHandler}
              />
            )}

            {activeTab === 'stats' && (
              <StatsPage
                manifest={manifest}
                progress={progress}
                onOpenSettings={() => setShowSettings(true)}
                onStartEntranceTest={() => launchEntranceTest(false)}
                onStartSpecialtyWeak={(specId) =>
                  launchSpecialtyQuiz({
                    specialtyId: specId,
                    count: 15,
                    categoryFilter: 'all',
                    activeRecall: progress.settings.activeRecallDefault,
                  })
                }
              />
            )}
          </>
        )}
      </main>

      {zoomImageUrl && (
        <ImageZoomModal
          src={zoomImageUrl}
          alt="Diagram Materi UKMPPD"
          onClose={() => setZoomImageUrl(null)}
        />
      )}

      {exitToast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-800 px-4 py-2 text-xs font-bold text-white shadow-xl border border-slate-700">
          Tekan kembali sekali lagi untuk keluar
        </div>
      )}

      <BottomNav
        activeTab={activeTab}
        onSelect={navigateTab}
        dueCount={dueCount}
        darkMode={dark}
      />
    </div>
  );
}
