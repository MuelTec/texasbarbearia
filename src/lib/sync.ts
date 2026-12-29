// Sincronização Firestore ↔ store.
//
// O localStorage continua sendo o cache local (leitura instantânea, app
// funciona offline); o Firestore é a fonte compartilhada entre aparelhos.
//
// Regras do desenho:
//  · cada campo do store mapeia pra uma coleção (ou doc) do Firestore
//  · escrita local  → diff (prev vs next) → push, com permissão:
//      admin  → sobe/altera/apaga tudo
//      público → só CRIA agendamento e assinatura (nunca altera/apaga)
//  · snapshot remoto → applyRemotePatch (o remoto vence em conflito)
//  · o visitante anônimo lê catálogo, `slots` (ocupação sem nomes) e
//    `creditos` (saldo de crédito — é o que libera a forma no agendamento);
//    `agendamentos`, `assinaturas`, `clientes` e `caixa` são só do admin
//  · assinaturas publicam também `assinaturasPub` (hash SHA-256 de
//    email/telefone/nome + status) — é o que alimenta o badge "Plano Ativo"
//    na validação automática do site (só pra logado), sem vazar PII
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  writeBatch,
  type QuerySnapshot,
} from 'firebase/firestore';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { db, auth, firebaseReady } from './firebase';
import {
  applyRemotePatch,
  currentData,
  setLocalChangeHook,
  venceAssinatura,
  type Agendamento,
  type Assinatura,
  type Data,
} from './store';
import { hashChave } from './plano-pub';
import { avisarNovoAgendamento } from './notify';
import { ehAdminEmail } from './admins';
import { lerIds } from '../components/AvisoCliente';

/* ============================================================
   Alvos de sincronização
   ============================================================ */

type CampoArray =
  | 'servicos'
  | 'planos'
  | 'formasPagamento'
  | 'slots'
  | 'agendamentos'
  | 'assinaturas'
  | 'clientes'
  | 'produtos'
  | 'espera'
  | 'creditos';

interface Alvo {
  campo: CampoArray;
  /** nome da coleção no Firestore */
  nome: string;
  /** assinar (ouvir) só com papel admin — dado sensível */
  adminOnly: boolean;
  /** admin pode popular quando o remoto está vazio */
  seed: boolean;
}

const COLECOES: Alvo[] = [
  { campo: 'servicos', nome: 'servicos', adminOnly: false, seed: true },
  { campo: 'planos', nome: 'planos', adminOnly: false, seed: true },
  { campo: 'formasPagamento', nome: 'formasPagamento', adminOnly: false, seed: true },
  // slots é derivado de agendamentos (mesmos docs, visão resumida) — não tem seed próprio
  { campo: 'slots', nome: 'slots', adminOnly: false, seed: false },
  { campo: 'agendamentos', nome: 'agendamentos', adminOnly: true, seed: false },
  { campo: 'assinaturas', nome: 'assinaturas', adminOnly: true, seed: true },
  { campo: 'clientes', nome: 'clientes', adminOnly: true, seed: true },
  { campo: 'produtos', nome: 'produtos', adminOnly: true, seed: true },
  { campo: 'espera', nome: 'espera', adminOnly: true, seed: false },
  // crédito de cliente: o CLIENTE precisa ler o próprio saldo pra liberar a
  // forma "Crédito Cliente" — leitura pública, escrita só do admin (regras)
  { campo: 'creditos', nome: 'creditos', adminOnly: false, seed: true },
];

type DocNome = 'config' | 'caixa';

/* ============================================================
   Estado do sync
   ============================================================ */

let iniciado = false;
let isAdmin = false;
let unsubsAdmin: Array<() => void> = [];

/** alvos cujo primeiro snapshot já chegou */
const visto = new Set<string>();
/** alvos cujo snapshot (mais recente) veio vazio */
const remotoVazio = new Set<string>();
/** ids já existentes no remoto (por coleção) — base do seed aditivo */
const remotoIds = new Map<string, Set<string>>();
/** docs `meta/*` que existem no remoto */
const remotoExiste = new Map<string, boolean>();

