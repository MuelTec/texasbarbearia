// Store simples dos dados do painel (localStorage) — Fase 0/1.
// Na Fase 1 troca pra Firestore mantendo a mesma API (get/set/subscribe).
import { useSyncExternalStore } from 'react';
import { CLIENTES_SEED } from './clientes-seed';

const KEY = 'texas-admin-v2';

export interface Servico {
  id: string;
  nome: string;
  duracaoMin: number;
  preco: number;
  /** Promoção: preço promocional (0/ausente = sem promoção) */
  precoPromo?: number;
  /** Dia da promoção: 'dom'|'seg'|'ter'|'qua'|'qui'|'sex'|'sab' | null */
  promoDia?: string | null;
  /** Mini foto de demonstração (dataURL redimensionada — só no painel) */
  foto?: string;
  ativo: boolean;
}

export interface Plano {
  id: string;
  nome: string;
  /** Serviços que o plano cobre (ids de Servico) */
  servicoIds: string[];
  /** Texto livre do plano (ex.: 'ilimitado', '4 por mês') */
  obs?: string;
  /** Dias da semana em que o plano vale: códigos de DIAS */
  dias: string[];
  precoMensal: number;
  /** Nº de assinantes ativos — só aparece no painel (calculado automático) */
  assinantes?: number;
  ativo: boolean;
}

export interface FormaPagamento {
  id: string;
  nome: string;
  ativo: boolean;
  obs: string;
}

export interface DiaHorario {
  ativo: boolean;
  inicio: string; // "09:00"
  fim: string;    // "20:00"
  almocoInicio?: string; // "12:00"
  almocoFim?: string;    // "14:00"
}

export interface Config {
  janelaCancelamento: string; // opção da §5.5
  acaoCancelamento: string;   // opção da §5.5 (inclui estorno)
  bufferMin: number;          // 0 = horário abre pela duração pura
  exigirPixPrevio: boolean;
  /** WhatsApp do profissional (aviso de novo agendamento) — com DDD */
  whatsProf?: string;
  /** Horários de funcionamento personalizados por dia (dom..sab) */
  horarios?: Record<string, DiaHorario>;
  /** Datas fechadas para agendamento (YYYY-MM-DD) — folga do profissional */
  datasFechadas?: string[];
  /** Nº de faltas antes de exigir pagamento adiantado (0 = desligado) */
  faltasLimite?: number;
  /** Bandeiras do cartão: o cliente escolhe no agendamento e cada uma tem
   *  a própria taxa (a única fonte de taxa de cartão) */
  bandeiras?: Bandeira[];
  /** Fotos da vitrine (tela inicial) — máx. 8, geridas no painel */
  vitrineFotos?: string[];
}

/** Bandeira de cartão com a própria taxa da maquininha */
export interface Bandeira {
  id: string;
  nome: string; // ex.: 'Visa', 'Mastercard'
  /** crédito ou débito — filtra as bandeiras pela forma de pagamento escolhida */
  tipo?: 'credito' | 'debito';
  /** taxa à vista (crédito) ou do débito — o tipo (%) vale pra parcelas também */
  taxa?: Taxa;
  /** juros por parcela do crédito (2x/3x/4x) — mesmo tipo da `taxa`;
   *  vazio = cai na menor configurada → à vista */
  j2?: number;
  j3?: number;
  j4?: number;
}

/** Chave Pix estática do salão (BR Code sai com o valor já preenchido) */
export interface PixConfig {
  chave: string;   // chave Pix (telefone, e-mail, CPF/CNPJ ou EVP)
  nome: string;    // nome do recebedor (máx. 25 no BR Code)
  cidade: string;  // cidade (máx. 15 no BR Code)
}

/** Taxa da maquininha por bandeira (cartão fechado na máquina no balcão) */
export interface Taxa {
  tipo: 'percent' | 'fixo';
  /** percent: 0–100 · fixo: R$ cobrado por lançamento */
  valor: number;
}

/** Cliente da base real (importada do CSV da lista de clientes) */
export interface Cliente {
  id: string;
  nome: string;
  telefone: string;
  email: string;
  /** data do cadastro YYYY-MM-DD */
  cadastro: string;
  /** última atividade registrada YYYY-MM-DD */
  ultimaAtiv: string;
  /** 'ativo' (todos na base atual) */
  status: string;
}

