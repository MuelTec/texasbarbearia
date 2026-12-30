import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  CircleCheckBig,
  Clock,
  Pencil,
  Plus,
  Trash2,
  Wallet,
  X,
  Check,
  Hourglass,
  MessageCircle,
} from 'lucide-react';
import { AdminShell } from './AdminShell';
import {
  useStore,
  fmtBRL,
  uid,
  metaStatus,
  statusCliente,
  taxaCartao,
  formaCartao,
  tipoCartao,
  totalComTaxa,
  saldoCredito,
  mascaraTel,
  telValido,
  creditarFaltou,
  STATUS_AGENDAMENTO,
  STATUS_CLIENTE,
  type Agendamento,
  type Assinatura,
  type Config,
  type CreditoMov,
  type FormaPagamento,
  type Servico,
  type StatusAgendamento,
} from '../../lib/store';
import {
  JANELAS,
  MESES,
  SEMANA,
  diaAberto,
  fmtHora,
  mesmoDia,
  primeiroDaSemana,
} from '../../lib/slots';
import { aplicarVenda } from '../../lib/estoque';
import { OferecerProdutos } from '../../components/OferecerProdutos';

/* ============================================================
   Agenda do painel
   · Aba HOJE: lista do dia com hora de início/fim, badges e status
   · Aba MÊS: calendário com data + horários de cada dia
   · Status do agendamento escolhido ao agendar (seletor)
   · Status do CLIENTE derivado automático (Plano Ativo / Inadimplente / Normal)
   · Encaixe manual e edição (editar uma Finalizada → "Editada após Finalizada")
   ============================================================ */

const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });

const isoDia = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;

const dataLonga = (d: Date) =>
  d.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  });

const whatsLink = (tel: string) => {
  const d = (tel ?? '').replace(/\D/g, '');
  return d.length >= 10 ? `https://wa.me/55${d.slice(-11)}` : '';
};

const NOME_PAG: Record<string, string> = {
  pix: 'Pix',
  credito: 'Crédito',
  debito: 'Débito',
  dinheiro: 'Dinheiro',
  vale: 'Vale',
  cartao: 'Cartão',
  pago_agendamento: 'Pago no Agendamento',
  fiado: 'Fiado',
  fiado_recebido: 'Fiado Recebido',
  pacote: 'Pacote',
  credito_cliente: 'Crédito Cliente',
};

/** grade de horários das janelas do salão (passo de 30 min) */
const GRADE: string[] = (() => {
  const out: string[] = [];
  for (const [a, b] of JANELAS)
    for (let t = a; t < b; t += 30) out.push(fmtHora(t));
  return out;
})();

/** próximo horário "redondo" a partir de agora */
const horaPadrao = () => {
  const n = new Date();
  let m = Math.ceil((n.getHours() * 60 + n.getMinutes()) / 30) * 30;
  if (m < JANELAS[0][0]) m = JANELAS[0][0];
  else if (m >= JANELAS[0][1] && m < JANELAS[1][0]) m = JANELAS[1][0];
  else if (m >= JANELAS[1][1]) m = JANELAS[0][0];
  return fmtHora(m);
};

const NAO_CONTA = new Set<string>(['cancelado', 'faltou', 'estornada']);

/* ============================================================
   Linha de agendamento (usada em Hoje e no detalhe do Mês)
   ============================================================ */
