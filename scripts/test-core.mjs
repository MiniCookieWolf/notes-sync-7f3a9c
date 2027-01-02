import { register } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

// Resolve extensionless relative TS imports (Vite convention) under Node --experimental-strip-types
const loaderCode = `
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('.')) {
    try {
      return await nextResolve(specifier, context);
    } catch (err) {
      if (err && err.code === 'ERR_MODULE_NOT_FOUND') {
        for (const ext of ['.ts', '.tsx']) {
          const cand = new URL(specifier + ext, context.parentURL);
          if (fs.existsSync(fileURLToPath(cand))) {
            return nextResolve(cand.href, context);
          }
        }
      }
      throw err;
    }
  }
  return nextResolve(specifier, context);
}
`;
register('data:text/javascript,' + encodeURIComponent(loaderCode));

// Install minimal localStorage polyfill before importing storage/srs helpers
const memStore = new Map();
let throwOnSet = false;
globalThis.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => {
    if (throwOnSet) {
      const e = new Error('QuotaExceededError');
      e.name = 'QuotaExceededError';
      throw e;
    }
    memStore.set(k, String(v));
  },
  removeItem: (k) => {
    memStore.delete(k);
  },
  clear: () => memStore.clear(),
  key: (i) => Array.from(memStore.keys())[i] ?? null,
  get length() {
    return memStore.size;
  },
};

const { updateSRSRecord, previewSRSIntervals, getDueIds } = await import('../src/lib/srs.ts');
const {
  defaultProgress,
  exportProgressJSON,
  importProgressJSON,
  nextStreak,
  saveProgress,
  todayISO,
  addDaysISO,
} = await import('../src/lib/storage.ts');
const { generateICSFile } = await import('../src/lib/scheduler.ts');
const { migrateProgress } = await import('../src/lib/migrate.ts');
const { APP_VERSION } = await import('../src/lib/updater.ts');
const { parseMarkdownTableBlock, rowMatchesHighlight } = await import('../src/lib/tableParser.ts');

test('B01: SRS exhaustive 6-step rating chains satisfy again <= hard <= good <= easy', () => {
  const ratings = ['again', 'hard', 'good', 'easy'];
  let violations = 0;

  function dfs(prev, depth) {
    const pAgain = updateSRSRecord(prev, 'Q-TEST', 'bedah', 'again', false).intervalDays;
    const pHard = updateSRSRecord(prev, 'Q-TEST', 'bedah', 'hard', true).intervalDays;
    const pGood = updateSRSRecord(prev, 'Q-TEST', 'bedah', 'good', true).intervalDays;
    const pEasy = updateSRSRecord(prev, 'Q-TEST', 'bedah', 'easy', true).intervalDays;
    if (!(pAgain <= pHard && pHard <= pGood && pGood <= pEasy)) {
      violations += 1;
    }
    if (depth >= 6) return;
    for (const r of ratings) {
      const next = updateSRSRecord(prev, 'Q-TEST', 'bedah', r, r !== 'again');
      dfs(next, depth + 1);
    }
  }

  dfs(undefined, 1);
  assert.equal(violations, 0, 'Found ordering violation in SRS rating intervals');

  const preview = previewSRSIntervals(undefined, 'Q-TEST', 'bedah', true);
  assert.ok(preview.again <= preview.hard && preview.hard <= preview.good && preview.good <= preview.easy);
  assert.equal(preview.hard, 1);
  assert.equal(preview.good, 1);
  assert.equal(preview.easy, 4);
});

test('SRS getDueIds filters by dueDate <= today', () => {
  const today = todayISO();
  const srs = {
    'Q-PAST': {
      id: 'Q-PAST',
      specialty: 'bedah',
      reps: 1,
      intervalDays: 1,
      ease: 2.5,
      dueDate: addDaysISO(today, -1),
      lastReviewed: addDaysISO(today, -2),
      correctCount: 1,
      attempts: 1,
    },
    'Q-TODAY': {
      id: 'Q-TODAY',
      specialty: 'bedah',
      reps: 1,
      intervalDays: 1,
      ease: 2.5,
      dueDate: today,
      lastReviewed: addDaysISO(today, -1),
      correctCount: 1,
      attempts: 1,
    },
    'Q-FUTURE': {
      id: 'Q-FUTURE',
      specialty: 'bedah',
      reps: 1,
      intervalDays: 4,
      ease: 2.5,
      dueDate: addDaysISO(today, 4),
      lastReviewed: today,
      correctCount: 1,
      attempts: 1,
    },
  };
  const due = new Set(getDueIds(srs));
  assert.equal(due.has('Q-PAST'), true);
  assert.equal(due.has('Q-TODAY'), true);
  assert.equal(due.has('Q-FUTURE'), false);
});

test('B04 & B10: saveProgress handles quota errors and exportProgressJSON stamps APP_VERSION', () => {
  memStore.clear();
  throwOnSet = false;
  const prog = defaultProgress();
  assert.equal(saveProgress(prog), true);

  throwOnSet = true;
  assert.equal(saveProgress(prog), false);
  throwOnSet = false;

  const raw = exportProgressJSON(prog);
  const parsed = JSON.parse(raw);
  assert.equal(parsed.version, APP_VERSION);
  const roundTrip = importProgressJSON(raw);
  assert.ok(roundTrip);
  assert.equal(roundTrip.settings.userName, prog.settings.userName);
});

test('B05: nextStreak handles empty, same-day, consecutive +1, and >1 day reset', () => {
  assert.equal(nextStreak('', 0, '2026-12-16'), 1);
  assert.equal(nextStreak('', 5, '2026-12-16'), 1);
  assert.equal(nextStreak('2026-12-16', 4, '2026-12-16'), 4);
  assert.equal(nextStreak('2026-12-15', 4, '2026-12-16'), 5);
  assert.equal(nextStreak('2026-12-14', 4, '2026-12-16'), 1);
  assert.equal(nextStreak('2026-12-10', 12, '2026-12-16'), 1);
  assert.equal(nextStreak('2026-12-17', 3, '2026-12-16'), 3);
});

