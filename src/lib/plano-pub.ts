// Status de plano ("Plano Ativo / Inadimplente / Normal") de quem está
// agendando — consultado pelo campo de cadastro da página de agendamento.
//
// Privacidade: o Firestore público (`assinaturasPub`) guarda apenas o HASH
// SHA-256 do telefone/nome + status. Nenhum nome ou número de telefone de
// assinante fica exposto pra quem navega no site.
import { doc, getDoc } from 'firebase/firestore';
import { db, firebaseReady } from './firebase';
import type { StatusCliente } from './store';

/** SHA-256 em hex de `${prefixo}:${valor}` (null sem crypto.subtle) */
export async function hashChave(
  prefixo: string,
  valor: string
): Promise<string | null> {
  try {
    if (!globalThis.crypto?.subtle) return null;
    const bytes = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(`${prefixo}:${valor}`)
    );
    return Array.from(new Uint8Array(bytes))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

/**
 * Status do cadastro digitado no agendamento.
 *  · null         → chave inválida (nome curto/telefone incompleto): sem badge
 *  · 'normal'     → chave válida, nenhuma assinatura registrada
 *  · 'inadimplente' → tem assinatura, nenhuma vigente
 *  · 'plano'      → assinatura confirmada e ainda vigente
 */
export async function statusPlanoPub(
  nome: string,
  whatsapp: string
): Promise<StatusCliente | null> {
  if (!firebaseReady || !db) return null;
  const tel = (whatsapp ?? '').replace(/\D/g, '');
  const nm = (nome ?? '').trim().toLowerCase();

  const chaves: string[] = [];
  if (tel.length >= 10) {
    const h = await hashChave('tel', tel);
    if (h) chaves.push(h);
  }
  if (nm.length >= 3) {
    const h = await hashChave('nome', nm);
    if (h) chaves.push(h);
  }
  if (!chaves.length) return null;

  try {
    for (const h of chaves) {
      const snap = await getDoc(doc(db!, 'assinaturasPub', h));
      if (snap.exists()) {
        const d = snap.data();
        const vence = typeof d.vence === 'number' ? d.vence : 0;
        if (d.status === 'confirmado' && vence >= Date.now()) return 'plano';
        return 'inadimplente';
      }
    }
    return 'normal';
  } catch {
    return null;
  }
}
