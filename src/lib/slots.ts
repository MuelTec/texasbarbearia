// Motor de slots — Texas Barbearia
// Regras do salão (§4.1 do estudo):
//  • Ter–Sáb: 09:00–12:00 e 14:00–20:00 (almoço 12–14 fixo, dom/seg fechado)
//  • Horário abre pela DURAÇÃO do serviço (buffer = 0)
//  • O próximo horário livre abre exatamente quando o anterior termina
//  • Serviço precisa terminar até 20:00 · antecedência mínima de 1h

import type { Agendamento, Config, DiaHorario } from './store';

/** Intervalo que bloqueia horário: o Agendamento completo ou o doc `slots` */
export type Ocupacao = Pick<Agendamento, 'inicio' | 'fim' | 'status'>;

const CHAVES_DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];

const pMin = (h: string) => {
  const [hh, mm] = (h || '00:00').split(':').map(Number);
  return (hh || 0) * 60 + (mm || 0);
};

/** 'YYYY-MM-DD' local de uma data */
const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;

/** Data fechada pelo admin (folga do profissional) */
export const dataFechada = (data: Date, config?: Config) =>
  Boolean(config?.datasFechadas?.includes(ymd(data)));

export const DEFAULT_HORARIOS: Record<string, DiaHorario> = {
  dom: { ativo: false, inicio: '09:00', fim: '20:00' },
  seg: { ativo: false, inicio: '09:00', fim: '20:00' },
  ter: { ativo: true, inicio: '09:00', fim: '20:00', almocoInicio: '12:00', almocoFim: '14:00' },
  qua: { ativo: true, inicio: '09:00', fim: '20:00', almocoInicio: '12:00', almocoFim: '14:00' },
  qui: { ativo: true, inicio: '09:00', fim: '20:00', almocoInicio: '12:00', almocoFim: '14:00' },
  sex: { ativo: true, inicio: '09:00', fim: '20:00', almocoInicio: '12:00', almocoFim: '14:00' },
  sab: { ativo: true, inicio: '09:00', fim: '20:00', almocoInicio: '12:00', almocoFim: '14:00' },
};

/** Janelas padrão para compatibilidade retroativa */
export const JANELAS: [number, number][] = [
  [9 * 60, 12 * 60],
  [14 * 60, 20 * 60],
];

/**
 * Retorna as janelas livres do dia (ex.: [ [9*60, 12*60], [14*60, 20*60] ])
 */
export function getJanelasDoDia(data: Date, config?: Config): [number, number][] {
  if (dataFechada(data, config)) return [];
  const chave = CHAVES_DIAS[data.getDay()];
  const h = config?.horarios?.[chave] ?? DEFAULT_HORARIOS[chave];

  if (!h || !h.ativo) return [];

  const ini = pMin(h.inicio);
  const fim = pMin(h.fim);

  // Sem intervalo de almoço
  if (!h.almocoInicio || !h.almocoFim) {
    return [[ini, fim]];
  }

  const aIni = pMin(h.almocoInicio);
  const aFim = pMin(h.almocoFim);

  // Intervalo de almoço divide o dia em dois períodos
  return [
    [ini, aIni],
    [aFim, fim],
  ];
}

export function diaAberto(data: Date, config?: Config): boolean {
  if (dataFechada(data, config)) return false;
  const chave = CHAVES_DIAS[data.getDay()];
  const h = config?.horarios?.[chave] ?? DEFAULT_HORARIOS[chave];
  return Boolean(h?.ativo);
}

const PASSO_GRADE = 30; // minutos — grade base de horários
const ANTHERENCIA_MIN = 60; // 1 hora de antecedência

export const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export const fmtHora = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

export const mesmoDia = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const minDoDia = (d: Date) => d.getHours() * 60 + d.getMinutes();


export interface Slot {
  min: number;
  hora: string;
  disponivel: boolean;
}

