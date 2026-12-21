import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  MessageSquareWarning,
  Send,
  X,
} from 'lucide-react';
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_SHEET_URL,
  createFeedbackRecord,
  getCategoryMeta,
} from '../lib/feedback';
import type {
  FeedbackCategory,
  Question,
  QuestionFeedbackRecord,
} from '../lib/types';

interface FeedbackModalProps {
  open: boolean;
  question: Question;
  specialtyName?: string;
  userName?: string;
  dark: boolean;
  existingFeedbacks: QuestionFeedbackRecord[];
  webhookConfigured: boolean;
  onClose: () => void;
  onSubmitFeedback: (record: QuestionFeedbackRecord) => Promise<QuestionFeedbackRecord>;
  onHideQuestion?: (questionId: string) => void;
}

const OPTION_KEYS = ['A', 'B', 'C', 'D', 'E'] as const;

export function FeedbackModal({
  open,
  question,
  specialtyName,
  userName,
  dark,
  existingFeedbacks,
  webhookConfigured,
  onClose,
  onSubmitFeedback,
  onHideQuestion,
}: FeedbackModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const noteRef = useRef<HTMLTextAreaElement | null>(null);
  const pointerPressedOutsideRef = useRef(false);

  const headingId = useId();
  const noteId = useId();
  const guidelineId = useId();
  const hintId = useId();
  const errorId = useId();

  const [category, setCategory] = useState<FeedbackCategory>('kunci_salah');
  const [suggestedAnswer, setSuggestedAnswer] = useState<string>('Tidak yakin');
  const [guidelineRef, setGuidelineRef] = useState('');
  const [hideAfterSubmit, setHideAfterSubmit] = useState(false);
  const [message, setMessage] = useState('');
  const [noteEdited, setNoteEdited] = useState(false);
  const [noteTouched, setNoteTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState<QuestionFeedbackRecord | null>(null);

  const supportsClosedBy = useMemo(
    () => typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype,
    []
  );

  // Reset form state each time modal opens for a question
  useEffect(() => {
    if (!open) return;
    setCategory('kunci_salah');
    setSuggestedAnswer('Tidak yakin');
    setGuidelineRef('');
    setHideAfterSubmit(false);
    setMessage('');
    setNoteEdited(false);
    setNoteTouched(false);
    setSubmitting(false);
    setStatusMessage('');
    setSubmittedRecord(null);
  }, [open, question.id]);

  // Control native <dialog> top-layer modal open/close
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open) {
      if (!dlg.open) {
        try {
          dlg.showModal();
        } catch {
          // ignore if already open
        }
      }
    } else if (dlg.open) {
      dlg.close();
    }
  }, [open]);

  const trimmedLen = message.trim().length;
  const noteIsInvalid = trimmedLen < 5;
  const showNoteError = noteTouched && noteIsInvalid;
  const selectedCatMeta = getCategoryMeta(category);

  const availableOptionKeys = useMemo(
    () => OPTION_KEYS.filter((k) => Boolean(question.options?.[k])),
    [question.options]
  );

  const requestDialogClose = () => {
    if (submitting) return;
    const dlg = dialogRef.current;
    if (dlg && dlg.open) {
      dlg.close();
    } else {
      onClose();
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    if (trimmedLen < 5) {
      setNoteTouched(true);
      setStatusMessage(
        trimmedLen === 0
          ? 'Detail feedback wajib diisi minimal 5 karakter.'
          : 'Detail feedback masih terlalu singkat, tulis minimal 5 karakter.'
      );
      noteRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setStatusMessage('Menyimpan dan mengirim feedback pembahasan...');

    try {
      const draft = createFeedbackRecord({
        questionId: question.id,
        specialty: question.specialty,
        sourceFile: question.sourceFile,
        qNum: question.qNum,
        currentAnswer: question.answer,
        answerVerified: question.answerVerified,
        studySubtopicId: question.studySubtopicId,
        category,
        suggestedAnswer: category === 'kunci_salah' ? suggestedAnswer : undefined,
        guidelineRef,
        message,
        userName,
      });

      const saved = await onSubmitFeedback(draft);
      if (hideAfterSubmit && onHideQuestion) {
        onHideQuestion(question.id);
      }
      setSubmittedRecord(saved);
      if (saved.status === 'sent') {
        setStatusMessage(
          `Feedback soal ${saved.questionId} berhasil terkirim ke Google Sheets${
            saved.sheetRow ? ` (baris #${saved.sheetRow})` : ''
          }.`
        );
      } else {
        setStatusMessage(
          `Feedback soal ${saved.questionId} tersimpan di antrean lokal dan akan dikirim otomatis saat siap.`
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) {
    return (
      <dialog
        ref={dialogRef}
        aria-labelledby={headingId}
        onClose={onClose}
        {...({ closedby: 'any' } as Record<string, string>)}
        className="hidden"
      />
    );
  }

  const cardBg = dark
    ? 'border-slate-700 bg-slate-900 text-slate-100'
    : 'border-slate-200 bg-white text-slate-900';
  const headerBg = dark
    ? 'border-slate-800 bg-slate-900/95'
    : 'border-slate-200 bg-white/95';
  const mutedText = dark ? 'text-slate-300' : 'text-slate-600';
  const inputSurface = dark
    ? 'border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-500'
    : 'border-slate-300 bg-slate-50 text-slate-900 placeholder:text-slate-400';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onClose={() => {
        if (!submitting) onClose();
      }}
      onCancel={(e) => {
        if (submitting) {
          e.preventDefault();
        }
      }}
      onPointerDown={(e) => {
        if (submitting || supportsClosedBy) return;
        const dlg = dialogRef.current;
        if (!dlg) return;
        const rect = dlg.getBoundingClientRect();
        const isOutside =
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom;
        pointerPressedOutsideRef.current = isOutside;
      }}
      onPointerUp={(e) => {
        if (submitting || supportsClosedBy) return;
        const dlg = dialogRef.current;
        if (!dlg) return;
        const rect = dlg.getBoundingClientRect();
        const isOutside =
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom;
        if (pointerPressedOutsideRef.current && isOutside) {
          requestDialogClose();
        }
        pointerPressedOutsideRef.current = false;
      }}
      {...({ closedby: submitting ? 'none' : 'any' } as Record<string, string>)}
      className="m-auto w-[min(94vw,36rem)] max-h-[90dvh] rounded-2xl border-0 bg-transparent p-0 shadow-2xl backdrop:bg-slate-950/70 backdrop:backdrop-blur-xs open:flex open:flex-col"
    >
      <div className={`flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-2xl border ${cardBg}`}>
        {/* Sticky Header */}
        <header className={`flex items-center justify-between gap-3 border-b px-4 py-3 ${headerBg}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                dark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-100 text-amber-800'
              }`}
            >
              <MessageSquareWarning className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h1 id={headingId} className="text-sm font-extrabold tracking-tight truncate">
                Beri Feedback Pembahasan Soal
              </h1>
              <p className={`text-[11px] font-mono truncate ${mutedText}`}>
                Kode: {question.id}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={requestDialogClose}
            aria-label="Tutup form feedback"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors disabled:opacity-40 ${
              dark
                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Question Context Box */}
          <div
            className={`rounded-xl border p-3 space-y-1.5 ${
              dark ? 'border-slate-800 bg-slate-950/70' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-emerald-500">
                {specialtyName || question.specialty}
              </span>
              <span
                className={`rounded-md px-2 py-0.5 font-mono font-bold ${
                  question.answerVerified
                    ? dark
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-emerald-100 text-emerald-800'
                    : dark
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'bg-amber-100 text-amber-800'
                }`}
              >
                {question.answerVerified ? `Kunci ${question.answer}` : 'Tanpa Kunci Resmi'}
              </span>
            </div>
            <p className={`text-xs leading-relaxed line-clamp-2 ${mutedText}`}>{question.stem}</p>
          </div>

          {/* Live announcement status bar */}
          <div
            role="status"
            aria-live="polite"
            className={
              statusMessage
                ? `rounded-xl border px-3 py-2 text-xs font-semibold ${
                    submittedRecord?.status === 'sent'
                      ? dark
                        ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : showNoteError
                        ? dark
                          ? 'border-rose-500/40 bg-rose-950/40 text-rose-200'
                          : 'border-rose-300 bg-rose-50 text-rose-900'
                        : dark
                          ? 'border-cyan-500/40 bg-cyan-950/35 text-cyan-200'
                          : 'border-cyan-300 bg-cyan-50 text-cyan-900'
                  }`
                : 'sr-only'
            }
          >
            {statusMessage}
          </div>

          {submittedRecord ? (
            <div className="space-y-4">
              <div
                className={`rounded-2xl border p-4 space-y-2.5 ${
                  submittedRecord.status === 'sent'
                    ? dark
                      ? 'border-emerald-500/40 bg-emerald-950/25'
                      : 'border-emerald-300 bg-emerald-50'
                    : dark
                      ? 'border-amber-500/40 bg-amber-950/25'
                      : 'border-amber-300 bg-amber-50'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {submittedRecord.status === 'sent' ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500 mt-0.5" />
                  ) : (
                    <Clock className="h-5 w-5 shrink-0 text-amber-500 mt-0.5" />
                  )}
                  <div className="space-y-1 min-w-0">
                    <h2 className="text-sm font-extrabold">
                      {submittedRecord.status === 'sent'
                        ? 'Otomatis Masuk ke Google Sheets!'
                        : 'Tersimpan di Antrean Lokal'}
                    </h2>
                    <p className={`text-xs leading-relaxed ${mutedText}`}>
                      {submittedRecord.status === 'sent' ? (
                        <>
                          Data tercatat di spreadsheet{' '}
                          <span className="font-bold">Feedback Soal Aplikasi UKNPDPD</span>
                          {submittedRecord.sheetRow ? ` pada baris #${submittedRecord.sheetRow}` : ''} dengan
                          status awal <span className="font-bold">Belum</span> ditangani Gemini.
                        </>
                      ) : webhookConfigured ? (
                        <>
                          Koneksi belum berhasil saat ini ({submittedRecord.lastError || 'sedang offline'}).
                          Feedback aman tersimpan &amp; akan dikirim otomatis ke Google Sheets saat online, atau
                          kelola di <strong>Pengaturan → Feedback Google Sheets</strong>.
                        </>
                      ) : (
                        <>
                          URL Web App Apps Script belum dipasang di <strong>Pengaturan</strong>, jadi feedback
                          disimpan lokal lebih dulu. Setelah URL dipasang di Pengaturan, seluruh antrean akan
                          otomatis masuk ke Google Sheets.
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div
                  className={`rounded-xl border p-2.5 text-[11px] space-y-1 ${
                    dark ? 'border-slate-800 bg-slate-950/70' : 'border-slate-200 bg-white'
                  }`}
                >
                  <p>
                    <span className={mutedText}>Waktu:</span>{' '}
                    <span className="font-mono font-semibold">{submittedRecord.waktu}</span>
                  </p>
                  <p>
                    <span className={mutedText}>Kode Soal:</span>{' '}
                    <span className="font-mono font-bold">{submittedRecord.questionId}</span>
                  </p>
                  <p className="leading-relaxed">
                    <span className={mutedText}>Feedback:</span> {submittedRecord.formattedFeedback}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <a
                    href={FEEDBACK_SHEET_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 text-xs font-bold underline ${
                      dark ? 'text-emerald-300' : 'text-emerald-700'
                    }`}
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" /> Buka Google Sheet
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedRecord(null);
                    setMessage('');
                    setNoteEdited(false);
                    setNoteTouched(false);
                    setStatusMessage('');
                  }}
                  className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold ${
                    dark
                      ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                      : 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                  }`}
                >
                  Kirim Feedback Lain
                </button>
                <button
                  type="button"
                  onClick={requestDialogClose}
                  className="min-h-[44px] rounded-xl bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-emerald-500"
                >
                  Selesai &amp; Kembali ke Soal
                </button>
              </div>
            </div>
          ) : (
            <form method="POST" onSubmit={handleSubmit} noValidate className="space-y-4">
              {/* Category Fieldset */}
              <fieldset className="space-y-2">
                <legend className="text-xs font-extrabold tracking-wide">
                  Jenis Masalah / Feedback <span aria-hidden="true">*</span>
                </legend>
                <div className="space-y-1.5">
                  {FEEDBACK_CATEGORIES.map((cat) => {
                    const selected = category === cat.id;
                    return (
                      <label
                        key={cat.id}
                        className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                          selected
                            ? dark
                              ? 'border-emerald-500 bg-emerald-950/35 text-emerald-100'
                              : 'border-emerald-500 bg-emerald-50 text-emerald-950'
                            : dark
                              ? 'border-slate-800 bg-slate-950/60 text-slate-200 hover:border-slate-700'
                              : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="feedbackCategory"
                          value={cat.id}
                          checked={selected}
                          onChange={() => setCategory(cat.id)}
                          className="h-4 w-4 shrink-0 accent-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
                        />
                        <span className="flex-1 leading-snug">{cat.label}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {/* Conditional Suggested Key */}
              {category === 'kunci_salah' && (
                <fieldset className="space-y-2">
                  <legend className="text-xs font-extrabold tracking-wide">
                    Saran kunci yang benar menurutmu
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {[...availableOptionKeys, 'Tidak yakin'].map((opt) => {
                      const active = suggestedAnswer === opt;
                      return (
                        <label
                          key={opt}
                          className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                            active
                              ? dark
                                ? 'border-cyan-500 bg-cyan-950/40 text-cyan-200'
                                : 'border-cyan-600 bg-cyan-50 text-cyan-900'
                              : dark
                                ? 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          <input
                            type="radio"
                            name="suggestedAnswer"
                            value={opt}
                            checked={active}
                            onChange={() => setSuggestedAnswer(opt)}
                            className="h-4 w-4 accent-cyan-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500"
                          />
                          <span>{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              {/* Detail Feedback Textarea */}
              <div className="space-y-1.5">
                <label htmlFor={noteId} className="block text-xs font-extrabold tracking-wide">
                  Detail feedback &amp; alasan ilmiah <span aria-hidden="true">*</span>
                </label>
                <p id={hintId} className={`text-[11px] leading-snug ${mutedText}`}>
                  Minimal 5 karakter. Sertakan poin patofisiologi, kriteria klasifikasi, atau referensi
                  guideline bila ada.
                </p>
                <textarea
                  ref={noteRef}
                  id={noteId}
                  name="feedbackMessage"
                  required
                  minLength={5}
                  maxLength={1000}
                  rows={3}
                  value={message}
                  aria-invalid={showNoteError ? 'true' : 'false'}
                  aria-describedby={showNoteError ? `${hintId} ${errorId}` : hintId}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setMessage(nextVal);
                    setNoteEdited(true);
                    if (noteTouched && nextVal.trim().length >= 5) {
                      setStatusMessage('');
                    }
                  }}
                  onBlur={() => {
                    if (noteEdited) {
                      setNoteTouched(true);
                    }
                  }}
                  placeholder={selectedCatMeta.placeholder}
                  className={`w-full rounded-xl border p-3 text-base leading-relaxed resize-y focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 ${inputSurface} ${
                    showNoteError
                      ? dark
                        ? '!border-rose-500 bg-rose-950/20'
                        : '!border-rose-500 bg-rose-50'
                      : ''
                  }`}
                />
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="min-h-[18px]">
                    {showNoteError && (
                      <p
                        id={errorId}
                        className={`flex items-center gap-1 font-semibold ${
                          dark ? 'text-rose-300' : 'text-rose-700'
                        }`}
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {trimmedLen === 0
                            ? 'Mohon isi detail feedback terlebih dahulu.'
                            : 'Detail feedback minimal 5 karakter agar tim mudah memverifikasi.'}
                        </span>
                      </p>
                    )}
                  </div>
                  <span className={`font-mono ${mutedText}`}>{message.length}/1000</span>
                </div>
              </div>

              {/* Optional Guideline Reference */}
              <div className="space-y-1">
                <label htmlFor={guidelineId} className="block text-xs font-bold">
                  Usulan sumber / guideline (opsional)
                </label>
                <input
                  id={guidelineId}
                  name="guidelineRef"
                  type="text"
                  maxLength={240}
                  value={guidelineRef}
                  onChange={(e) => setGuidelineRef(e.target.value)}
                  placeholder="Mis. Tokyo Guidelines 2018, PERKENI 2021, PNPK..."
                  className={`w-full rounded-xl border px-3 py-2 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 ${inputSurface}`}
                />
              </div>

              {/* Optional Hide Question Checkbox */}
              {onHideQuestion && (
                <label
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs ${
                    dark
                      ? 'border-slate-800 bg-slate-950/60 text-slate-200'
                      : 'border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={hideAfterSubmit}
                    onChange={(e) => setHideAfterSubmit(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-600"
                  />
                  <span className="leading-snug">
                    Sembunyikan soal ini dari latihan saya sampai diperbaiki
                  </span>
                </label>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={requestDialogClose}
                  className={`min-h-[44px] rounded-xl border px-4 py-2 text-xs font-bold disabled:opacity-40 ${
                    dark
                      ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                      : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-500 disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5 shrink-0" />
                  {submitting ? 'Mengirim ke Sheets...' : 'Kirim Feedback'}
                </button>
              </div>
            </form>
          )}

          {/* Previous Feedback History on This Question */}
          {existingFeedbacks.length > 0 && (
            <div
              className={`rounded-xl border p-3 space-y-2 ${
                dark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <p className={`text-[11px] font-extrabold uppercase tracking-wider ${mutedText}`}>
                Riwayat Feedback Soal Ini ({existingFeedbacks.length})
              </p>
              <div className="space-y-1.5">
                {existingFeedbacks.slice(0, 3).map((fb) => (
                  <div
                    key={fb.id}
                    className={`rounded-lg border px-2.5 py-2 text-[11px] space-y-1 ${
                      dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{getCategoryMeta(fb.category).shortTag}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                          fb.status === 'sent'
                            ? dark
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-emerald-100 text-emerald-800'
                            : fb.status === 'failed'
                              ? dark
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-rose-100 text-rose-800'
                              : dark
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {fb.status === 'sent'
                          ? 'Terkirim ✓'
                          : fb.status === 'failed'
                            ? 'Gagal • Antre'
                            : 'Antrean'}
                      </span>
                    </div>
                    <p className={`leading-snug ${mutedText}`}>{fb.message}</p>
                    <p className={`text-[10px] font-mono ${mutedText}`}>{fb.waktu}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