test('B09: generateICSFile avoids zero-duration 23:00 events and honors dailyMinutes', () => {
  const icsLate = generateICSFile(
    [
      {
        date: '2026-12-16',
        dayIndex: 0,
        specialties: ['bedah'],
        focusLabel: 'Latihan Soal',
        recommendedQuestions: 20,
        estimatedMinutes: 60,
        isRestDay: false,
      },
    ],
    '23:00'
  );
  assert.match(icsLate, /DTSTART:20261216T230000/);
  assert.match(icsLate, /DTEND:20261216T235900/);

  const ics30 = generateICSFile(
    [
      {
        date: '2026-12-16',
        dayIndex: 0,
        specialties: ['bedah'],
        focusLabel: 'Latihan Soal',
        recommendedQuestions: 10,
        estimatedMinutes: 30,
        isRestDay: false,
      },
    ],
    '19:30'
  );
  assert.match(ics30, /DTSTART:20261216T193000/);
  assert.match(ics30, /DTEND:20261216T200000/);
});

test('migrateProgress remaps aliases across SRS, bookmarks, notes, and entranceTest idempotently', () => {
  const prog = defaultProgress();
  prog.srs['Q-OLD'] = {
    id: 'Q-OLD',
    specialty: 'bedah',
    reps: 2,
    intervalDays: 4,
    ease: 2.5,
    dueDate: '2026-12-20',
    lastReviewed: '2026-12-16',
    correctCount: 2,
    attempts: 2,
  };
  prog.bookmarks = ['Q-OLD', 'Q-KEEP'];
  prog.notes = { 'Q-OLD': 'Catatan penting' };
  prog.entranceTest = {
    startedAt: '2026-12-16',
    questionIds: ['Q-OLD'],
    answers: { 'Q-OLD': 'A' },
  };

  const idMap = {
    version: 'map-v2',
    aliases: { q: { 'Q-OLD': 'Q-NEW' }, f: {} },
    spec: { 'Q-NEW': 'kardiologi' },
  };

  const migrated = migrateProgress(prog, idMap);
  assert.equal(migrated.idMapVersion, 'map-v2');
  assert.equal(migrated.srs['Q-OLD'], undefined);
  assert.equal(migrated.srs['Q-NEW']?.specialty, 'kardiologi');
  assert.deepEqual(migrated.bookmarks, ['Q-NEW', 'Q-KEEP']);
  assert.equal(migrated.notes['Q-NEW'], 'Catatan penting');
  assert.deepEqual(migrated.entranceTest?.questionIds, ['Q-NEW']);
  assert.equal(migrated.entranceTest?.answers['Q-NEW'], 'A');

  // Calling again with same version is strictly a no-op
  const again = migrateProgress(migrated, idMap);
  assert.strictEqual(again, migrated);
});

test('parseMarkdownTableBlock extracts pipe tables and leaves plain prose intact', () => {
  const mixed = [
    'Berikut perbandingan klinis:',
    '| Kategori | TDS | TDD |',
    '| --- | --- | --- |',
    '| Normal | <120 | <80 |',
    '| HT Urgensi | ≥180 | ≥110 |',
    'Tanpa kerusakan organ target.',
  ].join('\n');

  const blocks = parseMarkdownTableBlock(mixed);
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].kind, 'text');
  assert.equal(blocks[0].text, 'Berikut perbandingan klinis:');
  assert.equal(blocks[1].kind, 'table');
  assert.deepEqual(blocks[1].table.headers, ['Kategori', 'TDS', 'TDD']);
  assert.equal(blocks[1].table.rows.length, 2);
  assert.deepEqual(blocks[1].table.rows[1], ['HT Urgensi', '≥180', '≥110']);
  assert.equal(blocks[2].kind, 'text');
  assert.equal(blocks[2].text, 'Tanpa kerusakan organ target.');

  const proseOnly = 'Pasien laki-laki 60 tahun datang dengan TD 210/120 mmHg tanpa gejala.';
  assert.deepEqual(parseMarkdownTableBlock(proseOnly), [{ kind: 'text', text: proseOnly }]);
});

const {
  buildQuestionMindflow,
  formatSourceCategoryLabel,
  isKeyUncertain,
  isQuestionQuizEligible,
  matchesCategoryFilter,
} = await import('../src/lib/mindflow.ts');

test('rowMatchesHighlight highlights only Hipertensi Urgensi row for Captopril 25 mg SL', () => {
  const table1Rows = [
    ['Normal', '< 120', '< 80', 'JNC 7'],
    ['Hipertensi Stage 1 / Derajat 1', '140–159', '90–99', 'JNC 7 / ESC'],
    ['HT Derajat 3', '≥ 180', '≥ 110', 'ESC/ESH'],
  ];
  const table2Rows = [
    ['Hipertensi Urgensi', 'TD ≥180/120 mmHg TANPA kerusakan organ target', 'Obat oral (captopril 25 mg PO/SL, amlodipin, klonidin)'],
    ['Hipertensi Emergensi', 'TD ≥180/120 mmHg DENGAN kerusakan organ target akut', 'Obat IV (nikardipin/labetalol/nitrogliserin)'],
    ['DM / CKD', 'Hipertensi dengan komorbid diabetes / ginjal kronik', 'ACEi / ARB'],
  ];
  const t1Hits = table1Rows.filter((r) => rowMatchesHighlight(r, 'Captopril 25 mg SL'));
  const t2Hits = table2Rows.filter((r) => rowMatchesHighlight(r, 'Captopril 25 mg SL'));
  assert.equal(t1Hits.length, 0);
  assert.equal(t2Hits.length, 1);
  assert.equal(t2Hits[0][0], 'Hipertensi Urgensi');
});

test('v2.3.0: isKeyUncertain treats kunci_inferensi as uncertain unless clinically verified', () => {
  const base = {
    id: 'Q-KI-1',
    specialty: 'ipd',
    sourceBatch: '2026',
    sourceCategory: 'try_out',
    sourceFile: 'test.pdf',
    stem: 'Pasien demam.',
    options: { A: 'Opsi A', B: 'Opsi B', C: 'Opsi C', D: 'Opsi D', E: 'Opsi E' },
    answer: 'A',
    answerVerified: true,
    rationale: '',
    optionRationales: {},
    materiSummary: '',
    keywords: [],
    videos: [],
  };

  assert.equal(isKeyUncertain({ ...base, flags: ['kunci_inferensi'] }), true);
  assert.equal(
    isKeyUncertain({
      ...base,
      flags: ['kunci_inferensi'],
      factCheck: { status: 'verified_clinical', guidelineSource: 'PAPDI' },
    }),
    false
  );
  assert.equal(isKeyUncertain({ ...base, flags: [], answerVerified: false }), true);
});