function LinhaAgendamento({
  a,
  assinaturas,
  formas,
  onStatus,
  onEditar,
  onExcluir,
}: {
  a: Agendamento;
  assinaturas: Assinatura[];
  formas: FormaPagamento[];
  onStatus: (a: Agendamento, s: StatusAgendamento) => void;
  onEditar: (a: Agendamento) => void;
  onExcluir: (a: Agendamento) => void;
}) {
  const meta = metaStatus(a.status);
  const cli = STATUS_CLIENTE[statusCliente(a, assinaturas)];
  const zap = whatsLink(a.whatsapp);
  const nomePag =
    (NOME_PAG[a.pagamento] ??
      formas.find((f) => f.id === a.pagamento)?.nome ??
      a.pagamento) +
    (a.parcelas && a.parcelas > 1 ? ` · ${a.parcelas}x` : '');

  return (
    <div className="ag-linha">
      <div className="ag-linha__hora">
        <b>{hhmm(a.inicio)}</b>
        <small>{hhmm(a.fim)}</small>
      </div>

      <div className="ag-linha__corpo">
        <div className="ag-linha__topo">
          <b>{a.nome}</b>
          <span className={meta.cls} title={meta.label}>
            {meta.curto}
          </span>
          <span className={`cli-st ${cli.cls}`}>{cli.label}</span>
        </div>
        <div className="ag-linha__meta">
          <span>{a.servicoNome}</span>
          <span>{fmtBRL(a.preco)}</span>
          <span>{nomePag}</span>
          {zap && (
            <a href={zap} target="_blank" rel="noreferrer">
              WhatsApp
            </a>
          )}
        </div>
      </div>

      <div className="ag-linha__acoes">
        {a.status === 'pendente' && (
          <button
            className="btn btn--sm"
            onClick={() => onStatus(a, 'confirmado')}
            title="Confirmar agendamento"
          >
            <Check size={14} /> Confirmar
          </button>
        )}
        {a.status === 'confirmado' && (
          <button
            className="btn btn--sm"
            onClick={() => onStatus(a, 'finalizada')}
            title="Finalizar atendimento"
          >
            <CircleCheckBig size={14} /> Finalizar
          </button>
        )}

        <select
          className="ag-sel"
          value={a.status}
          onChange={(e) =>
            onStatus(a, e.target.value as StatusAgendamento)
          }
          aria-label={`Status de ${a.nome}`}
        >
          {STATUS_AGENDAMENTO.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>

        <button
          className="cli-remove"
          onClick={() => onEditar(a)}
          title="Editar agendamento"
          aria-label={`Editar ${a.nome}`}
        >
          <Pencil size={14} />
        </button>

        <button
          className="cli-remove"
          onClick={() => onExcluir(a)}
          title="Excluir agendamento"
          aria-label={`Excluir agendamento de ${a.nome}`}
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}

/* ============================================================
   Formulário de agendamento (novo encaixe ou edição)
   ============================================================ */
type Payload = {
  nome: string;
  whatsapp: string;
  servicoId: string;
  servicoNome: string;
  preco: number;
  taxaPaga?: number;
  inicio: string;
  fim: string;
  pagamento: Agendamento['pagamento'];
  status: StatusAgendamento;
  /** banda escolhida no cartão (undefined limpa — cai na taxa padrão) */
  bandeira?: string;
  /** parcelas do crédito (> 1 = parcelado com juros embutido) */
  parcelas?: number;
};

function FormAgendamento({
  servicos,
  ags,
  formas,
  assinaturas,
  creditos,
  config,
  inicial,
  onSalvar,
  onCancelar,
}: {
  servicos: Servico[];
  ags: Agendamento[];
  formas: FormaPagamento[];
  assinaturas: Assinatura[];
  creditos: CreditoMov[];
  config: Config;
  inicial?: Agendamento;
  onSalvar: (p: Payload) => void;
  onCancelar: () => void;
}) {
  const ativos = servicos.filter((s) => s.ativo);
  const [nome, setNome] = useState(inicial?.nome ?? '');
  const [whats, setWhats] = useState(inicial?.whatsapp ?? '');
  const [servicoId, setServicoId] = useState(
    inicial?.servicoId ?? ativos[0]?.id ?? servicos[0]?.id ?? ''
  );
  const [data, setData] = useState(
    isoDia(inicial ? new Date(inicial.inicio) : new Date())
  );
  const [hora, setHora] = useState(
    inicial ? hhmm(inicial.inicio) : horaPadrao()
  );
  const [pag, setPag] = useState<string>(inicial?.pagamento ?? 'pix');
  const [status, setStatus] = useState<StatusAgendamento>(
    inicial?.status ?? 'pendente'
  );
  const [erro, setErro] = useState('');

  const servico = servicos.find((s) => s.id === servicoId);
  const dur = servico?.duracaoMin ?? 40;
  const [parcelas, setParcelas] = useState(inicial?.parcelas ?? 1);
  const formaAtual = formas.find((f) => f.id === pag);
  const ehCredito =
    !!formaAtual && formaCartao(formaAtual) && tipoCartao(formaAtual) === 'credito';

  /* horários ocupados do dia selecionado */
  const ocupadas = useMemo(() => {
    const p = data.split('-').map(Number);
    if (p.length !== 3 || !p[0]) return [] as [number, number][];
    const ini = new Date(p[0], p[1] - 1, p[2]);
    const fim = new Date(p[0], p[1] - 1, p[2] + 1);
    return ags
      .filter(
        (a) =>
          a.status !== 'cancelado' &&
          a.id !== inicial?.id &&
          new Date(a.inicio) >= ini &&
          new Date(a.inicio) < fim
      )
      .map(
        (a) =>
          [new Date(a.inicio).getTime(), new Date(a.fim).getTime()] as [
            number,
            number
          ]
      );
  }, [data, ags, inicial]);

  const ocupadoEm = (h: string) => {
    const p = data.split('-').map(Number);
    if (p.length !== 3 || !p[0]) return false;
    const [hh, mm] = h.split(':').map(Number);
    const ini = new Date(p[0], p[1] - 1, p[2], hh, mm).getTime();
    const fim = ini + dur * 60000;
    return ocupadas.some(([ai, af]) => ini < af && fim > ai);
  };

  /* opções de horário: grade do salão + o horário atual (se fora da grade) */
  const opcoesHora = useMemo(() => {
    const set = new Set(GRADE);
    if (inicial) set.add(hhmm(inicial.inicio));
    return [...set].sort();
  }, [inicial]);

  const opcoesPag = useMemo(() => {
    // "Pacote" (pagar com plano) só pra cliente com plano ativo
    const temPlano =
      statusCliente({ whatsapp: whats, nome }, assinaturas) === 'plano';
    // "Crédito Cliente" só pra quem tem saldo que cobre o serviço
    const saldoCred = saldoCredito({ agendamentos: ags, creditos }, whats);
    const base = formas
      .filter(
        (f) =>
          f.ativo &&
          (f.id !== 'pacote' || temPlano) &&
          (f.id !== 'credito_cliente' || saldoCred >= (servico?.preco ?? 0))
      )
      .map((f) => ({ id: f.id, nome: f.nome }));
    if (inicial && !base.some((b) => b.id === inicial.pagamento))
      base.unshift({
        id: inicial.pagamento,
        nome:
          formas.find((f) => f.id === inicial.pagamento)?.nome ??
          NOME_PAG[inicial.pagamento] ??
          inicial.pagamento,
      });
    if (!base.length) base.push({ id: 'pix', nome: 'Pix' });
    return base;
  }, [formas, inicial, whats, nome, assinaturas, ags, creditos, servico]);

  /* status do cliente (derivado) — aparece enquanto se preenche */
  const temDado =
    nome.trim().length > 2 || whats.replace(/\D/g, '').length >= 10;
  const stCli = STATUS_CLIENTE[
    statusCliente({ whatsapp: whats, nome }, assinaturas)
  ];

  // "Pacote"/"Crédito Cliente" marcado e a opção sumiu (sem plano/saldo) → volta pra Pix
  useEffect(() => {
    if (
      (pag === 'pacote' || pag === 'credito_cliente') &&
      !opcoesPag.some((o) => o.id === pag)
    )
      setPag('pix');
  }, [pag, opcoesPag]);

  const salvar = () => {
    if (!nome.trim()) return setErro('Informe o nome do cliente.');
    if (!telValido(whats))
      return setErro('WhatsApp inválido (DDD + número, ex.: (11) 91234-5678).');
    if (!servico) return setErro('Escolha o serviço.');
    const ini = new Date(`${data}T${hora}:00`);
    if (isNaN(ini.getTime())) return setErro('Data/hora inválidas.');
    const fim = new Date(ini.getTime() + dur * 60000);
    setErro('');
    // mesmo cálculo do cliente: no cartão a taxa da maquininha vai embutida
    // (a bandeira escolhida na criação mantém a própria taxa na edição)
    const forma = formaAtual;
    const banda = forma && formaCartao(forma) ? inicial?.bandeira : undefined;
    const parc = ehCredito && parcelas > 1 ? parcelas : undefined;
    const t = taxaCartao(config, servico.preco, banda, parc);
    onSalvar({
      nome: nome.trim(),
      whatsapp: whats.trim(),
      servicoId: servico.id,
      servicoNome: servico.nome,
      preco: totalComTaxa(config, servico.preco, banda, parc),
      taxaPaga: t > 0 ? t : undefined,
      inicio: ini.toISOString(),
      fim: fim.toISOString(),
      pagamento: pag as Agendamento['pagamento'],
      bandeira: banda,
      parcelas: parc,
      status,
    });
  };

  return (
    <div className="ag-form">
      <div className="ag-form__head">
        <b>
          <Clock size={16} />{' '}
          {inicial ? 'Editar agendamento' : 'Novo agendamento'}
        </b>
        <button
          className="cli-remove"
          onClick={onCancelar}
          aria-label="Fechar"
        >
          <X size={15} />
        </button>
      </div>

      <div className="field">
        <label>Nome do cliente *</label>
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="Nome completo"
        />
      </div>

      <div className="field">
        <label>WhatsApp *</label>
        <input
          value={whats}
          onChange={(e) => setWhats(mascaraTel(e.target.value))}
          placeholder="(99) 99999-9999"
          inputMode="tel"
        />
        {temDado && (
          <div className="ag-st-cli">
            <span className="muted" style={{ fontSize: 17 }}>
              Status do cliente:
            </span>
            <span className={`cli-st ${stCli.cls}`}>{stCli.label}</span>
            <span className="muted" style={{ fontSize: 16 }}>
              automático
            </span>
          </div>
        )}
      </div>

      <div className="field">
        <label>Serviço *</label>
        <select
          value={servicoId}
          onChange={(e) => setServicoId(e.target.value)}
        >
          {servicos.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nome} — {s.duracaoMin}min — {fmtBRL(s.preco)}
              {s.ativo ? '' : ' (inativo)'}
            </option>
          ))}
        </select>
      </div>

      <div className="ag-grid2">
        <div className="field">
          <label>Data *</label>
          <input
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value)}
          />
        </div>
        <div className="field">
          <label>Horário *</label>
          <select value={hora} onChange={(e) => setHora(e.target.value)}>
            {opcoesHora.map((h) => (
              <option key={h} value={h}>
                {h}
                {ocupadoEm(h) ? ' (ocupado)' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="ag-grid2">
        <div className="field">
          <label>Pagamento</label>
          <select value={pag} onChange={(e) => setPag(e.target.value)}>
            {opcoesPag.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome}
              </option>
            ))}
          </select>
        </div>
        {ehCredito && (
          <div className="field">
            <label>Parcelas</label>
            <select
              value={parcelas}
              onChange={(e) => setParcelas(Number(e.target.value))}
            >
              {Array.from({ length: 4 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? '1x à vista' : `${n}x`}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="field">
          <label>Status do agendamento</label>
          <select
            value={status}
            onChange={(e) =>
              setStatus(e.target.value as StatusAgendamento)
            }
          >
            {STATUS_AGENDAMENTO.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {erro && <p className="ag-erro">{erro}</p>}

      <div className="ag-form__acoes">
        <button className="btn btn--ghost" onClick={onCancelar}>
          Cancelar
        </button>
        <button className="btn" onClick={salvar}>
          <Check size={16} /> {inicial ? 'Salvar' : 'Agendar'}
        </button>
      </div>
    </div>
  );
}

/* ============================================================
   Página
   ============================================================ */
export default function AdminAgenda() {
  const [{ agendamentos, servicos, assinaturas, formasPagamento, produtos, espera, config, creditos }, update] =
    useStore();

  const agora = useMemo(() => new Date(), []);
  const [aba, setAba] = useState<'hoje' | 'mes' | 'espera'>('hoje');
  /** agendamento sendo fechado — mostra a oferta de produtos antes */
  const [fechando, setFechando] = useState<Agendamento | null>(null);
  const [mesSel, setMesSel] = useState({
    y: agora.getFullYear(),
    m: agora.getMonth(),
  });
  const [diaSel, setDiaSel] = useState(agora);
  const [form, setForm] = useState<{
    modo: 'novo' | 'editar';
    inicial?: Agendamento;
  } | null>(null);
  /** formulário da lista de espera */
  const [espNome, setEspNome] = useState('');
  const [espWhats, setEspWhats] = useState('');
  const [espPref, setEspPref] = useState('');

  /* ---------- listas ---------- */
  const doDia = (d: Date) =>
    agendamentos
      .filter((a) => mesmoDia(new Date(a.inicio), d))
      .sort((x, y) => x.inicio.localeCompare(y.inicio));

  const resumo = (lista: Agendamento[]) => ({
    total: lista.length,
    receita: lista
      .filter((a) => !NAO_CONTA.has(a.status))
      .reduce((s, a) => s + a.preco, 0),
    confirmados: lista.filter((a) => a.status === 'confirmado').length,
    pendentes: lista.filter((a) => a.status === 'pendente').length,
    finalizados: lista.filter(
      (a) => a.status === 'finalizada' || a.status === 'editada'
    ).length,
  });

  const listaHoje = doDia(agora);
  const resHoje = resumo(listaHoje);

  /* ---------- mês ---------- */
  const porDiaMes = useMemo(() => {
    const map = new Map<number, Agendamento[]>();
    const ini = new Date(mesSel.y, mesSel.m, 1);
    const fim = new Date(mesSel.y, mesSel.m + 1, 1);
    for (const a of agendamentos) {
      const d = new Date(a.inicio);
      if (d >= ini && d < fim) {
        const k = d.getDate();
        const arr = map.get(k) ?? [];
        arr.push(a);
        map.set(k, arr);
      }
    }
    for (const arr of map.values())
      arr.sort((x, y) => x.inicio.localeCompare(y.inicio));
    return map;
  }, [agendamentos, mesSel]);

  const cells = useMemo(() => {
    const primeiro = primeiroDaSemana(mesSel.y, mesSel.m);
    const ultimo = new Date(mesSel.y, mesSel.m + 1, 0).getDate();
    const out: number[] = [];
    for (let i = 0; i < primeiro; i++) out.push(0);
    for (let d = 1; d <= ultimo; d++) out.push(d);
    while (out.length % 7 !== 0) out.push(0);
    return out;
  }, [mesSel]);

  const listaSel = doDia(diaSel);
  const resSel = resumo(listaSel);

  /* ---------- ações ---------- */
  const mudarMes = (delta: number) => {
    const d = new Date(mesSel.y, mesSel.m + delta, 1);
    setMesSel({ y: d.getFullYear(), m: d.getMonth() });
    setDiaSel(d);
  };

  const irParaHoje = () => {
    setMesSel({ y: agora.getFullYear(), m: agora.getMonth() });
    setDiaSel(agora);
    setAba('hoje');
  };

  const aplicarStatus = (a: Agendamento, novo: StatusAgendamento) =>
    update((d) => ({
      ...d,
      creditos: creditarFaltou(d, a, { ...a, status: novo }),
      agendamentos: d.agendamentos.map((x) =>
        x.id === a.id ? { ...x, status: novo } : x
      ),
    }));

  // Antes de fechar (finalizada) oferece os produtos do estoque — se houver
  // algum com estoque; senão finaliza direto como sempre.
  const temOferta = produtos.some((p) => p.estoque > 0);
  const mudarStatus = (a: Agendamento, novo: StatusAgendamento) => {
    if (novo === 'finalizada' && a.status !== 'finalizada' && temOferta) {
      setFechando(a);
      return;
    }
    aplicarStatus(a, novo);
  };

  const fecharSemVenda = () => {
    if (!fechando) return;
    aplicarStatus(fechando, 'finalizada');
    setFechando(null);
  };

  const concluirComVenda = (
    itens: { produtoId: string; qtd: number }[],
    metodo: string
  ) => {
    if (!fechando) return;
    const alvo = fechando;
    update((d) => {
      const comVenda = aplicarVenda(d, itens, metodo);
      return {
        ...comVenda,
        agendamentos: comVenda.agendamentos.map((x) =>
          x.id === alvo.id ? { ...x, status: 'finalizada' as const } : x
        ),
      };
    });
    setFechando(null);
  };

  // Excluir remove o agendamento e o sync apaga também o doc `slots` no
  // Firestore (o diff local→remoto cobre admin). Confirmacao antes.
  const excluirAgendamento = (a: Agendamento) => {
    const ok = window.confirm(
      `Excluir o agendamento de ${a.nome} (${hhmm(a.inicio)})? Esta ação não pode ser desfeita.`
    );
    if (!ok) return;
    update((d) => ({
      ...d,
      // apaga junto o crédito que este agendamento gerou (se houver)
      creditos: (d.creditos ?? []).filter((c) => c.agId !== a.id),
      agendamentos: d.agendamentos.filter((x) => x.id !== a.id),
    }));
  };

  const salvarForm = (p: Payload) => {
    update((d) => {
      const orig = form?.inicial;
      if (!orig) {
        const novo: Agendamento = {
          id: uid(),
          criadoEm: new Date().toISOString(),
          ...p,
        };
        return {
          ...d,
          creditos: creditarFaltou(d, { ...novo, status: 'pendente' }, novo),
          agendamentos: [...d.agendamentos, novo],
        };
      }
      // editar algo de uma Finalizada → "Editada após Finalizada"
      const statusFinal =
        orig.status === 'finalizada'
          ? p.status === 'finalizada'
            ? 'editada'
            : p.status
          : p.status;
      const merged = { ...orig, ...p, status: statusFinal };
      return {
        ...d,
        creditos: creditarFaltou(d, orig, merged),
        agendamentos: d.agendamentos.map((x) =>
          x.id === orig.id ? merged : x
        ),
      };
    });
    if (p.status !== undefined) {
      const nova = new Date(p.inicio);
      setDiaSel(nova);
      setMesSel({ y: nova.getFullYear(), m: nova.getMonth() });
    }
    setForm(null);
  };

  /* ---------- legenda ---------- */
  const legenda = (
    <div className="ag-legenda">
      {STATUS_AGENDAMENTO.map((s) => (
        <span key={s.id} className="ag-legenda__i">
          <i style={{ background: s.cor }} /> {s.label}
        </span>
      ))}
      <span className="ag-legenda__sep" />
      <span className="ag-legenda__i">
        <i style={{ background: STATUS_CLIENTE.plano.cor }} /> Plano Ativo
      </span>
      <span className="ag-legenda__i">
        <i style={{ background: STATUS_CLIENTE.inadimplente.cor }} />{' '}
        Inadimplente
      </span>
      <span className="ag-legenda__i">
        <i style={{ background: STATUS_CLIENTE.normal.cor }} /> Normal
      </span>
    </div>
  );

  return (
    <AdminShell title="Agenda">
      {/* ---------- abas ---------- */}
      <div className="ag-tabs">
        <button
          className={aba === 'hoje' ? 'ag-tab is-on' : 'ag-tab'}
          onClick={() => setAba('hoje')}
        >
          <CalendarDays size={15} /> Hoje
        </button>
        <button
          className={aba === 'mes' ? 'ag-tab is-on' : 'ag-tab'}
          onClick={() => setAba('mes')}
        >
          <CalendarRange size={15} /> Mês
        </button>
        <button
          className={aba === 'espera' ? 'ag-tab is-on' : 'ag-tab'}
          onClick={() => setAba('espera')}
        >
          <Hourglass size={15} /> Espera
          {espera.length > 0 && (
            <span className="badge" style={{ marginLeft: 6 }}>
              {espera.filter((e) => e.status === 'aguardando').length}
            </span>
          )}
        </button>
        <button
          className="btn btn--sm ag-novo"
          onClick={() => setForm({ modo: 'novo' })}
        >
          <Plus size={15} /> Encaixe
        </button>
      </div>

      {/* ================= HOJE ================= */}
      {aba === 'hoje' && (
        <>
          <div className="ag-cab">
            <div>
              <b className="ag-cab__data">{dataLonga(agora)}</b>
              <div className="muted" style={{ fontSize: 17 }}>
                {resHoje.total} agendamento(s) ·{' '}
                {resHoje.confirmados} confirmado(s) ·{' '}
                {resHoje.pendentes} aguardando · {resHoje.finalizados}{' '}
                finalizado(s)
              </div>
            </div>
            <div className="ag-resumo">
              <span className="ag-pill">
                <Clock size={13} /> {resHoje.total} no dia
              </span>
              <span className="ag-pill ag-pill--dinheiro">
                <Wallet size={13} /> {fmtBRL(resHoje.receita)}
              </span>
            </div>
          </div>

          {listaHoje.length === 0 ? (
            <div className="card dash-empty">
              Nenhum agendamento hoje.{' '}
              <button
                className="btn btn--sm"
                style={{ marginLeft: 8 }}
                onClick={() => setForm({ modo: 'novo' })}
              >
                <Plus size={14} /> Fazer encaixe
              </button>
            </div>
          ) : (
            <div className="ag-lista">
              {listaHoje.map((a) => (
                <LinhaAgendamento
                  key={a.id}
                  a={a}
                  assinaturas={assinaturas}
                  formas={formasPagamento}
                  onStatus={mudarStatus}
                  onEditar={(x) => setForm({ modo: 'editar', inicial: x })}
                  onExcluir={excluirAgendamento}
                />
              ))}
            </div>
          )}

          {legenda}
        </>
      )}

      {/* ================= MÊS ================= */}
      {aba === 'mes' && (
        <>
          <div className="ag-cab">
            <div className="ag-mes-nav">
              <button
                className="cli-remove"
                onClick={() => mudarMes(-1)}
                aria-label="Mês anterior"
              >
                <ChevronLeft size={16} />
              </button>
              <b>
                {MESES[mesSel.m]} {mesSel.y}
              </b>
              <button
                className="cli-remove"
                onClick={() => mudarMes(1)}
                aria-label="Próximo mês"
              >
                <ChevronRight size={16} />
              </button>
            </div>
            <button className="btn btn--ghost btn--sm" onClick={irParaHoje}>
              <CalendarDays size={14} /> Hoje
            </button>
          </div>

          <div className="ag-cal">
            {SEMANA.map((s, i) => (
              <div key={`h${i}`} className="ag-cal__head">
                {s}
              </div>
            ))}
            {cells.map((d, i) => {
              if (d === 0)
                return <div key={`v${i}`} className="ag-cal__vazio" />;
              const data = new Date(mesSel.y, mesSel.m, d);
              const lista = porDiaMes.get(d) ?? [];
              const fechado = !diaAberto(data);
              const ehHoje = mesmoDia(data, agora);
              const sel = mesmoDia(data, diaSel);
              return (
                <button
                  key={d}
                  type="button"
                  className={
                    'ag-dia' +
                    (fechado ? ' ag-dia--fechado' : '') +
                    (ehHoje ? ' ag-dia--hoje' : '') +
                    (sel ? ' ag-dia--sel' : '')
                  }
                  onClick={() => setDiaSel(data)}
                  aria-label={`${d} — ${lista.length} agendamento(s)`}
                >
                  <span className="ag-dia__topo">
                    <span className="ag-dia__n">{d}</span>
                    {lista.length > 0 && (
                      <span className="ag-dia__qtd">{lista.length}</span>
                    )}
                  </span>
                  <span className="ag-dia__hs">
                    {lista.slice(0, 4).map((a) => (
                      <span
                        key={a.id}
                        className="ag-chip"
                        style={{
                          color: metaStatus(a.status).cor,
                          borderColor: metaStatus(a.status).cor,
                        }}
                      >
                        {hhmm(a.inicio)}
                      </span>
                    ))}
                    {lista.length > 4 && (
                      <span className="ag-chip ag-chip--mais">
                        +{lista.length - 4}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {legenda}

          {/* ---- detalhe do dia selecionado ---- */}
          <h2 className="section-title">
            <CalendarDays size={15} /> {dataLonga(diaSel)}
            <span className="badge">{listaSel.length}</span>
            <span className="muted" style={{ fontSize: 17, fontWeight: 400 }}>
              {resSel.total > 0
                ? `${fmtBRL(resSel.receita)} previsto`
                : ''}
            </span>
          </h2>

          {listaSel.length === 0 ? (
            <div className="card dash-empty">
              Sem agendamentos neste dia.{' '}
              <button
                className="btn btn--sm"
                style={{ marginLeft: 8 }}
                onClick={() => setForm({ modo: 'novo' })}
              >
                <Plus size={14} /> Fazer encaixe
              </button>
            </div>
          ) : (
            <div className="ag-lista">
              {listaSel.map((a) => (
                <LinhaAgendamento
                  key={a.id}
                  a={a}
                  assinaturas={assinaturas}
                  formas={formasPagamento}
                  onStatus={mudarStatus}
                  onEditar={(x) => setForm({ modo: 'editar', inicial: x })}
                  onExcluir={excluirAgendamento}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* ================= LISTA DE ESPERA ================= */}
      {aba === 'espera' && (
        <>
          <div className="ag-cab">
            <div>
              <b className="ag-cab__data">Lista de espera</b>
              <div className="muted" style={{ fontSize: 17 }}>
                {espera.filter((e) => e.status === 'aguardando').length} aguardando ·{' '}
                {espera.filter((e) => e.status === 'avisado').length} avisado(s)
              </div>
            </div>
          </div>

          <div className="card" style={{ marginBottom: 12 }}>
            <b style={{ fontSize: 19 }}>Adicionar cliente</b>
            <div className="field" style={{ marginTop: 10 }}>
              <label>Nome *</label>
              <input
                value={espNome}
                onChange={(e) => setEspNome(e.target.value)}
                placeholder="Nome completo"
              />
            </div>
            <div className="field">
              <label>WhatsApp *</label>
              <input
                value={espWhats}
                onChange={(e) => setEspWhats(mascaraTel(e.target.value))}
                placeholder="(99) 99999-9999"
                inputMode="tel"
              />
            </div>
            <div className="field">
              <label>Preferência</label>
              <input
                value={espPref}
                onChange={(e) => setEspPref(e.target.value)}
                placeholder="Ex.: Terça à tarde"
              />
            </div>
            <button
              className="btn"
              disabled={!espNome.trim() || !telValido(espWhats)}
              onClick={() => {
                update((d) => ({
                  ...d,
                  espera: [
                    ...d.espera,
                    {
                      id: uid(),
                      nome: espNome.trim(),
                      whatsapp: espWhats.trim(),
                      preferencia: espPref.trim() || undefined,
                      criadoEm: new Date().toISOString(),
                      status: 'aguardando' as const,
                    },
                  ],
                }));
                setEspNome('');
                setEspWhats('');
                setEspPref('');
              }}
            >
              <Plus size={15} /> Entrar na lista
            </button>
          </div>

          {espera.length === 0 ? (
            <div className="card dash-empty">Ninguém na lista de espera.</div>
          ) : (
            <div className="ag-lista">
              {[...espera]
                .sort((a, b) =>
                  a.status === b.status
                    ? b.criadoEm.localeCompare(a.criadoEm)
                    : a.status === 'aguardando'
                    ? -1
                    : 1
                )
                .map((e) => {
                  const zap = whatsLink(e.whatsapp);
                  const zapAviso = zap
                    ? `${zap}?text=${encodeURIComponent(
                        `Oi, ${e.nome.split(' ')[0]}! Abrimos um horário na Texas e lembrei que você queria agendar 😄 ${
                          e.preferencia ? `(sua preferência: ${e.preferencia})` : ''
                        } Quer o horário?`
                      )}`
                    : '';
                  return (
                    <div className="dash-row" key={e.id}>
                      <span className="dash-row__main">
                        <b>{e.nome}</b>
                        <span className="muted" style={{ fontSize: 17 }}>
                          {e.whatsapp}
                          {e.preferencia ? ` · ${e.preferencia}` : ''}
                        </span>
                      </span>
                      <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                        <span
                          className={
                            e.status === 'aguardando'
                              ? 'badge badge--off'
                              : 'badge'
                          }
                        >
                          {e.status === 'aguardando' ? 'aguardando' : 'avisado'}
                        </span>
                        {zapAviso && e.status === 'aguardando' && (
                          <a
                            className="btn btn--sm"
                            href={zapAviso}
                            target="_blank"
                            rel="noreferrer"
                            title="Avisar que abriu horário"
                            onClick={() =>
                              update((d) => ({
                                ...d,
                                espera: d.espera.map((x) =>
                                  x.id === e.id ? { ...x, status: 'avisado' as const } : x
                                ),
                              }))
                            }
                          >
                            <MessageCircle size={14} /> Avisar
                          </a>
                        )}
                        <button
                          className="cli-remove"
                          aria-label="Remover da lista"
                          onClick={() =>
                            update((d) => ({
                              ...d,
                              espera: d.espera.filter((x) => x.id !== e.id),
                            }))
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </span>
                    </div>
                  );
                })}
            </div>
          )}
        </>
      )}

      {/* ================= OFERECE PRODUTOS (antes de fechar) ================= */}
      {fechando && (
        <OferecerProdutos
          nomeCliente={fechando.nome}
          onConcluir={concluirComVenda}
          onPular={fecharSemVenda}
        />
      )}

      {/* ================= FORMULÁRIO ================= */}
      {form && (
        <div
          className="ag-overlay"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setForm(null);
          }}
        >
          <FormAgendamento
            servicos={servicos}
            ags={agendamentos}
            formas={formasPagamento}
            assinaturas={assinaturas}
            creditos={creditos ?? []}
            config={config}
            inicial={form.inicial}
            onSalvar={salvarForm}
            onCancelar={() => setForm(null)}
          />
        </div>
      )}
    </AdminShell>
  );
}
