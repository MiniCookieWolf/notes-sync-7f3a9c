import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  FlipHorizontal,
  Layers,
  PlayCircle,
  Search,
  Shuffle,
  Video,
} from 'lucide-react';
import { loadAllFlashcards, loadSpecialtyFlashcards, loadVideosIndex } from '../lib/dataLoader';
import { shuffleArray } from '../lib/srs';
import type { Flashcard, ManifestData, StudySubtopic, UserProgress, VideosIndexData } from '../lib/types';
import { StudyMaterialsView } from '../components/StudyMaterialsView';

interface LibraryPageProps {
  manifest: ManifestData;
  progress: UserProgress;
  onRateFlashcard: (fc: Flashcard, easy: boolean) => void;
  onToggleStudied: (subtopicId: string) => void;
  onPracticeSubtopic: (specialty: string, subtopic: StudySubtopic) => void;
  onZoomImage: (src: string) => void;
  registerBackHandler?: (fn: (() => boolean) | null) => void;
}

type LibraryTab = 'materi' | 'videos' | 'flashcards';
const TABS: LibraryTab[] = ['materi', 'videos', 'flashcards'];

export function LibraryPage({
  manifest,
  progress,
  onRateFlashcard,
  onToggleStudied,
  onPracticeSubtopic,
  onZoomImage,
  registerBackHandler,
}: LibraryPageProps) {
  const [tab, setTab] = useState<LibraryTab>('materi');
  const [videosData, setVideosData] = useState<VideosIndexData | null>(null);
  const [query, setQuery] = useState('');
  const [selectedPlaylist, setSelectedPlaylist] = useState('all');
  const [selectedSpec, setSelectedSpec] = useState('all');

  // Flashcards state
  const [fcSpec, setFcSpec] = useState<string>('all');
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [fcIdx, setFcIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const tabRefs = useRef<Record<LibraryTab, HTMLButtonElement | null>>({
    materi: null,
    videos: null,
    flashcards: null,
  });

  const dark = progress.settings.darkMode;
  const mutedText = dark ? 'text-slate-400' : 'text-slate-600';

  useEffect(() => {
    loadVideosIndex().then(setVideosData).catch(() => {});
  }, []);

  useEffect(() => {
    if (tab !== 'flashcards') return;
    if (fcSpec === 'all') {
      loadAllFlashcards(manifest.specialties.map((s) => s.id)).then((all) => {
        setCards(shuffleArray(all));
        setFcIdx(0);
        setFlipped(false);
      });
    } else {
      loadSpecialtyFlashcards(fcSpec).then((list) => {
        setCards(shuffleArray(list));
        setFcIdx(0);
        setFlipped(false);
      });
    }
  }, [tab, fcSpec, manifest.specialties]);

  const filteredVideos = useMemo(() => {
    if (!videosData) return [];
    const q = query.trim().toLowerCase();
    return videosData.videos.filter((v) => {
      if (selectedPlaylist !== 'all' && v.playlistKey !== selectedPlaylist) return false;
      if (selectedSpec !== 'all' && !v.specialties.includes(selectedSpec) && !v.specialties.includes('all')) {
        return false;
      }
      if (!q) return true;
      if (v.title.toLowerCase().includes(q) || v.playlistTitle.toLowerCase().includes(q)) return true;
      return v.chapters.some(
        (c) => c.keywords.toLowerCase().includes(q) || c.snippet.toLowerCase().includes(q)
      );
    });
  }, [videosData, query, selectedPlaylist, selectedSpec]);

  const currentCard = cards[fcIdx];
  const videoCount = videosData?.videos.length ?? manifest.totalVideos;
  const playlistCount = videosData?.playlists.length ?? manifest.totalPlaylists;

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = TABS.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      const nextTab = TABS[nextIdx];
      setTab(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Accessible 3-Tab WAI-ARIA Tablist */}
      <div
        role="tablist"
        aria-label="Sumber Belajar"
        className={`grid grid-cols-3 gap-1.5 rounded-2xl border p-1 ${
          dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-slate-100'
        }`}
      >
        <button
          ref={(el) => {
            tabRefs.current.materi = el;
          }}
          type="button"
          role="tab"
          id="lib-tab-materi"
          aria-selected={tab === 'materi'}
          aria-controls="lib-panel-materi"
          tabIndex={tab === 'materi' ? 0 : -1}
          onClick={() => setTab('materi')}
          onKeyDown={(e) => handleTabKeyDown(e, 0)}
          className={`flex items-center justify-center gap-1.5 rounded-xl border-b-2 py-2 px-2 text-xs font-bold transition-colors ${
            tab === 'materi'
              ? 'border-teal-300 bg-teal-600 text-white shadow'
              : dark
                ? 'border-transparent text-slate-300 hover:bg-slate-800'
                : 'border-transparent text-slate-700 hover:bg-white'
          }`}
        >
          <Layers className="h-3.5 w-3.5 shrink-0" />
          <span>Materi</span>
        </button>

        <button
          ref={(el) => {
            tabRefs.current.videos = el;
          }}
          type="button"
          role="tab"
          id="lib-tab-videos"
          aria-selected={tab === 'videos'}
          aria-controls="lib-panel-videos"
          tabIndex={tab === 'videos' ? 0 : -1}
          onClick={() => setTab('videos')}
          onKeyDown={(e) => handleTabKeyDown(e, 1)}
          className={`flex items-center justify-center gap-1.5 rounded-xl border-b-2 py-2 px-2 text-xs font-bold transition-colors ${
            tab === 'videos'
              ? 'border-rose-300 bg-rose-600 text-white shadow'
              : dark
                ? 'border-transparent text-slate-300 hover:bg-slate-800'
                : 'border-transparent text-slate-700 hover:bg-white'
          }`}
        >
          <Video className="h-3.5 w-3.5 shrink-0" />
          <span>Video ({videoCount})</span>
        </button>

        <button
          ref={(el) => {
            tabRefs.current.flashcards = el;
          }}
          type="button"
          role="tab"
          id="lib-tab-flashcards"
          aria-selected={tab === 'flashcards'}
          aria-controls="lib-panel-flashcards"
          tabIndex={tab === 'flashcards' ? 0 : -1}
          onClick={() => setTab('flashcards')}
          onKeyDown={(e) => handleTabKeyDown(e, 2)}
          className={`flex items-center justify-center gap-1.5 rounded-xl border-b-2 py-2 px-2 text-xs font-bold transition-colors ${
            tab === 'flashcards'
              ? 'border-emerald-300 bg-emerald-600 text-white shadow'
              : dark
                ? 'border-transparent text-slate-300 hover:bg-slate-800'
                : 'border-transparent text-slate-700 hover:bg-white'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5 shrink-0" />
          <span>Flashcard ({manifest.totalFlashcards})</span>
        </button>
      </div>

      {tab === 'materi' && (
        <div role="tabpanel" id="lib-panel-materi" aria-labelledby="lib-tab-materi">
          <StudyMaterialsView
            manifest={manifest}
            dark={dark}
            studiedSubtopics={progress.studiedSubtopics || {}}
            onToggleStudied={onToggleStudied}
            onPracticeSubtopic={onPracticeSubtopic}
            onZoomImage={onZoomImage}
            registerBackHandler={registerBackHandler}
          />
        </div>
      )}

      {tab === 'videos' && (
        <div role="tabpanel" id="lib-panel-videos" aria-labelledby="lib-tab-videos" className="space-y-3">
          {/* Search Input */}
          <div className="relative">
            <Search className={`absolute left-3.5 top-3 h-4 w-4 ${mutedText}`} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari penyakit/topik (misal: stemi, eklampsia, tb, glaucoma)..."
              className={`w-full rounded-2xl border py-2.5 pl-10 pr-4 text-xs font-medium focus:border-rose-500 focus:outline-none ${
                dark ? 'border-slate-800 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-900'
              }`}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Filter Playlist Video"
              value={selectedPlaylist}
              onChange={(e) => setSelectedPlaylist(e.target.value)}
              className={`rounded-xl border px-2.5 py-2 text-xs font-semibold ${
                dark ? 'border-slate-800 bg-slate-900 text-slate-200' : 'border-slate-200 bg-white text-slate-800'
              }`}
            >
              <option value="all">Semua {playlistCount} Playlist</option>
              {videosData?.playlists.map((pl) => (
                <option key={pl.key} value={pl.key}>
                  {pl.title} ({pl.videoCount})
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Bidang Video"
              value={selectedSpec}
              onChange={(e) => setSelectedSpec(e.target.value)}
              className={`rounded-xl border px-2.5 py-2 text-xs font-semibold ${
                dark ? 'border-slate-800 bg-slate-900 text-slate-200' : 'border-slate-200 bg-white text-slate-800'
              }`}
            >
              <option value="all">Semua Bidang</option>
              {manifest.specialties.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shortName}
                </option>
              ))}
            </select>
          </div>

          <p className={`text-[11px] font-medium ${mutedText}`}>
            Menampilkan {filteredVideos.length} video rekaman kelas &amp; pembahasan
          </p>

          <div className="space-y-2.5">
            {filteredVideos.slice(0, 60).map((v) => {
              const q = query.trim().toLowerCase();
              const matchingChapters = q
                ? v.chapters.filter(
                    (c) => c.keywords.toLowerCase().includes(q) || c.snippet.toLowerCase().includes(q)
                  )
                : v.chapters.slice(0, 3);

              return (
                <div
                  key={v.videoId}
                  className={`rounded-2xl border p-3.5 space-y-2 ${
                    dark ? 'border-slate-800 bg-slate-900 text-slate-100' : 'border-slate-200 bg-white text-slate-900'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold leading-snug">{v.title}</p>
                      <p className={`mt-0.5 text-[10px] ${mutedText}`}>
                        {v.playlistTitle} • {v.durationText || 'Video'} {v.hasTranscript ? '• ✓ Transkrip' : ''}
                      </p>
                    </div>
                    <a
                      href={v.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-rose-500"
                    >
                      <PlayCircle className="h-3.5 w-3.5" /> Buka
                    </a>
                  </div>

                  {matchingChapters.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {matchingChapters.slice(0, 4).map((ch, ci) => (
                        <a
                          key={ci}
                          href={`https://www.youtube.com/watch?v=${v.videoId}&t=${ch.t}s`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] transition-colors ${
                            dark
                              ? 'border-slate-800 bg-slate-800/70 hover:bg-rose-500/15'
                              : 'border-slate-200 bg-slate-50 hover:bg-rose-50'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <span className={`font-semibold ${dark ? 'text-rose-300' : 'text-rose-800'}`}>
                              {ch.keywords || 'Pembahasan'}
                            </span>
                            <p className={`truncate text-[10px] ${mutedText}`}>{ch.snippet}</p>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${
                              dark ? 'bg-rose-500/20 text-rose-200' : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {ch.ts} <ExternalLink className="h-2.5 w-2.5" />
                          </span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'flashcards' && (
        <div role="tabpanel" id="lib-panel-flashcards" aria-labelledby="lib-tab-flashcards" className="space-y-4">
          <div className="flex items-center gap-2">
            <select
              aria-label="Filter Bidang Flashcard"
              value={fcSpec}
              onChange={(e) => setFcSpec(e.target.value)}
              className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold ${
                dark ? 'border-slate-800 bg-slate-900 text-slate-200' : 'border-slate-200 bg-white text-slate-800'
              }`}
            >
              <option value="all">Acak Semua Bidang ({manifest.totalFlashcards} Kartu)</option>
              {manifest.specialties.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shortName} ({s.flashcardCount} Kartu)
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setCards((prev) => shuffleArray(prev));
                setFcIdx(0);
                setFlipped(false);
              }}
              aria-label="Acak ulang kartu"
              className={`rounded-xl border p-2.5 ${
                dark
                  ? 'border-emerald-700/60 bg-emerald-950/60 text-emerald-300 hover:bg-emerald-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }`}
              title="Acak ulang kartu"
            >
              <Shuffle className="h-4 w-4" />
            </button>
          </div>

          {currentCard ? (
            <div className="space-y-3">
              <div className={`flex justify-between text-xs font-medium ${mutedText}`}>
                <span>
                  Kartu {fcIdx + 1} / {cards.length}
                </span>
                {currentCard.skdi && (
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                      dark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    SKDI {currentCard.skdi}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className={`w-full min-h-[260px] cursor-pointer rounded-3xl border p-5 text-left flex flex-col justify-between transition ${
                  flipped
                    ? dark
                      ? 'border-emerald-500/40 bg-emerald-950/20 text-slate-100'
                      : 'border-emerald-400 bg-emerald-50 text-slate-900'
                    : dark
                      ? 'border-slate-800 bg-slate-900 text-slate-100'
                      : 'border-slate-200 bg-white text-slate-900'
                }`}
              >
                <div>
                  <span className={`text-[10px] font-bold uppercase tracking-wider ${dark ? 'text-cyan-400' : 'text-cyan-800'}`}>
                    {flipped ? 'RINGKASAN MATERI & JAWABAN' : 'ACTIVE RECALL PROMPT'}
                  </span>
                  <h3 className="mt-2 text-base font-extrabold leading-snug">
                    {flipped ? currentCard.topic : currentCard.front}
                  </h3>
                  {flipped && (
                    <p className={`mt-3 text-xs leading-relaxed whitespace-pre-line ${dark ? 'text-slate-200' : 'text-slate-800'}`}>
                      {currentCard.back}
                    </p>
                  )}
                </div>

                <div
                  className={`mt-4 flex items-center justify-between pt-2 border-t text-[11px] w-full ${
                    dark ? 'border-slate-800/70 text-slate-400' : 'border-slate-200 text-slate-600'
                  }`}
                >
                  <span>
                    {currentCard.sourceFile} (Hal. {currentCard.page})
                  </span>
                  <span className={`inline-flex items-center gap-1 font-bold ${dark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                    <FlipHorizontal className="h-3.5 w-3.5" /> Tap untuk balik
                  </span>
                </div>
              </button>

              {flipped && currentCard.videos?.[0] && (
                <a
                  href={currentCard.videos[0].url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex items-center justify-between rounded-2xl border p-3 text-xs ${
                    dark
                      ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                      : 'border-rose-200 bg-rose-50 text-rose-900'
                  }`}
                >
                  <span className="truncate font-semibold pr-2">
                    ▶ {currentCard.videos[0].title}
                  </span>
                  <span className="shrink-0 rounded-lg bg-rose-600 px-2.5 py-1 font-bold text-white">
                    {currentCard.videos[0].timestamp}
                  </span>
                </a>
              )}

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onRateFlashcard(currentCard, false);
                    setFlipped(false);
                    setFcIdx((i) => (i + 1) % cards.length);
                  }}
                  className={`rounded-xl border py-3 text-xs font-extrabold ${
                    dark
                      ? 'border-rose-500/30 bg-rose-500/15 text-rose-200'
                      : 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                  }`}
                >
                  Belum Hafal (Ulangi)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRateFlashcard(currentCard, true);
                    setFlipped(false);
                    setFcIdx((i) => (i + 1) % cards.length);
                  }}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-500 py-3 text-xs font-extrabold text-white"
                >
                  Hafal Luar Kepala ✓
                </button>
              </div>
            </div>
          ) : (
            <p className={`text-center text-xs py-8 ${mutedText}`}>Memuat flashcards...</p>
          )}
        </div>
      )}
    </div>
  );
}
