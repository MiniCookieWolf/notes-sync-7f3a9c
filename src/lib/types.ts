export interface VideoRef {
  videoId: string;
  title: string;
  playlist: string;
  startSec: number;
  timestamp: string;
  url: string;
  snippet: string;
  matchType: 'exact_timestamp' | 'topic_timestamp' | 'specialty_video';
  verified?: boolean;
  overlapWords?: number;
}

export interface MateriBulletItem {
  text: string;
  indent?: number;
  isSubheading?: boolean;
}

export interface DataTableBlock {
  title?: string;
  headers: string[];
  rows: string[][];
}

export interface MateriSection {
  heading: string;
  bullets: string[];
  skdi?: string;
  items?: MateriBulletItem[];
  table?: DataTableBlock;
}

export interface TopicDetail {
  id: string;
  specialty: string;
  title: string;
  skdi: string;
  sections: MateriSection[];
  mnemonics: string[];
  slideImages: string[];
  sourceFile: string;
}

export interface TheoryImage {
  src: string;
  caption: string;
  source: string;
  skdi?: string;
  width?: number;
  height?: number;
}

export interface Question {
  id: string;
  specialty: string;
  sourceBatch: string;
  sourceCategory: string;
  sourceYear?: number;
  sourceFile: string;
  sourcePath?: string;
  sourceProvider?: string;
  keyBasis?: string;
  asalSoal?: string;
  flags?: string[];
  qNum?: number | null;
  stem: string;
  options: Record<string, string>;
  answer: string;
  answerVerified: boolean;
  rationale: string;
  clues?: string[];
  explanationParagraphs?: string[];
  optionRationales: Record<string, string>;
  materiSummary: string;
  materiSections?: MateriSection[];
  mnemonics?: string[];
  explanationImages?: string[];
  theoryImages?: TheoryImage[];
  references?: string[];
  explanationOrigin?: 'sumber' | 'ai' | 'campuran';
  explanationVerified?: boolean;
  topicId?: string;
  classificationIds?: string[];
  studySubtopicId?: string;
  relatedSubtopicIds?: string[];
  diagnosis?: string;
  questionFocus?: QuestionFocus;
  clinicalClues?: string[];
  answerReasoning?: string;
  reasoningSource?: ReasoningSource;
  distractorHints?: Record<string, string>;
  keywords: string[];
  image?: string | null;
  alsoIn?: string[];
  videos: VideoRef[];
  activeForQuiz?: boolean;
  quarantineReason?: string;
  mergedInto?: string;
  reviewStatus?: ReviewStatus;
  factCheck?: FactCheckInfo;
}

export type ReviewStatus =
  | 'verified_clinical'
  | 'structural_ok'
  | 'needs_review'
  | 'quarantined';

export type QuestionQualityFilter =
  | 'eligible'
  | 'complete'
  | 'verified_clinical'
  | 'all';

export interface FactCheckInfo {
  status: 'verified_clinical' | 'needs_review' | 'quarantined';
  guidelineSource?: string;
  guidelineYear?: number | string;
  reviewedBy?: string;
  reviewedAt?: string;
  notes?: string;
}

export type QuestionFocus =
  | 'diagnosis'
  | 'terapi'
  | 'pemeriksaan'
  | 'patofisiologi'
  | 'klasifikasi'
  | 'pencegahan'
  | 'epidemiologi'
  | 'etika';

export type ReasoningSource = 'classification' | 'subtopic' | 'topic' | 'peer' | 'transcript';

export interface Flashcard {
  id: string;
  specialty: string;
  front: string;
  topic: string;
  back: string;
  skdi: string;
  sourceFile: string;
  page: number;
  videos: VideoRef[];
}

export interface SpecialtyMeta {
  id: string;
  name: string;
  shortName: string;
  weight: number;
  color: string;
  questionCount: number;
  extra2025Count?: number;
  verifiedCount: number;
  timestampedCount: number;
  flashcardCount: number;
  studyTopicCount?: number;
  studySubtopicCount?: number;
  classificationCount?: number;
  activeCount?: number;
  quarantinedCount?: number;
}

