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
// if ('serviceWorker' in navigator) {
//   window.addEventListener('load', () => {
//     navigator.serviceWorker
//       .register(`${import.meta.env.BASE_URL}sw.js`)
//       .catch((e) => console.warn('SW falhou:', e));
//   });
// }

// Remove o boot screen quando o React pinta a primeira vez
requestAnimationFrame(() => {
  const boot = document.getElementById('boot');
  if (boot) {
    boot.style.opacity = '0';
    setTimeout(() => boot.remove(), 450);
  }
});