/* ============================================================
   Utilidades
   ============================================================ */

/** clona via JSON: remove `undefined` (Firestore rejeita) e normaliza */
const paraDoc = (x: unknown) => JSON.parse(JSON.stringify(x));

/** `atualizadoEm` do último `meta/caixa` visto (remoto ou do nosso push) */
let caixaVistoEm = '';

/** lê o doc `meta/caixa` (flat) → Caixa, registrando o carimbo `atualizadoEm` */
export function caixaDoDoc(d: Record<string, unknown>): Data['caixa'] | null {
  if (typeof d.atualizadoEm === 'string') caixaVistoEm = d.atualizadoEm;
  const { atualizadoEm: _stamp, ...resto } = d;
  // formato flat (campos do caixa são campos do doc) ou aninhado `{caixa}`
  const c = ((resto as { caixa?: Data['caixa'] }).caixa ?? resto) as Data['caixa'];
  return c && typeof c === 'object' && 'aberto' in c ? c : null;
}

const slotDe = (a: Pick<Agendamento, 'id' | 'inicio' | 'fim' | 'status'>) => ({
  id: a.id,
  inicio: a.inicio,
  fim: a.fim,
  status: a.status,
});

/** mantém a ordem local (CSV/catálogo) e põe itens novos do remoto no fim */
function reordenar<T extends { id: string }>(local: T[], remoto: T[]): T[] {
  const pos = new Map(local.map((x, i) => [x.id, i]));
  return [...remoto].sort((a, b) => {
    const pa = pos.get(a.id) ?? Number.MAX_SAFE_INTEGER;
    const pb = pos.get(b.id) ?? Number.MAX_SAFE_INTEGER;
    return pa - pb || a.id.localeCompare(b.id);
  });
}

/** grava em lotes de 400 operações (limite do Firestore por batch) */
async function gravarLote(
  sets: Array<[string, unknown]>,
  dels: string[]
): Promise<void> {
  if (!db) return;
  const ops: Array<{ set?: [string, unknown]; del?: string }> = [
    ...sets.map((s) => ({ set: s })),
    ...dels.map((p) => ({ del: p })),
  ];
  for (let i = 0; i < ops.length; i += 400) {
    const b = writeBatch(db);
    for (const op of ops.slice(i, i + 400)) {
      if (op.set) b.set(doc(db, op.set[0]), op.set[1] as object);
      else if (op.del) b.delete(doc(db, op.del));
    }
    try {
      await b.commit();
    } catch (e) {
      console.error('[sync] falha ao gravar no Firestore:', e);
    }
  }
}

/** é admin? claim `role` OU .env OU coleção `admins` (mesma regra do auth.tsx) */
async function ehAdmin(u: User | null): Promise<boolean> {
  if (!u) return false;
  try {
    const claims = (await u.getIdTokenResult()).claims;
    if (claims['role'] === 'admin') return true;
  } catch {}
  return ehAdminEmail(u.email);
}

/**
 * O CLIENTE pode editar o próprio agendamento — mas só cancelar ou remarcar:
 * os demais campos ficam intactos, o status só pode virar 'cancelado' e o
 * agendamento tem que ser deste aparelho (ou desta conta Google).
 * shortcut: as regras do Firestore não verificam dono (update público em
 * `agendamentos`) — ids são aleatórios; se um dia quiser trancar de verdade,
 * troque por coleção "pedidos" com login obrigatório.
 */
function edicaoClienteOK(antes: Agendamento, depois: Agendamento): boolean {
  const em = auth?.currentUser?.email?.trim().toLowerCase();
  const meu =
    lerIds().includes(antes.id) ||
    (!!em && (antes.email ?? '').trim().toLowerCase() === em);
  if (!meu) return false;
  const { id: _a1, status: s1, inicio: i1, fim: f1, ...r1 } = antes;
  const { id: _b1, status: s2, inicio: i2, fim: f2, ...r2 } = depois;
  if (JSON.stringify(r1) !== JSON.stringify(r2)) return false; // resto intacto
  if (s1 === s2 && i1 === i2 && f1 === f2) return false; // nada mudou
  if (['finalizada', 'faltou', 'cancelado', 'estornada'].includes(s1)) return false;
  if (s2 !== s1 && s2 !== 'cancelado') return false; // status só → cancelado
  return true;
}