test('v2.3.0: isQuestionQuizEligible blocks quarantined, K0, SCT, KI, and hidden items from CBT', () => {
  const mk = (overrides = {}) => ({
    id: 'Q-EL-1',
    specialty: 'bedah',
    sourceBatch: '2026',
    sourceCategory: 'try_out',
    sourceFile: 'test.pdf',
    stem: 'Pasien nyeri perut kanan bawah.',
    options: { A: 'A', B: 'B', C: 'C', D: 'D', E: 'E' },
    answer: 'B',
    answerVerified: true,
    activeForQuiz: true,
    rationale: 'Penjelasan panjang klinis mengenai apendisitis akut dan Alvarado score.',
    optionRationales: { A: 'Kurang tepat', B: 'Benar', C: 'Tidak sesuai' },
    materiSummary: '',
    keywords: [],
    videos: [],
    ...overrides,
  });

  // Clean question passes CBT and all practice filters
  const clean = mk();
  assert.equal(isQuestionQuizEligible(clean, { mode: 'cbt' }), true);
  assert.equal(isQuestionQuizEligible(clean, { mode: 'practice', qualityFilter: 'complete' }), true);

  // Hidden question blocked everywhere
  assert.equal(isQuestionQuizEligible(clean, { mode: 'cbt', hiddenIds: ['Q-EL-1'] }), false);
  assert.equal(
    isQuestionQuizEligible(clean, { mode: 'practice', qualityFilter: 'all', hiddenIds: ['Q-EL-1'] }),
    false
  );

  // Quarantined (e.g. SCT) blocked from CBT and default practice, allowed in 'all'
  const sct = mk({ id: 'Q-SCT', activeForQuiz: false, quarantineReason: 'format_sct' });
  assert.equal(isQuestionQuizEligible(sct, { mode: 'cbt' }), false);
  assert.equal(isQuestionQuizEligible(sct, { mode: 'practice', qualityFilter: 'eligible' }), false);
  assert.equal(isQuestionQuizEligible(sct, { mode: 'practice', qualityFilter: 'all' }), true);

  // K0 (unverified key) blocked from CBT
  const k0 = mk({ id: 'Q-K0', answerVerified: false });
  assert.equal(isQuestionQuizEligible(k0, { mode: 'cbt' }), false);

  // KI (inferred key without clinical verification) blocked from CBT
  const ki = mk({ id: 'Q-KI', flags: ['kunci_inferensi'] });
  assert.equal(isQuestionQuizEligible(ki, { mode: 'cbt' }), false);

  // Verified clinical passes verified_clinical filter
  const vc = mk({
    id: 'Q-VC',
    factCheck: { status: 'verified_clinical', guidelineSource: 'Tokyo Guidelines 2018' },
  });
  assert.equal(
    isQuestionQuizEligible(vc, { mode: 'practice', qualityFilter: 'verified_clinical' }),
    true
  );
  assert.equal(
    isQuestionQuizEligible(clean, { mode: 'practice', qualityFilter: 'verified_clinical' }),
    false
  );
});

test('v2.3.0: buildQuestionMindflow never uses transcript reasoning as conclusionText and exposes materiSummary', () => {
  const q = {
    id: 'Q-TR-1',
    specialty: 'ipd',
    sourceBatch: '2026',
    sourceCategory: 'try_out',
    sourceFile: 'test.pdf',
    stem: 'Pasien sesak napas.',
    options: { A: 'Asma', B: 'PPOK', C: 'Edema paru', D: 'Efusi pleura', E: 'Pneumotoraks' },
    answer: 'A',
    answerVerified: true,
    rationale: '',
    optionRationales: {},
    answerReasoning: 'ya jadi kalau kita lihat di slide berikutnya ini guys...',
    reasoningSource: 'transcript',
    materiSummary: 'Ringkasan singkat patofisiologi asma bronkial.',
    keywords: [],
    videos: [],
  };

  const mf = buildQuestionMindflow(q, 'A', {}, null, null);
  assert.equal(mf.whyAnswer.source === 'transcript', false);
  assert.equal(mf.whyAnswer.conclusionText.includes('slide berikutnya ini guys'), false);
  assert.equal(mf.whyAnswer.materiSummary, 'Ringkasan singkat patofisiologi asma bronkial.');
});

test('v2.3.4: buildQuestionMindflow populates wrongOptions from distractorHints for verified and neutral unverified keys', () => {
  const verifiedQ = {
    id: 'Q-DH-VER',
    specialty: 'bedah',
    sourceBatch: '2026',
    sourceCategory: 'try_out',
    sourceFile: 'test.pdf',
    stem: 'Bayi 8 bulan BAB darah seperti jeli merah.',
    options: {
      A: 'Foto polos abdomen',
      B: 'Barium enema',
      C: 'Foto polos 3 posisi',
      D: 'USG',
      E: 'CT Scan',
    },
    answer: 'B',
    answerVerified: true,
    rationale: '',
    optionRationales: {},
    distractorHints: {
      A: 'Pencitraan lini awal untuk melihat udara usus, kalsifikasi, atau batu radioopak.',
      C: 'Digunakan terutama untuk menilai ileus atau pneumoperitoneum.',
      D: 'Ultrasonografi bebas radiasi untuk target sign pada skrining awal.',
      E: 'Pencitraan potong lintang dengan radiasi pengion, bukan terapi reduksi.',
    },
    keywords: [],
    videos: [],
  };

  const mfVer = buildQuestionMindflow(verifiedQ, 'A', {}, null, null);
  assert.equal(mfVer.whyOthersWrong.wrongOptions.length, 4);
  assert.equal(mfVer.whyOthersWrong.chosenWrong?.letter, 'A');
  assert.equal(
    mfVer.whyOthersWrong.allOptionsBreakdown.find((o) => o.letter === 'B')?.isCorrect,
    true
  );

  const unverifiedQ = {
    ...verifiedQ,
    id: 'Q-DH-UNVER',
    answerVerified: false,
    distractorHints: {
      ...verifiedQ.distractorHints,
      B: 'Pemeriksaan kontras kolon sekaligus dapat menjadi terapi reduksi hidrostatik intususepsi.',
    },
  };

  const mfUnver = buildQuestionMindflow(unverifiedQ, 'B', {}, null, null);
  assert.equal(mfUnver.whyAnswer.keyUncertain, true);
  assert.equal(mfUnver.whyOthersWrong.wrongOptions.length, 5);
  assert.equal(
    mfUnver.whyOthersWrong.allOptionsBreakdown.every((o) => !o.isCorrect && Boolean(o.rationale)),
    true
  );
});

