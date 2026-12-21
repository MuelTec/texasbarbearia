// Avisos de agendamento no PWA — disparados pelo sync quando chega um
// agendamento novo e pelo vigilante de horário (10 min antes e na hora).
//
//  · notificação do navegador (Notification API) — se o usuário permitiu
//  · aviso in-app (toast) — sempre, registrado por ouvinte
//  · helper de link wa.me pro WhatsApp do profissional com texto pronto
export interface AvisoAgendamento {
  id: string;
  nome: string;
  servicoNome: string;
  inicio: string;
  /** 'novo' (default) | 'lembrete' (faltam 10 min) | 'hora' (começou) */
  tipo?: 'novo' | 'lembrete' | 'hora';
}

type Ouvinte = (a: AvisoAgendamento) => void;

const ouvintes = new Set<Ouvinte>();

/** Assina os avisos em tempo real (AdminShell / AvisoCliente). Retorna a função de unsubscribe. */
export function aoChegarAgendamento(cb: Ouvinte): () => void {
  ouvintes.add(cb);
  return () => {
    ouvintes.delete(cb);
  };
}

/** Notificação do navegador (silenciosa se bloqueada/indisponível). */
export function notificar(titulo: string, corpo: string, tag: string): void {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try {
    const n = new Notification(titulo, { body: corpo, tag }); // tag substitui duplicado
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    // navegador pode bloquear em contexto inseguro — o toast cobre
  }
}

const TITULOS: Record<NonNullable<AvisoAgendamento['tipo']>, string> = {
  novo: 'Novo agendamento',
  lembrete: 'Faltam 10 minutos',
  hora: 'Hora do agendamento',
};

/** Dispara 1 aviso: notificação do navegador (se permitida) + ouvintes in-app. */
export function avisarNovoAgendamento(a: AvisoAgendamento): void {
  const tipo = a.tipo ?? 'novo';
  notificar(
    TITULOS[tipo],
    tipo === 'hora'
      ? `${a.nome} — ${a.servicoNome} começou agora`
      : tipo === 'lembrete'
      ? `${a.nome} — ${a.servicoNome} em 10 minutos`
      : `${a.nome} — ${a.servicoNome}`,
    `ag-${a.id}-${tipo}`
  );
  for (const cb of [...ouvintes]) {
    try {
      cb(a);
    } catch (e) {
      console.warn('[notify] ouvinte falhou:', e);
    }
  }
}

/** Já avisado por (consumidor + agendamento + tipo) — sobrevive aos re-renders. */
const vistos = new Set<string>();

/** Janela de aviso: 10 min antes ('lembrete') e no início ('hora', até 10 min depois). */
export function avisoDoMomento(
  inicioIso: string,
  agora: number
): 'lembrete' | 'hora' | null {
  const ini = new Date(inicioIso).getTime();
  if (Number.isNaN(ini)) return null;
  if (agora >= ini - 10 * 60_000 && agora < ini) return 'lembrete';
  if (agora >= ini && agora < ini + 10 * 60_000) return 'hora';
  return null;
}

/**
 * Vigia os agendamentos e dispara `cb` uma vez por aviso.
 * `soLembrete` = só os 10 minutos antes (cliente). Retorna a função de parada.
 * O PWA precisa estar aberto pra disparar (sem servidor de push).
 */
export function vigiarAgendamentos(
  chave: string,
  ags: AvisoAgendamento[],
  cb: (tipo: 'lembrete' | 'hora', a: AvisoAgendamento) => void,
  soLembrete = false
): () => void {
  const checar = () => {
    const agora = Date.now();
    for (const a of ags) {
      const tipo = avisoDoMomento(a.inicio, agora);
      if (!tipo || (soLembrete && tipo === 'hora')) continue;
      const k = `${chave}:${a.id}:${tipo}`;
      if (vistos.has(k)) continue;
      vistos.add(k);
      try {
        cb(tipo, a);
      } catch (e) {
        console.warn('[notify] aviso falhou:', e);
      }
    }
  };
  checar();
  const t = window.setInterval(checar, 30_000);
  return () => window.clearInterval(t);
}

/**
 * Link wa.me com mensagem pronta.
 * `tel` com DDD (Brasil: 55 + 11 dígitos). Vazio = '' (sem botão).
 */
export function zapLink(tel: string | undefined, texto: string): string {
  const d = (tel ?? '').replace(/\D/g, '');
  if (d.length < 10) return '';
  return `https://wa.me/55${d.slice(-11)}?text=${encodeURIComponent(texto)}`;
}

/** Data/hora curta em pt-BR pra mensagem (ex.: 22/12/2026 09:00). */
export function quando(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const dia = dt.toLocaleDateString('pt-BR');
  const hora = dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${dia} ${hora}`;
}
