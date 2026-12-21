// Auto-checagem do CSV (parser + round-trip + datas).
// Roda sem build: `node scripts/check-csv.ts`
import { baixarCSV, lerCSV, dataISO } from '../src/lib/csv.ts';

let falhas = 0;
const ok = (cond: boolean, rotulo: string) => {
  if (!cond) falhas++;
  console.log(`${cond ? 'ok ' : 'FALHA'} ${rotulo}`);
};

// separador ; com acentos e aspas
const t1 = 'Nome;Telefone;E-mail\r\nJoão Silva;(99) 99999-1234;joao@x.com\r\n';
const r1 = lerCSV(t1);
ok(r1.length === 2, '2 linhas');
ok(r1[1][0] === 'João Silva', 'campo com acento preservado');
ok(r1[1][1] === '(99) 99999-1234', 'campo com pontuação');

// campo com ; dentro de aspas
const r2 = lerCSV('a;b\n"x;y";z');
ok(r2.length === 2 && r2[1][0] === 'x;y' && r2[1][1] === 'z', 'aspas protegem o separador');

// aspas duplas escapadas
const r3 = lerCSV('a\n"di""to"');
ok(r3[1][0] === 'di"to', 'aspas duplas escapadas');

// arquivo com vírgula (export de fora)
const r4 = lerCSV('nome,email\nMaria,maria@x.com');
ok(r4[1][1] === 'maria@x.com', 'detecta separador ,');

// linhas vazias são puladas
ok(lerCSV('\n\na;b\n\n').length === 1, 'linhas vazias puladas');

// datas
ok(dataISO('21/12/2026') === '2026-12-21', 'dd/mm/aaaa → ISO');
ok(dataISO('2026-12-21') === '2026-12-21', 'ISO aceito');
ok(dataISO('amanhã') === null, 'texto não é data');
ok(lerCSV('').length === 0, 'arquivo vazio → []');

// round-trip: escapa o que precisa e relê igual
const original: (string | number)[][] = [
  ['Nome', 'Obs'],
  ['Ana; Paula', 'tem "aspas" e, vírgula'],
  [42, ''],
];
// baixarCSV usa o DOM — aqui só testamos o caminho de escape via lerCSV no texto gerado
const esc = (v: string | number) => {
  const s = String(v ?? '');
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const texto = original.map((l) => l.map(esc).join(';')).join('\r\n');
const r5 = lerCSV(texto);
ok(
  r5.length === 3 && r5[1][0] === 'Ana; Paula' && r5[1][1] === 'tem "aspas" e, vírgula' && r5[2][0] === '42',
  'round-trip de campos especiais'
);

// funções exportadas existem (evita erro de build silencioso)
ok(typeof baixarCSV === 'function', 'baixarCSV exportado');

if (falhas) {
  console.error(`\n${falhas} falha(s)`);
  process.exit(1);
}
console.log('\nTudo certo.');