test('v2.4.0: matchesCategoryFilter supports intensive_feb27 and rescued tanpa_kunci passes CBT & verified_clinical', () => {
  const base = {
    id: 'UC-INT27-S4-05',
    specialty: 'neurologi',
    sourceBatch: 'Feb 2027',
    sourceCategory: 'intensive_feb27',
    sourceYear: 2026,
    sourceFile: 'INTENSIVE_4.pdf',
    sourceProvider: 'UKDI Corner',
    stem: 'Wajah mencong ke kiri, sulit menutup mata kanan.',
    options: { A: '4x20', B: '4x10', C: '1x80', D: '1x60', E: '1x40' },
    answer: 'D',
    answerVerified: true,
    activeForQuiz: true,
    reviewStatus: 'verified_clinical',
    rationale: 'Kata kunci: parese N. VII perifer BB 80 kg. Teori: batas maks prednison 60 mg/hari. Jadi, jawabannya adalah D.',
    optionRationales: {
      A: 'Dosis terbagi 80 mg melampaui batas maksimal harian dewasa.',
      B: 'Dosis terbagi 40 mg di bawah rekomendasi standar 60 mg.',
      C: 'Dosis tunggal 80 mg melebihi batas maksimal 60 mg per hari.',
      D: 'Prednison 1 x 60 mg per hari adalah dosis maksimal standar Bell palsy dewasa.',
      E: 'Dosis 40 mg lebih rendah dari target 1 mg/kgBB yang dibatasi 60 mg.',
    },
    materiSummary: '',
    keywords: [],
    videos: [],
    factCheck: { status: 'verified_clinical', guidelineSource: 'PERDOSSI' },
  };

  assert.equal(matchesCategoryFilter(base, 'intensive_feb27'), true);
  assert.equal(matchesCategoryFilter(base, 'all'), true);

  const taggedDup = {
    ...base,
    id: 'Q-d87fa96481',
    sourceCategory: 'try_out',
    sourceProvider: 'Mediko',
    alsoIn: ['Intensive UKDI Feb 27 (Seri 1)'],
    quarantineReason: undefined,
    flags: [],
  };
  assert.equal(matchesCategoryFilter(taggedDup, 'intensive_feb27'), true);
  assert.equal(isQuestionQuizEligible(taggedDup, { mode: 'cbt' }), true);
  assert.equal(
    isQuestionQuizEligible(taggedDup, { mode: 'practice', qualityFilter: 'verified_clinical' }),
    true
  );

  const unrelated = {
    ...base,
    id: 'Q-OTHER',
    sourceCategory: 'try_out',
    alsoIn: ['Try Out FDI'],
  };
  assert.equal(matchesCategoryFilter(unrelated, 'intensive_feb27'), false);
});

test('v2.5.0: formatSourceCategoryLabel formats all source categories cleanly', () => {
  assert.equal(formatSourceCategoryLabel('try_out'), 'Try Out');
  assert.equal(formatSourceCategoryLabel('Tryout'), 'Try Out');
  assert.equal(formatSourceCategoryLabel('Utama'), 'Bank Utama');
  assert.equal(formatSourceCategoryLabel('intensive_feb27'), 'Intensive Feb 27');
  assert.equal(formatSourceCategoryLabel('coretan'), 'Coretan Bimbel');
  assert.equal(formatSourceCategoryLabel('soal_pendalaman'), 'Soal Pendalaman');
  assert.equal(formatSourceCategoryLabel('free_to'), 'Free TO');
});

test('v2.5.0: matchesCategoryFilter aligns try_out with Tryout and supports Utama/coretan', () => {
  const mk = (sourceCategory) => ({
    id: 'Q-CAT-1',
    specialty: 'kardiologi',
    sourceBatch: '2026',
    sourceCategory,
    sourceFile: 'test.pdf',
    stem: 'Pasien nyeri dada.',
    options: { A: 'A', B: 'B', C: 'C', D: 'D', E: 'E' },
    answer: 'A',
    answerVerified: true,
    rationale: '',
    optionRationales: {},
    materiSummary: '',
    keywords: [],
    videos: [],
  });
  assert.equal(matchesCategoryFilter(mk('Tryout'), 'try_out'), true);
  assert.equal(matchesCategoryFilter(mk('try_out'), 'try_out'), true);
  assert.equal(matchesCategoryFilter(mk('Utama'), 'Utama'), true);
  assert.equal(matchesCategoryFilter(mk('coretan'), 'coretan'), true);
  assert.equal(matchesCategoryFilter(mk('Utama'), 'try_out'), false);
});

