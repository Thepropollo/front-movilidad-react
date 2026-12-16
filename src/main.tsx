import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import './styles/institutional.css';
import App from './App.tsx';

// Tras un deploy, una pestaña abierta pide chunks que ya no existen: recarga una vez para traer la versión nueva.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('chunk-reload-at') || 0);
  if (Date.now() - last < 10_000) return; // ya se recargó hace poco: deja ver el error en vez de entrar en bucle
  event.preventDefault();
  sessionStorage.setItem('chunk-reload-at', String(Date.now()));
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
