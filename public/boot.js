/* Boot do head — roda antes do React (CSP script-src 'self' exige arquivo externo).
   0. aplica o tema salvo · 1. força HTTPS · 2. corrige deep-link do SPA · 3. guarda de instalação PWA */
(function () {
  var loc = window.location;

  // 0. Tema (claro/escuro) antes do primeiro paint — sem valor salvo = escuro
  try {
    var tema = localStorage.getItem('tema');
    if (tema === 'claro' || tema === 'escuro') {
      document.documentElement.dataset.tema = tema;
    }
  } catch (e) {}

  // 1. Força HTTPS (GitHub Pages já redireciona na maior parte das vezes;
  //    isto cobre o caso raro de servir http:// puro). Local dev fica de fora.
  if (
    loc.protocol === 'http:' &&
    loc.hostname !== 'localhost' &&
    loc.hostname !== '127.0.0.1'
  ) {
    loc.replace('https://' + loc.host + loc.pathname + loc.search + loc.hash);
    return;
  }

  // 2. SPA no GitHub Pages: rotas deep-link chegam via 404.html como /?/rota;
  //    devolve a URL real antes do React bootar
  if (loc.search.charAt(1) === '/') {
    var decoded = loc.search
      .slice(1)
      .split('&')
      .map(function (s) {
        return s.replace(/~and~/g, '&');
      })
      .join('?');
    var segs = loc.pathname.split('/').filter(Boolean);
    var base = segs[0] === 'texasbarbearia' ? '/' + segs[0] : '';
    // decoded já começa com '/' — não adicionar mais uma barra
    window.history.replaceState(null, null, base + decoded + loc.hash);
  }

  // 3. Guarda de instalação PWA (usada pelo botão "Instalar app")
  window.__texasInstall = {
    deferredPrompt: null,
    canPrompt: function () {
      return !!window.__texasInstall.deferredPrompt;
    },
  };
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    window.__texasInstall.deferredPrompt = e;
    window.dispatchEvent(new Event('texas-install-available'));
  });
  window.addEventListener('appinstalled', function () {
    window.__texasInstall.deferredPrompt = null;
    window.dispatchEvent(new Event('texas-installed'));
  });
})();
