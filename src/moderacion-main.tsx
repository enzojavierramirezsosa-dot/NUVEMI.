import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import ModerationPortalApp from './moderation-app/ModerationPortalApp.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <ModerationPortalApp />
  </ErrorBoundary>
);
