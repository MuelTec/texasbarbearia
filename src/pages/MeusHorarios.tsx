import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ticket, Hourglass, CalendarClock, XCircle } from 'lucide-react';
import { AppBar } from '../components/AppBar';
import { lerIds } from '../components/AvisoCliente';
import { useAuth } from '../lib/auth';
import { useStore, metaStatus, fmtBRL, type Agendamento } from '../lib/store';
import { horariosDoDia } from '../lib/slots';
import { quando, zapLink } from '../lib/notify';

/**
 * Histórico do cliente: casa por email da conta Google ou pelos ids
 * feitos neste aparelho (mesma fonte do aviso de 10 min).
 * Daqui o cliente cancela ou remarca o próprio horário (política da casa).
 */
export default function MeusHorarios() {
  const { user, demo, signInGoogle, logout } = useAuth();
  const [{ agendamentos, servicos, config, slots: ocupRemote }, update] = useStore();
  const [remId, setRemId] = useState<string | null>(null);
  const [remData, setRemData] = useState('');
  const [remHora, setRemHora] = useState<string | null>(null);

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

  /* ---------- política de cancelamento (§5.5) ---------- */
  const janela = config.janelaCancelamento;
  const podeCancelar = (a: Agendamento) => {
    if (janela === 'livre') return true;
    if (janela === 'nenhuma') return false;
    const horas = Number(janela) || 0;
    return (new Date(a.inicio).getTime() - Date.now()) / 3600000 >= horas;
  };

  const cancelar = (a: Agendamento) => {
    if (!window.confirm(`Cancelar ${a.servicoNome} em ${quando(a.inicio)}?`))
      return;
    update((d) => ({
      ...d,
      agendamentos: d.agendamentos.map((x) =>
        x.id === a.id ? { ...x, status: 'cancelado' as const } : x
      ),
    }));
    setRemId(null);
  };

  /* ---------- remarcar (mesma disponibilidade do /agendar) ---------- */
  const agRem = futuros.find((a) => a.id === remId) ?? null;
  const durRem = servicos.find((s) => s.id === agRem?.servicoId)?.duracaoMin ?? 30;
  // ocupação: slots do remoto + os agendamentos locais ainda sem eco
  const ocupados = useMemo(() => {
    const ack = new Set(ocupRemote.map((o) => o.id));
    return [...ocupRemote, ...agendamentos.filter((a) => !ack.has(a.id))];
  }, [agendamentos, ocupRemote]);
  const slotsRem = useMemo(
    () =>
      remData && agRem
        ? horariosDoDia(new Date(`${remData}T00:00:00`), durRem, ocupados, config)
        : [],
    [remData, agRem, durRem, ocupados, config]
  );

  const abrirRemarc = (a: Agendamento) => {
    if (remId === a.id) {
      setRemId(null);
      return;
    }
    setRemId(a.id);
    setRemData('');
    setRemHora(null);
  };

  const confirmarRemarc = () => {
    if (!agRem || !remData || !remHora) return;
    const ini = new Date(`${remData}T${remHora}:00`);
    if (isNaN(ini.getTime())) return;
    const fim = new Date(ini.getTime() + durRem * 60000);
    update((d) => ({
      ...d,
      agendamentos: d.agendamentos.map((x) =>
        x.id === agRem.id
          ? { ...x, inicio: ini.toISOString(), fim: fim.toISOString() }
          : x
      ),
    }));
    setRemId(null);
    setRemData('');
    setRemHora(null);
  };

  const zap = zapLink(
    config.whatsProf,
    'Olá! Preciso ajuda com o meu agendamento na Texas Barbearia.'
  );

  const linha = (a: Agendamento, futura: boolean) => {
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
        {futura && (
          <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button className="btn btn--ghost btn--sm" onClick={() => abrirRemarc(a)}>
              <CalendarClock size={14} /> Remarcar
            </button>
            {podeCancelar(a) ? (
              <button
                className="btn btn--ghost btn--sm btn--danger"
                onClick={() => cancelar(a)}
              >
                <XCircle size={14} /> Cancelar
              </button>
            ) : (
              <span className="muted" style={{ fontSize: 14 }}>
                {janela === 'nenhuma'
                  ? 'sem cancelamento pelo app'
                  : `cancelar até ${janela}h antes`}
                {zap && (
                  <>
                    {' · '}
                    <a href={zap} target="_blank" rel="noreferrer">
                      chame a gente
                    </a>
                  </>
                )}
              </span>
            )}
          </div>
        )}

        {/* ---- painel de remarcação ---- */}
        {futura && remId === a.id && (
          <div style={{ marginTop: 10, borderTop: '1px solid var(--border)', paddingTop: 10 }}>
            <div className="field" style={{ marginBottom: 8 }}>
              <label>Nova data</label>
              <input
                type="date"
                min={new Date().toISOString().slice(0, 10)}
                value={remData}
                onChange={(e) => {
                  setRemData(e.target.value);
                  setRemHora(null);
                }}
              />
            </div>
            {remData &&
              (slotsRem.some((s) => s.disponivel) ? (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                  {slotsRem
                    .filter((s) => s.disponivel)
                    .map((s) => (
                      <button
                        key={s.hora}
                        className="btn btn--sm"
                        onClick={() => setRemHora(s.hora)}
                        style={
                          remHora === s.hora
                            ? undefined
                            : {
                                background: 'var(--surface)',
                                color: 'var(--ink)',
                                border: '1px solid var(--border)',
                              }
                        }
                      >
                        {s.hora}
                      </button>
                    ))}
                </div>
              ) : (
                <p className="muted" style={{ fontSize: 15, margin: '0 0 10px' }}>
                  Sem horário livre nessa data — escolha outro dia.
                </p>
              ))}
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn btn--sm"
                disabled={!remHora}
                onClick={confirmarRemarc}
              >
                Confirmar novo horário
              </button>
              <button className="btn btn--ghost btn--sm" onClick={() => setRemId(null)}>
                Voltar
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <AppBar />
      <main className="container">
        <h1 style={{ fontSize: 25, margin: '24px 0 4px' }}>Meus horários</h1>

        {user && (
          <div className="card mb">
            <div className="info-row">
              <span className="info-row__k">Conta</span>
              <span className="info-row__v">{user.email}</span>
            </div>
            <button className="btn btn--ghost mt" onClick={logout}>
              Sair
            </button>
          </div>
        )}

        {/* sem conta e sem nada feito neste aparelho → só então pede login */}
        {!user && !futuros.length && !historico.length && (
          <>
            <p className="muted mb">
              Entre com Google para ver seu histórico, ou use o link enviado na
              confirmação do seu agendamento.
            </p>
            <button
              className="btn mb"
              disabled={demo}
              onClick={signInGoogle}
              style={{ background: '#fff', color: '#0a0a0a' }}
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

        {/* aparelho tem agendamentos mas sem conta → lista + botão de login */}
        {!user && (futuros.length > 0 || historico.length > 0) && (
          <div className="card center mb">
            <p className="muted" style={{ fontSize: 15, margin: '0 0 8px' }}>
              Entre com Google para ver também os horários feitos em outros
              aparelhos.
            </p>
            <button
              className="btn btn--sm"
              disabled={demo}
              onClick={signInGoogle}
              style={{ background: '#fff', color: '#0a0a0a' }}
            >
              G · Entrar com Google
            </button>
          </div>
        )}

        {(user || futuros.length > 0 || historico.length > 0) && (
          <>
            <h2 style={{ fontSize: 19, margin: '20px 0 8px' }}>
              Próximos agendamentos
            </h2>
            {futuros.length ? (
              futuros.map((a) => linha(a, true))
            ) : (
              <div className="card center muted">
                <Hourglass size={14} style={{ verticalAlign: '-2px' }} /> Nenhum
                agendamento futuro — <Link to="/agendar">agende um horário</Link>
              </div>
            )}

            <h2 style={{ fontSize: 19, margin: '20px 0 8px' }}>Histórico</h2>
            {historico.length ? (
              historico.map((a) => linha(a, false))
            ) : (
              <div className="card center muted">
                Seus agendamentos antigos aparecem aqui.
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}
