import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

interface ImageLightboxModalProps {
  images: string[];
  altTexts?: string[];
  initialIndex?: number;
  isOpen: boolean;
  onClose: () => void;
}

export const ImageLightboxModal: React.FC<ImageLightboxModalProps> = ({
  images,
  altTexts = [],
  initialIndex = 0,
  isOpen,
  onClose,
}) => {
  const [index, setIndex] = useState(initialIndex);

  useEffect(() => {
    setIndex(Math.min(Math.max(0, initialIndex), Math.max(0, images.length - 1)));
  }, [initialIndex, images.length, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && images.length > 1) {
        setIndex((cur) => (cur + 1) % images.length);
      }
      if (e.key === 'ArrowLeft' && images.length > 1) {
        setIndex((cur) => (cur - 1 + images.length) % images.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, images.length, onClose]);

  if (!isOpen || images.length === 0) return null;

  const currentSrc = images[index] ?? images[0];
  const currentAlt = altTexts[index]?.trim() || `Imagen ampliada ${index + 1}`;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Vista ampliada de imagen"
      onClick={onClose}
    >
      <div
        className="relative max-w-4xl w-full flex flex-col items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full flex items-center justify-between mb-3">
          {images.length > 1 ? (
            <span className="text-xs font-mono tabular-nums text-slate-300">
              {index + 1} / {images.length}
            </span>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar imagen ampliada"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative flex items-center justify-center w-full">
          {images.length > 1 && (
            <button
              type="button"
              onClick={() =>
                setIndex((cur) => (cur - 1 + images.length) % images.length)
              }
              aria-label="Imagen anterior"
              className="absolute left-2 z-10 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-black/65 text-white hover:bg-black/85 border border-white/15"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          <img
            src={currentSrc}
            alt={currentAlt}
            referrerPolicy="no-referrer"
            className="max-h-[78vh] w-auto max-w-full rounded-2xl object-contain border border-white/10"
          />

          {images.length > 1 && (
            <button
              type="button"
              onClick={() => setIndex((cur) => (cur + 1) % images.length)}
              aria-label="Imagen siguiente"
              className="absolute right-2 z-10 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-black/65 text-white hover:bg-black/85 border border-white/15"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>
        {altTexts[index]?.trim() && (
          <p className="mt-3 text-xs text-slate-200 text-center max-w-2xl bg-black/65 px-3.5 py-2 rounded-xl border border-white/10">
            {altTexts[index].trim()}
          </p>
        )}
      </div>
    </div>
  );
};
