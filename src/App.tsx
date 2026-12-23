import { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation, NavLink } from 'react-router-dom';
import { Scissors, CalendarDays, Ticket, Star, type LucideIcon } from 'lucide-react';
import { useAuth } from './lib/auth';
import { startSync } from './lib/sync';
import { InstallButton } from './components/InstallButton';
import { AvisoCliente } from './components/AvisoCliente';
import { asset } from './lib/asset';

import Vitrine from './pages/Vitrine';
import Agendar from './pages/Agendar';
import MeusHorarios from './pages/MeusHorarios';
import Planos from './pages/Planos';
import Login from './pages/Login';

import AdminLogin from './pages/admin/AdminLogin';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminClientes from './pages/admin/AdminClientes';
import AdminCaixa from './pages/admin/AdminCaixa';
import AdminServicos from './pages/admin/AdminServicos';
import AdminPlanos from './pages/admin/AdminPlanos';
import AdminPagamentos from './pages/admin/AdminPagamentos';
import AdminAgenda from './pages/admin/AdminAgenda';
import AdminEstoque from './pages/admin/AdminEstoque';
import AdminConfig from './pages/admin/AdminConfig';

/** Guarda de rota /admin/* — só role admin (com Firebase) */
function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, role, loading, demo, signInGoogle } = useAuth();
  if (loading) return <div className="container center" style={{ padding: 60 }}>Carregando…</div>;

  // Modo demo (sem .env): libera o painel só em DEV pra poder cadastrar
  // dados (localStorage). Em produção as rotas admin exigem login de verdade.
  if (demo && import.meta.env.DEV) {
    return (
      <>
        <div className="demo-banner">
          Modo demo — dados só neste navegador. Configure o Firebase pra valer.
        </div>
        {children}
      </>
    );
  }

  if (!user) return <AdminLogin onSignIn={signInGoogle} />;
  if (role !== 'admin') {
    return (
      <div className="container center" style={{ padding: 40 }}>
        <div className="card">
          <h2>Sem permissão</h2>
          <p className="muted">Esta conta não é admin da Texas Barbearia.</p>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

function TabBar() {
  const tabs: { to: string; ico: LucideIcon; label: string }[] = [
    { to: '/', ico: Scissors, label: 'Início' },
    { to: '/agendar', ico: CalendarDays, label: 'Agendar' },
    { to: '/meus-horarios', ico: Ticket, label: 'Horários' },
    { to: '/planos', ico: Star, label: 'Planos' },
  ];
  return (
    <nav className="tabbar">
      {tabs.map((t) => (
        /* NavLink aplica o basename do Vite sozinho (senão 404 fora da raiz)
           e cuida do is-active em qualquer profundidade */
        <NavLink
          key={t.to}
          to={t.to}
          end={t.to === '/'}
          className={({ isActive }) => (isActive ? 'is-active' : '')}
        >
          <span className="ico">
            <t.ico size={20} strokeWidth={2} />
          </span>
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}

export default function App() {
  const { demo } = useAuth();
  const { pathname } = useLocation();
  const isAdmin = pathname.startsWith('/admin');

  // Sincronização com o Firestore (idempotente; só roda com .env configurado)
  useEffect(() => {
    startSync();
  }, []);

  return (
    <>
      {demo && <div className="demo-banner">Modo demo — Firebase ainda não configurado (.env)</div>}
      {!isAdmin && (
        <div
          aria-hidden
          className="bg-fundo"
          style={{
            backgroundImage:
              `linear-gradient(rgba(10,10,10,0.86), rgba(10,10,10,0.94)), ` +
              `url(${asset('img/bg-premium.jpg')})`,
          }}
        />
      )}
      <Routes>
        <Route path="/" element={<Vitrine />} />
        <Route path="/agendar" element={<Agendar />} />
        <Route path="/meus-horarios" element={<MeusHorarios />} />
        <Route path="/planos" element={<Planos />} />
        <Route path="/login" element={<Login />} />

        <Route path="/admin" element={<RequireAdmin><AdminDashboard /></RequireAdmin>} />
        <Route path="/admin/clientes" element={<RequireAdmin><AdminClientes /></RequireAdmin>} />
        <Route path="/admin/caixa" element={<RequireAdmin><AdminCaixa /></RequireAdmin>} />
        <Route path="/admin/agenda" element={<RequireAdmin><AdminAgenda /></RequireAdmin>} />
        <Route path="/admin/servicos" element={<RequireAdmin><AdminServicos /></RequireAdmin>} />
        <Route path="/admin/planos" element={<RequireAdmin><AdminPlanos /></RequireAdmin>} />
        <Route path="/admin/pagamentos" element={<RequireAdmin><AdminPagamentos /></RequireAdmin>} />
        <Route path="/admin/estoque" element={<RequireAdmin><AdminEstoque /></RequireAdmin>} />
        <Route path="/admin/config" element={<RequireAdmin><AdminConfig /></RequireAdmin>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {!isAdmin && <TabBar />}
      {!isAdmin && <InstallButton />}
      {!isAdmin && <AvisoCliente />}
    </>
  );
}
