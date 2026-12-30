import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleCheckBig, Tag, Zap, CreditCard, Wallet, Banknote, Ticket, Check, CalendarDays, FileText, HandCoins, Package, PiggyBank, type LucideIcon } from 'lucide-react';
import { AppBar } from '../components/AppBar';
import { Carrossel } from '../components/Carrossel';
import { salvarMeuAgendamento } from '../components/AvisoCliente';
import { PixCobranca } from '../components/PixCobranca';
import { useAuth } from '../lib/auth';
import { novoTxid } from '../lib/pix';
import {
  useStore,
  precoAtual,
  temPromo,
  fmtBRL,
  DIAS,
  uid,
  qtdFaltas,
  taxaCartao,
  formaCartao,
  tipoCartao,
  bandeirasDoTipo,
  saldoCredito,
  mascaraTel,
  telValido,
  STATUS_CLIENTE,
  type Agendamento,
  type StatusCliente,
} from '../lib/store';
import { statusDoCadastro } from '../lib/plano-pub';
import { zapLink, quando } from '../lib/notify';
import { icsDeAgendamento } from '../lib/ics';
import {
  horariosDoDia,
  mesDisponibilidades,
  primeiroDiaDisponivel,
  primeiroDaSemana,
  SEMANA,
  MESES,
  dataCurta,
} from '../lib/slots';

const PASSOS = ['Serviço', 'Horário', 'Seus dados', 'Pagamento'];

type Pagamento = Agendamento['pagamento'];

/** dados do cadastro feito neste aparelho (pula o passo "Seus dados") */
const KEY_CLIENTE = 'texas-cliente';
type DadosCliente = { nome: string; whats: string; email: string; aniv: string };
const lerClienteSalvo = (): DadosCliente | null => {
  try {
    const d = JSON.parse(localStorage.getItem(KEY_CLIENTE) ?? 'null');
    return d && typeof d === 'object' && typeof d.whats === 'string' ? d : null;
  } catch {
    return null;
  }
};
const salvarCliente = (d: DadosCliente) => {
  try {
    localStorage.setItem(KEY_CLIENTE, JSON.stringify(d));
  } catch {}
};

/** ícone e descrição por forma de pagamento (as do painel vêm de formasPagamento) */
const ICO_PAG: Record<string, LucideIcon> = {
  pix: Zap,
  credito: CreditCard,
  debito: Wallet,
  dinheiro: Banknote,
  vale: Ticket,
  cartao: CreditCard,
  pago_agendamento: CalendarDays,
  fiado: FileText,
  fiado_recebido: HandCoins,
  pacote: Package,
  credito_cliente: PiggyBank,
};
const DESC_PAG: Record<string, string> = {
  pix: 'Valor calculado — pague agora pelo app do banco',
  credito: 'Crédito no local (maquininha)',
  debito: 'Débito no local (maquininha)',
  dinheiro: 'Pague no salão, na hora do atendimento',
  vale: 'Vale / crédito do cliente',
  cartao: 'Crédito ou débito no local (maquininha)',
  pago_agendamento: 'Pago no local, na hora do atendimento',
  fiado: 'Fiado — anotado para pagar depois',
  fiado_recebido: 'Pagamento de um fiado anterior',
  pacote: 'Pacote / plano fechado',
  credito_cliente: 'Usa o saldo de crédito que você já tem',
};
const NOME_PAG: Record<string, string> = {
  pix: 'Pix (valor calculado)',
  cartao: 'Cartão no local',
  credito: 'Cartão de crédito',
  debito: 'Cartão de débito',
  dinheiro: 'Dinheiro no local',
  vale: 'Vale / crédito do cliente',
  pago_agendamento: 'Pago no Agendamento',
  fiado: 'Fiado',
  fiado_recebido: 'Fiado Recebido',
  pacote: 'Pacote',
  credito_cliente: 'Crédito Cliente',
};
/** operações internas — só o painel pode marcar */
const SO_PAINEL = ['fiado', 'fiado_recebido'];

/**
 * Badge do status do cadastro — validação automática do site.
 * `st` vem do pai: roda só pra quem está LOGADO com Google e cujo e-mail
 * digitado é o da conta, conferindo nome/telefone/email contra o registro.
 */
function LinhaCadastro({ st }: { st: StatusCliente | null }) {
  if (!st) return null;
  const meta = STATUS_CLIENTE[st];
  return (
    <div className="ag-st-cli" style={{ margin: '-4px 0 14px' }}>
      <span className="muted" style={{ fontSize: 17 }}>
        Seu cadastro:
      </span>
      <span className={`cli-st ${meta.cls}`} title="Status do seu cadastro">
        {meta.label}
      </span>
      <span className="muted" style={{ fontSize: 16 }}>
        dados conferidos
      </span>
    </div>
  );
}