/* ============================================================
   Remoto → local
   ============================================================ */

function aplicarRemoto(alvo: Alvo, snap: QuerySnapshot, primeiraVez: boolean): void {
  const remoto = snap.docs.map((d) => d.data() as { id: string });
  const local = (currentData()[alvo.campo] as { id: string }[]) ?? [];

  // Agendamento que chegou do remoto e NÃO existia localmente = criado em
  // outro aparelho/pelo site → avisa o admin (notificação + toast + WhatsApp).
  // Na 1ª carga não avisa (seria um "novo" pra cada agendamento já salvo)
  // e o eco da própria criação local também não conta (tava no `local`).
  if (alvo.campo === 'agendamentos' && !primeiraVez) {
    const locais = new Set(local.map((x) => x.id));
    for (const d of snap.docs) {
      if (locais.has(d.id)) continue;
      const x = d.data() as Agendamento;
      avisarNovoAgendamento({
        id: d.id,
        nome: x.nome ?? 'Cliente',
        servicoNome: x.servicoNome ?? 'Serviço',
        inicio: x.inicio ?? '',
      });
    }
  }

  const ordenado = reordenar(local, remoto);
  applyRemotePatch({ [alvo.campo]: ordenado } as Partial<Data>);

  // admin recebeu assinaturas → republica a visão pública com hash
  if (isAdmin && alvo.campo === 'assinaturas') {
    void publicarAssinaturas(ordenado as Assinatura[]);
  }
}

/* ============================================================
   Local → remoto: seed aditivo
   ============================================================ */

/**
 * Sobe pro remoto os itens locais que ainda não existem lá.
 * Idempotente: itens já presentes (por id) são ignorados — por isso é
 * seguro rodar no primeiro snapshot e de novo a cada mudança local
 * (cobre falha de rede na primeira tentativa).
 */
function empurrarLocais(alvo: Alvo): void {
  if (!isAdmin || !alvo.seed || !db) return;
  const idsRemoto = remotoIds.get(alvo.nome) ?? new Set<string>();
  const local = (currentData()[alvo.campo] as Array<{ id: string }>) ?? [];
  const sets: Array<[string, unknown]> = [];
  for (const x of local) {
    if (idsRemoto.has(x.id)) continue;
    sets.push([`${alvo.nome}/${x.id}`, paraDoc(x)]);
    if (alvo.campo === 'agendamentos') {
      sets.push([`slots/${x.id}`, paraDoc(slotDe(x as Agendamento))]);
    }
  }
  if (sets.length) void gravarLote(sets, []);
}

function semearDoc(nome: DocNome): void {
  if (!isAdmin || !db) return;
  const d = currentData();
  const chave = `meta/${nome}`;
  const tentar = async () => {
    try {
      if (nome === 'config') {
        await setDoc(doc(db!, 'meta', 'config'), {
          config: paraDoc(d.config),
          pix: paraDoc(d.pix),
        });
      } else {
        await setDoc(doc(db!, 'meta', 'caixa'), paraDoc(d.caixa));
      }
    } catch (e) {
      console.error(`[sync] falha ao semear ${chave}:`, e);
    }
  };
  void tentar();
}

/** roda quando o papel vira admin: completa o que faltou subir */
function tentarSemearPendentes(): void {
  for (const alvo of COLECOES) empurrarLocais(alvo);
  for (const n of ['config', 'caixa'] as const) {
    if (remotoExiste.get(`meta/${n}`) === false) semearDoc(n);
  }
}

/* ============================================================
   Assinaturas → visão pública com hash (assinaturasPub)
   ============================================================ */

