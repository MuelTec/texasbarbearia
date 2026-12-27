// Vendas de produto — funções puras (sem React/Firebase), testáveis em node:
//   node scripts/check-venda.ts
import type { Caixa, Data, Produto, Venda } from './store';

/** Preço efetivo: promoção vale quando existe, é maior que 0 e menor que o normal */
export const precoEfetivo = (p: Produto): number =>
  p.promo && p.promo > 0 && p.promo < p.preco ? p.promo : p.preco;

/**
 * Registra venda de produtos: baixa no estoque + lança em caixa.vendas.
 * Só toca em `produtos` e `caixa` — status do agendamento é chamada à parte.
 * Guarda de confiança: nunca vende mais do que o estoque tem (qtd cortada
 * no limite; produto sem estoque é ignorado).
 */
export function aplicarVenda(
  d: Data,
  itens: { produtoId: string; qtd: number }[],
  metodo: string
): Data {
  const novas: Venda[] = [];
  const produtos = d.produtos.map((p) => {
    const item = itens.find((i) => i.produtoId === p.id);
    if (!item || item.qtd <= 0) return p;
    const qtd = Math.min(Math.floor(item.qtd), p.estoque);
    if (qtd <= 0) return p;
    novas.push({
      id: Math.random().toString(36).slice(2, 10),
      descricao: `${qtd}x ${p.nome}`,
      valor: precoEfetivo(p) * qtd,
      metodo,
      criadoEm: new Date().toISOString(),
    });
    return { ...p, estoque: p.estoque - qtd };
  });
  if (!novas.length) return d;
  return {
    ...d,
    produtos,
    caixa: { ...d.caixa, vendas: [...(d.caixa.vendas ?? []), ...novas] },
  };
}

/** Agrega vendas por produto — mais vendidos primeiro (qtd, depois valor) */
export function maisVendidos(
  vendas: Venda[]
): { nome: string; qtd: number; valor: number }[] {
  const mapa = new Map<string, { qtd: number; valor: number }>();
  for (const v of vendas) {
    // descrição da venda: '2x Creme Minoxidil' → qtd 2, nome 'Creme Minoxidil'
    const m = /^(\d+)x\s+(.+)$/.exec(v.descricao);
    const nome = m ? m[2] : v.descricao;
    const qtd = m ? Number(m[1]) : 1;
    const at = mapa.get(nome) ?? { qtd: 0, valor: 0 };
    at.qtd += qtd;
    at.valor += v.valor;
    mapa.set(nome, at);
  }
  return [...mapa.entries()]
    .map(([nome, x]) => ({ nome, ...x }))
    .sort((a, b) => b.qtd - a.qtd || b.valor - a.valor);
}

/** Histórico único (vendas + ajustes manuais), mais recente primeiro */
export function movimentacao(caixa: Pick<Caixa, 'vendas' | 'movs'>): {
  id: string;
  texto: string;
  quando: string;
  valor: number;
}[] {
  return [
    ...(caixa.vendas ?? []).map((v) => ({
      id: v.id,
      texto: `Venda: ${v.descricao}`,
      quando: v.criadoEm,
      valor: v.valor,
    })),
    ...(caixa.movs ?? []).map((m) => ({
      id: m.id,
      texto: `${m.delta > 0 ? '+' : ''}${m.delta} × ${m.produto}`,
      quando: m.criadoEm,
      valor: 0,
    })),
  ].sort((a, b) => b.quando.localeCompare(a.quando));
}
