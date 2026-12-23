import { lerCSV, dataISO } from './csv.ts';

/**
 * Importação de lançamentos do caixa via CSV.
 * Aceita dois formatos:
 *  1. Tabela simples: cabeçalho com Descricao, Valor e Tipo (entrada|saida)
 *     e Data opcional (dd/mm/aaaa ou aaaa-mm-dd).
 *  2. Relatório exportado do GestãoBLZ (título + resumo no topo; usa só a
 *     seção "DETALHAMENTO DE MOVIMENTAÇÕES", colunas Data,Hora,Tipo,…,Valor).
 *
 * entrada → suplemento (dinheiro manual no caixa)
 * saida   → saída/despesa
 */

export interface MovImportado {
  /** data escolhida no arquivo (yyyy-mm-dd) ou null = agora */
  data: string | null;
  /** hora do arquivo (HH:MM), quando existe — vira o horário do lançamento */
  hora?: string;
  descricao: string;
  valor: number;
  tipo: 'entrada' | 'saida';
}

export interface ResultadoImport {
  ok: MovImportado[];
  /** linhas rejeitadas, ex.: 'linha 4: valor inválido' */
  erros: string[];
}

/**
 * '+40.00' | '49.90' | '1.234,56' | '1,234.56' → número (inválido → NaN).
 * Quem está depois do último separador é a parte decimal.
 */
const parseValor = (s: string): number => {
  let t = s.trim().replace(/R\$\s*/i, '');
  const lc = t.lastIndexOf(',');
  const ld = t.lastIndexOf('.');
  if (lc >= 0 && lc > ld) t = t.replace(/\./g, '').replace(',', '.'); // pt-BR
  else if (lc >= 0 && ld >= 0) t = t.replace(/,/g, '');               // vírgula = milhar
  else if (lc >= 0) t = t.replace(',', '.');                          // só vírgula
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : NaN;
};

const semAcento = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

const TIPO = (s: string): MovImportado['tipo'] | null => {
  const t = semAcento(s);
  if (['entrada', 'ent', 'credit', 'credito', 'receita', 'in'].includes(t)) return 'entrada';
  if (['saida', 'sa', 'despesa', 'debit', 'debito', 'out', 'retirada'].includes(t)) return 'saida';
  return null;
};

export function parseCaixaCSV(texto: string): ResultadoImport {
  // Relatório GestãoBLZ: ignora título/resumo e usa só o detalhamento
  // (mesmo filtro de vazias do lerCSV p/ numerar linhas igual)
  const linhasTxt = texto
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  const det = linhasTxt.findIndex((l) =>
    semAcento(l).includes('detalhamento de movimentacoes')
  );
  const corpo = det >= 0 ? linhasTxt.slice(det + 1).join('\n') : texto;
  const rows = lerCSV(corpo);
  const erros: string[] = [];
  if (!rows.length) return { ok: [], erros: ['arquivo vazio ou ilegível'] };

  // cabeçalho é obrigatório aqui: sem ele não dá pra saber o sinal do valor
  const cab = rows[0].map(semAcento);
  const achar = (...noms: string[]) => cab.findIndex((s) => noms.some((n) => s.includes(n)));
  const colDesc = achar('descricao', 'desc', 'historico', 'lancamento', 'item');
  const colVal = achar('valor', 'value', 'val');
  const colTipo = achar('tipo', 'type', 'natureza');
  const colData = achar('data', 'date', 'dia');
  const colHora = achar('hora', 'hour');

  if (colVal < 0 || colTipo < 0 || colDesc < 0) {
    return {
      ok: [],
      erros: [
        'cabeçalho precisa das colunas Descricao, Valor e Tipo (ex.: Data;Descricao;Valor;Tipo)',
      ],
    };
  }

  const ok: MovImportado[] = [];
  // offset p/ numerar linhas certo quando cortamos o resumo do GestãoBLZ
  const off = det >= 0 ? det + 1 : 0;
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const linha = i + 1 + off;
    const desc = (r[colDesc] ?? '').trim();
    const valorRaw = (r[colVal] ?? '').trim();
    const tipo = TIPO(r[colTipo] ?? '');

    if (!desc) {
      erros.push(`linha ${linha}: sem descrição`);
      continue;
    }
    const valor = parseValor(valorRaw);
    if (!Number.isFinite(valor) || valor === 0) {
      erros.push(`linha ${linha}: valor inválido (${valorRaw || 'vazio'})`);
      continue;
    }
    if (!tipo) {
      erros.push(`linha ${linha}: tipo desconhecido (${r[colTipo] ?? 'vazio'} — use entrada ou saida)`);
      continue;
    }
    const data = colData >= 0 ? dataISO(r[colData] ?? '') : null;
    if (colData >= 0 && (r[colData] ?? '').trim() && !data) {
      erros.push(`linha ${linha}: data inválida (${r[colData]})`);
      continue;
    }
    const hora = colHora >= 0 ? (r[colHora] ?? '').trim() : '';
    ok.push({
      data,
      ...(hora && /^\d{1,2}:\d{2}$/.test(hora) ? { hora } : {}),
      descricao: desc,
      valor: Math.abs(valor),
      tipo,
    });
  }
  return { ok, erros };
}
