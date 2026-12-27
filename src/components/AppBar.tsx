import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { asset } from '../lib/asset';
import { useAuth } from '../lib/auth';
import { ThemeToggle } from './ThemeToggle';

/**
 * Cabeçalho com logo + nome.
 * Efeito Reveal: a barra some quando você rola pra baixo e
 * volta (revela) assim que você rola pra cima — perto do topo
 * ela sempre fica visível.
 */
export function AppBar() {
  const { role, demo } = useAuth();
  // Só admin vê a entrada do painel (no modo demo, libera pra poder testar)
  const verPainel = demo || role === 'admin';

  return (
    <header className="appbar">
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
        <ThemeToggle />
      </div>
    </header>
  );
}