/** Produto à venda no balcão (estoque do painel) */
export interface Produto {
  id: string;
  nome: string;
  preco: number;
  /** preço promocional (ausente/0 = sem promoção) */
  promo?: number;
  /** unidades em estoque */
  estoque: number;
  /** mini foto (dataURL redimensionada) — igual aos serviços */
  foto?: string;
}

/** Venda de produto — baixa no estoque + entrada no caixa */
export interface Venda {
  id: string;
  descricao: string; // ex.: '2x Creme Minoxidil'
  valor: number;
  metodo: string; // id da forma de pagamento
  criadoEm: string; // ISO
}

/** Pedido de lista de espera (cliente quer horário cheio) */
export interface Espera {
  id: string;
  nome: string;
  whatsapp: string;
  /** preferência livre, ex.: 'Terça à tarde' */
  preferencia?: string;
  criadoEm: string; // ISO
  /** 'aguardando' | 'avisado' (vaga liberada e cliente contatado) */
  status: 'aguardando' | 'avisado';
}

/** Status possíveis de um AGENDAMENTO (escolhidos ao agendar/editar) */
export type StatusAgendamento =
  | 'pendente'
  | 'confirmado'
  | 'finalizada'
  | 'faltou'
  | 'cancelado'
  | 'estornada'
  | 'editada';

export interface Agendamento {
  id: string;
  servicoId: string;
  servicoNome: string;
  /** valor cobrado do cliente — no cartão já inclui a taxa da maquininha */
  preco: number;
  /** taxa da maquininha embutida em `preco` no ato da cobrança (0 = sem taxa) */
  taxaPaga?: number;
  inicio: string; // ISO
  fim: string;    // ISO
  nome: string;
  whatsapp: string;
  email?: string;
  aniversario?: string; // YYYY-MM-DD (opcional)
  pagamento:
    | 'pix'
    | 'cartao'
    | 'credito'
    | 'debito'
    | 'dinheiro'
    | 'vale'
    | 'pago_agendamento'
    | 'fiado'
    | 'fiado_recebido'
    | 'pacote'
    | 'credito_cliente';
  status: StatusAgendamento;
  criadoEm: string;
  /** id da bandeira escolhida no cartão (quando a taxa veio da bandeira) */
  bandeira?: string;
  /** nº de parcelas escolhidas no crédito (> 1 = parcelado com juros) */
  parcelas?: number;
}

/**
 * Lançamento de crédito de cliente (saldo em conta).
 * Só o painel cria/estorna; o consumo é derivado dos agendamentos pagos
 * com `credito_cliente` — o cliente apenas lê o próprio saldo.
 */
export interface CreditoMov {
  id: string;
  telefone: string; // só dígitos
  nome: string;
  valor: number; // + gera crédito, − estorna
  motivo: string;
  criadoEm: string; // ISO
  agId?: string; // agendamento que gerou (evita duplicar / desfazer)
}

/** Assinatura de plano contratada pelo cliente (Pix manual) */
export interface Assinatura {
  id: string;
  planoId: string;
  planoNome: string;
  valor: number;
  nome: string;
  whatsapp: string;
  /** e-mail do assinante quando conhecido (chave da validação automática) */
  email?: string;
  /** Código do cliente (TX-XXXXXX) — só o painel gera/exibe (registro do adm) */
  codigo?: string;
  txid: string;
  status: 'pendente' | 'confirmado' | 'cancelado';
  criadoEm: string;
}

/**
 * Ocupação resumida — docs `slots` do Firestore.
 * É o que o visitante anônimo enxerga pra calcular disponibilidade
 * (sem nome/telefone de ninguém). O painel continua com a lista completa.
 */
export interface Ocupado {
  id: string;      // id do agendamento correspondente
  inicio: string; // ISO
  fim: string;     // ISO
  status: StatusAgendamento;
}

/* ============================================================
   Rótulos de status — usados na Agenda (hoje e mês) e ao agendar
   ============================================================ */

export interface StatusMeta {
  id: StatusAgendamento;
  label: string;
  curto: string;
  /** classe CSS do badge */
  cls: string;
  /** cor do chip no calendário */
  cor: string;
}

