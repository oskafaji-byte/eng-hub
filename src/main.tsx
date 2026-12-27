import './components/InstallApp';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { PeriodChooser } from './components/PeriodChooser';
import { choosePeriod, savedPeriod, type Period } from './lib/period';

try {
  if (localStorage.getItem('enghub_dark') === 'true') document.documentElement.dataset.theme='dark'
} catch { /* Storage unavailable */ }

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

for(const key of ['enghub_local_state_v1','evening:enghub_local_state_v1']){
  try{
    const cached=JSON.parse(localStorage.getItem(key)||'null')
    if(cached?.inviteCodes?.length) localStorage.setItem(key,JSON.stringify({...cached,inviteCodes:[]}))
  }catch{ /* unavailable storage */ }
}
