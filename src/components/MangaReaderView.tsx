import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  NotebookPen,
  Settings,
  X,
} from 'lucide-react';
import type { MangaSeries, ReaderSettings } from '../types/zanderhub';
import { clampPage, getVisiblePages, stepReaderPage } from '../utils/zanderLogic';
import { MangaPageCanvas } from './MangaPageCanvas';

interface MangaReaderViewProps {
  manga: MangaSeries;
  settings: ReaderSettings;
  onUpdatePage: (mangaId: string, page: number) => void;
  onUpdateNote: (mangaId: string, page: number, note: string) => void;
  onUpdateSettings: (next: ReaderSettings) => void;
  onClose: () => void;
}

export const MangaReaderView: React.FC<MangaReaderViewProps> = ({
  manga,
  settings,
  onUpdatePage,
  onUpdateNote,
  onUpdateSettings,
  onClose,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState(
    manga.pageNotes?.[manga.currentPage] ?? ''
  );

  useEffect(() => {
    setNoteDraft(manga.pageNotes?.[manga.currentPage] ?? '');
  }, [manga.currentPage, manga.pageNotes]);

  const visiblePages = getVisiblePages(manga.currentPage, manga.totalPages, settings);

  const handleStep = (action: 'next' | 'prev') => {
    const next = stepReaderPage(manga.currentPage, manga.totalPages, action, settings);
    onUpdatePage(manga.id, next);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        handleStep(settings.direction === 'rtl' ? 'prev' : 'next');
      } else if (e.key === 'ArrowLeft') {
        handleStep(settings.direction === 'rtl' ? 'next' : 'prev');
      } else if (e.key === 'Escape') {
        if (settingsOpen) {
          setSettingsOpen(false);
        } else if (noteOpen) {
          setNoteOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateNote(manga.id, manga.currentPage, noteDraft);
    setNoteOpen(false);
  };

  const progressPercent = Math.round((manga.currentPage / manga.totalPages) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0B0A12] text-slate-100"
      role="dialog"
      aria-modal="true"
      aria-label={`Lector de manga: ${manga.title}`}
    >
      {/* Reader Top Bar */}
      <header className="relative z-20 flex items-center justify-between gap-3 px-4 sm:px-6 h-16 border-b border-white/10 bg-[#100F1A]/95 backdrop-blur-md">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Volver a Mi Biblioteca"
            className="min-h-[44px] px-3 rounded-xl inline-flex items-center gap-2 text-sm font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Biblioteca</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSettingsOpen((prev) => !prev);
              setNoteOpen(false);
            }}
            aria-expanded={settingsOpen}
            aria-label="Ajustes de lectura"
            className={`min-h-[44px] px-3 rounded-xl inline-flex items-center gap-2 text-sm font-medium transition-colors ${
              settingsOpen
                ? 'bg-[#7C3AED] text-white'
                : 'text-slate-200 hover:text-white hover:bg-white/10'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span className="hidden sm:inline">Ajustes</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setNoteOpen((prev) => !prev);
              setSettingsOpen(false);
            }}
            aria-expanded={noteOpen}
            aria-label="Nota de página"
            className={`min-h-[44px] px-3 rounded-xl inline-flex items-center gap-2 text-sm font-medium transition-colors ${
              noteOpen
                ? 'bg-[#7C3AED] text-white'
                : 'text-slate-200 hover:text-white hover:bg-white/10'
            }`}
          >
            <NotebookPen className="w-4 h-4" />
            <span className="hidden sm:inline">Nota</span>
          </button>
        </div>

        <h1 className="text-sm sm:text-base font-bold text-white truncate max-w-[38vw] text-center">
          {manga.title}
        </h1>

        <div className="text-right shrink-0">
          <span className="block text-[11px] text-slate-400 leading-none">Página</span>
          <span
            data-testid="reader-page-indicator"
            className="text-base sm:text-lg font-bold font-mono tabular-nums text-white"
          >
            {manga.currentPage}/{manga.totalPages}
          </span>
        </div>

        {/* Settings Popover */}
        {settingsOpen && (
          <div
            className="absolute left-4 sm:left-6 top-[70px] w-[300px] rounded-2xl bg-[#151422] border border-[#363254] shadow-2xl p-4 space-y-4 z-30"
            role="region"
            aria-label="Opciones del lector"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Ajustes del Lector</h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Cerrar ajustes"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Disposición</span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0E0D16]">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ ...settings, spreadMode: 'double' })
                  }
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                    settings.spreadMode === 'double'
                      ? 'bg-[#7C3AED] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Doble página
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ ...settings, spreadMode: 'single' })
                  }
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                    settings.spreadMode === 'single'
                      ? 'bg-[#7C3AED] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Página única
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-300">
                Dirección de lectura
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0E0D16]">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, direction: 'rtl' })}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                    settings.direction === 'rtl'
                      ? 'bg-[#7C3AED] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Manga (D → I)
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, direction: 'ltr' })}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                    settings.direction === 'ltr'
                      ? 'bg-[#7C3AED] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Occidental (I → D)
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Tono del papel</span>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0E0D16]">
                {(
                  [
                    { id: 'crisp', label: 'Blanco' },
                    { id: 'warm', label: 'Cálido' },
                    { id: 'dim', label: 'Tenue' },
                  ] as const
                ).map((tone) => (
                  <button
                    key={tone.id}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ ...settings, paperTone: tone.id })
                    }
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                      settings.paperTone === tone.id
                        ? 'bg-[#7C3AED] text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tone.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Page Note Popover */}
        {noteOpen && (
          <form
            onSubmit={handleSaveNote}
            className="absolute left-4 sm:left-24 top-[70px] w-[310px] rounded-2xl bg-[#151422] border border-[#363254] shadow-2xl p-4 space-y-3 z-30"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">
                Nota · Página {manga.currentPage}
              </h2>
              <button
                type="button"
                onClick={() => setNoteOpen(false)}
                aria-label="Cerrar nota"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <label htmlFor="reader-page-note" className="sr-only">
              Nota para la página {manga.currentPage}
            </label>
            <textarea
              id="reader-page-note"
              rows={3}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Anota qué ocurre en esta página o un diálogo favorito..."
              className="w-full rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-3 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#A855F7] resize-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-xs font-bold"
              >
                Guardar nota
              </button>
            </div>
          </form>
        )}
      </header>

      {/* Main Manga Canvas Area */}
      <main className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6 flex items-center justify-center">
        <MangaPageCanvas
          visiblePages={visiblePages}
          manga={manga}
          settings={settings}
        />
      </main>

      {/* Bottom Controls */}
      <footer className="border-t border-white/10 bg-[#100F1A]/95 backdrop-blur-md px-4 sm:px-8 py-3.5">
        <div className="max-w-2xl mx-auto space-y-3">
          <div className="flex items-center justify-center gap-12 sm:gap-20">
            <button
              type="button"
              onClick={() => handleStep('prev')}
              disabled={manga.currentPage <= 1}
              aria-label="Página anterior"
              className="min-h-[44px] px-4 rounded-xl inline-flex flex-col items-center justify-center gap-0.5 text-sm font-semibold text-slate-200 hover:text-[#C084FC] disabled:opacity-35 disabled:pointer-events-none transition-colors"
            >
              <ChevronLeft className="w-6 h-6 text-[#C084FC]" />
              <span>Anterior</span>
            </button>

            <button
              type="button"
              onClick={() => handleStep('next')}
              disabled={manga.currentPage >= manga.totalPages}
              aria-label="Página siguiente"
              className="min-h-[44px] px-4 rounded-xl inline-flex flex-col items-center justify-center gap-0.5 text-sm font-semibold text-slate-200 hover:text-[#C084FC] disabled:opacity-35 disabled:pointer-events-none transition-colors"
            >
              <ChevronRight className="w-6 h-6 text-[#C084FC]" />
              <span>Siguiente</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-mono tabular-nums text-slate-400 w-7 text-right">
              1
            </span>
            <label htmlFor="manga-page-slider" className="sr-only">
              Deslizador de página de manga
            </label>
            <input
              id="manga-page-slider"
              type="range"
              min={1}
              max={manga.totalPages}
              value={manga.currentPage}
              onChange={(e) =>
                onUpdatePage(
                  manga.id,
                  clampPage(Number(e.target.value), manga.totalPages)
                )
              }
              className="zander-slider w-full cursor-pointer"
              style={{
                background: `linear-gradient(to right, #A855F7 ${progressPercent}%, #27243D ${progressPercent}%)`,
              }}
            />
            <span className="text-xs font-mono tabular-nums text-slate-400 w-7">
              {manga.totalPages}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