/** Os 7 status do agendamento, na ordem em que aparecem no seletor */
export const STATUS_AGENDAMENTO: StatusMeta[] = [
  { id: 'pendente', label: 'Aguardando', curto: 'Aguardando', cls: 'badge badge--warn', cor: '#f59e0b' },
  { id: 'confirmado', label: 'Confirmada', curto: 'Confirmada', cls: 'badge badge--ok', cor: '#22c55e' },
  { id: 'finalizada', label: 'Finalizada', curto: 'Finalizada', cls: 'badge badge--final', cor: '#4ade80' },
  { id: 'editada', label: 'Editada após Finalizada', curto: 'Editada', cls: 'badge badge--edit', cor: '#60a5fa' },
  { id: 'faltou', label: 'Faltou', curto: 'Faltou', cls: 'badge badge--falta', cor: '#fb923c' },
  { id: 'cancelado', label: 'Cancelada', curto: 'Cancelada', cls: 'badge badge--mute', cor: '#8b8b8b' },
  { id: 'estornada', label: 'Estornada', curto: 'Estornada', cls: 'badge badge--off', cor: '#f87171' },
];

export const metaStatus = (s: StatusAgendamento): StatusMeta =>
  STATUS_AGENDAMENTO.find((m) => m.id === s) ?? STATUS_AGENDAMENTO[0];

/** Set de ids válidos (migração e validação) */
const STATUS_MAP: Record<string, true> = Object.fromEntries(
  STATUS_AGENDAMENTO.map((m) => [m.id, true])
);

/** Status do CLIENTE — derivado automático das assinaturas (não se escolhe) */
export type StatusCliente = 'plano' | 'inadimplente' | 'normal';

export const STATUS_CLIENTE: Record<
  StatusCliente,
  { label: string; cls: string; cor: string }
> = {
  plano: { label: 'Plano Ativo', cls: 'cli-st--plano', cor: '#22c55e' },
  inadimplente: { label: 'Inadimplente', cls: 'cli-st--inad', cor: '#f87171' },
  normal: { label: 'Normal', cls: 'cli-st--normal', cor: '#9ca3af' },
};

/** Vencimento da assinatura = contratação + 1 mês (regra do painel) */
export const venceAssinatura = (criadoEm: string) => {
  const d = new Date(criadoEm);
  d.setMonth(d.getMonth() + 1);
  return d.getTime();
};

/** Identidade do cliente: WhatsApp (só dígitos) ou nome em minúsculas */
export const chaveCliente = (x: { whatsapp?: string; nome: string }) =>
  (x.whatsapp ?? '').replace(/\D/g, '') || x.nome.trim().toLowerCase();

/**
 * Status automático do cliente:
 *  · tem assinatura confirmada e ainda vigente → 'plano' (Plano Ativo)
 *  · tem assinatura, mas nenhuma vigente (pendente ou vencida) → 'inadimplente'
 *  · nunca teve assinatura → 'normal'
 * Casa por TELEFONE ou por NOME (a assinatura pode ter sido feita por qualquer
 * um dos dois) — por isso recebe o objeto `{ whatsapp, nome }`.
 */
export function statusCliente(
  x: { whatsapp?: string; nome?: string },
  assinaturas: Assinatura[]
): StatusCliente {
  const tel = (x.whatsapp ?? '').replace(/\D/g, '');
  const nome = (x.nome ?? '').trim().toLowerCase();
  if (tel.length < 10 && nome.length < 3) return 'normal';

  const minhas = assinaturas.filter((a) => {
    if (a.status === 'cancelado') return false;
    const at = (a.whatsapp ?? '').replace(/\D/g, '');
    const an = (a.nome ?? '').trim().toLowerCase();
    const porTel = tel.length >= 10 && at.length >= 10 && tel === at;
    const porNome = nome.length >= 3 && an.length >= 3 && nome === an;
    return porTel || porNome;
  });
  if (!minhas.length) return 'normal';

  const agora = Date.now();
  const ativa = minhas.some(
    (a) => a.status === 'confirmado' && venceAssinatura(a.criadoEm) >= agora
  );
  return ativa ? 'plano' : 'inadimplente';
}