test('v2.5.0: buildQuestionMindflow surfaces Question.diagnosis and selects 11-section encyclopedia focus points', () => {
  const subtopic = {
    id: 'kardiologi:ska_stemi_nstemi',
    specialty: 'kardiologi',
    topicId: 'kardiologi:koroner',
    topicTitle: 'Penyakit Jantung Koroner',
    title: 'Sindrom Koroner Akut (STEMI, NSTEMI, UAP)',
    skdi: '3B',
    highYield: true,
    summary: 'Sindrom koroner akut disebabkan ruptur plak aterosklerosis.',
    definition: 'SKA adalah spektrum iskemia miokard akut akibat oklusi koroner.',
    epidemiology: 'Penyebab mortalitas kardiovaskular tertinggi di Indonesia.',
    riskFactors: ['Hipertensi', 'Diabetes melitus', 'Merokok'],
    etiology: ['Ruptur plak aterosklerosis koroner'],
    pathophysiology: 'Ruptur plak memicu agregasi trombosit dan trombus oklusif koroner.',
    clinicalFeatures: ['Nyeri dada substernal menjalar ke lengan kiri >20 menit'],
    keyClues: ['Elevasi segmen ST pada II, III, aVF menandakan STEMI inferior'],
    diagnostics: ['EKG 12 sadapan dalam 10 menit dan troponin serial'],
    management: ['MONACO + reperfusi PCI primer <90 menit atau fibrinolisis'],
    complications: ['Syok kardiogenik', 'Aritmia ventrikel'],
    prevention: ['Berhenti merokok dan kontrol dislipidemia/hipertensi'],
    prognosis: 'Baik bila reperfusi dini <12 jam tercapai.',
    pitfalls: ['Jangan tunda reperfusi STEMI untuk menunggu troponin.'],
    classificationIds: [],
    questionIds: [],
    questionCount: 10,
    slideNotes: [],
    videoTimestamps: [],
  };

  const qPrev = {
    id: 'Q-V25-DX',
    specialty: 'kardiologi',
    sourceBatch: '2026',
    sourceCategory: 'try_out',
    sourceFile: 'test.pdf',
    questionFocus: 'pencegahan',
    diagnosis: 'STEMI Inferior',
    studySubtopicId: subtopic.id,
    stem: 'Laki-laki 58 tahun pasca STEMI inferior. Edukasi pencegahan sekunder yang tepat?',
    options: { A: 'Berhenti merokok', B: 'Stop statin', C: 'Diet tinggi garam', D: 'Hindari olahraga ringan', E: 'Stop aspirin' },
    answer: 'A',
    answerVerified: true,
    rationale: '',
    optionRationales: {},
    materiSummary: '',
    keywords: [],
    videos: [],
  };

  const mf = buildQuestionMindflow(qPrev, 'A', {}, subtopic, null);
  assert.equal(mf.whyAnswer.diagnosis, 'STEMI Inferior');
  assert.equal(mf.whyAnswer.theoryPoint, 'Berhenti merokok dan kontrol dislipidemia/hipertensi');
  assert.equal(mf.whyAnswer.source, 'subtopic');
});

const nodeFs = await import('node:fs');
const {
  buildPlannerICSFile,
  buildPrioritizedVideoCurriculum,
  buildStudyPlan,
  isSegmentWatched,
  toggleFullVideoInProgress,
  toggleVideoSegmentInProgress,
  UKDI_FEB27_PLAYLIST_KEY,
} = await import('../src/lib/studyPlanner.ts');

const realManifest = JSON.parse(
  nodeFs.readFileSync(new URL('../public/data/manifest.json', import.meta.url), 'utf8')
);
const realVideosIndex = JSON.parse(
  nodeFs.readFileSync(new URL('../public/data/videos_index.json', import.meta.url), 'utf8')
);

test('v2.6.0: Study Planner prioritizes UKDI Corner Feb 2027 and guarantees 18/18 specialty coverage', () => {
  const curriculum = buildPrioritizedVideoCurriculum(
    realManifest.specialties,
    realVideosIndex.videos,
    { prioritizeUkdiFeb27: true, includeFaseIntensifVideos: true }
  );
  // 30 UKDI Feb 27 videos + 1 Mediko Nov 26 Muskuloskeletal supplement = 31 videos
  assert.equal(curriculum.length, 31);
  const ukdiCount = curriculum.filter((c) => c.video.playlistKey === UKDI_FEB27_PLAYLIST_KEY).length;
  assert.equal(ukdiCount, 30);
  const muskSupp = curriculum.find((c) => c.isSupplement && c.effectiveSpecialties.includes('muskuloskeletal'));
  assert.ok(muskSupp, 'Muskuloskeletal supplement video should be included');

  const prog = defaultProgress();
  prog.planConfig = {
    ...prog.planConfig,
    examDate: '2027-03-02',
    studyHoursMode: 'auto',
    minutesPerQuestion: 2,
    quizStyle: 'instant_review',
    autoBreakEnabled: true,
    autoRestDayEnabled: true,
    videoSpeed: 1,
  };
  const plan = buildStudyPlan(realManifest.specialties, prog, realVideosIndex.videos, '2027-01-01');
  assert.equal(plan.allSpecialtiesScheduled, true);
  assert.equal(plan.scheduledSpecialtiesCount, 18);
  assert.equal(plan.totalVideoCount, 31);
  assert.ok(plan.coverageDaysCount > 0);
  assert.ok(plan.drillDaysCount > 0, 'Should reserve post-coverage endless drill days');
  assert.ok(plan.totalRestDays > 0, 'Should schedule weekly auto rest days');
  assert.ok(plan.drillPhaseStartDate && plan.drillPhaseStartDate > plan.coverageCompleteDate);
});

test('v2.6.0: Study Planner computes exact minutesPerQuestion math, chapter video splits, and intra-day auto breaks', () => {
  const prog = defaultProgress();
  prog.planConfig = {
    ...prog.planConfig,
    examDate: '2027-03-02',
    studyHoursMode: 'auto',
    minutesPerQuestion: 2,
    quizStyle: 'instant_review',
    autoBreakEnabled: true,
    breakIntervalMinutes: 50,
    breakDurationMinutes: 10,
    videoSpeed: 1,
  };
  const plan2 = buildStudyPlan(realManifest.specialties, prog, realVideosIndex.videos, '2027-01-01');
  const firstStudy = plan2.days.find((d) => !d.isRestDay);
  assert.ok(firstStudy);
  assert.equal(firstStudy.quizMinutes, Math.round(firstStudy.targetQuestions * 2));
  assert.ok(firstStudy.breakMinutes > 0, 'Auto break minutes should be scheduled');
  assert.ok(firstStudy.timeline.some((b) => b.kind === 'break'), 'Timeline should contain explicit break blocks');
  assert.ok(firstStudy.videoSegments.every((s) => s.url.includes('youtube.com')));

  // Changing minutesPerQuestion to 4 halves the drill-day question count proportionally
  const prog4 = defaultProgress();
  prog4.planConfig = { ...prog.planConfig, minutesPerQuestion: 4 };
  const plan4 = buildStudyPlan(realManifest.specialties, prog4, realVideosIndex.videos, '2027-01-01');
  const drill2 = plan2.days.find((d) => d.plannerPhase === 'drill' && !d.isTaperingDay);
  const drill4 = plan4.days.find((d) => d.plannerPhase === 'drill' && !d.isTaperingDay);
  assert.ok(drill2 && drill4);
  assert.ok(drill2.targetQuestions > drill4.targetQuestions);
  assert.equal(drill4.quizMinutes, Math.round(drill4.targetQuestions * 4));

  // Disabling autoBreakEnabled produces zero break minutes
  const progNoBreak = defaultProgress();
  progNoBreak.planConfig = { ...prog.planConfig, autoBreakEnabled: false };
  const planNoBreak = buildStudyPlan(realManifest.specialties, progNoBreak, realVideosIndex.videos, '2027-01-01');
  assert.equal(planNoBreak.effectiveDailyBreakMinutes, 0);
  assert.equal(planNoBreak.days.every((d) => d.breakMinutes === 0), true);
});

