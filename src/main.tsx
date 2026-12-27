import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

registerSW({ immediate: true });

const App = lazy(() => import('./App.tsx'));
const ModerationPortalApp = lazy(
  () => import('./moderation-app/ModerationPortalApp.tsx')
);

function isStandaloneModerationRoute(): boolean {
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  return (
    path === '/moderacion' ||
    path === '/moderacion.html' ||
    path === '/admin' ||
    hash.startsWith('#/moderacion') ||
    params.get('portal') === 'moderacion'
  );
}

const showModerationPortal = isStandaloneModerationRoute();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#09090F] text-slate-100 flex items-center justify-center p-6 text-sm">
          Cargando...
        </div>
      }
    >
      {showModerationPortal ? <ModerationPortalApp /> : <App />}
    </Suspense>
  </ErrorBoundary>
);
