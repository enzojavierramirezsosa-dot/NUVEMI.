import React, { useState } from 'react';
import { BookOpen, FolderUp, Plus, Star, Trash2, X } from 'lucide-react';
import type { LibraryFilter, MangaSeries } from '../types/zanderhub';
import { extractImagesFromCbz, readImageFileAsDataUrl } from '../utils/cbzParser';
import { getReadingProgressPercent } from '../utils/zanderLogic';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { MangaCoverCard } from './MangaArtwork';

interface LibraryViewProps {
  series: MangaSeries[];
  allSeriesCount: number;
  filter: LibraryFilter;
  onChangeFilter: (filter: LibraryFilter) => void;
  onOpenReader: (mangaId: string) => void;
  onToggleFavorite: (mangaId: string) => void;
  onDeleteSeries?: (mangaId: string) => Promise<string | null> | string | null | void;
  onAddSeries: (
    input: {
      title: string;
      author: string;
      genre: string;
      chapterLabel: string;
      totalPages: number;
      pages?: string[];
      synopsis?: string;
    },
    onUploadProgress?: (done: number, total: number) => void
  ) => Promise<string | null> | string | null;
}

const FILTER_OPTIONS: { id: LibraryFilter; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'reading', label: 'Leyendo' },
  { id: 'favorites', label: 'Favoritos' },
  { id: 'completed', label: 'Completados' },
];