test('v2.6.0: Tight manual budget still covers 18/18 stase with honest advisory, and progress unlocks drill badge', () => {
  const prog = defaultProgress();
  prog.planConfig = {
    ...prog.planConfig,
    examDate: '2027-03-02',
    studyHoursMode: 'manual',
    dailyMinutes: 120,
    videoSpeed: 1,
    minutesPerQuestion: 2,
  };
  const tightPlan = buildStudyPlan(realManifest.specialties, prog, realVideosIndex.videos, '2027-01-01');
  assert.equal(tightPlan.allSpecialtiesScheduled, true);
  assert.equal(tightPlan.scheduledSpecialtiesCount, 18);
  assert.ok(tightPlan.workloadNote, 'Should provide transparent workload advisory for tight manual hours');

  // Marking all video segments completed flips allMaterialsCoveredByProgress to true
  const allSegKeys = tightPlan.days.flatMap((d) => d.videoSegments.map((s) => s.segmentKey));
  assert.ok(allSegKeys.length >= 31);
  const completedProg = {
    ...prog,
    completedVideoSegments: Object.fromEntries(allSegKeys.map((k) => [k, '2027-01-01'])),
  };
  const donePlan = buildStudyPlan(realManifest.specialties, completedProg, realVideosIndex.videos, '2027-01-01');
  assert.equal(donePlan.allMaterialsCoveredByProgress, true);
  assert.equal(donePlan.completedVideoSegmentsCount, donePlan.totalVideoSegments);
});

test('v2.6.0: buildPlannerICSFile skips rest days, embeds video + question pace, and clamps late end times', () => {
  const prog = defaultProgress();
  prog.planConfig = {
    ...prog.planConfig,
    examDate: '2027-01-20',
    studyHoursMode: 'auto',
    minutesPerQuestion: 2,
    autoBreakEnabled: true,
    autoRestDayEnabled: true,
    reminderTime: '23:00',
  };
  const plan = buildStudyPlan(realManifest.specialties, prog, realVideosIndex.videos, '2027-01-01');
  const ics = buildPlannerICSFile(plan, '23:00');
  const eventCount = (ics.match(/BEGIN:VEVENT/g) || []).length;
  assert.equal(eventCount, plan.totalStudyDays, 'Rest days should not generate study VEVENTs');
  assert.ok(ics.includes('2 mnt/soal'), 'ICS description should mention minutes per question');
  assert.ok(ics.includes('DTEND:20270101T235900'), 'Late start should clamp cleanly to 23:59');
});

test('v2.6.1: Adaptive planner automatically recalculates when user misses targets (behind schedule)', () => {
  const prog = defaultProgress();
  prog.planConfig = {
    ...prog.planConfig,
    examDate: '2027-03-02',
    planAnchorDate: '2027-01-01',
    studyHoursMode: 'auto',
    minutesPerQuestion: 2,
    videoSpeed: 1,
  };
  const day1Plan = buildStudyPlan(realManifest.specialties, prog, realVideosIndex.videos, '2027-01-01');
  // User skips 8 days without completing any videos
  const day9Plan = buildStudyPlan(realManifest.specialties, prog, realVideosIndex.videos, '2027-01-09');

  assert.equal(day9Plan.adaptiveStatus, 'behind');
  assert.ok(day9Plan.totalStudyDays < day1Plan.totalStudyDays);
  assert.ok(
    day9Plan.effectiveDailyStudyMinutes > day1Plan.effectiveDailyStudyMinutes,
    'Auto daily study minutes should increase when falling behind'
  );
  assert.equal(day9Plan.allSpecialtiesScheduled, true);
  assert.equal(day9Plan.scheduledSpecialtiesCount, 18);
  const firstVidDay9 = day9Plan.days.find((d) => !d.isRestDay)?.videoSegments[0];
  assert.ok(firstVidDay9 && firstVidDay9.startSec === 0, 'Unfinished first video stays at 0:00');
});

test('v2.6.1: Adaptive planner skips watched intervals on next day and resumes at exact timestamp', () => {
  let prog = defaultProgress();
  prog.planConfig = {
    ...prog.planConfig,
    examDate: '2027-03-02',
    planAnchorDate: '2027-01-01',
    studyHoursMode: 'auto',
    minutesPerQuestion: 2,
    videoSpeed: 1,
  };
  const day1Plan = buildStudyPlan(realManifest.specialties, prog, realVideosIndex.videos, '2027-01-01');
  const firstSeg = day1Plan.days[0].videoSegments[0];
  assert.ok(firstSeg && firstSeg.startSec === 0 && firstSeg.endSec > 3600);

  // User finishes Day 1's first video segment on 2027-01-01
  prog = toggleVideoSegmentInProgress(prog, firstSeg, '2027-01-01');
  assert.equal(isSegmentWatched(firstSeg, prog), true);

  // Same day: stays visible & checked on Today's card so UI doesn't jump away
  const sameDayPlan = buildStudyPlan(realManifest.specialties, prog, realVideosIndex.videos, '2027-01-01');
  assert.equal(sameDayPlan.days[0].videoSegments[0].startSec, 0);
  assert.ok(sameDayPlan.watchedVideoRawMinutes >= firstSeg.rawMinutes - 1);

  // Next morning (2027-01-02): automatically skips [0..firstSeg.endSec] and resumes at exact endSec!
  const day2Plan = buildStudyPlan(realManifest.specialties, prog, realVideosIndex.videos, '2027-01-02');
  const nextFirstSeg = day2Plan.days[0].videoSegments[0];
  assert.equal(nextFirstSeg.videoId, firstSeg.videoId);
  assert.equal(nextFirstSeg.startSec, firstSeg.endSec);
  assert.ok(day2Plan.remainingVideoRawMinutes < day1Plan.totalVideoRawMinutes);
});