/** Conta as faltas ('faltou') de um cliente — casa por telefone ou nome */
export function qtdFaltas(
  x: { whatsapp?: string; nome?: string },
  ags: Agendamento[]
): number {
  const tel = (x.whatsapp ?? '').replace(/\D/g, '');
  const nome = (x.nome ?? '').trim().toLowerCase();
  return ags.filter((a) => {
    if (a.status !== 'faltou') return false;
    const at = (a.whatsapp ?? '').replace(/\D/g, '');
    const an = (a.nome ?? '').trim().toLowerCase();
    return (tel.length >= 10 && at === tel) || (nome.length >= 3 && an === nome);
  }).length;
}

/** Lançamento manual do caixa: saída, suplemento ou sangria */
export interface CaixaMov {
  id: string;
  descricao: string;
  valor: number;
  criadoEm: string; // ISO
}
/** nome antigo mantido (mesma forma) */
export type CaixaSaida = CaixaMov;

/** Registro de um fechamento de caixa */
export interface CaixaFechamento {
  id: string;
  abertoEm: string;  // ISO
  fechadoEm: string; // ISO
  saldoInicial: number;
  entradas: number;
  saidas: number;
  suplementos: number;
  sangrias: number;
  saldoFinal: number;
  /** total de taxa de maquininha já descontado no saldo final */
  taxa?: number;
  /** total recebido por forma de pagamento */
  metodos: Record<string, number>;
  /** campos legados (registros antigos) */
  pix?: number;
  credito?: number;
  debito?: number;
  dinheiro?: number;
  cartao?: number;
}

/**
 * Totais por forma de pagamento de um fechamento.
 * Registros antigos não têm `metodos` — sai dos campos legados.
 */
export const metodosDe = (f: CaixaFechamento): Record<string, number> => {
  if (f.metodos) return f.metodos;
  return {
    pix: f.pix ?? 0,
    credito: f.credito ?? 0,
    debito: f.debito ?? 0,
    dinheiro: f.dinheiro ?? 0,
    cartao: f.cartao ?? 0,
  };
};

/** Ajuste manual de estoque (entrada/saída fora de venda) — histórico */
export interface MovEstoque {
  id: string;
  produto: string;
  delta: number; // +entra / −sai
  criadoEm: string; // ISO
}

/** Guia de caixa do painel */
export interface Caixa {
  aberto: boolean;
  abertoEm: string; // ISO ('' quando fechado)
  saldoInicial: number;
  /** despesas pagas do caixa */
  saidas: CaixaMov[];
  /** entradas manuais de dinheiro (troco, suplemento) */
  suplementos: CaixaMov[];
  /** retiradas de dinheiro (banco / cofre) */
  sangrias: CaixaMov[];
  /** vendas de produto (estoque → caixa) */
  vendas?: Venda[];
  /** ajustes manuais de estoque (+/−) — movimentação do painel */
  movs?: MovEstoque[];
  historico: CaixaFechamento[];
}

/**
 * Fiado não é dinheiro em caixa — fica fora do total de entradas
 * (aparece como "a receber").
 */
export const ENTRA_NO_CAIXA = (m: string) => m !== 'fiado';

/**
 * Taxa da maquininha cobrada num lançamento no cartão.
 * A bandeira é a única fonte de taxa: sem `bandeiraId` ou sem taxa na
 * bandeira = 0 (formas que não são cartão nunca passam bandeira).
 * `parcelas` (até 4x) usa o juro da parcela na bandeira (j2/j3/j4, quanto
 * mais vezes maior); sem juro configurado cai no da menor parcela → à vista.
 * Fixo é por lançamento; o teto evita a taxa estornar o próprio valor.
 */
export const taxaCartao = (
  cfg: Config,
  valor: number,
  bandeiraId?: string,
  parcelas = 1
): number => {
  const b = bandeiraId ? cfg.bandeiras?.find((x) => x.id === bandeiraId) : undefined;
  const faixa =
    parcelas >= 4
      ? b?.j4 ?? b?.j3 ?? b?.j2
      : parcelas === 3
      ? b?.j3 ?? b?.j2
      : parcelas === 2
      ? b?.j2
      : undefined;
  const t: Taxa | undefined =
    b?.taxa && faixa !== undefined ? { tipo: b.taxa.tipo, valor: faixa } : b?.taxa;
  if (!t || !(t.valor > 0)) return 0;
  const v = t.tipo === 'percent' ? (valor * t.valor) / 100 : t.valor;
  return Math.min(v, valor);
};

