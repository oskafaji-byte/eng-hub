import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { PeriodChooser } from './components/PeriodChooser';
import { choosePeriod } from './lib/period';

window.addEventListener('vite:preloadError', () => {
  window.location.reload();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    if (import.meta.env.DEV) {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((r) => void r.unregister());
      });
    } else {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Service worker registration optional
      });
    }
  });
}

const root = createRoot(document.getElementById('root')!);
root.render(
  <PeriodChooser
    enter={async (period) => {
      choosePeriod(period);
      const { default: App } = await import('./App');
      root.render(
        <StrictMode>
          <App />
        </StrictMode>,
      );
    }}
  />,
);
