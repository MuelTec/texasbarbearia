// Avisos de novo agendamento (disparados pelo sync quando chega um
// agendamento criado em outro aparelho / pelo site público).
//
//  · notificação do navegador (Notification API) — se o admin permitiu
//  · aviso in-app (toast no painel) — sempre, registrado por ouvinte
//  · helper de link wa.me pro WhatsApp do profissional com texto pronto
export interface AvisoAgendamento {
  id: string;
  nome: string;
  servicoNome: string;
  inicio: string;
}

type Ouvinte = (a: AvisoAgendamento) => void;

const ouvintes = new Set<Ouvinte>();

/** Assina os avisos em tempo real (AdminShell). Retorna a função de unsubscribe. */
export function aoChegarAgendamento(cb: Ouvinte): () => void {
  ouvintes.add(cb);
  return () => {
    ouvintes.delete(cb);
  };
}

/** Dispara 1 aviso: notificação do navegador (se permitida) + ouvintes in-app. */
export function avisarNovoAgendamento(a: AvisoAgendamento): void {
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      const n = new Notification('Novo agendamento', {
        body: `${a.nome} — ${a.servicoNome}`,
        tag: `ag-${a.id}`, // substitui aviso duplicado do mesmo agendamento
      });
      n.onclick = () => {
        window.focus();
        n.close();
      };
    } catch {
      // navegador pode bloquear em contexto inseguro — o toast cobre
    }
  }
  for (const cb of [...ouvintes]) {
    try {
      cb(a);
    } catch (e) {
      console.warn('[notify] ouvinte falhou:', e);
    }
  }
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