/** É forma de cartão? (ids canônicos + formas extras criadas no painel) */
export const formaCartao = (f: { id: string; nome: string }): boolean =>
  ['credito', 'debito', 'cartao'].includes(f.id) || /cart[aã]o/i.test(f.nome);

/** Tipo (crédito/débito) de uma forma de cartão — null quando genérica */
export const tipoCartao = (f: { id: string; nome: string }): 'credito' | 'debito' | null => {
  if (f.id === 'credito') return 'credito';
  if (f.id === 'debito') return 'debito';
  const cred = /cr[eé]dito/i.test(f.nome);
  const deb = /d[eé]bito/i.test(f.nome);
  return cred && !deb ? 'credito' : deb && !cred ? 'debito' : null;
};

/** Bandeiras compatíveis com o tipo da forma escolhida (sem tipo = todas) */
export const bandeirasDoTipo = (
  bs: Bandeira[],
  tipo: 'credito' | 'debito' | null
): Bandeira[] => (tipo ? bs.filter((b) => !b.tipo || b.tipo === tipo) : bs);

/** Total que o cliente paga no cartão: base + taxa somada (centavos certos) */
export const totalComTaxa = (
  cfg: Config,
  base: number,
  bandeiraId?: string,
  parcelas = 1
): number => Math.round((base + taxaCartao(cfg, base, bandeiraId, parcelas)) * 100) / 100;

/** telefone comparável: só dígitos e sem o 55 do país na frente */
export const telNormal = (s: string) => {
  let d = (s ?? '').replace(/\D/g, '');
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
  return d;
};

/**
 * Telefone enquanto o cliente digita: só dígitos (máx. 11) com máscara
 * brasileira — "(11) 91234-5678". Colar também é formatado.
 */
export const mascaraTel = (v: string): string => {
  const d = v.replace(/\D/g, '').slice(0, 11);
  if (!d) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};

/** DDDs válidos do Brasil */
const DDDS = new Set(
  '11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 64 65 66 67 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99'.split(
    ' '
  )
);

/** Telefone válido de verdade: DDD brasileiro + fixo (8) ou celular (9 iniciando em 9) */
export const telValido = (v: string): boolean => {
  const d = telNormal(v);
  if (!DDDS.has(d.slice(0, 2))) return false;
  const resto = d.slice(2);
  if (resto.length === 9) return resto[0] === '9'; // celular
  if (resto.length === 8) return true; // fixo
  return false;
};

/**
 * Saldo de crédito do cliente: lançamentos gerados − agendamentos já pagos
 * com `credito_cliente` (cancelado/estornada devolve o crédito).
 * O consumo é derivado — o cliente não escreve nada, só lê o próprio saldo.
 */
export const saldoCredito = (
  d: { agendamentos: Agendamento[]; creditos?: CreditoMov[] },
  tel: string
): number => {
  const alvo = telNormal(tel);
  if (alvo.length < 10) return 0;
  const gerado = (d.creditos ?? [])
    .filter((c) => telNormal(c.telefone) === alvo)
    .reduce((s, c) => s + c.valor, 0);
  const usado = d.agendamentos
    .filter(
      (a) =>
        a.pagamento === 'credito_cliente' &&
        a.status !== 'cancelado' &&
        a.status !== 'estornada' &&
        telNormal(a.whatsapp) === alvo
    )
    .reduce((s, a) => s + a.preco, 0);
  return Math.round((gerado - usado) * 100) / 100;
};

/**
 * Crédito de cliente gerado por "Faltou" em pagamento já pago (Pix ou
 * crédito usado). Dedupe por agendamento (`agId`): marcar/desmarcar faltou
 * cria/remove o lançamento — o saldo nunca duplica.
 */
export const creditarFaltou = (
  d: { creditos?: CreditoMov[] },
  antes: Agendamento,
  depois: Agendamento
): CreditoMov[] => {
  const creditos = d.creditos ?? [];
  const pagPago =
    depois.pagamento === 'pix' || depois.pagamento === 'credito_cliente';
  if (
    depois.status === 'faltou' &&
    antes.status !== 'faltou' &&
    pagPago &&
    depois.preco > 0 &&
    !creditos.some((c) => c.agId === depois.id)
  ) {
    return [
      ...creditos,
      {
        id: uid(),
        telefone: (depois.whatsapp ?? '').replace(/\D/g, ''),
        nome: depois.nome,
        valor: depois.preco,
        motivo: `Faltou — ${depois.servicoNome}`,
        criadoEm: new Date().toISOString(),
        agId: depois.id,
      },
    ];
  }
  if (antes.status === 'faltou' && depois.status !== 'faltou') {
    return creditos.filter((c) => c.agId !== depois.id);
  }
  return creditos;
};

