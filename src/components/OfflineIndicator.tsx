import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-4 left-4 right-4 sm:right-auto z-50 flex items-center gap-2 rounded-xl bg-[#151422] border border-amber-400/40 px-3.5 py-2.5 text-xs font-semibold text-amber-200 shadow-2xl"
    >
      <WifiOff className="w-4 h-4 text-amber-300 shrink-0" />
      <span>Sin conexión — Mostrando datos guardados.</span>
    </div>
  );
};
