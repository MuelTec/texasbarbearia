import { Link } from 'react-router-dom';
import { Ticket, Hourglass } from 'lucide-react';
import { AppBar } from '../components/AppBar';
import { lerIds } from '../components/AvisoCliente';
import { useAuth } from '../lib/auth';
import { useStore, metaStatus, fmtBRL, type Agendamento } from '../lib/store';
import { quando } from '../lib/notify';

/**
 * Histórico do cliente: casa por email da conta Google ou pelos ids
 * feitos neste aparelho (mesma fonte do aviso de 10 min).
 */
export default function MeusHorarios() {
  const { user, demo, signInGoogle, logout } = useAuth();
  const [{ agendamentos }] = useStore();

  const meuEmail = user?.email?.trim().toLowerCase();
  const ids = new Set(lerIds());
  const meus = agendamentos.filter((a) => {
    const naEsteAparelho = ids.has(a.id);
    const porEmail =
      !!meuEmail && (a.email ?? '').trim().toLowerCase() === meuEmail;
    return naEsteAparelho || porEmail;
  });

  const agora = Date.now();
  const futuros = meus
    .filter(
      (a) => new Date(a.inicio).getTime() >= agora && a.status !== 'cancelado'
    )
    .sort((a, b) => +new Date(a.inicio) - +new Date(b.inicio));
  const historico = meus
    .filter((a) => !futuros.includes(a))
    .sort((a, b) => +new Date(b.inicio) - +new Date(a.inicio));

  const linha = (a: Agendamento) => {
    const m = metaStatus(a.status);
    return (
      <div className="card mb" key={a.id}>
        <div className="info-row">
          <span className="info-row__k">{quando(a.inicio)}</span>
          <span className="info-row__v">{fmtBRL(a.preco)}</span>
        </div>
        <div className="info-row">
          <span className="info-row__k" style={{ color: 'var(--ink)' }}>
            {a.servicoNome}
          </span>
          <span className={m.cls}>{m.label}</span>
        </div>
      </div>
    );
  };

  return (
    <>
      <AppBar />
      <main className="container">
        <h1 style={{ fontSize: 25, margin: '24px 0 4px' }}>Meus horários</h1>

        {user ? (
          <>
            <div className="card mb">
              <div className="info-row">
                <span className="info-row__k">Conta</span>
                <span className="info-row__v">{user.email}</span>
              </div>
              <button className="btn btn--ghost mt" onClick={logout}>
                Sair
              </button>
            </div>

            <h2 style={{ fontSize: 19, margin: '20px 0 8px' }}>
              Próximos agendamentos
            </h2>
            {futuros.length ? (
              futuros.map(linha)
            ) : (
              <div className="card center muted">
                <Hourglass size={14} style={{ verticalAlign: '-2px' }} /> Nenhum
                agendamento futuro — <Link to="/agendar">agende um horário</Link>
              </div>
            )}

            <h2 style={{ fontSize: 19, margin: '20px 0 8px' }}>Histórico</h2>
            {historico.length ? (
              historico.map(linha)
            ) : (
              <div className="card center muted">
                Seus agendamentos antigos aparecem aqui.
              </div>
            )}
          </>
        ) : (
          <>
            <p className="muted mb">
              Entre com Google para ver seu histórico, ou use o link enviado na
              confirmação do seu agendamento.
            </p>
            <button
              className="btn mb"
              disabled={demo}
              onClick={signInGoogle}
              style={{ background: '#fff' }}
            >
              G · Entrar com Google
            </button>
            {demo && (
              <p className="muted center" style={{ fontSize: 15 }}>
                Login disponível depois do setup do Firebase
              </p>
            )}
            <div className="card center muted mt">
              <Ticket size={14} style={{ verticalAlign: '-2px' }} /> Tem um
              link de agendamento? Cole aqui (Fase 1 — token por WhatsApp)
            </div>
            <Link to="/agendar" className="btn btn--ghost mt">
              Agendar sem conta
            </Link>
          </>
        )}
      </main>
    </>
  );
}
