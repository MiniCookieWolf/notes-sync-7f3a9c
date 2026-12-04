import type {
  ClassificationCard,
  Flashcard,
  IdMapData,
  ManifestData,
  MaterialsIndexData,
  Question,
  SpecialtyStudyMaterial,
  StudySubtopic,
  TopicDetail,
  VideosIndexData,
} from './types';
import { APP_VERSION } from './updater';

const BASE = import.meta.env.BASE_URL;
const DATA_Q = `?v=${encodeURIComponent(APP_VERSION)}`;

let manifestCache: ManifestData | null = null;
let idMapCache: IdMapData | null = null;
let videosCache: VideosIndexData | null = null;
let classificationsCache: Record<string, ClassificationCard> | null = null;
let materialsIndexCache: MaterialsIndexData | null = null;
const questionsCache = new Map<string, Question[]>();
const questions2025Cache = new Map<string, Question[]>();
const flashcardsCache = new Map<string, Flashcard[]>();
const topicsCache = new Map<string, Record<string, TopicDetail>>();
const materialsCache = new Map<string, SpecialtyStudyMaterial>();

async function fetchJSON<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Gagal memuat ${url} (${res.status})`);
  return res.json() as Promise<T>;
}

export async function loadManifest(): Promise<ManifestData> {
  if (manifestCache) return manifestCache;
  manifestCache = await fetchJSON<ManifestData>(`${BASE}data/manifest.json${DATA_Q}`);
  return manifestCache;
}

export async function loadIdMap(): Promise<IdMapData | null> {
  if (idMapCache) return idMapCache;
  try {
    idMapCache = await fetchJSON<IdMapData>(`${BASE}data/id_map.json${DATA_Q}`);
    return idMapCache;
  } catch {
    return null;
  }
}

export async function loadVideosIndex(): Promise<VideosIndexData> {
  if (videosCache) return videosCache;
  videosCache = await fetchJSON<VideosIndexData>(`${BASE}data/videos_index.json${DATA_Q}`);
  return videosCache;
}

export async function loadClassifications(): Promise<Record<string, ClassificationCard>> {
  if (classificationsCache) return classificationsCache;
  try {
    classificationsCache = await fetchJSON<Record<string, ClassificationCard>>(
      `${BASE}data/classifications.json${DATA_Q}`
    );
    return classificationsCache;
  } catch {
    return {};
  }
}

export async function loadMaterialsIndex(): Promise<MaterialsIndexData | null> {
  if (materialsIndexCache) return materialsIndexCache;
  try {
    materialsIndexCache = await fetchJSON<MaterialsIndexData>(
      `${BASE}data/materials_index.json${DATA_Q}`
    );
    return materialsIndexCache;
  } catch {
    return null;
  }
}

export async function loadSpecialtyMaterials(specialty: string): Promise<SpecialtyStudyMaterial | null> {
  const existing = materialsCache.get(specialty);
  if (existing) return existing;
  try {
    const data = await fetchJSON<SpecialtyStudyMaterial>(
      `${BASE}data/materials/${specialty}.json${DATA_Q}`
    );
    materialsCache.set(specialty, data);
    return data;
  } catch {
    return null;
  }
}

export async function findStudySubtopic(
  specialty: string,
  subtopicId: string
): Promise<StudySubtopic | null> {
  if (!subtopicId) return null;
  const specTarget = subtopicId.includes(':') ? subtopicId.split(':')[0] : specialty;
  const mat = await loadSpecialtyMaterials(specTarget);
  if (!mat) return null;
  for (const tp of mat.topics) {
    for (const sub of tp.subtopics) {
      if (sub.id === subtopicId) return sub;
    }
  }
  return null;
}

export async function loadSpecialtyQuestions2025(specialty: string): Promise<Question[]> {
  const existing = questions2025Cache.get(specialty);
  if (existing) return existing;
  try {
    const data = await fetchJSON<Question[]>(`${BASE}data/questions_2025/${specialty}.json${DATA_Q}`);
    questions2025Cache.set(specialty, data);
    return data;
  } catch {
    return [];
  }
}

export async function loadSpecialtyQuestions(
  specialty: string,
  includeExtra2025 = false
): Promise<Question[]> {
  let base = questionsCache.get(specialty);
  if (!base) {
    base = await fetchJSON<Question[]>(`${BASE}data/questions/${specialty}.json${DATA_Q}`);
    questionsCache.set(specialty, base);
  }
  if (!includeExtra2025) return base;
  const extra = await loadSpecialtyQuestions2025(specialty);
  return extra.length > 0 ? [...base, ...extra] : base;
}

export async function loadSpecialtyFlashcards(specialty: string): Promise<Flashcard[]> {
  const existing = flashcardsCache.get(specialty);
  if (existing) return existing;
  const data = await fetchJSON<Flashcard[]>(`${BASE}data/flashcards/${specialty}.json${DATA_Q}`);
  flashcardsCache.set(specialty, data);
  return data;
}

export async function loadSpecialtyTopics(specialty: string): Promise<Record<string, TopicDetail>> {
  const existing = topicsCache.get(specialty);
  if (existing) return existing;
  try {
    const list = await fetchJSON<TopicDetail[]>(`${BASE}data/topics/${specialty}.json${DATA_Q}`);
    const map: Record<string, TopicDetail> = {};
    for (const tp of list) map[tp.id] = tp;
    topicsCache.set(specialty, map);
    return map;
  } catch {
    return {};
  }
}

export async function loadAllQuestions(
  specialties: string[],
  includeExtra2025 = false
): Promise<Question[]> {
  const chunks = await Promise.all(
    specialties.map((s) => loadSpecialtyQuestions(s, includeExtra2025))
  );
  return chunks.flat();
}

export async function loadAllFlashcards(specialties: string[]): Promise<Flashcard[]> {
  const chunks = await Promise.all(specialties.map((s) => loadSpecialtyFlashcards(s)));
  return chunks.flat();
}

export async function prefetchAllOfflineData(
  onProgress?: (done: number, total: number, label: string) => void,
  includeExtra2025 = false
): Promise<{ questions: number; flashcards: number; images: number }> {
  const manifest = await loadManifest();
  const specs = manifest.specialties.map((s) => s.id);
  const totalSteps = specs.length * 2 + 2;
  let done = 0;

  await loadVideosIndex();
  done += 1;
  onProgress?.(done, totalSteps, 'Indeks Video & Timestamp');

  await Promise.all([loadClassifications(), loadMaterialsIndex()]);
  done += 1;
  onProgress?.(done, totalSteps, 'Klasifikasi & Indeks Materi');

  let qCount = 0;
  let fcCount = 0;
  const imgUrls = new Set<string>();

  for (const s of specs) {
    const qs = await loadSpecialtyQuestions(s, includeExtra2025);
    qCount += qs.length;
    for (const q of qs) {
      if (q.image) imgUrls.add(`${BASE}${q.image.replace(/^\/+/, '')}`);
      for (const ei of q.explanationImages || []) {
        imgUrls.add(`${BASE}${ei.replace(/^\/+/, '')}`);
      }
    }
    done += 1;
    onProgress?.(done, totalSteps, `Bank soal ${s}`);

    const [fcs, mat] = await Promise.all([
      loadSpecialtyFlashcards(s),
      loadSpecialtyMaterials(s),
      loadSpecialtyTopics(s),
    ]);
    fcCount += fcs.length;
    if (mat) {
      for (const tp of mat.topics) {
        for (const sub of tp.subtopics) {
          for (const sl of sub.slideNotes) {
            for (const si of sl.slideImages || []) {
              imgUrls.add(`${BASE}${si.replace(/^\/+/, '')}`);
            }
          }
        }
      }
    }
    done += 1;
    onProgress?.(done, totalSteps, `Flashcards & materi ${s}`);
  }

  // Warm cache for clinical images in small batches
  const imgList = Array.from(imgUrls);
  const batchSize = 8;
  for (let i = 0; i < imgList.length; i += batchSize) {
    await Promise.allSettled(imgList.slice(i, i + batchSize).map((u) => fetch(u)));
  }

  return { questions: qCount, flashcards: fcCount, images: imgList.length };
}