export interface ManifestData {
  generatedAt: string;
  dataVersion?: string;
  totalQuestions: number;
  activeQuizQuestions?: number;
  quarantinedQuestions?: number;
  verifiedClinicalQuestions?: number;
  needsReviewQuestions?: number;
  extra2025TotalQuestions?: number;
  extra2025VerifiedQuestions?: number;
  verifiedQuestions: number;
  timestampedQuestions: number;
  exactTimestampQuestions: number;
  topicLinkedQuestions?: number;
  studyLinkedQuestions?: number;
  diagnosisLinkedQuestions?: number;
  enrichedReasoningQuestions?: number;
  distractorHintsQuestions?: number;
  theoryImagesQuestions?: number;
  aiOptimizedQuestions?: number;
  providers?: Record<string, number>;
  totalClassifications?: number;
  totalStudyTopics?: number;
  totalStudySubtopics?: number;
  totalFlashcards: number;
  totalTopics?: number;
  totalVideos: number;
  totalPlaylists: number;
  specialties: SpecialtyMeta[];
}

export interface IdMapData {
  version: string;
  generatedAt: string;
  aliases: {
    q: Record<string, string>;
    f: Record<string, string>;
  };
  spec: Record<string, string>;
}

export interface VideoChapter {
  t: number;
  ts: string;
  keywords: string;
  snippet: string;
}

export interface VideoItem {
  videoId: string;
  title: string;
  playlistKey: string;
  playlistTitle: string;
  batch: string;
  category: string;
  specialties: string[];
  durationSec: number;
  durationText: string;
  hasTranscript: boolean;
  url: string;
  chapters: VideoChapter[];
}

export interface PlaylistMeta {
  key: string;
  id: string;
  title: string;
  batch: string;
  category: string;
  videoCount: number;
  url: string;
}

export interface VideosIndexData {
  playlists: PlaylistMeta[];
  videos: VideoItem[];
}

export interface SRSRecord {
  id: string;
  specialty: string;
  ease: number;
  intervalDays: number;
  reps: number;
  lapses: number;
  dueDate: string; // YYYY-MM-DD
  lastReviewed: string;
  lastCorrect: boolean;
  attempts: number;
  correctCount: number;
}

export interface DailyLog {
  date: string; // YYYY-MM-DD
  answered: number;
  correct: number;
  flashcards: number;
  minutes: number;
  xp: number;
}

export type PlannerStudyHoursMode = 'auto' | 'manual';

export type PlannerQuizStyle = 'instant_review' | 'active_recall' | 'cbt_timed';

export type EndlessDrillStrategy = 'unseen_all' | 'smart_mix' | 'wrong_and_srs' | 'custom_specs';

export interface StudyPlanConfig {
  examDate: string; // YYYY-MM-DD
  dailyMinutes: number; // manual active study target (minutes/day)
  activeDays: number[]; // 0=Sun..6=Sat
  targetAccuracy: number; // e.g. 75
  reminderTime: string; // HH:mm
  notificationsEnabled: boolean;
  setupCompleted?: boolean;
  studyHoursMode?: PlannerStudyHoursMode; // 'auto' | 'manual'
  minutesPerQuestion?: number; // default 2.0 (range 1..5)
  quizStyle?: PlannerQuizStyle; // default 'instant_review'
  autoBreakEnabled?: boolean; // default true
  breakIntervalMinutes?: number; // default 50
  breakDurationMinutes?: number; // default 10 (long break = 2x after 3 blocks)
  autoRestDayEnabled?: boolean; // default true (1 weekly rest day)
  restDayOfWeek?: number; // 0=Sun..6=Sat, default 0
  videoSpeed?: number; // 1 | 1.25 | 1.5 | 1.75 | 2
  prioritizeUkdiFeb27?: boolean; // default true
  includeFaseIntensifVideos?: boolean; // default true
  startDate?: string; // optional YYYY-MM-DD
  planAnchorDate?: string; // YYYY-MM-DD when user saved/started the current plan
  recalculateSkipTodayCompleted?: string; // ISO date if user explicitly rolled forward today's completed segments
  skipRestOfTodayDate?: string; // ISO date if user shifted remaining load of today to tomorrow+
  realtimeAutoUpdate?: boolean; // default true — continuous live remaining-time & schedule recalculation
  realtimeIntervalSec?: 1 | 15 | 60; // default 1 — refresh cadence (1s live / 15s fast / 60s battery saver)
  dailyCutoffTime?: string; // HH:mm default '23:30' — end-of-day cutoff to compute usable hours left today
}

