import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './lib/auth';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);

// Registra o service worker do PWA — caminho relativo ao base do Vite,
// assim funciona tanto na subpasta do GitHub Pages quanto na raiz do domínio
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .catch((e) => console.warn('SW falhou:', e));
  });
}

// Mantém a tela de carregamento animada no mínimo 6s (animação de abertura);
// se o React demorar mais que isso, sai assim que pintar
requestAnimationFrame(() => {
  const boot = document.getElementById('boot');
  if (!boot) return;
  const espera = Math.max(0, 6000 - performance.now());
  setTimeout(() => {
    boot.style.opacity = '0';
    setTimeout(() => boot.remove(), 600);
  }, espera);
});
