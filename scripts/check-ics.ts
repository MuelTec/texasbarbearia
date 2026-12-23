/**
 * Auto-checagem do gerador de .ics — `node scripts/check-ics.ts`
 */
import { icsDeAgendamento } from '../src/lib/ics.ts';
import type { Agendamento } from '../src/lib/store.ts';

const a: Agendamento = {
  id: 'abc-123',
  servicoId: 's1',
  servicoNome: 'Corte, Navalha',
  preco: 50,
  inicio: '2026-12-22T14:00:00.000Z',
  fim: '2026-12-22T14:30:00.000Z',
  nome: 'João; Teste',
  whatsapp: '99999999999',
  pagamento: 'pix',
  status: 'pendente',
  criadoEm: '2026-12-01T10:00:00.000Z',
};

const ics = icsDeAgendamento(a);
const ok: string[] = [];
const erro = (m: string) => {
  console.error('✗', m);
  process.exitCode = 1;
};

const tem = (s: string, msg: string) => (ics.includes(s) ? ok.push(msg) : erro(`falta: ${s}`));

tem('BEGIN:VCALENDAR', 'vcalendar abre');
tem('END:VCALENDAR', 'vcalendar fecha');
tem('BEGIN:VEVENT', 'vevent abre');
tem('END:VEVENT', 'vevent fecha');
tem('BEGIN:VALARM', 'alarme presente');
tem('TRIGGER:-PT60M', 'alarme 60min antes');
// VALARM deve estar dentro do VEVENT (RFC 5545)
const evA = ics.indexOf('BEGIN:VEVENT');
const alA = ics.indexOf('BEGIN:VALARM');
const alF = ics.indexOf('END:VALARM');
const evF = ics.indexOf('END:VEVENT');
if (evA < alA && alA < alF && alF < evF) ok.push('valarm dentro do vevent');
else erro('valarm fora do vevent');

// DTSTART em UTC compacto: 14:00Z → 20261222T140000Z
tem('DTSTART:20261222T140000Z', 'dtstart utc');
tem('DTEND:20261222T143000Z', 'dtend utc');
// escaping: ';' e ',' do nome/serviço
tem('Corte\\, Navalha', 'vírgula escapada');
tem('João\\; Teste', 'ponto-e-vírgula escapado');
// CRLF obrigatório
if (!ics.includes('\r\n')) erro('sem CRLF');
else ok.push('crlf ok');
// sem LF solto (todos os \n devem ser precedidos de \r)
if (ics.replace(/\r\n/g, '').includes('\n')) erro('LF solto');
else ok.push('sem lf solto');

console.log(`check-ics: ${ok.length} ok, ${process.exitCode ? 'COM ERROS' : 'tudo verde'}`);