async function publicarAssinaturas(assinaturas: Assinatura[]): Promise<void> {
  if (!db || !isAdmin) return;

  interface Pub {
    status: string;
    vence: number | null;
    /** hashes dos dados cadastrais — o site confere contra o digitado */
    ident: { hNome?: string; hTel?: string; hEmail?: string };
  }
  // agrega por hash: 'confirmado' vigente > 'confirmado' vencido > pendente
  const mapa = new Map<string, Pub>();
  for (const a of assinaturas) {
    if (a.status === 'cancelado') continue;
    const vence = a.status === 'confirmado' ? venceAssinatura(a.criadoEm) : null;
    const tel = (a.whatsapp ?? '').replace(/\D/g, '');
    const nm = (a.nome ?? '').trim().toLowerCase();
    const em = (a.email ?? '').trim().toLowerCase();

    // chaves públicas: email > telefone > nome (o que existir no registro)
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
    if (!chaves.length) continue;

    const hNome = nm.length >= 3 ? await hashChave('nome', nm) : undefined;
    const hTel = tel.length >= 10 ? await hashChave('tel', tel) : undefined;
    const hEmail = em ? await hashChave('email', em) : undefined;
    const ident = { hNome: hNome ?? undefined, hTel: hTel ?? undefined, hEmail: hEmail ?? undefined };

    for (const h of chaves) {
      const atual = mapa.get(h);
      const melhor =
        !atual ||
        (a.status === 'confirmado' &&
          (atual.status !== 'confirmado' || (vence ?? 0) > (atual.vence ?? 0)));
      if (melhor) mapa.set(h, { status: a.status, vence, ident });
    }
  }

  // apaga órfãos (assinatura removida/cancelada desde a última publicação)
  let conhecidos = new Set<string>();
  try {
    const snap = await getDocs(collection(db, 'assinaturasPub'));
    conhecidos = new Set(snap.docs.map((d) => d.id));
  } catch {}

  const sets: Array<[string, unknown]> = [];
  const dels: string[] = [];
  const agora = new Date().toISOString();
  for (const [id, v] of mapa) {
    // monta o doc campo a campo: `undefined` é rejeitado pelo Firestore
    const docPub: Record<string, unknown> = {
      status: v.status,
      vence: v.vence,
      atualizadoEm: agora,
    };
    if (v.ident.hNome) docPub.hNome = v.ident.hNome;
    if (v.ident.hTel) docPub.hTel = v.ident.hTel;
    if (v.ident.hEmail) docPub.hEmail = v.ident.hEmail;
    sets.push([`assinaturasPub/${id}`, docPub]);
  }
  for (const id of conhecidos) if (!mapa.has(id)) dels.push(`assinaturasPub/${id}`);
  if (sets.length || dels.length) await gravarLote(sets, dels);
}

/* ============================================================
   Escrita local → diff → push
   ============================================================ */

