import type { IdMapData, SRSRecord, UserProgress } from './types';

function resolveAlias(id: string, aliasMap: Record<string, string>): string {
  let cur = id;
  for (let i = 0; i < 6; i++) {
    const next = aliasMap[cur];
    if (!next || next === cur) break;
    cur = next;
  }
  return cur;
}

function pickNewerSrsRecord(a: SRSRecord, b: SRSRecord): SRSRecord {
  if (b.lastReviewed > a.lastReviewed) return b;
  if (a.lastReviewed > b.lastReviewed) return a;
  return b.attempts > a.attempts ? b : a;
}

function migrateSrsMap(
  map: Record<string, SRSRecord>,
  aliasMap: Record<string, string>,
  specMap?: Record<string, string>
): { next: Record<string, SRSRecord>; changed: boolean } {
  const next: Record<string, SRSRecord> = {};
  let changed = false;

  for (const [rawKey, rec] of Object.entries(map || {})) {
    const newId = resolveAlias(rawKey, aliasMap);
    const newSpec = specMap?.[newId] || rec.specialty;
    if (newId !== rawKey || rec.id !== newId || newSpec !== rec.specialty) {
      changed = true;
    }
    const updatedRec: SRSRecord = {
      ...rec,
      id: newId,
      specialty: newSpec,
    };
    const existing = next[newId];
    next[newId] = existing ? pickNewerSrsRecord(existing, updatedRec) : updatedRec;
  }

  return { next, changed };
}

/**
 * Migrate stored user progress IDs & corrected specialty labels when `id_map.json` updates.
 * Idempotent per `idMap.version`.
 */
export function migrateProgress(progress: UserProgress, idMap: IdMapData): UserProgress {
  if (!idMap || !idMap.version) return progress;
  if (progress.idMapVersion === idMap.version) return progress;

  const qAlias = idMap.aliases?.q || {};
  const fAlias = idMap.aliases?.f || {};
  const specMap = idMap.spec || {};

  const srsRes = migrateSrsMap(progress.srs || {}, qAlias, specMap);
  const fcRes = migrateSrsMap(progress.flashcardSrs || {}, fAlias);

  const nextBookmarks: string[] = [];
  const bmSeen = new Set<string>();
  for (const bm of progress.bookmarks || []) {
    const mapped = resolveAlias(bm, qAlias);
    if (!bmSeen.has(mapped)) {
      bmSeen.add(mapped);
      nextBookmarks.push(mapped);
    }
  }

  const nextNotes: Record<string, string> = {};
  for (const [k, text] of Object.entries(progress.notes || {})) {
    if (!text) continue;
    const mapped = resolveAlias(k, qAlias);
    if (!nextNotes[mapped]) {
      nextNotes[mapped] = text;
    } else if (nextNotes[mapped] !== text) {
      nextNotes[mapped] = `${nextNotes[mapped]}\n---\n${text}`;
    }
  }

  let nextEntrance = progress.entranceTest;
  if (nextEntrance) {
    const nextQIds: string[] = [];
    const eqSeen = new Set<string>();
    for (const qid of nextEntrance.questionIds || []) {
      const mapped = resolveAlias(qid, qAlias);
      if (!eqSeen.has(mapped)) {
        eqSeen.add(mapped);
        nextQIds.push(mapped);
      }
    }
    const nextAnswers: Record<string, string> = {};
    for (const [qid, letter] of Object.entries(nextEntrance.answers || {})) {
      nextAnswers[resolveAlias(qid, qAlias)] = letter;
    }
    nextEntrance = {
      ...nextEntrance,
      questionIds: nextQIds,
      answers: nextAnswers,
    };
  }

  const nextFeedbackQueue = (progress.feedbackQueue || []).map((fb) => {
    const mappedQ = resolveAlias(fb.questionId, qAlias);
    return mappedQ === fb.questionId ? fb : { ...fb, questionId: mappedQ };
  });

  return {
    ...progress,
    idMapVersion: idMap.version,
    srs: srsRes.next,
    flashcardSrs: fcRes.next,
    bookmarks: nextBookmarks,
    notes: nextNotes,
    feedbackQueue: nextFeedbackQueue,
    entranceTest: nextEntrance,
  };
}