test('v2.6.1: Completing all videos switches entire remaining calendar to Endless Drill while keeping 18/18 covered', () => {
  let prog = defaultProgress();
  prog.planConfig = {
    ...prog.planConfig,
    examDate: '2027-03-02',
    planAnchorDate: '2027-01-01',
    studyHoursMode: 'auto',
    minutesPerQuestion: 2,
    videoSpeed: 1,
  };
  const curriculum = buildPrioritizedVideoCurriculum(realManifest.specialties, realVideosIndex.videos);
  for (const c of curriculum) {
    prog = toggleFullVideoInProgress(prog, c.video.videoId, c.video.durationSec, '2027-01-01');
  }
  const nextDayPlan = buildStudyPlan(realManifest.specialties, prog, realVideosIndex.videos, '2027-01-02');
  assert.equal(nextDayPlan.adaptiveStatus, 'completed');
  assert.equal(nextDayPlan.allMaterialsCoveredByProgress, true);
  assert.equal(nextDayPlan.coverageDaysCount, 0);
  assert.equal(nextDayPlan.drillDaysCount, nextDayPlan.totalStudyDays);
  assert.equal(nextDayPlan.scheduledSpecialtiesCount, 18);
  assert.equal(nextDayPlan.allSpecialtiesScheduled, true);
});

const { compareVersions } = await import('../src/lib/updater.ts');
const {
  buildCacheBustedUrl,
  checkAndApplyPwaUpdate,
  checkRemotePwaVersion,
} = await import('../src/lib/pwa.ts');

test('v2.6.2: compareVersions and buildCacheBustedUrl handle semver and cache-busting safely', () => {
  assert.equal(compareVersions('2.6.2', '2.6.1'), 1);
  assert.equal(compareVersions('2.10.0', '2.6.9'), 1);
  assert.equal(compareVersions('v2.6.2', '2.6.2'), 0);
  assert.equal(compareVersions('2.6.0', '2.6.1'), -1);

  const busted1 = buildCacheBustedUrl('https://example.github.io/app/?tab=home#top', '2.6.2', 1700000000000);
  const parsed1 = new URL(busted1);
  assert.equal(parsed1.searchParams.get('tab'), 'home');
  assert.equal(parsed1.searchParams.get('_upd'), '2.6.2');
  assert.equal(parsed1.searchParams.get('_t'), '1700000000000');
  assert.equal(parsed1.hash, '#top');

  const busted2 = buildCacheBustedUrl(busted1, '2.6.3', 1700000005000);
  const parsed2 = new URL(busted2);
  assert.equal(parsed2.searchParams.get('_upd'), '2.6.3');
  assert.equal(parsed2.searchParams.get('_t'), '1700000005000');
});