async function aoMudarLocal(prev: Data, next: Data): Promise<void> {
  if (!firebaseReady || !db) return;

  for (const alvo of COLECOES) {
    const antes = (prev[alvo.campo] ?? []) as Array<{ id: string }>;
    const depois = (next[alvo.campo] ?? []) as Array<{ id: string }>;
    if (antes === depois) continue;

    const mapaA = new Map(antes.map((x) => [x.id, x]));
    const mapaD = new Map(depois.map((x) => [x.id, x]));
    const sets: Array<[string, unknown]> = [];
    const dels: string[] = [];

    for (const x of depois) {
      const a = mapaA.get(x.id);
      if (a && JSON.stringify(a) === JSON.stringify(x)) continue;
      // público só pode CRIAR agendamento/assinatura (regras do Firestore)
      const publicoCria =
        !isAdmin &&
        a === undefined &&
        (alvo.campo === 'agendamentos' || alvo.campo === 'assinaturas');
      // e editar o próprio agendamento: cancelar ou remarcar (nada mais)
      const publicoEdita =
        !isAdmin &&
        a !== undefined &&
        alvo.campo === 'agendamentos' &&
        edicaoClienteOK(a as Agendamento, x as Agendamento);
      if (!isAdmin && !publicoCria && !publicoEdita) continue;
      sets.push([`${alvo.nome}/${x.id}`, paraDoc(x)]);
      if (alvo.campo === 'agendamentos') {
        sets.push([`slots/${x.id}`, paraDoc(slotDe(x as Agendamento))]);
      }
    }

    for (const a of antes) {
      if (mapaD.has(a.id) || !isAdmin) continue; // visitante nunca apaga
      dels.push(`${alvo.nome}/${a.id}`);
      if (alvo.campo === 'agendamentos') dels.push(`slots/${a.id}`);
    }

    if (sets.length || dels.length) await gravarLote(sets, dels);

    if (isAdmin && alvo.campo === 'assinaturas') {
      await publicarAssinaturas(depois as Assinatura[]);
    }
  }

  if (!isAdmin) return;

  // seed aditivo: recupera o que ainda não subiu (1ª tentativa falhou, etc.)
  for (const alvo of COLECOES) {
    if (alvo.seed && remotoVazio.has(alvo.nome)) empurrarLocais(alvo);
  }

  // docs de configuração e caixa (comparação por conteúdo).
  // Só mexe depois que o1º snapshot chegou (remotoExiste definido) —
  // evita um aparelho novo sobrescrever a config remota com o seed local.
  const vistoConfig = remotoExiste.get('meta/config');
  const cfgIgual =
    JSON.stringify([prev.config, prev.pix]) === JSON.stringify([next.config, next.pix]);
  if (vistoConfig !== undefined && (!vistoConfig || !cfgIgual)) {
    try {
      await setDoc(doc(db, 'meta', 'config'), {
        config: paraDoc(next.config),
        pix: paraDoc(next.pix),
      });
    } catch (e) {
      console.error('[sync] falha ao gravar meta/config:', e);
    }
  }
  const vistoCaixa = remotoExiste.get('meta/caixa');
  const caixaIgual = JSON.stringify(prev.caixa) === JSON.stringify(next.caixa);
  if (vistoCaixa !== undefined && (!vistoCaixa || !caixaIgual)) {
    // Guarda contra sobrescrever um remoto mais novo com base local velha:
    // se outro aparelho gravou depois da última vez que vimos o caixa, o
    // remoto vence (regra do sync) e esta edição local é descartada.
    if (vistoCaixa) {
      try {
        const r = await getDoc(doc(db, 'meta', 'caixa'));
        const re = r.exists()
          ? (r.data() as { atualizadoEm?: string }).atualizadoEm
          : undefined;
        if (re && caixaVistoEm && re > caixaVistoEm) return;
      } catch {
        return; // sem ler o remoto, não arrisca apagar o dado do outro aparelho
      }
    }
    try {
      const agora = new Date().toISOString();
      await setDoc(doc(db, 'meta', 'caixa'), {
        ...paraDoc(next.caixa),
        atualizadoEm: agora,
      });
      caixaVistoEm = agora;
    } catch (e) {
      console.error('[sync] falha ao gravar meta/caixa:', e);
    }
  }
}

/* ============================================================
   Assinaturas de coleção e docs
   ============================================================ */

function assinarColecao(alvo: Alvo): () => void {
  if (!db) return () => {};
  return onSnapshot(
    collection(db, alvo.nome),
    (snap) => {
      // bookkeeping ANTES de qualquer push: empurrarLocais usa estes ids
      remotoIds.set(
        alvo.nome,
        new Set(snap.docs.map((d) => d.id))
      );
      const primeiraVez = !visto.has(alvo.nome);
      visto.add(alvo.nome);

      if (snap.empty) {
        remotoVazio.add(alvo.nome);
        if (alvo.seed) {
          // catálogo/default: mantém o local e tenta subir (o admin popula)
          if (isAdmin) empurrarLocais(alvo);
          return;
        }
        // apagado no outro aparelho → o remoto vence: zera o cache local
        // (sem isso o localStorage velho ressuscitava o que foi apagado)
      } else {
        remotoVazio.delete(alvo.nome);
        if (primeiraVez && isAdmin && alvo.seed) empurrarLocais(alvo);
      }
      aplicarRemoto(alvo, snap, primeiraVez);
    },
    (err) => console.warn(`[sync] listener "${alvo.nome}":`, err.message)
  );
}

