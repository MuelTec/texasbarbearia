// Status de plano ("Plano Ativo / Inadimplente") de quem está agendando.
//
// Privacidade: o site faz a validação sozinho — SEM campo de código pro
// cliente. A consulta roda só pra quem está LOGADO com Google e cujo e-mail
// digitado é o da própria conta; aí casa por email → telefone → nome contra
// `assinaturasPub`, que guarda hashes SHA-256 dos dados cadastrais + status.
// Nenhum dado em claro vira pra quem navega, e anônimo não consulta nada.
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

/** Alfabeto sem 0/O/1/I (evita confusão na leitura do cartão) */
const ALFA_COD = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Código do cliente: 'TX-' + 6 caracteres sorteados (crypto, sem viés).
 *  Só o painel gera/exibe — o cliente nunca vê. */
export function gerarCodigo(): string {
  const b = new Uint8Array(6);
  crypto.getRandomValues(b); // 256 % 32 === 0: sorteio uniforme
  return 'TX-' + Array.from(b, (x) => ALFA_COD[x % 32]).join('');
}

/**
 * Status do cadastro do cliente — validação automática do site.
 * Tenta achar o registro por hash(email) → hash(telefone) → hash(nome) e
 * confere TODOS os dados guardados contra os digitados (campo ausente no
 * registro antigo não exige). Chamador deve exigir login Google + e-mail
 * da conta igual ao digitado (regra de privacidade do badge).
 *  · null → nenhum registro bate (sem badge)
 *  · 'plano' / 'inadimplente' → registro encontrado e dados conferem
 */
export async function statusDoCadastro(
  nome: string,
  whatsapp: string,
  email: string
): Promise<StatusCliente | null> {
  if (!firebaseReady || !db) return null;
  const tel = (whatsapp ?? '').replace(/\D/g, '');
  const nm = (nome ?? '').trim().toLowerCase();
  const em = (email ?? '').trim().toLowerCase();
  if (nm.length < 3 && tel.length < 10 && !em) return null;

  try {
    // ordem: email (o dado verificado da conta) > telefone > nome
    const chaves: string[] = [];
    if (em) {
      const h = await hashChave('email', em);
      if (h) chaves.push(h);
    }
    if (tel.length >= 10) {
      const h = await hashChave('tel', tel);
      if (h) chaves.push(h);
    }
    if (nm.length >= 3) {
      const h = await hashChave('nome', nm);
      if (h) chaves.push(h);
    }

    for (const h of chaves) {
      const snap = await getDoc(doc(db!, 'assinaturasPub', h));
      if (!snap.exists()) continue;
      const d = snap.data();

      // bateria: todo dado GUARDADO precisa bater com o digitado
      const confere = async (p: string, valor: string, esperado: unknown) => {
        if (typeof esperado !== 'string' || !esperado) return true;
        const k = await hashChave(p, valor);
        return !!k && k === esperado;
      };
      const ok =
        (await confere('nome', nm, d.hNome)) &&
        (await confere('tel', tel, d.hTel)) &&
        (await confere('email', em, d.hEmail));
      if (!ok) continue;

      const vence = typeof d.vence === 'number' ? d.vence : 0;
      if (d.status === 'confirmado' && vence >= Date.now()) return 'plano';
      return 'inadimplente';
    }
    return null;
  } catch {
    return null;
  }
}