export interface VideoWatchInterval {
  startSec: number;
  endSec: number;
  completedAt: string; // YYYY-MM-DD
  source?: 'segment' | 'full';
}

export interface PlannerVideoSegment {
  segmentKey: string;
  videoId: string;
  title: string;
  playlistKey: string;
  playlistTitle: string;
  isUkdiFeb27: boolean;
  isSupplement?: boolean;
  specialties: string[];
  partIndex: number;
  totalParts: number;
  startSec: number;
  endSec: number;
  rawMinutes: number;
  effectiveMinutes: number;
  startTs: string;
  endTs: string;
  url: string;
}

export type PlannerBlockKind = 'video' | 'quiz' | 'break' | 'rest';

export interface PlannerTimelineBlock {
  id: string;
  kind: PlannerBlockKind;
  title: string;
  subtitle?: string;
  durationMinutes: number;
  startClock?: string;
  endClock?: string;
  videoSegment?: PlannerVideoSegment;
  questionCount?: number;
  specialties?: string[];
  isLongBreak?: boolean;
}

export interface ScheduledDay {
  date: string;
  phase: 'Fondasi' | 'Penguatan' | 'Simulasi';
  specialties: string[];
  targetQuestions: number;
  targetSrs: number;
  targetFlashcards: number;
  estimatedMinutes: number;
  focusLabel: string;
}

export interface StudyPlannerDay extends ScheduledDay {
  plannerPhase: 'materi' | 'intensif' | 'drill' | 'rest';
  isRestDay: boolean;
  isTaperingDay?: boolean;
  dayNumber: number;
  studySessionIndex: number;
  videoSegments: PlannerVideoSegment[];
  videoMinutes: number;
  quizMinutes: number;
  breakMinutes: number;
  activeStudyMinutes: number;
  totalWithBreakMinutes: number;
  timeline: PlannerTimelineBlock[];
  coveredSpecialtiesToday: string[];
}

export interface SpecialtyCoverageStatus {
  specialtyId: string;
  shortName: string;
  name: string;
  color: string;
  weight: number;
  totalVideos: number;
  totalSegments: number;
  completedSegments: number;
  watchedVideoMinutes: number;
  totalVideoMinutes: number;
  effectiveVideoMinutes: number;
  scheduledDates: string[];
  firstDate?: string;
  lastDate?: string;
  isCompleted: boolean;
  primarySourceLabel: string;
  videos: Array<{
    videoId: string;
    title: string;
    durationText: string;
    durationSec: number;
    watchedSec: number;
    isUkdiFeb27: boolean;
    isSupplement?: boolean;
    url: string;
    segmentKeys: string[];
  }>;
  answeredQuestions: number;
  totalAvailableQuestions: number;
}

export type PlannerAdaptiveStatus = 'on_track' | 'behind' | 'ahead' | 'completed';

export interface ExamCountdown {
  totalRemainingSec: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isExamReached: boolean;
  formattedShort: string;
  isoDuration: string;
}

