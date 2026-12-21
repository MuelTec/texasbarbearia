// Auto-checagem das janelas de aviso (10 min antes / na hora).
// Roda sem build: `node scripts/check-notify.ts`
import { avisoDoMomento } from '../src/lib/notify.ts';

const MIN = 60_000;
const base = new Date('2026-12-22T10:00:00').getTime(); // horário do agendamento
const casos: [number, string, string | null][] = [
  [base - 11 * MIN, '11 min antes', null],
  [base - 10 * MIN, 'exatamente 10 min antes', 'lembrete'],
  [base - 5 * MIN, '5 min antes', 'lembrete'],
  [base - 1, '1 ms antes', 'lembrete'],
  [base, 'na hora', 'hora'],
  [base + 5 * MIN, '5 min depois', 'hora'],
  [base + 10 * MIN, '10 min depois', null],
  [base + 11 * MIN, '11 min depois', null],
];

let falhas = 0;
for (const [agora, rotulo, esperado] of casos) {
  const obtido = avisoDoMomento(new Date(base).toISOString(), agora);
  const ok = obtido === esperado;
  if (!ok) falhas++;
  console.log(`${ok ? 'ok ' : 'FALHA'} ${rotulo}: ${obtido ?? 'null'} (esperado ${esperado ?? 'null'})`);
}

const invalido = avisoDoMomento('não é data', Date.now());
if (invalido !== null) {
  falhas++;
  console.log('FALHA data inválida:', invalido);
} else {
  console.log('ok  data inválida → null');
}

if (falhas) {
  console.error(`\n${falhas} falha(s)`);
  process.exit(1);
}
console.log('\nTudo certo.');
