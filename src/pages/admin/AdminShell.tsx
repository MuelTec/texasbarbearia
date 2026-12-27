import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  Wallet,
  Scissors,
  Star,
  CreditCard,
  Settings,
  MessageCircle,
  Bell,
  Boxes,
  Menu,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { asset } from '../../lib/asset';
import { useStore } from '../../lib/store';
import { ThemeToggle } from '../../components/ThemeToggle';
import {
  aoChegarAgendamento,
  avisarNovoAgendamento,
  vigiarAgendamentos,
  zapLink,
  quando,
  type AvisoAgendamento,
} from '../../lib/notify';

const TABS: { to: string; label: string; end?: boolean; ico: LucideIcon }[] = [
  { to: '/admin', label: 'Dashboard', end: true, ico: LayoutDashboard },
  { to: '/admin/agenda', label: 'Agenda', ico: CalendarDays },
  { to: '/admin/clientes', label: 'Clientes', ico: Users },
  { to: '/admin/caixa', label: 'Caixa', ico: Wallet },
  { to: '/admin/estoque', label: 'Estoque', ico: Boxes },
  { to: '/admin/servicos', label: 'Serviços', ico: Scissors },
  { to: '/admin/planos', label: 'Planos', ico: Star },
  { to: '/admin/pagamentos', label: 'Pagamentos', ico: CreditCard },
  { to: '/admin/config', label: 'Config', ico: Settings },
];

/**
 * Shell do painel: topbar fixa + drawer lateral (todos os tamanhos de tela).
 * - Topbar fina com hambúrguer, logo, tema e sair.
 * - Drawer desliza da esquerda com backdrop; fecha no toque no fundo, no X
 *   ou ao navegar. `prefers-reduced-motion` desliga as transições no CSS.
 */
export function AdminShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [data] = useStore();
  const [menu, setMenu] = useState(false);

  /* ---------- avisos de novo agendamento ---------- */
  const [avisos, setAvisos] = useState<AvisoAgendamento[]>([]);

  useEffect(() => {
    // permissão pra notificação do navegador (1 vez; se negar, o toast cobre)
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    const off = aoChegarAgendamento((a) => {
      setAvisos((v) => [...v.filter((x) => x.id !== a.id), a]);
      // some sozinho depois de 30s
      window.setTimeout(() => {
        setAvisos((v) => v.filter((x) => x.id !== a.id));
      }, 30_000);
    });
    return off;
  }, []);

  /* ---------- lembretes de horário: 10 min antes e na hora ---------- */
  useEffect(() => {
    const ativos = data.agendamentos.filter(
      (a) =>
        a.status === 'pendente' ||
        a.status === 'confirmado' ||
        a.status === 'editada'
    );
    return vigiarAgendamentos('admin', ativos, (tipo, a) =>
      avisarNovoAgendamento({ ...a, tipo })
    );
  }, [data.agendamentos]);

  const fecharAviso = (id: string) =>
    setAvisos((v) => v.filter((x) => x.id !== id));

  const msgZap = (a: AvisoAgendamento) =>
    `Olá! Novo agendamento na Texas Barbearia: ${a.nome} — ${a.servicoNome} em ${quando(a.inicio)}.`;

  /* ---------- drawer aberto: trava a rolagem do fundo ---------- */
  useEffect(() => {
    document.body.style.overflow = menu ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [menu]);

  const sair = async () => {
    await logout();
    nav('/');
  };

  const item = (t: (typeof TABS)[number]) => (
    <NavLink
      key={t.to}
      to={t.to}
      end={t.end}
      title={t.label}
      onClick={() => setMenu(false)}
      className={({ isActive }) => (isActive ? 'is-active' : undefined)}
    >
      <span className="admin-ico">
        <t.ico size={20} strokeWidth={2} />
      </span>
      <span className="admin-side__label">{t.label}</span>
    </NavLink>
  );

  return (
    <div className="admin-layout">
      {/* ---- Topbar ---- */}
      <header className="topbar">
        <button
          type="button"
          className="topbar__ico"
          aria-label="Abrir menu"
          aria-expanded={menu}
          onClick={() => setMenu(true)}
        >
          <Menu size={22} />
        </button>
        <button
          type="button"
          className="topbar__brand"
          aria-label="Ir para a vitrine"
          title="Voltar pra vitrine"
          onClick={() => nav('/')}
        >
          <img src={asset('logo.jpg')} alt="" />
          <span>
            Texas
            <small>Barbearia</small>
          </span>
        </button>
        <div className="topbar__spacer" />
        <ThemeToggle />
        <button className="btn btn--ghost btn--sm" onClick={sair}>
          Sair
        </button>
      </header>

      {/* ---- Drawer (todos os tamanhos de tela) ---- */}
      <div
        className={`drawer-backdrop ${menu ? 'is-on' : ''}`}
        onClick={() => setMenu(false)}
        aria-hidden="true"
      />
      <aside
        className={`drawer ${menu ? 'is-open' : ''}`}
        aria-label="Menu do painel"
        aria-hidden={!menu}
      >
        <div className="drawer__head">
          <button
            type="button"
            className="admin-side__brand"
            aria-label="Ir para a vitrine"
            onClick={() => {
              setMenu(false);
              nav('/');
            }}
          >
            <img src={asset('logo.jpg')} alt="" />
            <span>
              Painel
              <small>Texas Barbearia</small>
            </span>
          </button>
          <button
            type="button"
            className="topbar__ico"
            aria-label="Fechar menu"
            onClick={() => setMenu(false)}
          >
            <X size={20} />
          </button>
        </div>

        <nav className="admin-side__nav">{TABS.map(item)}</nav>

        <div className="admin-side__foot">
          {user && <div className="admin-side__mail">{user.email}</div>}
          <button className="btn btn--ghost btn--sm" onClick={sair}>
            Sair
          </button>
        </div>
      </aside>

      <div className="container container--wide">
        <h1 style={{ fontSize: 25, margin: '14px 0 4px' }}>{title}</h1>
        {user && (
          <p className="muted admin-mail" style={{ fontSize: 15, marginTop: 0 }}>
            {user.email}
          </p>
        )}

        {children}
      </div>

      {/* ---- Aviso de novo agendamento (canto inferior) ---- */}
      {avisos.length > 0 && (
        <div className="aviso-stack" role="status" aria-live="polite">
          {avisos.map((a) => {
            const zap = zapLink(data.config.whatsProf, msgZap(a));
            return (
              <div className="aviso" key={a.id}>
                <span className="aviso__ico">
                  <Bell size={16} />
                </span>
                <div className="aviso__corpo">
                  <b>
                    {a.tipo === 'lembrete'
                      ? 'Faltam 10 minutos'
                      : a.tipo === 'hora'
                      ? 'Hora do agendamento'
                      : 'Novo agendamento'}
                  </b>
                  <span>
                    {a.nome} · {a.servicoNome} · {quando(a.inicio)}
                  </span>
                  <div className="aviso__acoes">
                    {zap && (!a.tipo || a.tipo === 'novo') && (
                      <a
                        className="btn btn--sm"
                        href={zap}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <MessageCircle size={14} /> Avisar no WhatsApp
                      </a>
                    )}
                    <button
                      className="btn btn--ghost btn--sm"
                      onClick={() => {
                        fecharAviso(a.id);
                        nav('/admin/agenda');
                      }}
                    >
                      Ver agenda
                    </button>
                  </div>
                </div>
                <button
                  className="aviso__x"
                  onClick={() => fecharAviso(a.id)}
                  aria-label="Fechar aviso"
                >
                  <X size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