export default function Agendar() {
  const { user } = useAuth();
  const [{ servicos, agendamentos, config, formasPagamento, creditos, slots: ocupRemote }, update] =
    useStore();

  // deep-link da vitrine: /agendar?servico=<id> chega com o serviço escolhido
  const [deepLink] = useState(() => new URLSearchParams(window.location.search).get('servico'));
  const [passo, setPasso] = useState(0);
  const [servicoId, setServicoId] = useState<string | null>(deepLink);
  const [dataSel, setDataSel] = useState<Date | null>(null);
  const [horaSel, setHoraSel] = useState<number | null>(null);
  const [mes, setMes] = useState(() => {
    const n = new Date();
    return { y: n.getFullYear(), m: n.getMonth() };
  });
  const [nome, setNome] = useState('');
  const [whats, setWhats] = useState('');
  const [email, setEmail] = useState('');
  const [aniv, setAniv] = useState('');
  const [pagamento, setPagamento] = useState<Pagamento | null>(null);
  const [bandeira, setBandeira] = useState<string | null>(null);
  const [parcelas, setParcelas] = useState(1);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState<Agendamento | null>(null);
  // txid do Pix no passo de pagamento (fixo por sessão do formulário)
  const [txidPix] = useState(() => novoTxid('TX'));

  // Status de plano: validação AUTOMÁTICA — só pra quem está logado com
  // Google e cujo e-mail digitado é o da própria conta (debounce)
  const emailConta = user?.email?.trim().toLowerCase() ?? '';
  const podeConsultar =
    emailConta.length > 0 && email.trim().toLowerCase() === emailConta;
  const [stPub, setStPub] = useState<StatusCliente | null>(null);
  useEffect(() => {
    let vivo = true;
    if (!podeConsultar) {
      setStPub(null);
      return;
    }
    const t = window.setTimeout(() => {
      void statusDoCadastro(nome, whats, email).then((s) => {
        if (vivo) setStPub(s);
      });
    }, 350);
    return () => {
      vivo = false;
      window.clearTimeout(t);
    };
  }, [podeConsultar, nome, whats, email]);
  // Pagamento "Pacote / plano" some se o plano deixar de estar ativo
  useEffect(() => {
    if (pagamento === 'pacote' && stPub !== 'plano') setPagamento(null);
  }, [pagamento, stPub]);

  const ativos = useMemo(() => servicos.filter((s) => s.ativo), [servicos]);
  const servico = ativos.find((s) => s.id === servicoId) ?? null;
  const dur = servico?.duracaoMin ?? 30;

  // deep-link: com o serviço válido, pula direto pro passo do horário
  // (uma única vez — se o cliente voltar, não empurra de volta)
  const avancouDeepLink = useRef(false);
  useEffect(() => {
    if (avancouDeepLink.current || !deepLink || passo !== 0) return;
    if (ativos.some((s) => s.id === deepLink)) {
      avancouDeepLink.current = true;
      setPasso(1);
    }
  }, [deepLink, passo, ativos]);

  // Pré-preenche quando logado com Google
  useEffect(() => {
    if (user) {
      if (!nome && user.displayName) setNome(user.displayName);
      if (!email && user.email) setEmail(user.email);
    }
  }, [user]);

  /**
   * Cadastro já conhecido → o passo "Seus dados" pode ser pulado:
   *  · cadastro anterior neste aparelho, ou
   *  · logado com Google e agendamento anterior com o mesmo e-mail.
   * Primeiro cadastro (nada disso) força o formulário completo — o telefone
   * não vem do Google, é ele que identifica o cliente no painel.
   */
  const dadosSalvos = useMemo<DadosCliente | null>(() => {
    const local = lerClienteSalvo();
    if (local && local.whats.replace(/\D/g, '').length >= 10) return local;
    const em = user?.email?.trim().toLowerCase();
    if (em) {
      const anteriores = agendamentos
        .filter(
          (a) =>
            a.email?.trim().toLowerCase() === em &&
            a.whatsapp.replace(/\D/g, '').length >= 10
        )
        .sort((x, y) => y.inicio.localeCompare(x.inicio));
      const ultimo = anteriores[0];
      if (ultimo)
        return {
          nome: ultimo.nome,
          whats: ultimo.whatsapp,
          email: ultimo.email ?? '',
          aniv: ultimo.aniversario ?? '',
        };
    }
    return null;
  }, [user, agendamentos]);

  useEffect(() => {
    if (!dadosSalvos) return;
    if (!nome) setNome(dadosSalvos.nome);
    if (!whats) setWhats(dadosSalvos.whats);
    if (!email) setEmail(dadosSalvos.email);
    if (!aniv) setAniv(dadosSalvos.aniv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dadosSalvos]);

  // Disponibilidade = docs `slots` do Firestore (visão pública, sem nomes)
  // + agendamentos locais ainda não confirmados pelo remoto (criação/offline).
  // Assim um agendamento cancelado pelo painel é respeitado na hora (o slot
  // remoto manda) e nada se perde enquanto o push não volta.
  const ocupados = useMemo(() => {
    const ack = new Set(ocupRemote.map((o) => o.id));
    return [...ocupRemote, ...agendamentos.filter((a) => !ack.has(a.id))];
  }, [agendamentos, ocupRemote]);

  // Calendário do mês
  const dias = useMemo(
    () => mesDisponibilidades(mes.y, mes.m, dur, ocupados, config),
    [mes, dur, ocupados, config]
  );
  const offset = primeiroDaSemana(mes.y, mes.m);
  const hoje = new Date();
  const podeAvancar = !(
    mes.y === hoje.getFullYear() && mes.m >= hoje.getMonth() + 2
  );

  // Horários do dia selecionado
  const slots = useMemo(
    () => (dataSel ? horariosDoDia(dataSel, dur, ocupados, config) : []),
    [dataSel, dur, ocupados, config]
  );

  // Passo 1: abrir já no primeiro dia disponível
  useEffect(() => {
    if (passo === 1 && !dataSel) {
      const d = primeiroDiaDisponivel(dur, ocupados, config);
      if (d) {
        setDataSel(d);
        setMes({ y: d.getFullYear(), m: d.getMonth() });
      }
    }
  }, [passo, dur, ocupados, config]);

  const base = servico ? precoAtual(servico) : 0;
  const promoAtiva = servico ? temPromo(servico) && precoAtual(servico) !== servico.preco : false;

  // Sistema de falta: atingiu o limite → só confirma com Pix pago agora
  const faltas = useMemo(
    () => qtdFaltas({ whatsapp: whats, nome }, agendamentos),
    [whats, nome, agendamentos]
  );
  const limiteFaltas = config.faltasLimite ?? 0;
  const exigeAdiantado = limiteFaltas > 0 && faltas >= limiteFaltas;
  const pagEfetivo: Pagamento | null = exigeAdiantado ? 'pix' : pagamento;

  // Cartão (maquininha): cada bandeira tem tipo (crédito/débito) e a forma
  // escolhida filtra as compatíveis; a taxa (juros) da bandeira SOMA no total
  const bandeiras = (config.bandeiras ?? []).filter((b) => b.nome.trim());
  const formaSel = formasPagamento.find((f) => f.id === pagEfetivo) ?? null;
  const ehCartao = !!formaSel && formaCartao(formaSel);
  const tipoSel = ehCartao && formaSel ? tipoCartao(formaSel) : null;
  const visSel = bandeirasDoTipo(bandeiras, tipoSel);
  const bandeiraEff = visSel.find((b) => b.id === bandeira)?.id ?? visSel[0]?.id;
  const taxaDaForma = (f: { id: string; nome: string }, n = parcelas) => {
    const tipo = formaCartao(f) ? tipoCartao(f) : null;
    const vis = bandeirasDoTipo(bandeiras, tipo);
    const bId = vis.find((b) => b.id === bandeira)?.id ?? vis[0]?.id;
    return taxaCartao(config, base, formaCartao(f) ? bId : undefined, n);
  };
  const taxaSel = formaSel ? taxaDaForma(formaSel) : 0;
  const total = Math.round((base + taxaSel) * 100) / 100;

  // saldo de crédito do cliente (só quem tem saldo ≥ total vê a opção)
  const saldoCred = useMemo(
    () => saldoCredito({ agendamentos, creditos }, whats),
    [agendamentos, creditos, whats]
  );
  useEffect(() => {
    if (pagamento === 'credito_cliente' && saldoCred < base) setPagamento(null);
  }, [pagamento, saldoCred, base]);

  // tem cadastro completo em mãos? → pula o passo "Seus dados"
  const temDados = Boolean(dadosSalvos) && telValido(whats) && nome.trim().length >= 2;

  const podeContinuar =
    passo === 0
      ? Boolean(servicoId)
      : passo === 1
      ? Boolean(dataSel && horaSel !== null)
      : passo === 2
      ? nome.trim().length >= 2 && telValido(whats)
      : Boolean(pagEfetivo) &&
        (pagEfetivo !== 'credito_cliente' || saldoCred >= total);

  const avancar = () => {
    setErro('');
    if (passo === 2 && (nome.trim().length < 2 || !telValido(whats))) {
      setErro('Preencha nome e um WhatsApp válido com DDD (campos obrigatórios).');
      return;
    }
    if (passo < 3) setPasso(passo === 1 && temDados ? 3 : passo + 1);
  };

  const confirmar = () => {
    if (!servico || !dataSel || horaSel === null || !pagEfetivo) return;
    // quem pulou o passo "Seus dados" passa por aqui: garante dados preenchidos
    if (nome.trim().length < 2 || !telValido(whats)) {
      setErro('Confirme seu nome e um WhatsApp válido com DDD antes de finalizar.');
      setPasso(2);
      return;
    }
    // crédito pode ter sido gasto em outra aba/aparelho entre o render e o clique
    if (pagEfetivo === 'credito_cliente' && saldoCred < total) {
      setErro('Seu saldo de crédito não cobre mais este valor.');
      return;
    }
    const inicio = new Date(dataSel);
    inicio.setHours(Math.floor(horaSel / 60), horaSel % 60, 0, 0);
    const fim = new Date(inicio.getTime() + servico.duracaoMin * 60000);

    const novo: Agendamento = {
      id: uid(),
      servicoId: servico.id,
      servicoNome: servico.nome,
      preco: total,
      taxaPaga: taxaSel > 0 ? taxaSel : undefined,
      inicio: inicio.toISOString(),
      fim: fim.toISOString(),
      nome: nome.trim(),
      whatsapp: whats.trim(),
      email: email.trim() || undefined,
      aniversario: aniv || undefined,
      pagamento: pagEfetivo,
      bandeira: ehCartao && bandeiraEff ? bandeiraEff : undefined,
      parcelas: tipoSel === 'credito' && parcelas > 1 ? parcelas : undefined,
      status: 'pendente',
      criadoEm: new Date().toISOString(),
    };

    update((d) => ({ ...d, agendamentos: [...d.agendamentos, novo] }));
    salvarMeuAgendamento(novo.id);
    // cadastro completo: da próxima vez o passo "Seus dados" some
    salvarCliente({
      nome: novo.nome,
      whats: novo.whatsapp,
      email: novo.email ?? '',
      aniv: novo.aniversario ?? '',
    });
    // momento certo de pedir permissão: ele acabou de agendar
    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'default'
    ) {
      Notification.requestPermission().catch(() => {});
    }
    setOk(novo);
    window.scrollTo({ top: 0 });
  };

  const reiniciar = () => {
    setOk(null);
    setPasso(0);
    setServicoId(null);
    setDataSel(null);
    setHoraSel(null);
    setPagamento(null);
    setBandeira(null);
    setNome(dadosSalvos?.nome || user?.displayName || '');
    setWhats(dadosSalvos?.whats || '');
    setEmail(dadosSalvos?.email || user?.email || '');
    setAniv(dadosSalvos?.aniv || '');
  };

  // ---------- Tela de sucesso ----------
  if (ok) {
    const ini = new Date(ok.inicio);
    return (
      <>
        <AppBar />
        <main className="container" style={{ paddingTop: 40 }}>
          <div className="card center">
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <CircleCheckBig size={48} color="#22c55e" />
            </div>
            <h1 style={{ fontSize: 27, margin: '8px 0 4px' }}>Horário reservado!</h1>
            <p className="muted" style={{ fontSize: 19 }}>
              {ok.servicoNome} · {fmtBRL(ok.preco - (ok.taxaPaga ?? 0))}
              {ok.taxaPaga
                ? ` + ${fmtBRL(ok.taxaPaga)} de taxa = ${fmtBRL(ok.preco)}`
                : ''}
            </p>
            {ok.pagamento === 'credito_cliente' && (
              <p className="muted" style={{ fontSize: 17, marginTop: -6 }}>
                Usou seu crédito · saldo restante:{' '}
                {fmtBRL(saldoCredito({ agendamentos, creditos }, ok.whatsapp))}
              </p>
            )}
            <div className="mt">
              <div className="info-row">
                <span className="info-row__k">Data</span>
                <span className="info-row__v">
                  {dataCurta(ini)} · {String(ini.getDate()).padStart(2, '0')}/
                  {String(ini.getMonth() + 1).padStart(2, '0')}/
                  {String(ini.getFullYear()).slice(2)}
                </span>
              </div>
              <div className="info-row">
                <span className="info-row__k">Horário</span>
                <span className="info-row__v">
                  {String(ini.getHours()).padStart(2, '0')}:
                  {String(ini.getMinutes()).padStart(2, '0')}
                </span>
              </div>
              <div className="info-row">
                <span className="info-row__k">Nome</span>
                <span className="info-row__v">{ok.nome}</span>
              </div>
              <div className="info-row">
                <span className="info-row__k">Pagamento</span>
                <span className="info-row__v">
                  {formasPagamento.find((f) => f.id === ok.pagamento)?.nome ??
                    NOME_PAG[ok.pagamento] ??
                    ok.pagamento}
                </span>
              </div>
            </div>
            {ok.pagamento === 'pix' && (
              <div className="mt">
                <PixCobranca
                  valor={ok.preco}
                  descricao={`${ok.servicoNome} — pague antes de ir`}
                  txid={ok.id.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 25)}
                />
              </div>
            )}
            <button
              className="btn btn--ghost mt"
              onClick={() => {
                const blob = new Blob([icsDeAgendamento(ok)], {
                  type: 'text/calendar;charset=utf-8',
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'agendamento-texas.ics';
                a.click();
                URL.revokeObjectURL(url);
              }}
            >
              <CalendarDays size={17} /> Salvar na agenda do celular
            </button>
            {(() => {
              const zap = zapLink(
                config.whatsProf,
                `Oi! Quero remarcar ou cancelar meu agendamento.\n\n` +
                  `Serviço: ${ok.servicoNome}\n` +
                  `Data: ${quando(ok.inicio)}\n` +
                  `Nome: ${ok.nome}`
              );
              if (!zap) return null;
              return (
                <a className="btn btn--ghost mt" href={zap} target="_blank" rel="noreferrer">
                  Remarcar ou cancelar pelo WhatsApp
                </a>
              );
            })()}
            <p className="muted" style={{ fontSize: 16, marginTop: 10 }}>
              Cancelamento{' '}
              {config.janelaCancelamento === 'livre'
                ? 'livre'
                : `até ${config.janelaCancelamento}h antes`}{' '}
              — combine pelo WhatsApp acima.
            </p>
            <button className="btn mt" onClick={reiniciar}>
              Agendar outro
            </button>
          </div>
        </main>
      </>
    );
  }

  // indicador de passos: "Seus dados" some do cabeçalho quando já há cadastro
  const passosVisiveis = temDados && passo !== 2 ? [0, 1, 3] : [0, 1, 2, 3];

  return (
    <>
      <AppBar />
      <main className="container">
        <div className="steps">
          {passosVisiveis.map((i) => (
            <div key={i} className={`steps__item ${i <= passo ? 'is-active' : ''}`} />
          ))}
        </div>
        <h1 style={{ fontSize: 27, margin: '4px 0 2px' }}>
          {passosVisiveis.indexOf(passo) + 1}. {PASSOS[passo]}
        </h1>

        {/* ---------- 1. SERVIÇO ---------- */}
        {passo === 0 && (
          <>
            <p className="muted mb">Escolha o serviço:</p>
            <Carrossel onPick={(id) => setServicoId(id)} />
            {ativos.length === 0 && (
              <div className="card center muted">Nenhum serviço ativo.</div>
            )}
            {ativos.map((s) => {
              const hojePreco = precoAtual(s);
              const promo = temPromo(s);
              const ativa = promo && hojePreco !== s.preco;
              const diaNome = DIAS.find(([c]) => c === s.promoDia)?.[1];
              const sel = servicoId === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => setServicoId(s.id)}
                  className="card"
                  style={{
                    display: 'flex',
                    width: '100%',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    marginBottom: 10,
                    padding: 14,
                    cursor: 'pointer',
                    textAlign: 'left',
                    borderColor: sel ? 'var(--accent)' : 'var(--border)',
                    background: sel ? 'var(--surface-2)' : 'var(--surface)',
                  }}
                >
                  <div style={{ display: 'flex', gap: 10, minWidth: 0 }}>
                    {s.foto && <img className="thumb" src={s.foto} alt="" />}
                    <div>
                      <b style={{ fontSize: 21 }}>{s.nome}</b>
                      <div className="muted" style={{ fontSize: 17 }}>
                        {s.duracaoMin} min
                        {promo && (
                          <span style={{ marginLeft: 8, color: '#f59e0b' }}>
                            <Tag size={12} style={{ verticalAlign: '-1px' }} />{' '}
                            {ativa ? `promo hoje (${diaNome})` : `promo ${diaNome}`}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {ativa && (
                      <div className="muted" style={{ fontSize: 17, textDecoration: 'line-through' }}>
                        {fmtBRL(s.preco)}
                      </div>
                    )}
                    <b style={{ fontSize: 21, ...(ativa ? { color: '#f59e0b' } : {}) }}>
                      {fmtBRL(hojePreco)}
                    </b>
                    {promo && !ativa && (
                      <div className="muted" style={{ fontSize: 16 }}>
                        no {diaNome}: {fmtBRL(s.precoPromo!)}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </>
        )}

        {/* ---------- 2. HORÁRIO ---------- */}
        {passo === 1 && servico && (
          <>
            <p className="muted" style={{ fontSize: 18, marginBottom: 4 }}>
              <b>{servico.nome}</b> · {servico.duracaoMin} min · {fmtBRL(total)}
              {promoAtiva && <span style={{ color: '#f59e0b' }}> (promo hoje)</span>}
            </p>

            {/* Calendário do mês */}
            <div className="card" style={{ padding: 14 }}>
              <div className="cal__nav">
                <button
                  className="btn btn--ghost btn--sm"
                  onClick={() => {
                    const d = new Date(mes.y, mes.m - 1, 1);
                    setMes({ y: d.getFullYear(), m: d.getMonth() });
                  }}
                  disabled={mes.y === hoje.getFullYear() && mes.m <= hoje.getMonth()}
                >
                  ←
                </button>
                <b>
                  {MESES[mes.m]} {mes.y}
                </b>
                <button
                  className="btn btn--ghost btn--sm"
                  onClick={() => {
                    const d = new Date(mes.y, mes.m + 1, 1);
                    setMes({ y: d.getFullYear(), m: d.getMonth() });
                  }}
                  disabled={!podeAvancar}
                >
                  →
                </button>
              </div>

              <div className="cal">
                {SEMANA.map((s, i) => (
                  <div key={i} className="cal__head">
                    {s}
                  </div>
                ))}
                {Array.from({ length: offset }).map((_, i) => (
                  <div key={`b${i}`} />
                ))}
                {dias.map((d) => {
                  const data = new Date(mes.y, mes.m, d.dia);
                  const sel = dataSel && dataSel.getTime() === data.getTime();
                  return (
                    <button
                      key={d.dia}
                      className={`cal__day ${!d.disponivel ? 'is-off' : ''} ${
                        sel ? 'is-sel' : ''
                      } ${d.hoje ? 'is-today' : ''}`}
                      disabled={!d.disponivel}
                      onClick={() => {
                        setDataSel(data);
                        setHoraSel(null);
                      }}
                    >
                      {d.dia}
                    </button>
                  );
                })}
              </div>
              <p className="muted" style={{ fontSize: 16, margin: '10px 0 0' }}>
                Dias em tom mais fraco = sem horário livre (fechado, lotado ou já
                passou).
              </p>
            </div>

            {/* Horários do dia */}
            <h2 className="section-title">
              {dataSel ? `Horários — ${dataCurta(dataSel)}` : 'Escolha uma data'}
            </h2>
            {dataSel && slots.length === 0 && (
              <div className="card center muted">Fechado neste dia.</div>
            )}
            <div className="slots">
              {slots.map((s) => (
                <button
                  key={s.min}
                  className={`slot ${!s.disponivel ? 'is-off' : ''} ${
                    horaSel === s.min ? 'is-sel' : ''
                  }`}
                  disabled={!s.disponivel}
                  onClick={() => setHoraSel(s.min)}
                >
                  {s.hora}
                </button>
              ))}
            </div>
            {dataSel && slots.some((s) => !s.disponivel) && (
              <p className="muted" style={{ fontSize: 16 }}>
                Horários em tom mais fraco = ocupados ou já passaram.
              </p>
            )}
          </>
        )}

        {/* ---------- 3. SEUS DADOS ---------- */}
        {passo === 2 && (
          <>
            <p className="muted mb" style={{ fontSize: 18 }}>
              {user ? (
                <>Logado como <b>{user.email}</b> — confirme seus dados.</>
              ) : (
                <>Preencha seus dados (obrigatórios: nome e WhatsApp).</>
              )}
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
            <div className="field">
              <label>E-mail (opcional)</label>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@email.com"
                inputMode="email"
                autoComplete="email"
              />
            </div>
            <LinhaCadastro st={stPub} />
            <div className="field">
              <label>Data de nascimento (opcional)</label>
              <input
                type="date"
                value={aniv}
                onChange={(e) => setAniv(e.target.value)}
              />
            </div>
            {!user && (
              <p className="muted" style={{ fontSize: 17 }}>
                Quer salvar seu histórico?{' '}
                <b>Entre com Google</b> em “Meus horários” depois.
              </p>
            )}
            {erro && <p style={{ color: 'var(--danger)', fontSize: 18 }}>{erro}</p>}
          </>
        )}

        {/* ---------- 4. PAGAMENTO ---------- */}
        {passo === 3 && servico && (
          <>
            {erro && <p style={{ color: 'var(--danger)', fontSize: 18 }}>{erro}</p>}
            {exigeAdiantado && (
              <div
                className="card mb"
                style={{ padding: 14, borderColor: 'var(--danger)' }}
              >
                <b>Pagamento antecipado obrigatório</b>
                <div className="muted" style={{ fontSize: 18, marginTop: 4 }}>
                  Você tem {faltas} falta(s) registrada(s) — para agendar, o
                  pagamento deve ser feito agora pelo Pix.
                </div>
              </div>
            )}
            <div className="card mb" style={{ padding: 14 }}>
              <div className="info-row">
                <span className="info-row__k">Serviço</span>
                <span className="info-row__v">{servico.nome}</span>
              </div>
              <div className="info-row">
                <span className="info-row__k">Quando</span>
                <span className="info-row__v">
                  {dataSel ? dataCurta(dataSel) : ''} às{' '}
                  {horaSel !== null
                    ? `${String(Math.floor(horaSel / 60)).padStart(2, '0')}:${String(
                        horaSel % 60
                      ).padStart(2, '0')}`
                    : ''}
                </span>
              </div>
              <div className="info-row">
                <span className="info-row__k">Cliente</span>
                <span className="info-row__v">{nome}</span>
              </div>
              {temDados && (
                <div className="info-row">
                  <span className="info-row__k">WhatsApp</span>
                  <span className="info-row__v">
                    {whats}{' '}
                    <button
                      className="btn btn--ghost btn--sm"
                      style={{ marginLeft: 4 }}
                      onClick={() => setPasso(2)}
                    >
                      alterar
                    </button>
                  </span>
                </div>
              )}
              {taxaSel > 0 && (
                <>
                  <div className="info-row">
                    <span className="info-row__k">Valor do serviço</span>
                    <span className="info-row__v">{fmtBRL(base)}</span>
                  </div>
                  <div className="info-row">
                    <span className="info-row__k">
                      Taxa{' '}
                      {pagEfetivo === 'credito'
                        ? 'de crédito'
                        : pagEfetivo === 'debito'
                        ? 'de débito'
                        : formaSel?.nome ?? 'do cartão'}
                      {bandeiraEff && bandeiras.some((b) => b.id === bandeiraEff)
                        ? ` · ${bandeiras.find((b) => b.id === bandeiraEff)!.nome}`
                        : ''}
                    </span>
                    <span className="info-row__v" style={{ color: '#f59e0b' }}>
                      + {fmtBRL(taxaSel)}
                    </span>
                  </div>
                </>
              )}
              {tipoSel === 'credito' && parcelas > 1 && (
                <div className="info-row">
                  <span className="info-row__k">Parcelas</span>
                  <span className="info-row__v">
                    {parcelas}x de {fmtBRL(Math.round((total / parcelas) * 100) / 100)}
                  </span>
                </div>
              )}
              <div className="info-row">
                <span className="info-row__k">Total</span>
                <span className="info-row__v" style={{ fontSize: 23 }}>
                  {fmtBRL(total)}
                </span>
              </div>
            </div>

            <p className="muted mb" style={{ fontSize: 18 }}>
              Escolha a forma de pagamento:
            </p>

            {formasPagamento
              .filter(
                (f) =>
                  f.ativo &&
                  !SO_PAINEL.includes(f.id) &&
                  (!exigeAdiantado || f.id === 'pix') &&
                  // "Pacote / plano fechado" só pra quem tem plano ativo
                  (f.id !== 'pacote' || stPub === 'plano') &&
                  // "Crédito Cliente" só pra quem tem saldo que cobre o total
                  (f.id !== 'credito_cliente' || saldoCred >= base)
              )
              .map((f) => {
                const Ico = ICO_PAG[f.id] ?? CreditCard;
                const taxaOp = taxaDaForma(f);
                const totOp = Math.round((base + taxaOp) * 100) / 100;
                const parcOp =
                  parcelas > 1 && formaCartao(f) && tipoCartao(f) === 'credito';
                return (
                  <button
                    key={f.id}
                    className="card"
                    onClick={() => {
                      if (f.id !== pagEfetivo) setParcelas(1);
                      setPagamento(f.id as Pagamento);
                    }}
                    style={{
                      display: 'flex',
                      width: '100%',
                      gap: 12,
                      alignItems: 'center',
                      marginBottom: 10,
                      padding: 14,
                      cursor: 'pointer',
                      textAlign: 'left',
                      borderColor:
                        pagEfetivo === f.id ? 'var(--accent)' : 'var(--border)',
                      background:
                        pagEfetivo === f.id ? 'var(--surface-2)' : 'var(--surface)',
                    }}
                  >
                    <Ico size={22} />
                    <div>
                      <b>{f.nome}</b>
                      <div className="muted" style={{ fontSize: 17 }}>
                        {f.id === 'credito_cliente'
                          ? `Saldo disponível: ${fmtBRL(saldoCred)}`
                          : DESC_PAG[f.id] ?? f.obs}
                      </div>
                      {taxaOp > 0 && (
                        <div style={{ fontSize: 16, color: '#f59e0b' }}>
                          + {fmtBRL(taxaOp)} de taxa → total {fmtBRL(totOp)}
                          {parcOp
                            ? ` · ${parcelas}x de ${fmtBRL(
                                Math.round((totOp / parcelas) * 100) / 100
                              )}`
                            : ''}
                        </div>
                      )}
                    </div>
                    {pagEfetivo === f.id && (
                      <Check size={18} style={{ marginLeft: 'auto' }} />
                    )}
                  </button>
                );
              })}

            {ehCartao && visSel.length > 0 && (
              <div style={{ marginBottom: 10 }}>
                <p className="muted" style={{ fontSize: 16, margin: '4px 0 8px' }}>
                  Qual bandeira?
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {visSel.map((b) => (
                    <button
                      key={b.id}
                      className="btn btn--sm"
                      onClick={() => setBandeira(b.id)}
                      style={
                        bandeiraEff === b.id
                          ? undefined
                          : { background: 'var(--surface)', color: 'var(--ink)', border: '1px solid var(--border)' }
                      }
                    >
                      {b.nome}
                      {b.tipo
                        ? ` · ${b.tipo === 'credito' ? 'crédito' : 'débito'}`
                        : ''}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* parcelado só no crédito: até 4x, juro crescente por parcela */}
            {tipoSel === 'credito' && (
              <div style={{ marginBottom: 10 }}>
                <p className="muted" style={{ fontSize: 16, margin: '4px 0 8px' }}>
                  Em quantas parcelas?
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {Array.from({ length: 4 }, (_, i) => i + 1).map((n) => (
                    <button
                      key={n}
                      className="btn btn--sm"
                      onClick={() => setParcelas(n)}
                      style={
                        parcelas === n
                          ? undefined
                          : {
                              background: 'var(--surface)',
                              color: 'var(--ink)',
                              border: '1px solid var(--border)',
                            }
                      }
                    >
                      {n === 1 ? '1x à vista' : `${n}x`}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {pagEfetivo === 'pix' && (
              <PixCobranca
                valor={total}
                descricao={`${servico.nome} · ${dataSel ? dataCurta(dataSel) : ''}`}
                txid={txidPix}
              />
            )}

            <p className="muted" style={{ fontSize: 16, marginTop: 12 }}>
              Cancelamento: {config.janelaCancelamento === 'livre' ? 'livre' : `até ${config.janelaCancelamento}h antes`}
              {config.acaoCancelamento === 'estorno'
                ? ' · depois disso há estorno'
                : config.acaoCancelamento === 'manter'
                ? ' · depois disso mantém o valor'
                : config.acaoCancelamento === 'creditar'
                ? ' · depois disso vira crédito'
                : ''}
              .
            </p>
          </>
        )}

        {/* ---------- AÇÕES ---------- */}
        <div className="flow-actions">
          {passo > 0 && (
            <button
              className="btn btn--ghost"
              onClick={() => setPasso(passo === 3 && temDados ? 1 : passo - 1)}
            >
              Voltar
            </button>
          )}
          {passo < 3 ? (
            <button className="btn" disabled={!podeContinuar} onClick={avancar}>
              Continuar
            </button>
          ) : (
            <button className="btn" disabled={!podeContinuar} onClick={confirmar}>
              Confirmar agendamento
            </button>
          )}
        </div>
      </main>
    </>
  );
}
