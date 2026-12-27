import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';

/**
 * Alterna entre tema claro/escuro do site inteiro.
 * A escolha é salva em localStorage e aplicada pelo boot.js
 * antes do primeiro paint (sem flash).
 */
export function ThemeToggle() {
  const [claro, setClaro] = useState(
    () => document.documentElement.dataset.tema === 'claro'
  );

  const alternar = () => {
    const novo = !claro;
    document.documentElement.dataset.tema = novo ? 'claro' : 'escuro';
    try {
      localStorage.setItem('tema', novo ? 'claro' : 'escuro');
    } catch (e) {}
    setClaro(novo);
  };

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={alternar}
      aria-label={claro ? 'Ativar tema escuro' : 'Ativar tema claro'}
      title={claro ? 'Modo escuro' : 'Modo claro'}
    >
      {claro ? <Moon size={18} /> : <Sun size={18} />}
    </button>
  );
}
