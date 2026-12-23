import { lerCSV, dataISO } from './csv.ts';

/**
 * Importação de lançamentos do caixa via CSV (pt-BR, separador ';' ou ',').
 * Colunas obrigatórias no cabeçalho: Descricao, Valor, Tipo (entrada|saida).
 * Coluna opcional: Data (dd/mm/aaaa ou aaaa-mm-dd).
 *
 * entrada → suplemento (dinheiro manual no caixa)
 * saida   → saída/despesa
 */

export interface MovImportado {
  /** data escolhida no arquivo (yyyy-mm-dd) ou null = agora */
  data: string | null;
  descricao: string;
  valor: number;
  tipo: 'entrada' | 'saida';
}

export interface ResultadoImport {
  ok: MovImportado[];
  /** linhas rejeitadas, ex.: 'linha 4: valor inválido' */
  erros: string[];
}

/** '49.90' | '1.234,56' → número (inválido → NaN) */
const parseValor = (s: string): number => {
  let t = s.trim().replace(/R\$\s*/i, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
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
  const rows = lerCSV(texto);
  const erros: string[] = [];
  if (!rows.length) return { ok: [], erros: ['arquivo vazio ou ilegível'] };

  // cabeçalho é obrigatório aqui: sem ele não dá pra saber o sinal do valor
  const cab = rows[0].map(semAcento);
  const achar = (...noms: string[]) => cab.findIndex((s) => noms.some((n) => s.includes(n)));
  const colDesc = achar('descricao', 'desc', 'historico', 'lancamento', 'item');
  const colVal = achar('valor', 'value', 'val');
  const colTipo = achar('tipo', 'type', 'natureza');
  const colData = achar('data', 'date', 'dia');

  if (colVal < 0 || colTipo < 0 || colDesc < 0) {
    return {
      ok: [],
      erros: [
        'cabeçalho precisa das colunas Descricao, Valor e Tipo (ex.: Data;Descricao;Valor;Tipo)',
      ],
    };
  }

  const ok: MovImportado[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const linha = i + 1;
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
    ok.push({ data, descricao: desc, valor: Math.abs(valor), tipo });
  }
  return { ok, erros };
}