function assinarDoc(nome: DocNome): () => void {
  if (!db) return () => {};
  const chave = `meta/${nome}`;
  return onSnapshot(
    doc(db, 'meta', nome),
    (snap) => {
      const primeiraVez = !visto.has(chave);
      visto.add(chave);
      remotoExiste.set(chave, snap.exists());
      if (!snap.exists()) {
        // remoto sem o doc → admin publica o local (seed)
        if (primeiraVez && isAdmin) semearDoc(nome);
        return;
      }
      const d = snap.data()!;
      const patch: Partial<Data> = {};
      if (nome === 'config') {
        if (d.config) patch.config = d.config;
        if (d.pix) patch.pix = d.pix;
      } else {
        // `meta/caixa` é gravado FLAT: ler `d.caixa` deixava o snapshot nunca
        // aplicado e cada aparelho mostrava só o próprio localStorage (PC ≠ celular)
        const c = caixaDoDoc(d as Record<string, unknown>);
        if (c) patch.caixa = c;
      }
      applyRemotePatch(patch);
    },
    (err) => console.warn(`[sync] listener "${chave}":`, err.message)
  );
}

/* ============================================================
   Bootstrap
   ============================================================ */

/** assina os alvos sensíveis e completa o seed quando o papel vira admin */
function virarAdmin(): void {
  for (const alvo of COLECOES) {
    if (alvo.adminOnly) unsubsAdmin.push(assinarColecao(alvo));
  }
  unsubsAdmin.push(assinarDoc('caixa'));
  tentarSemearPendentes();
}

/**
 * Roda no retorno ao primeiro plano (troca de app/aba, rede voltou):
 * reavalia o papel admin (uma avaliação que falhou offline nunca mais rodava)
 * e puxa `meta/caixa` + `meta/config` na hora, sem esperar o snapshot.
 */
async function revalidar(): Promise<void> {
  if (!firebaseReady || !db || !auth || !visto.has('__auth__')) return;
  try {
    const u = auth.currentUser;
    if (u && !isAdmin && (await ehAdmin(u))) {
      isAdmin = true;
      virarAdmin();
    }
    if (isAdmin) {
      const r = await getDoc(doc(db, 'meta', 'caixa'));
      if (r.exists()) {
        const c = caixaDoDoc(r.data() as Record<string, unknown>);
        if (c) applyRemotePatch({ caixa: c });
      }
    }
    const g = await getDoc(doc(db, 'meta', 'config'));
    if (g.exists()) {
      const d = g.data() as Partial<Data>;
      const patch: Partial<Data> = {};
      if (d.config) patch.config = d.config;
      if (d.pix) patch.pix = d.pix;
      applyRemotePatch(patch);
    }
  } catch {}
}

/** Chame uma vez (App). Idempotente. */
export function startSync(): void {
  if (iniciado || !firebaseReady || !db || !auth) return;
  iniciado = true;
  setLocalChangeHook(aoMudarLocal);

  // Espera o1º resultado do auth (identidade persistida) antes de assinar:
  // assim o primeiro snapshot já sabe se pode semear como admin.
  onAuthStateChanged(auth, async (u) => {
    const novo = await ehAdmin(u);
    if (!visto.has('__auth__')) {
      visto.add('__auth__');
      isAdmin = novo;
      for (const alvo of COLECOES) {
        if (!alvo.adminOnly) assinarColecao(alvo);
      }
      assinarDoc('config');
      if (isAdmin) virarAdmin();
      return;
    }
    if (novo === isAdmin) return;
    isAdmin = novo;
    if (novo) {
      virarAdmin();
    } else {
      // saiu do painel: para de ouvir os dados sensíveis
      unsubsAdmin.forEach((f) => f());
      unsubsAdmin = [];
    }
  });

  // "sempre atualiza": ao voltar pro primeiro plano, reconcilia com o remoto
  const aoVoltar = () => {
    if (document.visibilityState === 'visible') void revalidar();
  };
  document.addEventListener('visibilitychange', aoVoltar);
  window.addEventListener('focus', aoVoltar);
  window.addEventListener('online', aoVoltar);
}
