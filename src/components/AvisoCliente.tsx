import { useEffect, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { useStore } from '../lib/store';
import { notificar, quando, vigiarAgendamentos, type AvisoAgendamento } from '../lib/notify';

const KEY = 'texas-meus-agendamentos';

/** Guarda o id do agendamento feito neste aparelho (pra avisar 10 min antes). */
export function salvarMeuAgendamento(id: string) {
  try {
    const ids: string[] = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!ids.includes(id)) {
      ids.push(id);
      localStorage.setItem(KEY, JSON.stringify(ids.slice(-50)));
    }
  } catch {}
}

/** Ids dos agendamentos feitos neste aparelho (compartilhado com MeusHorários) */
export const lerIds = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
};

/**
 * Aviso do CLIENTE: 10 minutos antes do horário marcado neste aparelho —
 * toast no app + notificação do navegador. Só dispara com o PWA aberto
 * (não há servidor de push pra avisar com o app fechado).
 */
export function AvisoCliente() {
  const [{ agendamentos }] = useStore();
  const [toast, setToast] = useState<AvisoAgendamento | null>(null);

  useEffect(() => {
    const ids = lerIds();
    if (!ids.length) return;
    const set = new Set(ids);
    const meus = agendamentos.filter(
      (a) =>
        set.has(a.id) &&
        (a.status === 'pendente' ||
          a.status === 'confirmado' ||
          a.status === 'editada')
    );
    return vigiarAgendamentos(
      'cliente',
      meus,
      (tipo, a) => {
        if (tipo !== 'lembrete') return;
        setToast(a);
        notificar(
          'Faltam 10 minutos',
          `${a.nome} — ${a.servicoNome} em 10 minutos`,
          `ag-${a.id}-lembrete`
        );
        window.setTimeout(
          () => setToast((t) => (t && t.id === a.id ? null : t)),
          30_000
        );
      },
      true // só o lembrete de 10 min — o cliente não recebe "está na hora"
    );
  }, [agendamentos]);

  if (!toast) return null;
  return (
    <div className="aviso-stack" role="status" aria-live="polite">
      <div className="aviso">
        <span className="aviso__ico">
          <Bell size={16} />
        </span>
        <div className="aviso__corpo">
          <b>Faltam 10 minutos</b>
          <span>
            {toast.nome} · {toast.servicoNome} · {quando(toast.inicio)}
          </span>
        </div>
        <button
          className="aviso__x"
          onClick={() => setToast(null)}
          aria-label="Fechar aviso"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
