import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LanguageProvider } from './utils/i18n';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisterError() {
      // Service worker registration skipped in restricted preview contexts.
    },
  });
}

// Keyboard khula hai ya nahi, ye screen ki bachi hui height se pata karte hain.
// Sirf cursor box me hone se menu nahi chhupta.
const viewport = window.visualViewport;
if (viewport) {
  let width = viewport.width;
  let fullHeight = viewport.height;
  viewport.addEventListener('resize', () => {
    if (viewport.width !== width) {
      // phone ghumaya gaya
      width = viewport.width;
      fullHeight = viewport.height;
    }
    fullHeight = Math.max(fullHeight, viewport.height);
    const typing = document.activeElement?.matches('input, textarea') ?? false;
    document.body.classList.toggle('kb-open', typing && fullHeight - viewport.height > 150);
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <LanguageProvider>
      <App />
    </LanguageProvider>
  </ErrorBoundary>
);