export interface Data {
  servicos: Servico[];
  planos: Plano[];
  formasPagamento: FormaPagamento[];
  config: Config;
  pix: PixConfig;
  agendamentos: Agendamento[];
  assinaturas: Assinatura[];
  /** base real de clientes (CSV importado) */
  clientes: Cliente[];
  /** estoque de produtos à venda no balcão */
  produtos: Produto[];
  /** lista de espera de horários */
  espera: Espera[];
  /** guia de caixa: abertura, saídas e histórico */
  caixa: Caixa;
  /** lançamentos de crédito de cliente (saldo em conta) */
  creditos?: CreditoMov[];
  /** ocupações vindas do Firestore (disponibilidade pública) */
  slots: Ocupado[];
  /** marca que as migrações já rodaram (planos novo formato) */
  v3?: boolean;
  /** migração do caixa (suplementos/sangrias + formas do relatório) */
  v5?: boolean;
}

// ---------- Dias da semana (promoção) ----------
export const DIAS = [
  ['dom', 'Domingo'],
  ['seg', 'Segunda'],
  ['ter', 'Terça'],
  ['qua', 'Quarta'],
  ['qui', 'Quinta'],
  ['sex', 'Sexta'],
  ['sab', 'Sábado'],
] as const;

export const diaCodigo = (d = new Date()) =>
  ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'][d.getDay()];

/** Nomes por extenso (ex.: "Terça-feira") — usados nos planos */
export const DIAS_LONGOS: Record<string, string> = {
  dom: 'Domingo',
  seg: 'Segunda-feira',
  ter: 'Terça-feira',
  qua: 'Quarta-feira',
  qui: 'Quinta-feira',
  sex: 'Sexta-feira',
  sab: 'Sábado',
};

/** ['ter','qua'] => 'Terça-feira, Quarta-feira' */
export const diasNome = (dias: string[]) =>
  dias.map((d) => DIAS_LONGOS[d] ?? d).join(', ');



/** Preço vigente hoje (aplica promo se hoje é o dia) */
export function precoAtual(s: Servico, hoje = diaCodigo()): number {
  if (s.precoPromo && s.precoPromo > 0 && s.promoDia && s.promoDia === hoje) {
    return s.precoPromo;
  }
  return s.preco;
}

export const temPromo = (s: Servico) =>
  Boolean(s.precoPromo && s.precoPromo > 0 && s.promoDia);

export const fmtBRL = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// ---------- Lista de preços da Texas (enviada pelo cliente 17/12/2026) ----------
const s = (
  n: number,
  nome: string,
  preco: number,
  duracaoMin: number,
  promo?: { preco: number; dia: string }
): Servico => ({
  id: `s${String(n).padStart(2, '0')}`,
  nome,
  preco,
  duracaoMin,
  precoPromo: promo?.preco ?? 0,
  promoDia: promo?.dia ?? null,
  ativo: true,
});

const SERVICOS_SEED: Servico[] = [
  s(1, 'Corte', 40, 40),
  s(2, 'Corte + Barba + Sobrancelha + Escova', 85, 50, { preco: 60, dia: 'qua' }),
  s(3, 'Corte + Barba', 70, 50),
  s(4, 'Barba', 40, 30),
  s(5, 'Corte + Sobrancelha', 55, 40),
  s(6, 'Hidratação Capilar', 25, 10),
  s(7, 'Sobrancelha', 15, 10),
  s(8, 'Corte + Selagem', 140, 110),
  s(9, 'Limpeza Pele', 25, 20),
  s(10, 'Pigmentação Cabelo', 35, 25),
  s(11, 'Pigmentação Barba', 30, 25),
  s(12, 'Selagem', 100, 100),
  s(13, 'Botox', 100, 60),
  s(14, 'Corte + Hidratação', 65, 50),
  s(15, 'Penteado', 20, 10),
  s(16, 'Depilação Nariz', 15, 10),
  s(17, 'Depilação Ouvido', 15, 15),
  s(18, 'Corte + Limpeza de Pele', 65, 50),
  s(19, 'Pezinho acabamento', 15, 10),
  s(20, 'Corte Só tesoura', 50, 40),
];

