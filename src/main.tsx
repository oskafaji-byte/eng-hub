import './components/InstallApp';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { PeriodChooser } from './components/PeriodChooser';
import { choosePeriod, savedPeriod, type Period } from './lib/period';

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
async function enter(period: Period) {
  choosePeriod(period);
  const { default: App } = await import('./App');
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

const saved = savedPeriod();
if (saved) {
  void enter(saved).catch(() => {
    root.render(
      <button className="btn" onClick={() => location.reload()}>
        تعذّر الفتح، أعد المحاولة · Retry
      </button>,
    );
  });
} else {
  root.render(<PeriodChooser enter={enter} />);
}

try { localStorage.removeItem('enghub_gemini_api_key_v1') } catch { /* Storage disabled */ }
