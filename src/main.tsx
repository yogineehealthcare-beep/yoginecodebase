import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Clean up any legacy service workers and stale CacheStorage entries without clearing customer localStorage/cart.
if (typeof window !== 'undefined') {
  if ('serviceWorker' in navigator) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
  }
  if ('caches' in window) {
    void caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .catch(() => {});
  }
  // Recover once if browser holds stale chunk references right after deployment.
  window.addEventListener('vite:preloadError', () => {
    const guardKey = 'yh_chunk_reload_at';
    const last = Number(sessionStorage.getItem(guardKey) || '0');
    if (Date.now() - last > 30_000) {
      sessionStorage.setItem(guardKey, String(Date.now()));
      window.location.reload();
    }
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