// ---------- Planos (enviados pelo cliente 17/12/2026) ----------
const TER_SAB = ['ter', 'qua', 'qui', 'sex', 'sab'];
const TER_QUI = ['ter', 'qua', 'qui'];

const PLANOS_SEED: Plano[] = [
  {
    id: 'p01',
    nome: 'Corte + Barba (Terça a Sábado)',
    servicoIds: ['s03'], // Corte + Barba
    dias: TER_SAB,
    precoMensal: 169.99,
    assinantes: 3,
    ativo: true,
  },
  {
    id: 'p02',
    nome: 'Cabelo (Terça a Sábado)',
    servicoIds: ['s01'], // Corte
    dias: TER_SAB,
    precoMensal: 99.99,
    assinantes: 3,
    ativo: true,
  },
  {
    id: 'p03',
    nome: 'Cabelo (Terça a Quinta)',
    servicoIds: ['s01', 's05'], // Corte + Corte e Sobrancelha
    dias: TER_QUI,
    precoMensal: 89.99,
    assinantes: 0,
    ativo: true,
  },
];

const DEFAULT: Data = {
  servicos: SERVICOS_SEED,
  planos: PLANOS_SEED,
  formasPagamento: [
    { id: 'pix', nome: 'Pix (valor calculado)', ativo: true, obs: 'QR gerado com o valor dos cortes' },
    { id: 'credito', nome: 'Cartão de crédito', ativo: true, obs: 'Maquininha no local' },
    { id: 'debito', nome: 'Cartão de débito', ativo: true, obs: 'Maquininha no local' },
    { id: 'dinheiro', nome: 'Dinheiro', ativo: true, obs: '' },
    { id: 'vale', nome: 'Vale / crédito do cliente', ativo: false, obs: 'Saldo em conta' },
    // ——— mesmos nomes do relatório do GestãoBLZ ———
    { id: 'pago_agendamento', nome: 'Pago no Agendamento', ativo: true, obs: 'Recebido no local, na hora do atendimento' },
    { id: 'fiado', nome: 'Fiado', ativo: true, obs: 'Anotado — dinheiro a receber (não entra no caixa)' },
    { id: 'fiado_recebido', nome: 'Fiado Recebido', ativo: true, obs: 'Pagamento de um fiado anterior' },
    { id: 'pacote', nome: 'Pacote', ativo: true, obs: 'Pacote / plano fechado' },
    { id: 'credito_cliente', nome: 'Crédito Cliente', ativo: true, obs: 'Usa o saldo em conta do cliente' },
  ],
  config: {
    janelaCancelamento: '24',       // horas
    acaoCancelamento: 'estorno',     // estorno | manter | creditar | so-avisar
    bufferMin: 0,                    // regra do cliente: abre pela duração
    exigirPixPrevio: false,
    whatsProf: '',                   // WhatsApp do profissional (aviso de agendamento)
    datasFechadas: [],               // datas fechadas (folga do profissional)
    faltasLimite: 0,                 // 0 = não exige pagamento adiantado
    horarios: {
      dom: { ativo: false, inicio: '09:00', fim: '20:00' },
      seg: { ativo: false, inicio: '09:00', fim: '20:00' },
      ter: { ativo: true, inicio: '09:00', fim: '20:00', almocoInicio: '12:00', almocoFim: '14:00' },
      qua: { ativo: true, inicio: '09:00', fim: '20:00', almocoInicio: '12:00', almocoFim: '14:00' },
      qui: { ativo: true, inicio: '09:00', fim: '20:00', almocoInicio: '12:00', almocoFim: '14:00' },
      sex: { ativo: true, inicio: '09:00', fim: '20:00', almocoInicio: '12:00', almocoFim: '14:00' },
      sab: { ativo: true, inicio: '09:00', fim: '20:00', almocoInicio: '12:00', almocoFim: '14:00' },
    },
  },
  pix: {
    chave: '',                       // admin cola a chave em Pagamentos
    nome: 'TEXAS BARBEARIA',
    cidade: 'IMPERATRIZ',
  },
  agendamentos: [],
  assinaturas: [],
  clientes: CLIENTES_SEED,
  produtos: [],
  espera: [],
  slots: [],
  caixa: {
    aberto: false,
    abertoEm: '',
    saldoInicial: 0,
    saidas: [],
    suplementos: [],
    sangrias: [],
    historico: [],
  },
};

