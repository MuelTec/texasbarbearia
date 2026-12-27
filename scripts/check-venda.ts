// Auto-checagem do estoque/venda (preço com promoção + baixa + caixa).
// Roda sem build: `node scripts/check-venda.ts`
import { precoEfetivo, aplicarVenda, maisVendidos, movimentacao } from '../src/lib/estoque.ts';
import type { Data, Produto } from '../src/lib/store.ts';

let falhas = 0;
const ok = (cond: boolean, rotulo: string) => {
  if (!cond) falhas++;
  console.log(`${cond ? 'ok ' : 'FALHA'} ${rotulo}`);
};

const prod = (s: Partial<Produto>): Produto => ({
  id: 'p1',
  nome: 'Minoxidil',
  preco: 50,
  estoque: 5,
  ...s,
});

// ---- precoEfetivo ----
ok(precoEfetivo(prod({ promo: 40 })) === 40, 'promo menor que o preço vale');
ok(precoEfetivo(prod({ promo: 0 })) === 50, 'promo 0 = sem promoção');
ok(precoEfetivo(prod({ promo: undefined })) === 50, 'sem promo = preço normal');
ok(precoEfetivo(prod({ promo: 60 })) === 50, 'promo maior que o preço é ignorada');

// ---- aplicarVenda ----
// só `produtos` e `caixa` são tocados — o resto do Data não importa aqui
const d = {
  produtos: [
    prod({ id: 'p1', estoque: 5 }),
    prod({ id: 'p2', nome: 'Pomada', preco: 30, promo: 25, estoque: 2 }),
    prod({ id: 'p3', nome: 'Esgotado', estoque: 0 }),
  ],
  caixa: {
    aberto: true,
    abertoEm: '2026-12-22T09:00:00',
    saldoInicial: 0,
    saidas: [],
    suplementos: [],
    sangrias: [],
    historico: [],
    vendas: [{ id: 'old', descricao: '1x X', valor: 10, metodo: 'pix', criadoEm: '2026-12-22T08:00:00' }],
  },
} as unknown as Data;

const out = aplicarVenda(
  d,
  [
    { produtoId: 'p1', qtd: 2 },
    { produtoId: 'p2', qtd: 1 },
    { produtoId: 'p3', qtd: 1 }, // sem estoque — ignorado
    { produtoId: 'px', qtd: 1 }, // não existe — ignorado
  ],
  'dinheiro'
);

ok(out.produtos[0].estoque === 3, 'baixa 2 do estoque (5 → 3)');
ok(out.produtos[1].estoque === 1, 'pomada 2 → 1');
ok(out.produtos[2].estoque === 0, 'esgotado continua 0');
ok(out.caixa.vendas!.length === 3, '2 vendas novas + 1 antiga');
const nova1 = out.caixa.vendas!.find((v) => v.descricao === '2x Minoxidil')!;
const nova2 = out.caixa.vendas!.find((v) => v.descricao === '1x Pomada')!;
ok(nova1.valor === 100, 'valor sem promo: 2 × 50');
ok(nova2.valor === 25, 'valor COM promo: 1 × 25');
ok(nova1.metodo === 'dinheiro' && nova2.metodo === 'dinheiro', 'forma de pagamento salva');
ok(out.caixa.vendas!.some((v) => v.id === 'old'), 'venda antiga preservada');
ok(d.produtos[0].estoque === 5, 'original não é alterado (imutável)');

// qtd acima do estoque é cortada no limite
const out2 = aplicarVenda(d, [{ produtoId: 'p1', qtd: 99 }], 'pix');
ok(out2.produtos[0].estoque === 0, 'qtd acima do estoque corta no limite');
ok(
  out2.caixa.vendas!.find((v) => v.id !== 'old')!.valor === 250,
  'vende só o que tem: 5 × 50'
);

// sem itens → devolve o mesmo objeto (nada a registrar)
const out3 = aplicarVenda(d, [], 'pix');
ok(out3 === d, 'sem itens devolve o mesmo data (sem venda)');
const out4 = aplicarVenda(d, [{ produtoId: 'p3', qtd: 2 }], 'pix');
ok(out4 === d, 'só item sem estoque devolve o mesmo data');

// ---- maisVendidos (agrega "2x Nome" por produto, mais vendido primeiro) ----
const vendas = [
  { id: 'v1', descricao: '2x Minoxidil', valor: 100, metodo: 'pix', criadoEm: '2026-12-22T10:00:00' },
  { id: 'v2', descricao: '1x Minoxidil', valor: 50, metodo: 'pix', criadoEm: '2026-12-22T11:00:00' },
  { id: 'v3', descricao: '1x Pomada', valor: 25, metodo: 'dinheiro', criadoEm: '2026-12-22T12:00:00' },
  { id: 'v4', descricao: 'Sem formato', valor: 10, metodo: 'pix', criadoEm: '2026-12-22T13:00:00' },
];
const mv = maisVendidos(vendas);
ok(mv.length === 3, 'agrega em 3 produtos');
ok(mv[0].nome === 'Minoxidil' && mv[0].qtd === 3 && mv[0].valor === 150, 'minoxidil 3 un / R$150 primeiro');
ok(mv[1].nome === 'Pomada' && mv[1].qtd === 1, 'pomada 1 un');
ok(mv[2].nome === 'Sem formato' && mv[2].qtd === 1, 'descrição sem "Nx" conta 1');
ok(maisVendidos([]).length === 0, 'sem vendas → lista vazia');

// ---- movimentação (vendas + ajustes manuais, mais recente primeiro) ----
const hist = movimentacao({
  vendas: vendas.slice(0, 2),
  movs: [
    { id: 'm1', produto: 'Pomada', delta: 10, criadoEm: '2026-12-23T09:00:00' },
    { id: 'm2', produto: 'Minoxidil', delta: -1, criadoEm: '2026-12-22T08:00:00' },
  ],
});
ok(hist.length === 4, 'junta vendas e ajustes');
ok(hist[0].id === 'm1' && hist[0].texto.includes('+10'), 'ajuste +10 mais recente primeiro');
ok(hist[hist.length - 1].id === 'm2', 'ajuste antigo por último');
ok(hist.some((h) => h.texto === 'Venda: 2x Minoxidil' && h.valor === 100), 'venda vira linha com valor');
ok(movimentacao({ vendas: [], movs: undefined }).length === 0, 'caixa sem histórico → vazio');

if (falhas) {
  console.error(`\n${falhas} falha(s)`);
  process.exit(1);
}
console.log('\nTudo certo.');
