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

export interface StudyPlanConfig {
  examDate: string; // YYYY-MM-DD
  dailyMinutes: number;
  activeDays: number[]; // 0=Sun..6=Sat
  targetAccuracy: number; // e.g. 75
  reminderTime: string; // HH:mm
  notificationsEnabled: boolean;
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
  feedbackQueue?: QuestionFeedbackRecord[];
  dailyLogs: Record<string, DailyLog>;
  planConfig: StudyPlanConfig;
  scheduleOffsetDays: number;
  settings: AppSettings;
  entranceTest?: EntranceTestState;
}

export interface QuizSessionConfig {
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
