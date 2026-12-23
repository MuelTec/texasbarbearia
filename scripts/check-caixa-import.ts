/**
 * Auto-checagem do parser de importação do caixa — `node scripts/check-caixa-import.ts`
 */
import { parseCaixaCSV } from '../src/lib/caixa-import.ts';

let falhas = 0;
const ok = (cond: boolean, msg: string) => {
  if (cond) console.log('ok ', msg);
  else {
    console.error('✗', msg);
    falhas++;
  }
};

// 1. cabeçalho obrigatório
const semCab = parseCaixaCSV('1.234,56;Aluguel\n50;Venda');
ok(semCab.ok.length === 0 && semCab.erros.length === 1, 'sem cabeçalho → erro único');

// 2. pt-BR + separador ';' (padrão do projeto)
const pt = parseCaixaCSV(
  'Data;Descricao;Valor;Tipo\n22/12/2026;Aluguel do salão;1.234,56;saida\n22/12/2026;Venda avulsa;R$ 80,00;entrada'
);
ok(pt.erros.length === 0, 'pt-BR sem erros');
ok(pt.ok.length === 2, '2 lançamentos');
ok(pt.ok[0].valor === 1234.56 && pt.ok[0].tipo === 'saida', '1.234,56 → saida');
ok(pt.ok[1].valor === 80 && pt.ok[1].tipo === 'entrada', 'R$ 80,00 → entrada');
ok(pt.ok[0].data === '2026-12-22', 'dd/mm/aaaa → ISO');

// 3. separador ',' detectado
const virg = parseCaixaCSV('Descricao,Valor,Tipo\nCompra de estoque,250.75,saida');
ok(virg.ok.length === 1 && virg.ok[0].valor === 250.75, 'separador , e valor com ponto decimal');

// 4. aliases de tipo
const aliases = parseCaixaCSV(
  'Descricao;Valor;Tipo\na;10;Crédito\nb;10;Despesa\nc;10;RECEITA\nd;10;out'
);
ok(aliases.ok.length === 4, 'aliases de tipo aceitos');
ok(aliases.ok.every((m, i) => m.tipo === (i % 2 === 0 ? 'entrada' : 'saida')), 'mapeia entrada/saida');

// 5. linha com erro não derruba as boas
const misto = parseCaixaCSV(
  'Descricao;Valor;Tipo\nBoa;10;entrada\nSem valor;;saida\nTipo ruim;20;qualquer\nBoa2;30;saida'
);
ok(misto.ok.length === 2, 'só as linhas válidas entram');
ok(misto.erros.length === 2 && misto.erros[0].includes('linha 3'), 'erros com nº da linha');

// 6. valor negativo vira positivo (abs) — o tipo é quem manda o sinal
const neg = parseCaixaCSV('Descricao;Valor;Tipo\nEstorno;-45;saida');
ok(neg.ok.length === 1 && neg.ok[0].valor === 45, 'valor negativo → módulo');

// 7. Data opcional
const semData = parseCaixaCSV('Descricao;Valor;Tipo\nHoje;90;entrada');
ok(semData.ok.length === 1 && semData.ok[0].data === null, 'sem coluna Data → data null (agora)');

// 8. arquivo vazio
ok(parseCaixaCSV('').erros.length === 1, 'vazio → erro');

console.log(
  falhas === 0
    ? '\nTudo certo.'
    : `\n${falhas} falha(s).`
);
process.exit(falhas ? 1 : 0);