/**
 * Horários de um dia para um serviço de `duracaoMin`.
 * Inclui a grade de 30min + os horários em que um atendimento TERMINA
 * (regra do salão: próximo corte abre quando o anterior acaba).
 */
export function horariosDoDia(
  data: Date,
  duracaoMin: number,
  ags: Ocupacao[],
  config?: Config, // <-- novo parâmetro
  agora = new Date()
): Slot[] {
  if (!diaAberto(data, config)) return [];

  const janelas = getJanelasDoDia(data, config);
  if (!janelas.length) return [];

  // Atendimentos do dia (cancelados não bloqueiam)
  const ocup = ags
    .filter((a) => a.status !== 'cancelado' && mesmoDia(new Date(a.inicio), data))
    .map((a) => [minDoDia(new Date(a.inicio)), minDoDia(new Date(a.fim))] as [number, number])
    .sort((x, y) => x[0] - y[0]);

  // Candidatos: início de cada janela + grade de 30min + fim de cada atendimento
  const cands = new Set<number>();
  for (const [ini, fim] of janelas) {
    for (let t = ini; t < fim; t += PASSO_GRADE) cands.add(t);
    // Próximo horário abre quando o anterior acaba (se cair na janela)
    for (const [, af] of ocup) if (af >= ini && af < fim) cands.add(af);
  }

  const isHoje = mesmoDia(data, agora);
  const limite = minDoDia(agora) + ANTHERENCIA_MIN;

  return [...cands]
    .sort((a, b) => a - b)
    .map((t) => {
      const fimT = t + duracaoMin;
      // cabe inteiro dentro de alguma janela (respeita almoço e fim do expediente)
      const cabe = janelas.some(([ini, f]) => t >= ini && fimT <= f);
      // não colide com nenhum atendimento existente
      const livre = !ocup.some(([ai, af]) => t < af && fimT > ai);
      // não é passado (hoje: respeita antecedência de 1h)
      const futuro = !isHoje || t >= limite;
      return { min: t, hora: fmtHora(t), disponivel: cabe && livre && futuro };
    });
}

export const diaTemHorario = (
  data: Date,
  duracaoMin: number,
  ags: Ocupacao[],
  config?: Config,
  agora = new Date()
) => horariosDoDia(data, duracaoMin, ags, config, agora).some((s) => s.disponivel);

export interface DiaMes {
  dia: number;
  disponivel: boolean;
  hoje: boolean;
}

/** Dias de um mês com disponibilidade (para o calendário) */
export function mesDisponibilidades(
  ano: number,
  mes: number,
  duracaoMin: number,
  ags: Ocupacao[],
  config?: Config,
  agora = new Date()
): DiaMes[] {
  const ultimo = new Date(ano, mes + 1, 0).getDate();
  const inicioHoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  const out: DiaMes[] = [];
  for (let d = 1; d <= ultimo; d++) {
    const data = new Date(ano, mes, d);
    const futuro = data >= inicioHoje;
    out.push({
      dia: d,
      disponivel: futuro && diaTemHorario(data, duracaoMin, ags, config, agora),
      hoje: mesmoDia(data, agora),
    });
  }
  return out;
}

/** Primeiro dia disponível a partir de hoje (auto-seleção) */
export function primeiroDiaDisponivel(
  duracaoMin: number,
  ags: Ocupacao[],
  config?: Config,
  agora = new Date()
): Date | null {
  for (let i = 0; i < 60; i++) {
    const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + i);
    if (diaTemHorario(d, duracaoMin, ags, config, agora)) return d;
  }
  return null;
}

/** 0..5 = índice do primeiro dia da semana (0 = domingo) */
export const primeiroDaSemana = (ano: number, mes: number) =>
  new Date(ano, mes, 1).getDay();

export const dataCurta = (d: Date) =>
  `${SEMANA[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')}/${String(
    d.getMonth() + 1
  ).padStart(2, '0')}`;
