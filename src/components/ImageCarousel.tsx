import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff } from 'lucide-react';
import type { PostSpoilerConfig } from '../types/zanderhub';

interface ImageCarouselProps {
  images: string[];
  altTexts?: string[];
  authorName: string;
  spoiler?: PostSpoilerConfig;
  onOpenLightbox: (index: number) => void;
}

export const ImageCarousel: React.FC<ImageCarouselProps> = ({
  images,
  altTexts = [],
  authorName,
  spoiler,
  onOpenLightbox,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [imageSpoilerRevealed, setImageSpoilerRevealed] = useState(false);
  const [showAltIndex, setShowAltIndex] = useState<number | null>(null);

  if (images.length === 0) return null;

  const safeIndex = Math.min(activeIndex, images.length - 1);
  const currentSrc = images[safeIndex];
  const currentAlt =
    altTexts[safeIndex]?.trim() ||
    `Imagen ${safeIndex + 1} de ${images.length} publicada por ${authorName}`;
  const hasExplicitAlt = Boolean(altTexts[safeIndex]?.trim());
  const isBlurred =
    Boolean(spoiler?.enabled && spoiler?.hideImages !== false) &&
    !imageSpoilerRevealed;

  return (
    <div className="space-y-1.5">
      <div className="relative rounded-xl overflow-hidden border border-white/10 bg-[#0E0D16]">
        <button
          type="button"
          disabled={isBlurred}
          onClick={() => onOpenLightbox(safeIndex)}
          aria-label={
            isBlurred
              ? 'Imagen oculta por spoiler'
              : `Ampliar imagen ${safeIndex + 1} de ${images.length} de ${authorName}`
          }
          className="w-full block focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
        >
          <img
            src={currentSrc}
            alt={currentAlt}
            loading="lazy"
            referrerPolicy="no-referrer"
            className={`w-full max-h-[460px] object-cover transition-all duration-300 ${
              isBlurred ? 'blur-xl scale-105 opacity-45' : ''
            }`}
          />
        </button>

        {isBlurred && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-black/45 gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <EyeOff className="w-4 h-4" />
              <span>
                {spoiler?.warningLabel?.trim()
                  ? `Contiene spoilers · ${spoiler.warningLabel}`
                  : 'Imagen oculta por spoiler'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setImageSpoilerRevealed(true)}
              className="min-h-[42px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-lg transition-colors"
            >
              <Eye className="w-4 h-4" />
              <span>Mostrar imagen</span>
            </button>
          </div>
        )}

        {!isBlurred && images.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIndex(
                  (cur) => (cur - 1 + images.length) % images.length
                );
              }}
              aria-label="Imagen anterior del carrusel"
              className="absolute left-2 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-black/70 text-white hover:bg-black/90 border border-white/15 transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIndex((cur) => (cur + 1) % images.length);
              }}
              aria-label="Siguiente imagen del carrusel"
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-black/70 text-white hover:bg-black/90 border border-white/15 transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-black/75 text-white text-[11px] font-mono tabular-nums border border-white/10">
              {safeIndex + 1}/{images.length}
            </span>
          </>
        )}

        {!isBlurred && hasExplicitAlt && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowAltIndex((cur) => (cur === safeIndex ? null : safeIndex));
            }}
            aria-expanded={showAltIndex === safeIndex}
            aria-label="Ver texto alternativo de la imagen"
            className="absolute bottom-2.5 left-2.5 min-h-[30px] px-2.5 rounded-lg bg-black/80 hover:bg-black text-white text-[11px] font-bold tracking-wide border border-white/15"
          >
            ALT
          </button>
        )}
      </div>

      {showAltIndex === safeIndex && hasExplicitAlt && !isBlurred && (
        <p className="text-xs text-slate-300 bg-[#0E0D16] border border-[#2E2A48] rounded-xl px-3 py-2">
          <span className="font-semibold text-[#C084FC]">Descripción: </span>
          {altTexts[safeIndex]}
        </p>
      )}

      {images.length > 1 && (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1.5">
            {images.map((_, idx) => {
              const active = idx === safeIndex;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Ver imagen ${idx + 1} de ${images.length}`}
                  aria-pressed={active}
                  className={`h-2 rounded-sm transition-all ${
                    active
                      ? 'w-5 bg-[#7C3AED]'
                      : 'w-2 bg-white/25 hover:bg-white/45'
                  }`}
                />
              );
            })}
          </div>
          {spoiler?.enabled && spoiler?.hideImages !== false && imageSpoilerRevealed && (
            <button
              type="button"
              onClick={() => setImageSpoilerRevealed(false)}
              className="text-[11px] text-slate-400 hover:text-white underline"
            >
              Ocultar imágenes
            </button>
          )}
        </div>
      )}
    </div>
  );
};
