import { useState } from 'react';
import { CircleCheckBig } from 'lucide-react';
import { AppBar } from '../components/AppBar';
import { PixCobranca } from '../components/PixCobranca';
import {
  useStore,
  diasNome,
  fmtBRL,
  uid,
  mascaraTel,
  telValido,
  type Assinatura,
} from '../lib/store';
import { novoTxid } from '../lib/pix';
import { useAuth } from '../lib/auth';

export default function Planos() {
  const [{ planos, servicos }, update] = useStore();
  const { user } = useAuth();
  const [passo, setPasso] = useState<'lista' | 'dados' | 'pix' | 'ok'>('lista');
  const [planoId, setPlanoId] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [whats, setWhats] = useState('');
  const [erro, setErro] = useState('');

  const planosAtivos = planos.filter((p) => p.ativo);
  const plano = planosAtivos.find((p) => p.id === planoId) ?? null;

  const nomeServico = (id: string) =>
    servicos.find((s) => s.id === id)?.nome ?? 'Serviço removido';

  const abrir = (id: string) => {
    setPlanoId(id);
    setPasso('dados');
    setErro('');
    window.scrollTo({ top: 0 });
  };

  const irPix = () => {
    if (nome.trim().length < 2 || !telValido(whats)) {
      setErro('Preencha nome e um WhatsApp válido com DDD (campos obrigatórios).');
      return;
    }
    setErro('');
    setPasso('pix');
    window.scrollTo({ top: 0 });
  };

  const confirmarPagamento = () => {
    if (!plano) return;
    const pedido: Assinatura = {
      id: uid(),
      planoId: plano.id,
      planoNome: plano.nome,
      valor: plano.precoMensal,
      nome: nome.trim(),
      whatsapp: whats.trim(),
      // e-mail da conta logada: chave da validação automática do badge
      email: user?.email ?? undefined,
      txid: novoTxid('PLANO'),
      status: 'pendente',
      criadoEm: new Date().toISOString(),
    };
    update((d) => ({ ...d, assinaturas: [...d.assinaturas, pedido] }));
    setPasso('ok');
    window.scrollTo({ top: 0 });
  };

  const voltarLista = () => {
    setPasso('lista');
    setPlanoId(null);
    setErro('');
  };

  if (passo === 'ok' && plano) {
    return (
      <>
        <AppBar />
        <main className="container" style={{ paddingTop: 40 }}>
          <div className="card center">
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <CircleCheckBig size={48} color="#22c55e" />
            </div>
            <h1 style={{ fontSize: 25, margin: '8px 0 4px' }}>
              Pedido enviado!
            </h1>
            <p className="muted" style={{ fontSize: 17 }}>
              {plano.nome} · {fmtBRL(plano.precoMensal)}/mês
            </p>
            <p style={{ fontSize: 16, margin: '12px 0 0' }}>
              Assim que o salão <b>confirmar o Pix</b>, sua assinatura fica ativa.
              Qualquer dúvida chame no WhatsApp.
            </p>
            <button className="btn mt" onClick={voltarLista}>
              Voltar aos planos
            </button>
          </div>
        </main>
      </>
    );
  }

  if (passo === 'pix' && plano) {
    return (
      <>
        <AppBar />
        <main className="container">
          <h1 style={{ fontSize: 25, margin: '24px 0 4px' }}>Pagamento</h1>
          <p className="muted mb" style={{ fontSize: 16 }}>
            {plano.nome} — assinatura mensal
          </p>

          <PixCobranca
            valor={plano.precoMensal}
            descricao={`${plano.nome} · Assinatura mensal`}
            txid={novoTxid('PLANO')}
            onPago={confirmarPagamento}
          />

          <button
            className="btn btn--ghost mt"
            onClick={() => setPasso('dados')}
          >
            ← Voltar
          </button>
        </main>
      </>
    );
  }

  if (passo === 'dados' && plano) {
    return (
      <>
        <AppBar />
        <main className="container">
          <h1 style={{ fontSize: 25, margin: '24px 0 4px' }}>Seus dados</h1>
          <p className="muted mb" style={{ fontSize: 16 }}>
            Para ativar a assinatura de <b>{plano.nome}</b>.
          </p>

          <div className="field">
            <label>Nome *</label>
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Seu nome"
              autoComplete="name"
            />
          </div>
          <div className="field">
            <label>WhatsApp *</label>
            <input
              value={whats}
              onChange={(e) => setWhats(mascaraTel(e.target.value))}
              placeholder="(99) 99999-9999"
              inputMode="tel"
              autoComplete="tel"
            />
          </div>

          <div
            className="card mb"
            style={{ padding: 14, fontSize: 16, background: 'var(--surface-2)' }}
          >
            <b>{plano.nome}</b>
            <div className="muted" style={{ marginTop: 4 }}>
              {plano.servicoIds.length} serviço(s) •{' '}
              {plano.obs ? `${plano.obs} • ` : ''}
              {plano.dias.length ? diasNome(plano.dias) : 'dias a combinar'}
            </div>
            <div style={{ marginTop: 6, fontWeight: 800, fontSize: 19 }}>
              {fmtBRL(plano.precoMensal)}/mês
            </div>
          </div>

          {erro && (
            <p style={{ color: 'var(--danger)', fontSize: 16 }}>{erro}</p>
          )}

          <button className="btn" onClick={irPix}>
            Ir para o pagamento →
          </button>
          <button className="btn btn--ghost mt" onClick={voltarLista}>
            ← Voltar
          </button>
        </main>
      </>
    );
  }

  return (
    <>
      <AppBar />
      <main className="container">
        <h1 style={{ fontSize: 25, margin: '24px 0 4px' }}>Clube Texas</h1>
        <p className="muted mb">Assinaturas e pacotes de cortes com benefícios.</p>

        {planosAtivos.length === 0 && (
          <div className="card center muted">
            Nenhum plano disponível no momento. Volte em breve!
          </div>
        )}

        {planosAtivos.map((p) => (
          <div className="card" key={p.id} style={{ marginBottom: 12, padding: 16 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 10,
                alignItems: 'baseline',
              }}
            >
              <b style={{ fontSize: 19 }}>{p.nome}</b>
              <b style={{ whiteSpace: 'nowrap', fontSize: 19 }}>
                {fmtBRL(p.precoMensal)}
                <span className="muted" style={{ fontSize: 15, fontWeight: 400 }}>
                  /mês
                </span>
              </b>
            </div>

            <div className="muted" style={{ fontSize: 16, marginTop: 6 }}>
              {p.servicoIds.length} serviço(s) •{' '}
              {p.obs ? `${p.obs} • ` : ''}
              {p.dias.length ? diasNome(p.dias) : 'dias a combinar'}
            </div>

            {p.servicoIds.length > 0 && (
              <ul
                className="muted"
                style={{ fontSize: 15, margin: '8px 0 0', paddingLeft: 18 }}
              >
                {p.servicoIds.map((id) => (
                  <li key={id}>{nomeServico(id)}</li>
                ))}
              </ul>
            )}

            <button className="btn mt" onClick={() => abrir(p.id)}>
              Contratar
            </button>
          </div>
        ))}

        <h2 className="section-title">Como funciona</h2>
        <div className="card">
          <div className="info-row">
            <span className="info-row__k">1</span>
            <span className="info-row__v">Escolha o plano</span>
          </div>
          <div className="info-row">
            <span className="info-row__k">2</span>
            <span className="info-row__v">Pague via Pix pelo app</span>
          </div>
          <div className="info-row">
            <span className="info-row__k">3</span>
            <span className="info-row__v">Agende com prioridade na agenda</span>
          </div>
        </div>
      </main>
    </>
  );
}
