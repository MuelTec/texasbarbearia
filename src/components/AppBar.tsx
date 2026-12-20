import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { asset } from '../lib/asset';
import { useAuth } from '../lib/auth';

/**
 * Cabeçalho com logo + nome.
 * Efeito Reveal: a barra some quando você rola pra baixo e
 * volta (revela) assim que você rola pra cima — perto do topo
 * ela sempre fica visível.
 */
export function AppBar() {
  const ref = useRef<HTMLElement>(null);
  const { role, demo } = useAuth();
  // Só admin vê a entrada do painel (no modo demo, libera pra poder testar)
  const verPainel = demo || role === 'admin';

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // acessibilidade: quem prefere menos animação fica sem o efeito
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let last = window.scrollY;
    let escondida = false;

    const aplicar = (esconder: boolean) => {
      if (esconder === escondida) return;
      escondida = esconder;
      el.classList.toggle('appbar--hidden', esconder);
    };

    const onScroll = () => {
      const y = window.scrollY;
      if (y <= 48) aplicar(false); // perto do topo: sempre revelada
      else if (y > last + 6) aplicar(true); // rolando pra baixo: esconde
      else if (y < last - 6) aplicar(false); // rolando pra cima: revela
      last = y;
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className="appbar" ref={ref}>
      <div className="appbar__inner">
        <Link to="/" className="brand">
          <img src={asset('logo.jpg')} alt="Texas Barbearia" />
          <span className="brand__name">
            Texas
            <small>Barbearia</small>
          </span>
        </Link>
        {verPainel && (
          <Link to="/admin" className="btn btn--ghost btn--sm">
            Painel
          </Link>
        )}
      </div>
    </header>
  );
}
