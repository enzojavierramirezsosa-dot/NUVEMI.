import React from 'react';
import type { MangaSeries, ReaderSettings } from '../types/zanderhub';

interface MangaSheetProps {
  pageNumber: number;
  manga: MangaSeries;
  paperTone: ReaderSettings['paperTone'];
  side?: 'left' | 'right' | 'single';
}

const SingleMangaSheet: React.FC<MangaSheetProps> = ({
  pageNumber,
  manga,
  paperTone,
  side = 'single',
}) => {
  const uploadedPageUrl = manga.pages?.[pageNumber - 1];
  const noteForPage = manga.pageNotes?.[pageNumber];

  const paperBg =
    paperTone === 'warm'
      ? '#F4EDE0'
      : paperTone === 'dim'
      ? '#D6D6E0'
      : '#F8FAFC';

  const gutterShadow =
    side === 'left'
      ? 'inset -18px 0 24px -14px rgba(15, 23, 42, 0.35)'
      : side === 'right'
      ? 'inset 18px 0 24px -14px rgba(15, 23, 42, 0.35)'
      : 'none';

  if (uploadedPageUrl) {
    return (
      <div
        className="relative w-full aspect-[3/4.35] overflow-hidden bg-black flex items-center justify-center border border-slate-900/20"
        style={{ boxShadow: gutterShadow }}
        data-testid={`manga-page-${pageNumber}`}
      >
        <img
          src={uploadedPageUrl}
          alt={`${manga.title}, página ${pageNumber}`}
          className="w-full h-full object-contain"
        />
        <span className="absolute bottom-2 right-2.5 px-2 py-0.5 rounded bg-black/75 text-white text-[11px] font-mono tabular-nums">
          {pageNumber}
        </span>
      </div>
    );
  }

  return (
    <div
      className="relative w-full aspect-[3/4.35] overflow-hidden select-none border border-slate-900/20 flex flex-col justify-between p-6 sm:p-8 text-slate-900"
      style={{
        backgroundColor: paperBg,
        boxShadow: gutterShadow,
      }}
      data-testid={`manga-page-${pageNumber}`}
    >
      {/* Top editorial running head */}
      <div className="flex items-center justify-between gap-3 text-[11px] font-medium text-slate-500 border-b border-slate-900/10 pb-2.5">
        <span className="truncate">{manga.title}</span>
        <span className="font-mono tabular-nums shrink-0">{manga.chapterLabel}</span>
      </div>

      {/* Center reading page & personal bookmark note */}
      <div className="my-auto space-y-4">
        <div className="text-center space-y-1">
          <p className="text-xs font-medium text-slate-500">Página actual</p>
          <p className="font-display text-4xl sm:text-5xl font-bold font-mono tabular-nums text-slate-900">
            {pageNumber}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            de {manga.totalPages}
          </p>
        </div>

        {noteForPage ? (
          <div className="rounded-xl bg-slate-900/5 border border-slate-900/10 p-3.5 text-left space-y-1">
            <p className="text-[11px] font-semibold text-slate-600">
              Tu nota en la página {pageNumber}
            </p>
            <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
              {noteForPage}
            </p>
          </div>
        ) : (
          <p className="text-xs text-slate-500 text-center max-w-[26ch] mx-auto leading-relaxed">
            Usa el botón Nota en la barra superior para guardar apuntes o importa páginas .cbz/.jpg en Mi Biblioteca.
          </p>
        )}
      </div>

      {/* Bottom page folio */}
      <div className="text-center text-xs font-mono tabular-nums font-bold text-slate-500 pt-2 border-t border-slate-900/10">
        {pageNumber}
      </div>
    </div>
  );
};

export const MangaPageCanvas: React.FC<{
  visiblePages: number[];
  manga: MangaSeries;
  settings: ReaderSettings;
}> = ({ visiblePages, manga, settings }) => {
  const isDouble = visiblePages.length === 2;

  return (
    <div
      className={`mx-auto transition-transform duration-200 ease-out ${
        isDouble ? 'max-w-[780px]' : 'max-w-[430px]'
      } w-full`}
    >
      <div
        className={`relative rounded-md overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.65)] border border-white/10 bg-[#0B0A12] ${
          isDouble ? 'grid grid-cols-2' : 'grid grid-cols-1'
        }`}
      >
        {visiblePages.map((pageNum, idx) => (
          <SingleMangaSheet
            key={pageNum}
            pageNumber={pageNum}
            manga={manga}
            paperTone={settings.paperTone}
            side={isDouble ? (idx === 0 ? 'left' : 'right') : 'single'}
          />
        ))}
        {isDouble && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-[3px] bg-slate-950/45"
          />
        )}
      </div>
    </div>
  );
};
