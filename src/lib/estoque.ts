// Vendas de produto — funções puras (sem React/Firebase), testáveis em node:
//   node scripts/check-venda.ts
import type { Data, Produto, Venda } from './store';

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
