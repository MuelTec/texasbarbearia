// Gestão de administradores do painel.
//
// Três fontes de papel admin (todas precisam bater no Firestore rules):
//  1. custom claim `role: admin` (só com Cloud Function — futuro)
//  2. lista VITE_ADMIN_EMAILS do .env (dono / bootstrap)
//  3. coleção `admins` do Firestore (doc id = e-mail em minúsculas)
//     — é o que permite ADICIONAR um admin pelo painel, sem mexer em código.
import {
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  collection,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { db, firebaseReady } from './firebase';

/** e-mails fixos do .env (dono) — sempre admin, não dá pra remover pela UI */
export function adminsDoEnv(): string[] {
  return String(import.meta.env.VITE_ADMIN_EMAILS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

const normalizar = (email: string) => email.trim().toLowerCase();

/** É admin? claim `role` (chamado pelo caller) OU .env OU coleção `admins`. */
export async function ehAdminEmail(email: string | null | undefined): Promise<boolean> {
  if (!email) return false;
  const e = normalizar(email);
  if (adminsDoEnv().includes(e)) return true;
  if (!firebaseReady || !db) return false;
  try {
    // lê só o próprio doc (as regras permitem get do próprio e-mail)
    const snap = await getDoc(doc(db, 'admins', e));
    return snap.exists();
  } catch {
    // sem rede/regras: não é admin (o dono do .env já passou acima)
    return false;
  }
}

/** Lista todos os admins (doc id = e-mail). Só chamado de dentro do painel. */
export async function listarAdmins(): Promise<string[]> {
  if (!firebaseReady || !db) return [];
  try {
    const snap = await getDocs(collection(db, 'admins'));
    return snap.docs.map((d) => d.id).sort();
  } catch {
    return [];
  }
}

/** Adiciona um admin (o e-mail vira o id do doc, em minúsculas). */
export async function adicionarAdmin(email: string): Promise<void> {
  const e = normalizar(email);
  if (!e || !firebaseReady || !db) throw new Error('E-mail inválido.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error('E-mail inválido.');
  await setDoc(doc(db, 'admins', e), { email: e, criadoEm: new Date().toISOString() });
}

/** Remove um admin da coleção (o dono do .env continua admin pelas regras). */
export async function removerAdmin(email: string): Promise<void> {
  const e = normalizar(email);
  if (!firebaseReady || !db) return;
  await deleteDoc(doc(db, 'admins', e));
}

/**
 * Assina o PRÓPRIO doc de admin em tempo real: quem é adicionado/removido
 * pelo painel ganha/perde o papel sem precisar deslogar (regras permitem
 * get do próprio e-mail). Retorna o unsubscribe.
 */
export function assinarAdminEmail(
  email: string | null | undefined,
  cb: (admin: boolean) => void
): () => void {
  if (!email) {
    cb(false);
    return () => {};
  }
  const e = normalizar(email);
  if (adminsDoEnv().includes(e)) {
    cb(true);
    return () => {};
  }
  if (!firebaseReady || !db) {
    cb(false);
    return () => {};
  }
  try {
    return onSnapshot(
      doc(db, 'admins', e),
      (snap) => cb(snap.exists()),
      () => cb(false) // sem permissão/rede: não é admin
    );
  } catch {
    cb(false);
    return () => {};
  }
}

