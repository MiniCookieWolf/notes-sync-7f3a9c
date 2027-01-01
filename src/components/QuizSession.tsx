import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  Flag,
  Grid,
  Lightbulb,
  Sparkles,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { loadClassifications, loadSpecialtyMaterials, loadSpecialtyTopics } from '../lib/dataLoader';
import { formatSourceCategoryLabel, isKeyUncertain } from '../lib/mindflow';
import { triggerHaptic } from '../lib/motivation';
import type { SRSRating } from '../lib/srs';
import type {
  ClassificationCard,
  QuestionFeedbackRecord,
  QuizSessionConfig,
  SRSRecord,
  SpecialtyMeta,
  SpecialtyStudyMaterial,
  StudyResourceTarget,
  StudySubtopic,
  TopicDetail,
  UserProgress,
} from '../lib/types';
import { FeedbackModal } from './FeedbackModal';
import { PembahasanCard } from './PembahasanCard';
import { ImageZoomModal } from './ImageZoomModal';
import { ResponsiveTable, parseMarkdownTableBlock } from './ResponsiveTable';
import { StudyResourceModal } from './StudyResourceModal';

interface QuizSessionProps {
  config: QuizSessionConfig;
  specialties: SpecialtyMeta[];
  progress: UserProgress;
  onRecordAnswer: (
    questionId: string,
    specialty: string,
    isCorrect: boolean,
    rating: SRSRating,
    elapsedSec: number
  ) => void;
  onAdjustSrsRating?: (
    questionId: string,
    specialty: string,
    isCorrect: boolean,
    rating: SRSRating,
    prevSnapshot?: SRSRecord,
    prevCorrect?: boolean
  ) => void;
  onToggleBookmark: (questionId: string) => void;
  onToggleHideQuestion?: (questionId: string) => void;
  onSaveNote: (questionId: string, note: string) => void;
  onToggleStudied?: (subtopicId: string) => void;
  onSubmitFeedback?: (record: QuestionFeedbackRecord) => Promise<QuestionFeedbackRecord>;
  feedbackWebhookConfigured?: boolean;
  onEntranceAnswer?: (questionId: string, letter: string) => void;
  onCompleteEntranceTest?: (payload: {
    answers: Array<{ questionId: string; specialty: string; isCorrect: boolean }>;
    baselineAccuracy: number;
    baselineBySpecialty: Record<string, number>;
  }) => void;
  onContinueEndlessDrill?: () => void;
  registerBackHandler?: (fn: (() => boolean) | null) => void;
  onExit: (summary?: { answered: number; correct: number; bySpec: Record<string, { total: number; correct: number }> }) => void;
}