export const LibraryView: React.FC<LibraryViewProps> = ({
  series,
  allSeriesCount,
  filter,
  onChangeFilter,
  onOpenReader,
  onToggleFavorite,
  onDeleteSeries,
  onAddSeries,
}) => {
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [genre, setGenre] = useState('Shonen');
  const [chapterLabel, setChapterLabel] = useState('Tomo 1');
  const [totalPages, setTotalPages] = useState(48);
  const [synopsis, setSynopsis] = useState('');
  const [uploadedPages, setUploadedPages] = useState<string[]>([]);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [savingSeries, setSavingSeries] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [pendingDeleteManga, setPendingDeleteManga] =
    useState<MangaSeries | null>(null);
  const [deletingManga, setDeletingManga] = useState(false);
  const [deleteMangaError, setDeleteMangaError] = useState<string | null>(null);

  const spotlight = series[0];

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setImporting(true);
    setFormError(null);
    setImportStatus(null);

    try {
      const cbzFile = files.find((f) => /\.(cbz|zip)$/i.test(f.name));
      if (cbzFile) {
        const pages = await extractImagesFromCbz(cbzFile);
        setUploadedPages(pages);
        setTotalPages(pages.length);
        if (!title.trim()) {
          setTitle(cbzFile.name.replace(/\.(cbz|zip)$/i, '').replace(/[_-]+/g, ' '));
        }
        setImportStatus(`${pages.length} páginas extraídas de ${cbzFile.name}`);
      } else {
        const imageFiles = files
          .filter((f) => f.type.startsWith('image/'))
          .sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
          );
        if (imageFiles.length === 0) {
          setFormError('Selecciona un archivo .cbz/.zip o imágenes de páginas.');
          return;
        }
        const urls = await Promise.all(
          imageFiles.slice(0, 120).map((file) =>
            imageFiles.length <= 12
              ? readImageFileAsDataUrl(file)
              : Promise.resolve(URL.createObjectURL(file))
          )
        );
        setUploadedPages(urls);
        setTotalPages(urls.length);
        setImportStatus(`${urls.length} páginas listas para leer`);
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'No pudimos procesar los archivos.'
      );
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingSeries || importing) return;
    setSavingSeries(true);
    setFormError(null);
    if (uploadedPages.length > 0) {
      setUploadProgress({ done: 0, total: uploadedPages.length });
    }
    try {
      const err = await onAddSeries(
        {
          title,
          author,
          genre,
          chapterLabel,
          totalPages,
          pages: uploadedPages.length > 0 ? uploadedPages : undefined,
          synopsis,
        },
        (done, total) => setUploadProgress({ done, total })
      );
      if (err) {
        setFormError(err);
        return;
      }
      setTitle('');
      setAuthor('');
      setGenre('Shonen');
      setChapterLabel('Tomo 1');
      setTotalPages(48);
      setSynopsis('');
      setUploadedPages([]);
      setImportStatus(null);
      setFormError(null);
      setAddModalOpen(false);
    } finally {
      setSavingSeries(false);
      setUploadProgress(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Add/Import CTA + Segmented Filter Tabs */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <p className="text-xs sm:text-sm text-slate-300 font-medium">
            {series.length} {series.length === 1 ? 'tomo' : 'tomos'} en tu colección
          </p>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Añadir lectura
          </button>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#151422] border border-[#27243D]"
          role="tablist"
          aria-label="Filtrar biblioteca"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeFilter(opt.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Continue Reading Spotlight */}
      {spotlight && filter === 'all' && (
        <section
          aria-label="Continuar leyendo"
          className="rounded-2xl bg-[#151422] border border-[#27243D] p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-5 items-center"
        >
          <div className="rounded-xl overflow-hidden aspect-[3/4] bg-[#0E0D16]">
            <MangaCoverCard manga={spotlight} />
          </div>
          <div className="space-y-3 min-w-0">
            <div className="text-xs font-medium text-[#C084FC]">
              Continuar lectura · {spotlight.chapterLabel}
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-white text-balance">
              {spotlight.title}
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed line-clamp-2">
              {spotlight.synopsis}
            </p>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-300 tabular-nums">
                <span>
                  Página {spotlight.currentPage}/{spotlight.totalPages}
                </span>
                <span className="font-semibold text-[#C084FC]">
                  {getReadingProgressPercent(
                    spotlight.currentPage,
                    spotlight.totalPages
                  )}
                  %
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#0E0D16] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#7C3AED] transition-all duration-200"
                  style={{
                    width: `${getReadingProgressPercent(
                      spotlight.currentPage,
                      spotlight.totalPages
                    )}%`,
                  }}
                />
              </div>
            </div>
            <div className="pt-1 flex items-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => onOpenReader(spotlight.id)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white font-bold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <BookOpen className="w-4 h-4" />
                Abrir lector
              </button>
              <button
                type="button"
                onClick={() => onToggleFavorite(spotlight.id)}
                aria-label={
                  spotlight.favorite
                    ? `Quitar ${spotlight.title} de favoritos`
                    : `Añadir ${spotlight.title} a favoritos`
                }
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1F1D33] hover:bg-[#2B2846] text-slate-200 text-sm font-medium inline-flex items-center gap-2 transition-colors"
              >
                <Star
                  className="w-4 h-4 text-[#C084FC]"
                  fill={spotlight.favorite ? 'currentColor' : 'none'}
                />
                <span>{spotlight.favorite ? 'En favoritos' : 'Favorito'}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Library Grid */}
      {series.length === 0 ? (
        <div className="rounded-2xl bg-[#151422] border border-[#27243D] p-8 text-center space-y-3">
          <p className="text-base font-semibold text-white">
            {allSeriesCount === 0
              ? 'Tu biblioteca está vacía'
              : 'No hay tomos en esta categoría'}
          </p>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            {allSeriesCount === 0
              ? 'Solo aparecerán mangas o lecturas que añadas o importes tú (.cbz, .zip o imágenes) y se quedarán guardados.'
              : 'Cambia el filtro o añade una nueva lectura a tu colección.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            {allSeriesCount > 0 && (
              <button
                type="button"
                onClick={() => onChangeFilter('all')}
                className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold bg-[#1F1D33] text-white"
              >
                Mostrar todos
              </button>
            )}
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold bg-[#7C3AED] hover:bg-[#8B5CF6] text-white transition-colors"
            >
              Añadir lectura
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {series.map((item) => {
            const pct = getReadingProgressPercent(item.currentPage, item.totalPages);
            return (
              <div
                key={item.id}
                data-testid={`library-card-${item.id}`}
                className="rounded-2xl bg-[#151422] border border-[#27243D] p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex gap-3.5">
                  <div className="w-24 aspect-[3/4] rounded-xl overflow-hidden shrink-0 bg-[#0E0D16]">
                    <MangaCoverCard manga={item} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-base text-white leading-snug line-clamp-2">
                        {item.title}
                      </h3>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(item.id)}
                          aria-label={
                            item.favorite
                              ? `Quitar ${item.title} de favoritos`
                              : `Añadir ${item.title} a favoritos`
                          }
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-white/5 text-[#C084FC]"
                        >
                          <Star
                            className="w-4 h-4"
                            fill={item.favorite ? 'currentColor' : 'none'}
                          />
                        </button>
                        {onDeleteSeries && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteMangaError(null);
                              setPendingDeleteManga(item);
                            }}
                            aria-label={`Eliminar ${item.title} de la biblioteca`}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-400 truncate">
                      {item.author} · {item.genre}
                    </p>
                    <p className="text-xs text-slate-300 font-medium">
                      {item.chapterLabel}
                      {item.pages && item.pages.length > 0
                        ? ` · ${item.pages.length} págs. importadas`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-xs text-slate-300 tabular-nums">
                    <span>
                      Página {item.currentPage}/{item.totalPages}
                    </span>
                    <span className="font-semibold text-[#C084FC]">{pct}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#0E0D16] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#7C3AED]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenReader(item.id)}
                    className="w-full min-h-[42px] mt-1 rounded-xl bg-[#1F1D33] hover:bg-[#7C3AED] text-slate-100 hover:text-white text-xs font-bold transition-colors flex items-center justify-center gap-2"
                  >
                    <BookOpen className="w-4 h-4" />
                    {item.currentPage >= item.totalPages
                      ? 'Releer tomo'
                      : item.currentPage > 1
                      ? `Continuar (Pág. ${item.currentPage})`
                      : 'Empezar lectura'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Import Manga Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Añadir lectura o importar manga"
        >
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#151422] border border-[#2E2A48] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <h2 className="text-base font-bold text-white">
                Añadir lectura o importar tomo
              </h2>
              <button
                type="button"
                disabled={savingSeries}
                onClick={() => setAddModalOpen(false)}
                aria-label="Cerrar modal de biblioteca"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4">
              {/* Optional CBZ / Multi-image import */}
              <div className="rounded-xl bg-[#0E0D16] border border-dashed border-[#363254] p-4 space-y-2">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="text-xs text-slate-300">
                    <p className="font-semibold text-white">
                      Importar páginas reales (opcional)
                    </p>
                    <p className="text-slate-400">
                      Sube un archivo .cbz/.zip o varias imágenes, o registra solo el título y sus páginas.
                    </p>
                  </div>
                  <label
                    htmlFor="manga-cbz-upload"
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1F1D33] hover:bg-[#7C3AED] text-white hover:text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <FolderUp className="w-4 h-4" />
                    <span>{importing ? 'Procesando...' : 'Elegir archivos'}</span>
                  </label>
                  <input
                    id="manga-cbz-upload"
                    type="file"
                    accept=".cbz,.zip,image/*"
                    multiple
                    onChange={handleImportFiles}
                    className="sr-only"
                  />
                </div>
                {importStatus && (
                  <p className="text-xs text-[#C084FC] font-medium">{importStatus}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="manga-title-input"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Título del manga o libro
                  </label>
                  <input
                    id="manga-title-input"
                    type="text"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="Ej. Vagabond Vol. 1"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white focus:outline-none focus:border-[#A855F7]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manga-author-input"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Autor
                  </label>
                  <input
                    id="manga-author-input"
                    type="text"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="Ej. Takehiko Inoue"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white focus:outline-none focus:border-[#A855F7]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manga-genre-input"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Género
                  </label>
                  <input
                    id="manga-genre-input"
                    type="text"
                    value={genre}
                    onChange={(e) => setGenre(e.target.value)}
                    placeholder="Ej. Seinen"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white focus:outline-none focus:border-[#A855F7]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manga-chapter-input"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Tomo / Capítulo
                  </label>
                  <input
                    id="manga-chapter-input"
                    type="text"
                    value={chapterLabel}
                    onChange={(e) => setChapterLabel(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white focus:outline-none focus:border-[#A855F7]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manga-pages-input"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Total de páginas
                  </label>
                  <input
                    id="manga-pages-input"
                    type="number"
                    min={1}
                    max={2000}
                    disabled={uploadedPages.length > 0}
                    value={totalPages}
                    onChange={(e) => setTotalPages(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white tabular-nums disabled:opacity-60 focus:outline-none focus:border-[#A855F7]"
                  />
                </div>
              </div>

              {uploadProgress && uploadProgress.total > 0 && (
                <div className="rounded-xl bg-[#0E0D16] border border-[#A855F7]/40 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-200 tabular-nums">
                    <span>Subiendo páginas a la nube...</span>
                    <span className="font-mono font-bold text-[#C084FC]">
                      {uploadProgress.done}/{uploadProgress.total}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#151422] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#7C3AED] transition-all duration-150"
                      style={{
                        width: `${Math.round(
                          (uploadProgress.done / uploadProgress.total) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {formError && (
                <p className="text-xs text-rose-400" role="alert">
                  {formError}
                </p>
              )}

              <div className="pt-1 flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={savingSeries}
                  onClick={() => setAddModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-slate-300 hover:text-white hover:bg-white/5 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingSeries || importing}
                  className="min-h-[44px] px-6 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-60 text-white font-bold text-sm transition-colors"
                >
                  {savingSeries ? 'Guardando...' : 'Guardar en biblioteca'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        isOpen={pendingDeleteManga !== null}
        title="¿Eliminar tomo de la biblioteca?"
        description="El tomo y sus páginas guardadas en la nube se eliminarán de tu biblioteca personal."
        previewText={pendingDeleteManga?.title}
        confirmLabel="Eliminar tomo"
        deleting={deletingManga}
        error={deleteMangaError}
        onCancel={() => {
          if (!deletingManga) {
            setPendingDeleteManga(null);
            setDeleteMangaError(null);
          }
        }}
        onConfirm={async () => {
          if (!pendingDeleteManga || !onDeleteSeries) return;
          setDeletingManga(true);
          setDeleteMangaError(null);
          try {
            const err = await onDeleteSeries(pendingDeleteManga.id);
            if (typeof err === 'string' && err) {
              setDeleteMangaError(err);
              return;
            }
            setPendingDeleteManga(null);
          } finally {
            setDeletingManga(false);
          }
        }}
      />
    </div>
  );
};
