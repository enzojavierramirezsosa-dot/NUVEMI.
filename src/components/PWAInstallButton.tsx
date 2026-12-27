import React, { useEffect, useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'button' | 'full';
  showFallbackGuide?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'button',
  showFallbackGuide = false,
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } =
    usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (!guideOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGuideOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [guideOpen]);

  if (isInstalled) {
    return null;
  }

  const canShowButton = isInstallable || isIOS || showFallbackGuide;
  if (!canShowButton) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setGuideOpen(true);
  };

  const label =
    variant === 'compact'
      ? 'Instalar'
      : isAndroid
      ? 'Instalar en Android'
      : isIOS
      ? 'Instalar en iPhone'
      : 'Instalar app';

  const buttonClass =
    variant === 'compact'
      ? 'min-h-[38px] px-3 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0'
      : variant === 'full'
      ? 'w-full min-h-[44px] px-4 rounded-xl bg-[#1F1D33] hover:bg-[#7C3AED] border border-[#2E2A48] hover:border-[#A855F7]/60 text-slate-100 hover:text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap'
      : 'min-h-[40px] px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0';

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClass}>
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </button>

      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          onClick={() => setGuideOpen(false)}
        >
          <div
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#151422] border border-[#2E2A48] p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-6 space-y-4 shadow-2xl text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#A855F7]/15 border border-[#A855F7]/30 flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4 text-[#C084FC]" />
                </div>
                <div>
                  <h3
                    id="pwa-install-guide-title"
                    className="text-sm font-bold text-white"
                  >
                    Instalar Nuvemi
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Úsala a pantalla completa como app
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Cerrar instrucciones de instalación"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2 text-xs text-slate-300 leading-relaxed list-decimal pl-5">
                <li>
                  Toca el botón <strong className="text-white">Compartir</strong>{' '}
                  en la barra inferior de Safari.
                </li>
                <li>
                  Desplázate hacia abajo y selecciona{' '}
                  <strong className="text-white">
                    Añadir a la pantalla de inicio
                  </strong>
                  .
                </li>
                <li>
                  Confirma tocando <strong className="text-white">Añadir</strong>.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2 text-xs text-slate-300 leading-relaxed list-decimal pl-5">
                <li>
                  Abre el menú de tu navegador Android (
                  <strong className="text-white">⋮</strong> en Chrome o Edge).
                </li>
                <li>
                  Toca{' '}
                  <strong className="text-white">Instalar aplicación</strong> o{' '}
                  <strong className="text-white">
                    Añadir a la pantalla principal
                  </strong>
                  .
                </li>
                <li>
                  Nuvemi aparecerá con su ícono en tu inicio y se abrirá a
                  pantalla completa.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="w-full min-h-[42px] rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-xs font-bold transition-colors"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