export interface StudyPlanLiveMetrics {
  computedAtMs: number;
  nowClock: string; // HH:mm
  dailyCutoffTime: string; // HH:mm
  remainingMinutesUntilCutoffToday: number;
  todayVideoSegmentsTotal: number;
  todayVideoSegmentsRemaining: number;
  todayRemainingVideoMinutes: number;
  todayQuestionsTarget: number;
  todayQuestionsDone: number;
  todayQuestionsRemaining: number;
  todayRemainingQuizMinutes: number;
  todayRemainingBreakMinutes: number;
  todayRemainingActiveMinutes: number;
  todayRemainingTotalMinutes: number;
  todayCompletionPct: number;
  todayIsShiftedToTomorrow: boolean;
  estimatedFinishClock: string; // HH:mm starting from nowClock
  finishesPastMidnight: boolean;
  todayOverflowMinutes: number;
  todayLiveTimeline: PlannerTimelineBlock[];
  totalRemainingStudyMinutesAllDays: number;
  totalRemainingQuestionsAllDays: number;
  futureStudyDaysCount: number;
  projectedDailyStudyMinutes: number;
  projectedDailyStudyMinutesIfSpilled: number;
  projectedCoverageCompleteDate: string;
}

export interface StudyPlanResult {
  examDate: string;
  startDate: string;
  daysUntilExam: number;
  totalCalendarDays: number;
  totalStudyDays: number;
  totalRestDays: number;
  coverageDaysCount: number;
  drillDaysCount: number;
  coverageCompleteDate: string;
  drillPhaseStartDate: string | null;
  effectiveDailyStudyMinutes: number;
  effectiveDailyBreakMinutes: number;
  effectiveDailyTotalMinutes: number;
  autoRecommendedStudyMinutes: number;
  totalVideoRawMinutes: number;
  totalVideoEffectiveMinutes: number;
  watchedVideoRawMinutes: number;
  remainingVideoRawMinutes: number;
  remainingVideoEffectiveMinutes: number;
  totalVideoCount: number;
  completedVideoCount: number;
  remainingVideoCount: number;
  totalVideoSegments: number;
  completedVideoSegmentsCount: number;
  overallVideoProgressPct: number;
  adaptiveStatus: PlannerAdaptiveStatus;
  adaptiveMessage: string;
  allMaterialsCoveredByProgress: boolean;
  allSpecialtiesScheduled: boolean;
  scheduledSpecialtiesCount: number;
  totalScheduledQuestions: number;
  minutesPerQuestion: number;
  quizStyle: PlannerQuizStyle;
  videoSpeed: number;
  workloadLevel: 'santai' | 'ideal' | 'padat' | 'ekstrem';
  workloadNote?: string;
  days: StudyPlannerDay[];
  coverageBySpecialty: SpecialtyCoverageStatus[];
  liveMetrics: StudyPlanLiveMetrics;
}

export interface AppSettings {
  darkMode: boolean;
  haptics: boolean;
  activeRecallDefault: boolean;
  showKeywordsHint: boolean;
  fontSize: 'normal' | 'large';
  autoCheckUpdates: boolean;
  includeExtra2025: boolean;
  userName: string;
  feedbackWebhookUrl?: string;
}

export interface EntranceTestState {
  startedAt: string;
  completedAt?: string;
  questionIds: string[];
  answers: Record<string, string>;
  baselineAccuracy?: number;
  baselineBySpecialty?: Record<string, number>;
}

export interface UserProgress {
  idMapVersion?: string;
  xp: number;
  streakDays: number;
  lastStudyDate: string;
  bestCombo: number;
  srs: Record<string, SRSRecord>;
  flashcardSrs: Record<string, SRSRecord>;
  bookmarks: string[];
  notes: Record<string, string>;
  hiddenQuestionIds?: string[];
  studiedSubtopics?: Record<string, string>;
  completedVideoSegments?: Record<string, string>;
  videoWatchRecords?: Record<string, VideoWatchInterval[]>;
  feedbackQueue?: QuestionFeedbackRecord[];
  dailyLogs: Record<string, DailyLog>;
  planConfig: StudyPlanConfig;
  scheduleOffsetDays: number;
  settings: AppSettings;
  entranceTest?: EntranceTestState;
}

