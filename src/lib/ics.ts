import type { Agendamento } from './store';

/**
 * Arquivo .ics (iCalendar) do agendamento — o cliente salva na agenda do
 * celular e o alarme toca na hora dele. Substituto do push: sem servidor.
 */

/** AAAA-MM-DDTHH:MM:SS em UTC (formato iCalendar) */
const utc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** escapa texto do iCalendar: \ ; , e quebra de linha */
const esc = (t: string) =>
  t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

export function icsDeAgendamento(a: Agendamento, lembreteMin = 60): string {
  const ini = new Date(a.inicio);
  const fim = new Date(a.fim);
  const dt = new Date();
  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Texas Barbearia//Agendamento//PT-BR',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${a.id}@texasbarbearia`,
    `DTSTAMP:${utc(dt)}`,
    `DTSTART:${utc(ini)}`,
    `DTEND:${utc(fim)}`,
    `SUMMARY:${esc(`Texas Barbearia — ${a.servicoNome}`)}`,
    `DESCRIPTION:${esc(`Cliente: ${a.nome}\nPagamento: ${a.pagamento}`)}`,
    `LOCATION:${esc('Texas Barbearia, Bacuri, Imperatriz-MA')}`,
    // alarme antes do horário (sub-componente do VEVENT)
    'BEGIN:VALARM',
    `TRIGGER:-PT${lembreteMin}M`,
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(`Texas Barbearia: ${a.servicoNome} em ${ini.toLocaleString('pt-BR')}`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  // CRLF é obrigatório no RFC 5545
  return linhas.join('\r\n');
}