test('v2.6.2: checkRemotePwaVersion & checkAndApplyPwaUpdate detect newer server version and report up_to_date cleanly', async () => {
  const origFetch = globalThis.fetch;
  try {
    // Case 1: server already matches APP_VERSION
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ version: APP_VERSION, mode: 'pwa' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

    const none = await checkRemotePwaVersion();
    assert.equal(none, null);
    const sameRes = await checkAndApplyPwaUpdate();
    assert.equal(sameRes.status, 'up_to_date');
    assert.ok(sameRes.message.includes(`v${APP_VERSION}`));

    // Case 2: server has a newer version (9.9.9)
    globalThis.fetch = async (url, init) => {
      assert.ok(String(url).includes('version.json?_t='), 'Should cache-bust version.json request');
      assert.equal(init?.cache, 'no-store', 'Should request cache: no-store');
      return new Response(JSON.stringify({ version: '9.9.9', mode: 'pwa' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const meta = await checkRemotePwaVersion();
    assert.ok(meta && meta.version === '9.9.9');

    const steps = [];
    const updRes = await checkAndApplyPwaUpdate((s) => steps.push(s));
    assert.equal(updRes.status, 'updated');
    assert.equal(updRes.latestVersion, '9.9.9');
    assert.ok(steps.some((s) => s.includes('v9.9.9')), 'Should emit live progress step for new version');
  } finally {
    globalThis.fetch = origFetch;
  }
});

const { computeExamCountdown } = await import('../src/lib/studyPlanner.ts');

test('v2.6.3: computeExamCountdown balances days/hours/minutes/seconds and handles exam reached', () => {
  const nowMorning = new Date(2027, 0, 2, 9, 30, 15).getTime(); // 2027-01-02 09:30:15 local
  const cd = computeExamCountdown('2027-01-04', nowMorning, true); // exam 2027-01-04 08:00:00 -> 1d 22h 29m 45s
  assert.equal(cd.isExamReached, false);
  assert.equal(cd.days, 1);
  assert.equal(cd.hours, 22);
  assert.equal(cd.minutes, 29);
  assert.equal(cd.seconds, 45);
  assert.equal(cd.isoDuration, 'P1DT22H29M45S');
  assert.ok(cd.formattedShort.includes('1 hr 22j 29m 45d'));

  const pastExam = new Date(2027, 0, 4, 8, 5, 0).getTime();
  const doneCd = computeExamCountdown('2027-01-04', pastExam, true);
  assert.equal(doneCd.isExamReached, true);
  assert.equal(doneCd.totalRemainingSec, 0);
  assert.equal(doneCd.formattedShort, 'Hari Ujian!');
});

test('v2.6.3: Real-time liveMetrics immediately subtracts watched segments/questions and shifts timeline & cutoff overflow as clock advances', () => {
  let prog = defaultProgress();
  prog.planConfig = {
    ...prog.planConfig,
    examDate: '2027-03-02',
    planAnchorDate: '2027-01-02',
    studyHoursMode: 'auto',
    minutesPerQuestion: 2,
    videoSpeed: 1,
    realtimeAutoUpdate: true,
    dailyCutoffTime: '23:30',
  };

  const t0900 = new Date(2027, 0, 2, 9, 0, 0).getTime();
  const plan0900 = buildStudyPlan(realManifest.specialties, prog, realVideosIndex.videos, '2027-01-02', t0900);
  assert.equal(plan0900.liveMetrics.nowClock, '09:00');
  assert.equal(plan0900.liveMetrics.remainingMinutesUntilCutoffToday, 14 * 60 + 30);
  assert.equal(plan0900.liveMetrics.todayOverflowMinutes, 0);
  assert.equal(plan0900.liveMetrics.todayLiveTimeline[0].startClock, '09:00');

  // Complete today's video segment + 10 questions -> remaining minutes & finish clock drop instantly
  const firstSeg = plan0900.days[0].videoSegments[0];
  assert.ok(firstSeg);
  prog = toggleVideoSegmentInProgress(prog, firstSeg, '2027-01-02');
  prog = {
    ...prog,
    dailyLogs: {
      '2027-01-02': { date: '2027-01-02', answered: 10, correct: 8, flashcards: 0, minutes: 20, xp: 100 },
    },
  };
  const planAfterWork = buildStudyPlan(realManifest.specialties, prog, realVideosIndex.videos, '2027-01-02', t0900);
  assert.ok(
    planAfterWork.liveMetrics.todayRemainingVideoMinutes < plan0900.liveMetrics.todayRemainingVideoMinutes,
    'Remaining video minutes today should drop immediately'
  );
  assert.equal(
    planAfterWork.liveMetrics.todayQuestionsRemaining,
    Math.max(0, plan0900.days[0].targetQuestions - 10)
  );
  assert.ok(
    planAfterWork.liveMetrics.todayRemainingTotalMinutes < plan0900.liveMetrics.todayRemainingTotalMinutes,
    'Total remaining time today should drop immediately'
  );
  assert.ok(planAfterWork.liveMetrics.todayCompletionPct > 0);

  // Advance clock to 23:00 on fresh uncompleted progress -> cutoff overflow detected & live timeline starts at 23:00
  const freshProg = defaultProgress();
  freshProg.planConfig = { ...prog.planConfig };
  const t2300 = new Date(2027, 0, 2, 23, 0, 0).getTime();
  const planLate = buildStudyPlan(realManifest.specialties, freshProg, realVideosIndex.videos, '2027-01-02', t2300);
  assert.equal(planLate.liveMetrics.nowClock, '23:00');
  assert.equal(planLate.liveMetrics.remainingMinutesUntilCutoffToday, 30);
  assert.ok(planLate.liveMetrics.todayOverflowMinutes > 30, 'Late-night remaining target should trigger overflow');
  assert.equal(planLate.liveMetrics.todayLiveTimeline[0].startClock, '23:00');
  assert.equal(planLate.liveMetrics.finishesPastMidnight, true);
  assert.ok(planLate.liveMetrics.projectedDailyStudyMinutesIfSpilled >= 90);
});

test('v2.6.3: Real-time mode prunes full-video completions instantly and supports shifting rest of today to tomorrow', () => {
  let prog = defaultProgress();
  prog.planConfig = {
    ...prog.planConfig,
    examDate: '2027-03-02',
    planAnchorDate: '2027-01-02',
    studyHoursMode: 'auto',
    realtimeAutoUpdate: true,
  };
  const t1000 = new Date(2027, 0, 2, 10, 0, 0).getTime();
  const baseline = buildStudyPlan(realManifest.specialties, prog, realVideosIndex.videos, '2027-01-02', t1000);

  // Mark 5 future videos complete in 18 Stase tab on the SAME day -> remaining count & hours drop instantly!
  const curriculum = buildPrioritizedVideoCurriculum(realManifest.specialties, realVideosIndex.videos);
  const prunedIds = new Set(curriculum.slice(5, 10).map((c) => c.video.videoId));
  for (const c of curriculum.slice(5, 10)) {
    prog = toggleFullVideoInProgress(prog, c.video.videoId, c.video.durationSec, '2027-01-02');
  }
  const afterPrune = buildStudyPlan(realManifest.specialties, prog, realVideosIndex.videos, '2027-01-02', t1000);
  assert.equal(afterPrune.remainingVideoCount, baseline.remainingVideoCount - 5);
  assert.ok(
    afterPrune.remainingVideoEffectiveMinutes < baseline.remainingVideoEffectiveMinutes,
    'Remaining video minutes should shrink immediately on same-day 18 Stase completion'
  );
  const scheduledAfterIds = new Set(
    afterPrune.days.flatMap((d) => d.videoSegments.map((s) => s.videoId))
  );
  for (const pid of prunedIds) {
    assert.equal(scheduledAfterIds.has(pid), false, `Pruned video ${pid} must disappear from packed schedule immediately`);
  }
  assert.ok(
    afterPrune.effectiveDailyStudyMinutes < baseline.effectiveDailyStudyMinutes,
    'Auto daily study minutes should drop immediately after marking 5 videos complete'
  );

  // Shift rest of today to tomorrow -> today marked shifted and 18/18 specialties remain 100% scheduled
  const shiftedProg = {
    ...prog,
    planConfig: { ...prog.planConfig, skipRestOfTodayDate: '2027-01-02' },
  };
  const shiftedPlan = buildStudyPlan(
    realManifest.specialties,
    shiftedProg,
    realVideosIndex.videos,
    '2027-01-02',
    t1000
  );
  assert.equal(shiftedPlan.liveMetrics.todayIsShiftedToTomorrow, true);
  assert.equal(shiftedPlan.days[0].isRestDay, true);
  assert.equal(shiftedPlan.liveMetrics.todayRemainingTotalMinutes, 0);
  assert.equal(shiftedPlan.allSpecialtiesScheduled, true);
  assert.equal(shiftedPlan.scheduledSpecialtiesCount, 18);
});