export interface QuizSessionConfig {
  sessionKey?: string;
  title: string;
  subtitle: string;
  questions: Question[];
  mode: 'practice' | 'cbt' | 'review';
  activeRecallFirst: boolean;
  timeLimitSec?: number;
  isEntranceTest?: boolean;
  initialAnswers?: Record<string, string>;
  subtopicId?: string;
  subtopicTitle?: string;
  isEndlessDrill?: boolean;
  drillRound?: number;
  drillBatchSize?: number;
  drillStrategy?: EndlessDrillStrategy;
  drillSpecialties?: string[];
  minutesPerQuestion?: number;
  autoBreakEveryQuestions?: number;
}

export interface ClassificationCard {
  id: string;
  heading: string;
  skdi: string;
  specialties: string[];
  quickRule: string;
  bullets: string[];
  tables?: DataTableBlock[];
}

export interface StudySlideNote {
  topicId: string;
  title: string;
  skdi: string;
  sourceFile: string;
  sections: MateriSection[];
  mnemonics: string[];
  slideImages: string[];
}

export interface StudyVideoTimestamp {
  videoId: string;
  title: string;
  t: number;
  ts: string;
  url: string;
  snippet: string;
  keywords: string;
}

export interface StudySubtopic {
  id: string;
  specialty: string;
  topicId: string;
  topicTitle: string;
  title: string;
  skdi: string;
  highYield: boolean;
  summary: string;
  definition?: string;
  epidemiology?: string;
  riskFactors?: string[];
  etiology?: string[];
  keyClues: string[];
  clinicalFeatures?: string[];
  pathophysiology: string;
  diagnostics: string[];
  management: string[];
  complications?: string[];
  prevention?: string[];
  prognosis?: string;
  references?: string[];
  bimbelPearls?: string[];
  pitfalls: string[];
  classificationIds: string[];
  slideNotes: StudySlideNote[];
  videoTimestamps: StudyVideoTimestamp[];
  questionIds: string[];
  questionCount: number;
}

export interface StudyTopicGroup {
  id: string;
  title: string;
  subtitle: string;
  subtopics: StudySubtopic[];
}

export interface SpecialtyStudyMaterial {
  specialty: string;
  name: string;
  short: string;
  weight: number;
  color: string;
  classificationIds: string[];
  topicCount: number;
  subtopicCount: number;
  topics: StudyTopicGroup[];
}

export interface MaterialsIndexEntry {
  id: string;
  specialty: string;
  topicId: string;
  topicTitle: string;
  title: string;
  skdi: string;
  highYield: boolean;
  summary: string;
  searchHint?: string;
  classificationIds: string[];
  questionCount: number;
  slideCount: number;
  videoCount: number;
}

export interface MaterialsIndexSpecialty {
  id: string;
  name: string;
  short: string;
  weight: number;
  color: string;
  topicCount: number;
  subtopicCount: number;
  classificationCount: number;
}

export interface MaterialsIndexData {
  generatedAt: string;
  totalClassifications: number;
  totalTopics: number;
  totalSubtopics: number;
  specialties: MaterialsIndexSpecialty[];
  subtopics: MaterialsIndexEntry[];
}

export type StudyResourceTarget =
  | { kind: 'classification'; card: ClassificationCard; highlightAnswer?: string; relatedSubtopics?: StudySubtopic[] }
  | { kind: 'subtopic'; subtopic: StudySubtopic; classifications?: ClassificationCard[] }
  | { kind: 'topic'; topic: TopicDetail; specialty?: string };

export type FeedbackCategory =
  | 'kunci_salah'
  | 'pembahasan_kurang'
  | 'materi_tidak_cocok'
  | 'video_tidak_relevan'
  | 'gambar_bermasalah'
  | 'kunci_inferensi'
  | 'soal_media'
  | 'lainnya';

export type FeedbackSyncStatus = 'pending' | 'sent' | 'failed';

export interface QuestionFeedbackRecord {
  id: string;
  waktu: string;
  createdAt: string;
  questionId: string;
  specialty: string;
  sourceFile: string;
  currentAnswer: string;
  category: FeedbackCategory;
  suggestedAnswer?: string;
  guidelineRef?: string;
  message: string;
  formattedFeedback: string;
  status: FeedbackSyncStatus;
  syncedAt?: string;
  sheetRow?: number;
  lastError?: string;
}