export function QuizSession({
  config,
  specialties,
  progress,
  onRecordAnswer,
  onAdjustSrsRating,
  onToggleBookmark,
  onToggleHideQuestion,
  onSaveNote,
  onToggleStudied,
  onSubmitFeedback,
  feedbackWebhookConfigured = false,
  onEntranceAnswer,
  onCompleteEntranceTest,
  onContinueEndlessDrill,
  registerBackHandler,
  onExit,
}: QuizSessionProps) {
  const [selectedByIdx, setSelectedByIdx] = useState<Record<number, string>>(() => {
    if (!config.isEntranceTest || !config.initialAnswers) return {};
    const init: Record<number, string> = {};
    config.questions.forEach((item, i) => {
      const saved = config.initialAnswers?.[item.id];
      if (saved) init[i] = saved;
    });
    return init;
  });
  const [idx, setIdx] = useState(() => {
    if (!config.isEntranceTest || !config.initialAnswers) return 0;
    const firstUnanswered = config.questions.findIndex(
      (item) => !config.initialAnswers?.[item.id]
    );
    return firstUnanswered >= 0 ? firstUnanswered : 0;
  });
  const [revealedByIdx, setRevealedByIdx] = useState<Record<number, boolean>>({});
  const [optionsUnlocked, setOptionsUnlocked] = useState(!config.activeRecallFirst);
  const [showKeywords, setShowKeywords] = useState(progress.settings.showKeywordsHint);
  const [combo, setCombo] = useState(0);
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  const [showNavGrid, setShowNavGrid] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [ratedByIdx, setRatedByIdx] = useState<Record<number, SRSRating>>({});
  const [initialCorrectByIdx, setInitialCorrectByIdx] = useState<Record<number, boolean>>({});
  const [snapshotByIdx, setSnapshotByIdx] = useState<Record<number, SRSRecord | undefined>>({});
  const [recordedByIdx, setRecordedByIdx] = useState<Record<number, boolean>>({});
  const [cbtSubmitted, setCbtSubmitted] = useState(false);
  const [timeUp, setTimeUp] = useState(false);
  const [entranceNotice, setEntranceNotice] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(config.timeLimitSec || 0);
  const [questionStartMs, setQuestionStartMs] = useState(Date.now());
  const [topicsBySpec, setTopicsBySpec] = useState<Record<string, Record<string, TopicDetail>>>({});
  const [classificationsMap, setClassificationsMap] = useState<Record<string, ClassificationCard>>({});
  const [materialsBySpec, setMaterialsBySpec] = useState<Record<string, SpecialtyStudyMaterial>>({});
  const [activeResource, setActiveResource] = useState<StudyResourceTarget | null>(null);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);

  const dark = progress.settings.darkMode;
  const specMap = useMemo(() => Object.fromEntries(specialties.map((s) => [s.id, s])), [specialties]);
  const questions = config.questions;
  const q = questions[idx];
  const questionFeedbacks = useMemo(
    () => (q ? (progress.feedbackQueue || []).filter((fb) => fb.questionId === q.id) : []),
    [progress.feedbackQueue, q]
  );
  const answeredCount = useMemo(
    () => questions.reduce((acc, _item, i) => acc + (selectedByIdx[i] ? 1 : 0), 0),
    [questions, selectedByIdx]
  );

  useEffect(() => {
    loadClassifications().then((clsMap) => {
      if (Object.keys(clsMap).length > 0) setClassificationsMap(clsMap);
    });
  }, []);

  useEffect(() => {
    setFeedbackModalOpen(false);
    setOptionsUnlocked(!config.activeRecallFirst || Boolean(revealedByIdx[idx]) || cbtSubmitted);
    setShowKeywords(progress.settings.showKeywordsHint);
    setQuestionStartMs(Date.now());
    if (q?.topicId && !topicsBySpec[q.specialty]) {
      loadSpecialtyTopics(q.specialty).then((map) => {
        setTopicsBySpec((prev) => ({ ...prev, [q.specialty]: map }));
      });
    }
    const neededSpecs = new Set<string>();
    if (q?.specialty) neededSpecs.add(q.specialty);
    if (q?.studySubtopicId?.includes(':')) {
      neededSpecs.add(q.studySubtopicId.split(':')[0]);
    }
    for (const rid of q?.relatedSubtopicIds || []) {
      if (rid.includes(':')) neededSpecs.add(rid.split(':')[0]);
    }
    for (const sp of neededSpecs) {
      if (sp && !materialsBySpec[sp]) {
        loadSpecialtyMaterials(sp).then((mat) => {
          if (mat) setMaterialsBySpec((prev) => (prev[sp] ? prev : { ...prev, [sp]: mat }));
        });
      }
    }
  }, [idx, q?.id, q?.specialty, q?.topicId, q?.studySubtopicId, config.activeRecallFirst, cbtSubmitted]);

  const subtopicsById = useMemo(() => {
    const map: Record<string, StudySubtopic> = {};
    for (const mat of Object.values(materialsBySpec)) {
      if (!mat) continue;
      for (const tp of mat.topics) {
        for (const sub of tp.subtopics) {
          map[sub.id] = sub;
        }
      }
    }
    return map;
  }, [materialsBySpec]);

  const studySubtopic = q?.studySubtopicId ? subtopicsById[q.studySubtopicId] || null : null;
  const relatedSubtopics = useMemo(
    () =>
      (q?.relatedSubtopicIds || [])
        .map((id) => subtopicsById[id])
        .filter((s): s is StudySubtopic => Boolean(s)),
    [q?.relatedSubtopicIds, subtopicsById]
  );

  const needsCbtExitConfirm =
    config.mode === 'cbt' && !cbtSubmitted && !config.isEntranceTest && answeredCount > 0;

  useEffect(() => {
    if (!registerBackHandler) return;
    registerBackHandler(() => {
      if (zoomImage) {
        setZoomImage(null);
        return true;
      }
      if (feedbackModalOpen) {
        setFeedbackModalOpen(false);
        return true;
      }
      if (activeResource) {
        setActiveResource(null);
        return true;
      }
      if (showExitConfirm) {
        setShowExitConfirm(false);
        return true;
      }
      if (showNavGrid) {
        setShowNavGrid(false);
        return true;
      }
      if (needsCbtExitConfirm) {
        setShowExitConfirm(true);
        return true;
      }
      return false;
    });
    return () => registerBackHandler(null);
  }, [registerBackHandler, zoomImage, feedbackModalOpen, activeResource, showExitConfirm, showNavGrid, needsCbtExitConfirm]);

  useEffect(() => {
    if (config.mode !== 'cbt' || cbtSubmitted || !config.timeLimitSec) return;
    const id = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          clearInterval(id);
          setTimeUp(true);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [config.mode, config.timeLimitSec, cbtSubmitted]);

  // B02: Auto-record answered CBT questions when countdown hits zero
  useEffect(() => {
    if (!timeUp || cbtSubmitted) return;
    setCbtSubmitted(true);
    if (config.isEntranceTest) {
      const perSpec: Record<string, { t: number; c: number }> = {};
      const recordedAnswers: Array<{ questionId: string; specialty: string; isCorrect: boolean }> = [];
      questions.forEach((item, i) => {
        if (isKeyUncertain(item)) return;
        const sel = selectedByIdx[i];
        if (!sel) return;
        const ok = sel === item.answer;
        recordedAnswers.push({ questionId: item.id, specialty: item.specialty, isCorrect: ok });
        if (!perSpec[item.specialty]) perSpec[item.specialty] = { t: 0, c: 0 };
        perSpec[item.specialty].t += 1;
        if (ok) perSpec[item.specialty].c += 1;
      });
      const baselineBySpecialty: Record<string, number> = {};
      let weightSum = 0;
      let totalWeight = 0;
      for (const [specId, st] of Object.entries(perSpec)) {
        const pct = st.t > 0 ? Math.round((st.c / st.t) * 100) : 0;
        baselineBySpecialty[specId] = pct;
        const w = specMap[specId]?.weight || 1;
        weightSum += pct * w;
        totalWeight += w;
      }
      const baselineAccuracy = totalWeight > 0 ? Math.round(weightSum / totalWeight) : 0;
      onCompleteEntranceTest?.({ answers: recordedAnswers, baselineAccuracy, baselineBySpecialty });
      return;
    }
    questions.forEach((item, i) => {
      if (isKeyUncertain(item)) return;
      const sel = selectedByIdx[i];
      if (!sel) return;
      const ok = sel === item.answer;
      onRecordAnswer(item.id, item.specialty, ok, ok ? 'good' : 'again', 45);
    });
  }, [
    timeUp,
    cbtSubmitted,
    config.isEntranceTest,
    questions,
    selectedByIdx,
    specMap,
    onCompleteEntranceTest,
    onRecordAnswer,
  ]);

  // B08: CBT Result Summary Banner (must precede early return so hook count is invariant)
  const cbtScore = useMemo(() => {
    if (!cbtSubmitted) return null;
    let total = 0;
    let ok = 0;
    const perSpec: Record<string, { t: number; c: number }> = {};
    questions.forEach((item, i) => {
      if (isKeyUncertain(item)) return;
      total += 1;
      const good = selectedByIdx[i] === item.answer;
      if (good) ok += 1;
      if (!perSpec[item.specialty]) perSpec[item.specialty] = { t: 0, c: 0 };
      perSpec[item.specialty].t += 1;
      if (good) perSpec[item.specialty].c += 1;
    });
    let weightedSum = 0;
    let totalWeight = 0;
    for (const [specId, st] of Object.entries(perSpec)) {
      const pctSpec = st.t > 0 ? Math.round((st.c / st.t) * 100) : 0;
      const w = specMap[specId]?.weight || 1;
      weightedSum += pctSpec * w;
      totalWeight += w;
    }
    const weightedPct = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;
    return { total, ok, pct: total ? Math.round((ok / total) * 100) : 0, weightedPct, perSpec };
  }, [cbtSubmitted, questions, selectedByIdx, specMap]);

  // Desktop keyboard shortcuts: A-E or 1-5 to pick option, ArrowLeft/ArrowRight to navigate
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (showNavGrid || showExitConfirm || zoomImage || activeResource || feedbackModalOpen) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (!q) return;

      const key = e.key;
      if (key === 'ArrowLeft') {
        if (idx > 0) {
          e.preventDefault();
          setIdx((i) => Math.max(0, i - 1));
        }
        return;
      }
      if (key === 'ArrowRight') {
        if (idx + 1 < questions.length) {
          e.preventDefault();
          setIdx((i) => Math.min(questions.length - 1, i + 1));
        }
        return;
      }

      const numMap: Record<string, string> = { '1': 'A', '2': 'B', '3': 'C', '4': 'D', '5': 'E' };
      const upper = key.toUpperCase();
      const letter = ['A', 'B', 'C', 'D', 'E'].includes(upper) ? upper : numMap[key];
      if (!letter || !q.options[letter as 'A' | 'B' | 'C' | 'D' | 'E']) return;

      if (!optionsUnlocked) return;
      const curRevealed = config.mode === 'cbt' ? cbtSubmitted : Boolean(revealedByIdx[idx]);
      if (config.mode !== 'cbt' && curRevealed) return;
      if (config.mode === 'cbt' && cbtSubmitted) return;

      e.preventDefault();
      handleSelectOption(letter);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!q) {
    return (
      <div className={`min-h-screen flex items-center justify-center p-6 ${dark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'}`}>
        <div
          className={`w-full max-w-sm rounded-3xl border p-6 text-center space-y-3 shadow-sm ${
            dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
          }`}
        >
          <p className="text-base font-extrabold">Tidak ada soal pada kombinasi filter ini</p>
          <p className={`text-xs leading-relaxed ${dark ? 'text-slate-400' : 'text-slate-600'}`}>
            Filter <strong>{config.subtitle}</strong> pada <strong>{config.title}</strong> belum memiliki soal yang cocok dengan filter kualitas saat ini. Coba ganti sumber atau pilih &ldquo;Semua Sumber&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => onExit()}
            className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-sm font-bold text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Bank Soal
          </button>
        </div>
      </div>
    );
  }

  const chosen = selectedByIdx[idx] || '';
  const isRevealed = config.mode === 'cbt' ? cbtSubmitted : Boolean(revealedByIdx[idx]);
  const isBookmarked = progress.bookmarks.includes(q.id);
  const specMeta = specMap[q.specialty];
  const imgUrl = q.image ? `${import.meta.env.BASE_URL}${q.image.replace(/^\/+/, '')}` : null;
  const keyUncertain = isKeyUncertain(q);
  const isOcr = Boolean((q.flags || []).includes('teks_ocr'));

  const fmtSec = (s: number) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return h > 0
      ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
      : `${m}:${String(sec).padStart(2, '0')}`;
  };

  const handleSelectOption = (letter: string) => {
    if (config.mode !== 'cbt' && isRevealed) return;
    if (config.mode === 'cbt' && cbtSubmitted) return;

    setSelectedByIdx((prev) => ({ ...prev, [idx]: letter }));
    if (entranceNotice) setEntranceNotice('');

    if (config.mode !== 'cbt') {
      // Save pre-answer SRS snapshot so manual rating never double-applies SRS steps (BUG-L01)
      const preSnap = progress.srs[q.id];
      setSnapshotByIdx((prev) => ({ ...prev, [idx]: preSnap }));
      setRevealedByIdx((prev) => ({ ...prev, [idx]: true }));

      if (!keyUncertain) {
        const correct = letter === q.answer;
        triggerHaptic(progress.settings.haptics, correct ? 15 : [25, 40, 25]);
        setCombo((c) => (correct ? c + 1 : 0));
        const elapsed = Math.max(5, Math.min(180, Math.round((Date.now() - questionStartMs) / 1000)));
        const autoRating: SRSRating = correct ? 'good' : 'again';
        setRatedByIdx((prev) => ({ ...prev, [idx]: autoRating }));
        setInitialCorrectByIdx((prev) => ({ ...prev, [idx]: correct }));
        setRecordedByIdx((prev) => ({ ...prev, [idx]: true }));
        onRecordAnswer(q.id, q.specialty, correct, autoRating, elapsed);
      } else {
        // Uncertain or unverified key awaits user self-grading
        triggerHaptic(progress.settings.haptics, 10);
      }
    } else {
      if (config.isEntranceTest && onEntranceAnswer) {
        onEntranceAnswer(q.id, letter);
      }
      triggerHaptic(progress.settings.haptics, 10);
    }
  };

  const handleManualRating = (rating: SRSRating) => {
    const correct = !keyUncertain ? chosen === q.answer : rating !== 'again';
    const alreadyRecorded = Boolean(recordedByIdx[idx]);
    const prevCorrect = initialCorrectByIdx[idx];
    setRatedByIdx((prev) => ({ ...prev, [idx]: rating }));
    setInitialCorrectByIdx((prev) => ({ ...prev, [idx]: correct }));
    triggerHaptic(progress.settings.haptics, 12);
    if (alreadyRecorded && onAdjustSrsRating) {
      onAdjustSrsRating(q.id, q.specialty, correct, rating, snapshotByIdx[idx], prevCorrect);
    } else {
      setRecordedByIdx((prev) => ({ ...prev, [idx]: true }));
      const elapsed = Math.max(5, Math.min(180, Math.round((Date.now() - questionStartMs) / 1000)));
      onRecordAnswer(q.id, q.specialty, correct, rating, elapsed);
    }
  };

  const handleFinishCbt = () => {
    if (config.isEntranceTest) {
      const firstMissing = questions.findIndex((_item, i) => !selectedByIdx[i]);
      if (firstMissing >= 0) {
        const missingCount = questions.length - answeredCount;
        setIdx(firstMissing);
        setEntranceNotice(
          `Masih ada ${missingCount} soal belum dijawab (melompat ke soal #${firstMissing + 1}). Lengkapi semua soal agar baseline tiap bidang akurat.`
        );
        return;
      }

      const perSpec: Record<string, { t: number; c: number }> = {};
      const recordedAnswers: Array<{ questionId: string; specialty: string; isCorrect: boolean }> = [];
      questions.forEach((item, i) => {
        if (isKeyUncertain(item)) return;
        const sel = selectedByIdx[i];
        const ok = sel === item.answer;
        recordedAnswers.push({ questionId: item.id, specialty: item.specialty, isCorrect: ok });
        if (!perSpec[item.specialty]) perSpec[item.specialty] = { t: 0, c: 0 };
        perSpec[item.specialty].t += 1;
        if (ok) perSpec[item.specialty].c += 1;
      });

      const baselineBySpecialty: Record<string, number> = {};
      let weightSum = 0;
      let totalWeight = 0;
      for (const [specId, st] of Object.entries(perSpec)) {
        const pct = st.t > 0 ? Math.round((st.c / st.t) * 100) : 0;
        baselineBySpecialty[specId] = pct;
        const w = specMap[specId]?.weight || 1;
        weightSum += pct * w;
        totalWeight += w;
      }
      const baselineAccuracy = totalWeight > 0 ? Math.round(weightSum / totalWeight) : 0;

      setEntranceNotice('');
      setCbtSubmitted(true);
      onCompleteEntranceTest?.({
        answers: recordedAnswers,
        baselineAccuracy,
        baselineBySpecialty,
      });
      return;
    }

    setCbtSubmitted(true);
    questions.forEach((item, i) => {
      if (isKeyUncertain(item)) return;
      const sel = selectedByIdx[i];
      if (!sel) return;
      const ok = sel === item.answer;
      onRecordAnswer(item.id, item.specialty, ok, ok ? 'good' : 'again', 45);
    });
  };

  const finishAndClose = () => {
    const bySpec: Record<string, { total: number; correct: number }> = {};
    let answered = 0;
    let correct = 0;
    questions.forEach((item, i) => {
      if (isKeyUncertain(item)) return;
      const sel = selectedByIdx[i];
      if (!sel) return;
      answered += 1;
      const ok = sel === item.answer;
      if (ok) correct += 1;
      if (!bySpec[item.specialty]) bySpec[item.specialty] = { total: 0, correct: 0 };
      bySpec[item.specialty].total += 1;
      if (ok) bySpec[item.specialty].correct += 1;
    });
    onExit({ answered, correct, bySpec });
  };

  const mutedText = dark ? 'text-slate-400' : 'text-slate-600';

  return (
    <div className={`min-h-screen pb-28 ${dark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'}`}>
      {/* Top Quiz Header */}
      <header
        className={`sticky top-0 z-30 border-b px-3 py-2.5 backdrop-blur-md ${
          dark ? 'bg-slate-900/95 border-slate-800' : 'bg-white/95 border-slate-200'
        }`}
      >
        <div className="mx-auto flex max-w-lg items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              if (needsCbtExitConfirm) setShowExitConfirm(true);
              else finishAndClose();
            }}
            className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold ${
              dark ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-700'
            }`}
          >
            <ArrowLeft className="h-4 w-4" />
            {config.isEntranceTest && !cbtSubmitted ? 'Jeda' : 'Selesai'}
          </button>

          <div className="flex flex-col items-center">
            <span className="text-xs font-bold tracking-wide">
              Soal {idx + 1} / {questions.length}
            </span>
            <span className={`text-[10px] truncate max-w-[160px] ${mutedText}`}>{config.title}</span>
          </div>

          <div className="flex items-center gap-1.5">
            {config.mode === 'cbt' && Boolean(config.timeLimitSec) && (
              <span
                className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-mono font-bold ${
                  secondsLeft < 300
                    ? dark
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-rose-100 text-rose-800'
                    : dark
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'bg-amber-100 text-amber-900'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {fmtSec(secondsLeft)}
              </span>
            )}
            {config.isEntranceTest && !cbtSubmitted && (
              <span
                className={`rounded-lg px-2 py-1 text-[11px] font-extrabold ${
                  dark ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {answeredCount}/{questions.length}
              </span>
            )}
            {combo >= 2 && config.mode !== 'cbt' && (
              <span
                className={`flex items-center gap-0.5 rounded-lg px-2 py-1 text-xs font-bold ${
                  dark ? 'bg-orange-500/20 text-orange-300' : 'bg-orange-100 text-orange-800'
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                {combo}x
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowNavGrid(true)}
              className={`rounded-xl p-1.5 ${dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}
              title="Daftar Nomor"
              aria-label="Daftar Nomor Soal"
            >
              <Grid className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className={`mx-auto mt-2 h-1.5 max-w-lg overflow-hidden rounded-full ${dark ? 'bg-slate-800/70' : 'bg-slate-200'}`}>
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-300"
            style={{ width: `${((idx + 1) / questions.length) * 100}%` }}
          />
        </div>
      </header>

      <main className="mx-auto max-w-lg space-y-4 px-4 pt-4">
        {entranceNotice && (
          <div
            className={`rounded-2xl border px-3.5 py-2.5 text-xs font-semibold ${
              dark
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                : 'border-amber-300 bg-amber-50 text-amber-950'
            }`}
          >
            {entranceNotice}
          </div>
        )}

        {/* CBT / Entrance Test End-of-Exam Summary Card */}
        {cbtSubmitted && cbtScore && (
          <div
            className={`space-y-3 rounded-2xl border p-4 ${
              (config.isEntranceTest ? cbtScore.weightedPct : cbtScore.pct) >= 66
                ? dark
                  ? 'border-emerald-500/40 bg-emerald-500/10'
                  : 'border-emerald-300 bg-emerald-50'
                : dark
                  ? 'border-rose-500/40 bg-rose-500/10'
                  : 'border-rose-300 bg-rose-50'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}>
                  {config.isEntranceTest ? 'Hasil Baseline Entrance Test' : 'Hasil Simulasi CBT'}
                </p>
                <h3 className="text-2xl font-extrabold">
                  {config.isEntranceTest ? cbtScore.weightedPct : cbtScore.pct}% ({cbtScore.ok}/{cbtScore.total})
                </h3>
                <p className="text-xs mt-0.5">
                  {(config.isEntranceTest ? cbtScore.weightedPct : cbtScore.pct) >= 66
                    ? '✅ LULUS Ambang Batas UKMPPD (≥66%)'
                    : '⚠️ Masih di bawah 66% — Fokuskan latihan di bidang lemah!'}
                </p>
              </div>
              <button
                type="button"
                onClick={finishAndClose}
                className="shrink-0 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white"
              >
                Simpan & Keluar
              </button>
            </div>

            {config.isEntranceTest && (
              <div className={`grid grid-cols-2 gap-1.5 border-t pt-2.5 ${dark ? 'border-slate-800/60' : 'border-slate-200'}`}>
                {specialties
                  .filter((s) => cbtScore.perSpec[s.id])
                  .map((s) => {
                    const st = cbtScore.perSpec[s.id];
                    const p = st.t > 0 ? Math.round((st.c / st.t) * 100) : 0;
                    return (
                      <div
                        key={s.id}
                        className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px] ${
                          dark ? 'bg-slate-950/50' : 'bg-white border border-slate-200'
                        }`}
                      >
                        <span className={`truncate font-semibold ${dark ? 'text-slate-300' : 'text-slate-700'}`}>
                          {s.shortName}
                        </span>
                        <span
                          className={`font-extrabold ${
                            p >= 70
                              ? dark
                                ? 'text-emerald-400'
                                : 'text-emerald-700'
                              : p >= 50
                                ? dark
                                  ? 'text-amber-400'
                                  : 'text-amber-700'
                                : dark
                                  ? 'text-rose-400'
                                  : 'text-rose-700'
                          }`}
                        >
                          {p}% ({st.c}/{st.t})
                        </span>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* Quarantine Banner */}
        {q.activeForQuiz === false && (
          <div
            role="alert"
            className={`flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs leading-relaxed ${
              dark
                ? 'border-rose-500/50 bg-rose-950/35 text-rose-100'
                : 'border-rose-300 bg-rose-50 text-rose-950'
            }`}
          >
            <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${dark ? 'text-rose-300' : 'text-rose-700'}`} />
            <div>
              <p className="font-extrabold">
                ⚠️ Soal ini sedang dikarantina / diperbaiki
                {q.quarantineReason ? ` (${q.quarantineReason})` : ''}
              </p>
              <p className={`mt-0.5 text-[11px] ${dark ? 'text-rose-200/90' : 'text-rose-900/90'}`}>
                Jangan dijadikan acuan ujian. Soal ini otomatis dikecualikan dari Simulasi CBT &amp; latihan default.
              </p>
            </div>
          </div>
        )}

        {/* Specialty + Source Badges & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white"
              style={{ backgroundColor: specMeta?.color || '#10b981' }}
            >
              {specMeta?.shortName || q.specialty}
            </span>
            {q.sourceProvider && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  dark ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30' : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                }`}
              >
                {q.sourceProvider}
              </span>
            )}
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                dark ? 'bg-slate-800/70 text-slate-300' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {q.sourceBatch} • {formatSourceCategoryLabel(q.sourceCategory)}
            </span>
            {q.asalSoal && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  dark ? 'bg-cyan-500/15 text-cyan-300' : 'bg-cyan-50 text-cyan-800 border border-cyan-200'
                }`}
              >
                {q.asalSoal}
              </span>
            )}
            {isOcr && (
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  dark ? 'bg-slate-800 text-slate-300 border border-slate-700' : 'bg-slate-100 text-slate-700 border border-slate-300'
                }`}
              >
                Teks OCR
              </span>
            )}
            {keyUncertain && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  dark ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-amber-50 text-amber-900 border border-amber-300'
                }`}
              >
                ⚠️ Kunci belum pasti
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setFlagged((prev) => {
                  const next = new Set(prev);
                  if (next.has(idx)) next.delete(idx);
                  else next.add(idx);
                  return next;
                });
              }}
              className={`rounded-lg p-1.5 ${
                flagged.has(idx)
                  ? dark
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-amber-100 text-amber-800'
                  : dark
                    ? 'bg-slate-800 text-slate-400'
                    : 'bg-slate-200 text-slate-600'
              }`}
              title="Tandai ragu-ragu"
              aria-label="Tandai soal ragu-ragu"
            >
              <Flag className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onToggleBookmark(q.id)}
              className={`rounded-lg p-1.5 ${
                isBookmarked
                  ? dark
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'bg-cyan-100 text-cyan-800'
                  : dark
                    ? 'bg-slate-800 text-slate-400'
                    : 'bg-slate-200 text-slate-600'
              }`}
              title="Simpan bookmark"
              aria-label="Simpan bookmark soal"
            >
              <Bookmark className="h-4 w-4" fill={isBookmarked ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>

        {/* Vignette Card */}
        <article
          className={`rounded-2xl border p-4 shadow-sm ${
            dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
          }`}
        >
          <div className={`space-y-2.5 ${progress.settings.fontSize === 'large' ? 'text-[17px]' : 'text-[15px]'} leading-relaxed`}>
            {parseMarkdownTableBlock(q.stem).map((blk, bIdx) =>
              blk.kind === 'table' ? (
                <ResponsiveTable key={bIdx} table={blk.table} dark={dark} compact />
              ) : (
                <p key={bIdx} className="whitespace-pre-line">{blk.text}</p>
              )
            )}
          </div>

          {imgUrl && (
            <button
              type="button"
              onClick={() => setZoomImage(imgUrl)}
              aria-label="Perbesar gambar klinis kasus"
              className="mt-3 relative block w-full cursor-zoom-in text-left"
            >
              <img
                src={imgUrl}
                alt="Gambar Klinis Kasus"
                className={`max-h-64 w-full rounded-xl border object-contain ${
                  dark ? 'border-slate-700/60 bg-black/30' : 'border-slate-200 bg-slate-100'
                }`}
              />
              <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-lg bg-black/75 px-2 py-1 text-[11px] font-semibold text-white">
                <ZoomIn className="h-3.5 w-3.5" /> Zoom
              </span>
            </button>
          )}

          {/* Clinical Keywords Hint Toggle */}
          {q.keywords && q.keywords.length > 0 && (
            <div className="mt-3">
              {!showKeywords ? (
                <button
                  type="button"
                  onClick={() => setShowKeywords(true)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    dark
                      ? 'bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20'
                      : 'bg-cyan-50 text-cyan-800 border border-cyan-200 hover:bg-cyan-100'
                  }`}
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  Intip Kata Kunci Klinis ({q.keywords.length})
                </button>
              ) : (
                <div
                  className={`flex flex-wrap gap-1.5 rounded-xl p-2.5 ${
                    dark ? 'bg-cyan-500/10' : 'bg-cyan-50 border border-cyan-200'
                  }`}
                >
                  <span className={`text-[11px] font-bold mr-1 ${dark ? 'text-cyan-300' : 'text-cyan-900'}`}>
                    Kata Kunci:
                  </span>
                  {q.keywords.map((kw, i) => (
                    <span
                      key={i}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                        dark ? 'bg-cyan-500/20 text-cyan-200' : 'bg-white text-cyan-900 border border-cyan-200'
                      }`}
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </article>

        {/* Active Recall First Gate */}
        {!optionsUnlocked ? (
          <div
            className={`rounded-2xl border p-5 text-center space-y-3 ${
              dark ? 'border-emerald-500/30 bg-emerald-950/20' : 'border-emerald-200 bg-emerald-50'
            }`}
          >
            <div
              className={`mx-auto flex h-10 w-10 items-center justify-center rounded-full ${
                dark ? 'bg-emerald-500/20 text-emerald-400' : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold">Mode Active Recall Aktif!</h4>
              <p className={`mt-1 text-xs ${mutedText}`}>
                Pikirkan diagnosis, pemeriksaan penunjang, atau tatalaksana terbaik di kepala Anda sebelum melihat pilihan A–E.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(progress.settings.haptics, 10);
                setOptionsUnlocked(true);
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 active:scale-[0.98]"
            >
              <Eye className="h-4 w-4" />
              Saya Sudah Menebak — Tampilkan Opsi A–E
            </button>
          </div>
        ) : (
          /* Options List A-E */
          <div className="space-y-2.5">
            {(['A', 'B', 'C', 'D', 'E'] as const)
              .filter((k) => q.options[k])
              .map((letter) => {
                const isSelected = chosen === letter;
                const isAnswer = !keyUncertain && q.answer === letter;
                let style = dark
                  ? 'border-slate-800 bg-slate-900 hover:border-slate-700'
                  : 'border-slate-200 bg-white hover:border-slate-300';

                if (isRevealed) {
                  if (isAnswer) {
                    style = dark
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                      : 'border-emerald-500 bg-emerald-50 text-emerald-950';
                  } else if (isSelected && !keyUncertain && !isAnswer) {
                    style = dark
                      ? 'border-rose-500 bg-rose-500/15 text-rose-300'
                      : 'border-rose-500 bg-rose-50 text-rose-950';
                  } else if (isSelected && keyUncertain) {
                    style = dark
                      ? 'border-amber-500/60 bg-amber-500/10 text-amber-100'
                      : 'border-amber-400 bg-amber-50 text-amber-950';
                  } else {
                    style = dark ? 'border-slate-800/60 bg-slate-900/50 opacity-75' : 'border-slate-200 bg-slate-50 opacity-75';
                  }
                } else if (isSelected) {
                  style = 'border-cyan-500 bg-cyan-500/15';
                }

                return (
                  <button
                    key={letter}
                    type="button"
                    onClick={() => handleSelectOption(letter)}
                    className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.99] ${style}`}
                  >
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                        isRevealed && isAnswer
                          ? 'bg-emerald-500 text-white'
                          : isRevealed && isSelected && !keyUncertain && !isAnswer
                          ? 'bg-rose-500 text-white'
                          : isSelected
                          ? 'bg-cyan-500 text-white'
                          : dark
                          ? 'bg-slate-800 text-slate-300'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {letter}
                    </span>
                    <span className={`flex-1 leading-snug ${progress.settings.fontSize === 'large' ? 'text-[15px]' : 'text-sm'}`}>{q.options[letter]}</span>
                    {isRevealed && isAnswer && (
                      <CheckCircle2 className={`h-5 w-5 shrink-0 mt-0.5 ${dark ? 'text-emerald-400' : 'text-emerald-600'}`} />
                    )}
                    {isRevealed && isSelected && !keyUncertain && !isAnswer && (
                      <XCircle className={`h-5 w-5 shrink-0 mt-0.5 ${dark ? 'text-rose-400' : 'text-rose-600'}`} />
                    )}
                  </button>
                );
              })}
          </div>
        )}

        {/* Rich Pembahasan + Video Timestamp Card */}
        {isRevealed && (
          <PembahasanCard
            q={q}
            chosen={chosen}
            topic={q.topicId ? topicsBySpec[q.specialty]?.[q.topicId] : null}
            classificationsMap={classificationsMap}
            studySubtopic={studySubtopic}
            relatedSubtopics={relatedSubtopics}
            dark={dark}
            mode={config.mode}
            rated={ratedByIdx[idx]}
            srsSnapshot={snapshotByIdx[idx]}
            savedNote={progress.notes[q.id] || ''}
            questionFeedbacks={questionFeedbacks}
            isHidden={Boolean(progress.hiddenQuestionIds?.includes(q.id))}
            onRate={handleManualRating}
            onSaveNote={(note) => onSaveNote(q.id, note)}
            onZoomImage={(url) => setZoomImage(url)}
            onOpenResource={setActiveResource}
            onOpenFeedback={onSubmitFeedback ? () => setFeedbackModalOpen(true) : undefined}
            onToggleHide={onToggleHideQuestion ? () => onToggleHideQuestion(q.id) : undefined}
          />
        )}
        {/* Non-blocking Auto-Break Reminder during long study/drill sessions */}
        {config.autoBreakEveryQuestions &&
          answeredCount > 0 &&
          answeredCount % config.autoBreakEveryQuestions === 0 &&
          isRevealed && (
            <div
              role="status"
              className={`rounded-2xl border px-3.5 py-2.5 text-xs ${
                dark
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  : 'border-amber-300 bg-amber-50 text-amber-900'
              }`}
            >
              <span className="font-extrabold">Auto Istirahat:</span> Kamu sudah menyelesaikan{' '}
              <strong>{answeredCount} soal</strong> (~
              {Math.round(answeredCount * (config.minutesPerQuestion || 2))} menit). Rehat mata &amp;
              minum air 5–10 menit sebelum lanjut agar fokus tetap optimal!
            </div>
          )}
      </main>

      {/* Bottom Prev / Next Bar */}
      <div
        className={`fixed bottom-0 left-0 right-0 z-30 border-t px-4 py-3 safe-bottom backdrop-blur-lg ${
          dark ? 'border-slate-800 bg-slate-900/95' : 'border-slate-200 bg-white/95'
        }`}
      >
        <div className="mx-auto flex max-w-lg items-center justify-between gap-2.5">
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => setIdx((i) => Math.max(0, i - 1))}
            className={`flex items-center gap-1 rounded-xl border px-3.5 py-2.5 text-xs font-bold disabled:opacity-35 ${
              dark ? 'border-slate-700 text-slate-200' : 'border-slate-300 text-slate-700'
            }`}
          >
            <ArrowLeft className="h-4 w-4" /> Prev
          </button>

          {config.mode === 'cbt' && !cbtSubmitted && (
            <button
              type="button"
              onClick={handleFinishCbt}
              className={`rounded-xl px-4 py-2.5 text-xs font-bold text-white ${
                config.isEntranceTest && answeredCount === questions.length
                  ? 'bg-emerald-600'
                  : 'bg-amber-600'
              }`}
            >
              {config.isEntranceTest
                ? `Selesai (${answeredCount}/${questions.length})`
                : 'Kumpulkan TO'}
            </button>
          )}

          {idx + 1 < questions.length ? (
            <button
              type="button"
              onClick={() => setIdx((i) => Math.min(questions.length - 1, i + 1))}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white shadow-md shadow-emerald-600/20"
            >
              Soal Berikutnya <ArrowRight className="h-4 w-4" />
            </button>
          ) : config.isEndlessDrill && onContinueEndlessDrill ? (
            <div className="flex flex-1 items-center gap-2">
              <button
                type="button"
                onClick={onContinueEndlessDrill}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 px-3 text-xs font-extrabold text-white shadow-md shadow-emerald-600/20"
              >
                Lanjut Ronde #{(config.drillRound || 1) + 1} (+{config.drillBatchSize || questions.length})
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={finishAndClose}
                className={`rounded-xl border px-3 py-2.5 text-xs font-bold ${
                  dark ? 'border-slate-700 bg-slate-800 text-slate-200' : 'border-slate-300 bg-slate-100 text-slate-800'
                }`}
              >
                Selesai
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={finishAndClose}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-cyan-600 py-2.5 text-xs font-extrabold text-white"
            >
              Tuntaskan Sesi ✓
            </button>
          )}
        </div>
      </div>

      {/* Question Navigator Modal */}
      {showNavGrid && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center">
          <div className={`w-full max-w-lg rounded-3xl p-5 max-h-[80vh] overflow-y-auto ${dark ? 'bg-slate-900' : 'bg-white'}`}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold">Navigasi Nomor ({questions.length} Soal)</h3>
              <button
                type="button"
                aria-label="Tutup navigasi nomor"
                onClick={() => setShowNavGrid(false)}
                className={`rounded-full p-1 ${dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-200 text-slate-700'}`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-6 gap-2">
              {questions.map((item, i) => {
                const answered = Boolean(selectedByIdx[i]);
                const isFlg = flagged.has(i);
                const isCur = i === idx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setIdx(i);
                      setShowNavGrid(false);
                    }}
                    className={`rounded-xl py-2 text-xs font-bold border ${
                      isCur
                        ? dark
                          ? 'border-cyan-400 bg-cyan-500/25 text-cyan-200'
                          : 'border-cyan-500 bg-cyan-50 text-cyan-800'
                        : isFlg
                        ? dark
                          ? 'border-amber-500/50 bg-amber-500/20 text-amber-300'
                          : 'border-amber-400 bg-amber-50 text-amber-800'
                        : answered
                        ? dark
                          ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                          : 'border-emerald-400 bg-emerald-50 text-emerald-800'
                        : dark
                        ? 'border-slate-800 bg-slate-800/50 text-slate-400'
                        : 'border-slate-200 bg-slate-100 text-slate-600'
                    }`}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* CBT Early Exit Confirmation Modal (UI-04) */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            className={`w-full max-w-xs space-y-4 rounded-3xl border p-5 text-center shadow-2xl ${
              dark ? 'border-amber-500/40 bg-slate-900 text-slate-100' : 'border-amber-200 bg-white text-slate-900'
            }`}
          >
            <h3 className="text-base font-black">Keluar dari Simulasi CBT?</h3>
            <p className={`text-xs leading-relaxed ${mutedText}`}>
              Kamu sudah menjawab {answeredCount} dari {questions.length} soal dan CBT belum dikumpulkan. Jika keluar sekarang, jawaban CBT belum dinilai.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className={`rounded-xl border py-2.5 text-xs font-bold ${
                  dark ? 'border-slate-700 bg-slate-800 text-slate-200' : 'border-slate-300 bg-slate-100 text-slate-700'
                }`}
              >
                Lanjut Ujian
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExitConfirm(false);
                  finishAndClose();
                }}
                className="rounded-xl bg-rose-600 py-2.5 text-xs font-extrabold text-white"
              >
                Ya, Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Zoom Lightbox with 2-Finger Pinch-to-Zoom & Pan */}
      {zoomImage && (
        <ImageZoomModal
          src={zoomImage}
          alt="Zoom Klinis"
          onClose={() => setZoomImage(null)}
        />
      )}

      {/* Study Resource Drawer/Dialog for Classifications, High-Yield Subtopics & Slide Topics */}
      <StudyResourceModal
        target={activeResource}
        dark={dark}
        classificationsMap={classificationsMap}
        studiedSubtopics={progress.studiedSubtopics}
        onClose={() => setActiveResource(null)}
        onNavigateTarget={setActiveResource}
        onToggleStudied={onToggleStudied}
        onZoomImage={(src) => setZoomImage(src)}
      />

      {/* Feedback Pembahasan Soal Modal */}
      {onSubmitFeedback && (
        <FeedbackModal
          open={feedbackModalOpen}
          question={q}
          specialtyName={specMeta?.name}
          userName={progress.settings.userName}
          dark={dark}
          existingFeedbacks={questionFeedbacks}
          webhookConfigured={feedbackWebhookConfigured}
          onClose={() => setFeedbackModalOpen(false)}
          onSubmitFeedback={onSubmitFeedback}
          onHideQuestion={onToggleHideQuestion}
        />
      )}
    </div>
  );
}