let data: Data = load();

function load(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Data> & {
        planos?: (Partial<Plano> & { cortesInclusos?: number })[];
      };
      const out: Data = { ...DEFAULT, ...parsed } as Data;

      // Migração v2 → v3: planos no formato novo (serviços, dias, assinantes)
      if (!out.v3) {
        const antigos = (parsed.planos ?? []) as (Partial<Plano> & {
          cortesInclusos?: number;
        })[];
        const migrados: Plano[] = antigos.map((p, i) => ({
          id: p.id ?? `p${i + 1}`,
          nome: p.nome ?? 'Plano',
          servicoIds: p.servicoIds ?? [],
          dias: p.dias ?? [...TER_SAB],
          precoMensal: p.precoMensal ?? 0,
          assinantes: p.assinantes ?? 0,
          ativo: p.ativo ?? true,
        }));
        out.planos = migrados.length ? migrados : PLANOS_SEED;
        out.v3 = true;
        localStorage.setItem(KEY, JSON.stringify(out));
      }

      // Migração v3 → v4: status 'atendido' vira 'finalizada' (idempotente)
      let mudou = false;
      out.agendamentos = out.agendamentos.map((a) => {
        if ((a.status as string) === 'atendido') {
          mudou = true;
          return { ...a, status: 'finalizada' as StatusAgendamento };
        }
        if (!(a.status in STATUS_MAP)) {
          mudou = true;
          return { ...a, status: 'pendente' as StatusAgendamento };
        }
        return a;
      });
      if (mudou) localStorage.setItem(KEY, JSON.stringify(out));

      // Migração v4 → v5: caixa ganhou suplementos/sangrias e o catálogo
      // ganhou as formas do relatório (Pago no Agendamento, Fiado, …)
      let v5 = false;
      if (!Array.isArray(out.caixa.suplementos)) {
        out.caixa.suplementos = [];
        v5 = true;
      }
      if (!Array.isArray(out.caixa.sangrias)) {
        out.caixa.sangrias = [];
        v5 = true;
      }
      if (!out.v5) {
        const faltantes = DEFAULT.formasPagamento.filter(
          (f) => !out.formasPagamento.some((x) => x.id === f.id)
        );
        if (faltantes.length)
          out.formasPagamento = [...out.formasPagamento, ...faltantes];
        out.v5 = true;
        v5 = true;
      }
      if (v5) localStorage.setItem(KEY, JSON.stringify(out));
      return out;
    }
  } catch {}
  return DEFAULT;
}

const listeners = new Set<() => void>();

/**
 * Hook do sync com o Firestore (src/lib/sync.ts).
 * Recebe (prev, next) a cada escrita local pra calcular o diff e subir.
 */
let localHook: ((prev: Data, next: Data) => void) | null = null;

export function setLocalChangeHook(fn: ((prev: Data, next: Data) => void) | null) {
  localHook = fn;
}

/** Estado atual do store — para o sync ler fora do React */
export const currentData = (): Data => data;

/**
 * Aplica campos atualizados a partir do Firestore (snapshot remoto).
 * Só re-renderiza (e regrava o cache) se o conteúdo realmente mudou.
 */
export function applyRemotePatch(patch: Partial<Data>) {
  const mudou = (Object.keys(patch) as (keyof Data)[]).some(
    (k) => JSON.stringify(data[k]) !== JSON.stringify(patch[k])
  );
  if (!mudou) return;
  data = { ...data, ...patch };
  persist();
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {}
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useStore(): [Data, (fn: (d: Data) => Data) => void] {
  const snapshot = useSyncExternalStore(subscribe, () => data);
  const update = (fn: (d: Data) => Data) => {
    // base = estado atual (não o snapshot da render — evita perder
    // updates que acontecem no mesmo tick)
    const prev = data;
    const next = fn(prev);
    if (next === prev) return;
    data = next;
    persist();
    localHook?.(prev, next);
  };
  return [snapshot, update];
}

export const uid = () => Math.random().toString(36).slice(2, 10);
