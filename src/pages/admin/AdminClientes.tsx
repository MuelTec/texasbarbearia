import { useMemo, useState } from 'react';
import {
  Search,
  Users,
  UserPlus,
  UserX,
  CalendarCheck,
  Cake,
  Trophy,
  Star,
  ChevronDown,
  ChevronUp,
  Trash2,
  Download,
  Upload,
  PiggyBank,
} from 'lucide-react';
import { AdminShell } from './AdminShell';
import {
  useStore,
  uid,
  fmtBRL,
  statusCliente,
  venceAssinatura,
  saldoCredito,
  telNormal,
  STATUS_CLIENTE,
  type Assinatura,
  type Cliente,
} from '../../lib/store';
import { baixarCSV, lerCSV, dataISO as isoOuNulo } from '../../lib/csv';
import { gerarCodigo } from '../../lib/plano-pub';

/* ============================================================
   Aba Clientes — base real importada do CSV da lista
   · resumo (total / novos no mês / ativos / ausentes)
   · aniversariantes do dia + top 5 clientes
   · WhatsApp direto (1 toque) em cada linha
   · listas recolhíveis (ocultar/mostrar)
   · busca sem acento + filtros de situação
   ============================================================ */

type FiltroId = 'todos' | 'novos' | 'ativos' | 'ausentes' | 'agendados';

const FILTROS: { id: FiltroId; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'novos', label: 'Novos no mês' },
  { id: 'ativos', label: 'Ativos (30 dias)' },
  { id: 'ausentes', label: 'Ausentes 30+' },
  { id: 'agendados', label: 'Agendados' },
];

/** cliente enriquecido com situação calculada */
type Cli = Cliente & {
  dias: number;
  novoMes: boolean;
  ativo30: boolean;
  ausente: boolean;
  agendado: boolean;
  busca: string;
};

/** 'YYYY-MM-DD' → Date local */
const dataISO = (iso: string) => new Date(`${iso}T00:00:00`);

/** 'YYYY-MM-DD' → 'dd/mm/aaaa' */
const fmtData = (iso: string) => {
  if (!iso) return '—';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
};

const semAcento = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const digitos = (s: string) => s.replace(/\D/g, '');

/** iniciais pro avatar (2 letras) */
const iniciais = (nome: string) => {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '?';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
};

/** link direto pro WhatsApp (só com DDD válido) */
const linkWhats = (tel: string) => {
  const d = digitos(tel);
  if (d.length < 10) return null;
  return `https://wa.me/55${d.slice(-11)}`;
};

/** glifo oficial do WhatsApp */
function WhatsIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347M12.05 21.785h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413" />
    </svg>
  );
}

/** botão verde de WhatsApp (1 toque abre a conversa) */
function WhatsBtn({ tel }: { tel: string }) {
  const href = linkWhats(tel);
  if (!href) return null;
  return (
    <a
      className="cli-whats"
      href={href}
      target="_blank"
      rel="noreferrer"
      title="Abrir WhatsApp"
      aria-label="Abrir WhatsApp"
    >
      <WhatsIcon size={18} />
    </a>
  );
}

export default function AdminClientes() {
  const [{ clientes, agendamentos, assinaturas, planos, creditos }, update] = useStore();
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroId>('todos');
  const [limite, setLimite] = useState(50);
  const [listaAberta, setListaAberta] = useState(true);
  const [ausAberto, setAusAberto] = useState(true);
  const [planosAberto, setPlanosAberto] = useState(true);
  const [credAberto, setCredAberto] = useState(true);
  const [limAus, setLimAus] = useState(20);
  const [novoCli, setNovoCli] = useState<{ nome: string; tel: string; email: string } | null>(null);
  const [cred, setCred] = useState({ tel: '', nome: '', valor: '' });

  /* ---------- crédito de cliente (geração manual + saldo) ---------- */
  const gerarCredito = () => {
    const tel = digitos(cred.tel);
    const valor = Math.round(parseFloat(cred.valor.replace(/\s/g, '').replace(',', '.')) * 100) / 100;
    if (tel.length < 10) return alert('Telefone incompleto (DDD + número).');
    if (!Number.isFinite(valor) || valor <= 0) return alert('Valor inválido.');
    update((d) => ({
      ...d,
      creditos: [
        ...(d.creditos ?? []),
        {
          id: uid(),
          telefone: tel,
          nome: cred.nome.trim() || '(sem nome)',
          valor,
          motivo: 'Crédito manual do painel',
          criadoEm: new Date().toISOString(),
        },
      ],
    }));
    setCred({ tel: '', nome: '', valor: '' });
  };

  /** quem tem movimentação de crédito: saldo por telefone */
  const comCredito = useMemo(() => {
    const tels = new Map<string, string>();
    for (const c of creditos ?? []) {
      const t = telNormal(c.telefone);
      if (t.length >= 10 && !tels.has(t)) tels.set(t, c.nome);
    }
    for (const a of agendamentos) {
      if (a.pagamento !== 'credito_cliente') continue;
      const t = telNormal(a.whatsapp);
      if (t.length >= 10 && !tels.has(t)) tels.set(t, a.nome);
    }
    return [...tels.entries()]
      .map(([tel, nome]) => ({
        tel,
        nome: nome || '(sem nome)',
        saldo: saldoCredito({ agendamentos, creditos }, tel),
      }))
      .filter((x) => x.saldo > 0)
      .sort((a, b) => b.saldo - a.saldo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creditos, agendamentos]);

  /* ---------- adicionar / remover cliente da base ---------- */
  const addCliente = () => {
    if (!novoCli || novoCli.nome.trim().length < 2) return;
    const hojeISO = new Date().toISOString().slice(0, 10);
    const c: Cliente = {
      id: uid(),
      nome: novoCli.nome.trim(),
      telefone: novoCli.tel.trim(),
      email: novoCli.email.trim(),
      cadastro: hojeISO,
      ultimaAtiv: hojeISO,
      status: 'ativo',
    };
    update((d) => ({ ...d, clientes: [c, ...d.clientes] }));
    setNovoCli(null);
  };

  const removerCliente = (id: string) => {
    if (!confirm('Remover este cliente da base?')) return;
    update((d) => ({ ...d, clientes: d.clientes.filter((c) => c.id !== id) }));
  };

  /* ---------- exportar / importar CSV (com a informação de plano) ---------- */
  /** 'YYYY-MM-DD' → 'dd/mm/aaaa' */
  const dataBR = (iso: string) => {
    if (!iso) return '';
    const [a, m, d] = iso.split('T')[0].split('-');
    return `${d}/${m}/${a}`;
  };
  /** ISO com hora → 'dd/mm/aaaa' (fuso local, sem correr 1 dia) */
  const dataHoraBR = (iso: string) =>
    iso ? new Date(iso).toLocaleDateString('pt-BR') : '';

  /** assinatura vigente do cliente (senão, a mais recente dele) */
  const assinDe = (c: Cliente): Assinatura | null => {
    const tel = digitos(c.telefone);
    const nome = c.nome.trim().toLowerCase();
    const minhas = assinaturas.filter(
      (a) =>
        a.status !== 'cancelado' &&
        ((tel.length >= 10 && digitos(a.whatsapp ?? '') === tel) ||
          (nome.length >= 3 && a.nome.trim().toLowerCase() === nome))
    );
    const agora = Date.now();
    return (
      minhas.find(
        (a) => a.status === 'confirmado' && venceAssinatura(a.criadoEm) >= agora
      ) ??
      minhas[0] ??
      null
    );
  };

  /** gera o código do cliente na assinatura dele — registro só do painel
   *  (o cliente nunca vê; serve de identificação no cadastro do salão) */
  const gerarCodigoAss = (id: string) => {
    const cod = gerarCodigo();
    update((d) => ({
      ...d,
      assinaturas: d.assinaturas.map((x) =>
        x.id === id ? { ...x, codigo: cod } : x
      ),
    }));
  };

  const exportarCSV = () => {
    const linhas: (string | number)[][] = [
      [
        'Nome',
        'Telefone',
        'E-mail',
        'Cadastro',
        'Última atividade',
        'Situação',
        'Plano',
        'Plano desde',
        'Plano vence',
      ],
      ...clientes.map((c) => {
        const st = statusCliente({ whatsapp: c.telefone, nome: c.nome }, assinaturas);
        const as = assinDe(c);
        return [
          c.nome,
          c.telefone,
          c.email,
          dataBR(c.cadastro),
          dataBR(c.ultimaAtiv),
          STATUS_CLIENTE[st].label,
          as?.planoNome ?? '',
          as ? dataHoraBR(as.criadoEm) : '',
          as ? dataHoraBR(new Date(venceAssinatura(as.criadoEm)).toISOString()) : '',
        ];
      }),
    ];
    baixarCSV(`clientes-texas-${new Date().toISOString().slice(0, 10)}.csv`, linhas);
  };

  const importarCSV = async (file: File) => {
    if (!/\.(csv|txt)$/i.test(file.name)) return alert('Só arquivos .csv ou .txt.');
    if (file.size > 1_000_000) return alert('Arquivo muito grande (máx. 1 MB).');
    const rows = lerCSV(await file.text());
    if (!rows.length) return alert('Arquivo vazio ou ilegível.');

    // cabeçalho opcional: detecta colunas por nome (senão, posicional)
    const primeira = rows[0].map(semAcento);
    let ini = 0;
    let col = { nome: 0, tel: 1, email: 2, cadastro: -1, plano: -1, desde: -1 };
    const temCabecalho = primeira.some(
      (s) => s.includes('nome') || s.includes('telefone') || s.includes('mail')
    );
    if (temCabecalho) {
      ini = 1;
      const achar = (...noms: string[]) =>
        primeira.findIndex((s) => noms.some((n) => s.includes(n)));
      col = {
        nome: achar('nome'),
        tel: achar('telefone', 'whatsapp', 'celular', 'fone'),
        email: achar('mail'),
        cadastro: achar('cadastro'),
        plano: achar('plano'),
        desde: achar('desde', 'contratado'),
      };
      if (col.nome < 0) return alert('Coluna "Nome" não encontrada no cabeçalho.');
    }

    const hoje = new Date().toISOString().slice(0, 10);
    const tels = new Set(
      clientes.map((c) => digitos(c.telefone)).filter((d) => d.length >= 10)
    );
    const nomes = new Set(clientes.map((c) => c.nome.trim().toLowerCase()));
    const novosCli: Cliente[] = [];
    const novasAss: Assinatura[] = [];
    let duplicados = 0;
    let semNome = 0;
    let planoFora = 0;
    let planoEmDup = 0;

    for (let i = ini; i < rows.length; i++) {
      const r = rows[i];
      const nome = (r[col.nome] ?? '').trim();
      if (nome.length < 2) {
        semNome++;
        continue;
      }
      const tel = (col.tel >= 0 ? (r[col.tel] ?? '') : '').trim();
      const email = (col.email >= 0 ? (r[col.email] ?? '') : '').trim();
      const dtel = digitos(tel);
      const chave = nome.toLowerCase();
      const existe = (dtel.length >= 10 && tels.has(dtel)) || nomes.has(chave);

      // coluna "Plano" → cria a assinatura confirmada — inclusive quando o
      // cliente já existe: reimportar o CSV completa o plano de quem faltava
      const nomePlano = (col.plano >= 0 ? (r[col.plano] ?? '') : '').trim();
      if (nomePlano) {
        const plano = planos.find(
          (p) => semAcento(p.nome) === semAcento(nomePlano)
        );
        const cli = existe
          ? clientes.find(
              (c) =>
                (dtel.length >= 10 && digitos(c.telefone) === dtel) ||
                c.nome.trim().toLowerCase() === chave
            )
          : undefined;
        const atual = cli ? assinDe(cli) : null;
        // já tem este mesmo plano? (evita duplicar ao reimportar)
        const mesmaAss =
          !!atual &&
          (atual.planoId === plano?.id ||
            semAcento(atual.planoNome) === semAcento(nomePlano));
        const repetida = novasAss.some(
          (a) =>
            a.nome.trim().toLowerCase() === chave &&
            (a.planoId === plano?.id ||
              semAcento(a.planoNome) === semAcento(nomePlano))
        );
        if (!mesmaAss && !repetida) {
          if (!plano) planoFora++;
          const desde =
            (col.desde >= 0 ? isoOuNulo(r[col.desde] ?? '') : null) ?? hoje;
          novasAss.push({
            id: uid(),
            planoId: plano?.id ?? '',
            planoNome: plano?.nome ?? nomePlano,
            valor: plano?.precoMensal ?? 0,
            nome,
            whatsapp: tel,
            txid: 'IMPORT_' + uid(),
            status: 'confirmado',
            criadoEm: `${desde}T12:00:00`, // meio-dia local: vence +1 mês certo
          });
          if (existe) planoEmDup++;
        }
      }

      if (existe) {
        duplicados++;
        continue;
      }
      if (dtel.length >= 10) tels.add(dtel);
      nomes.add(chave);

      const cadastro =
        (col.cadastro >= 0 ? isoOuNulo(r[col.cadastro] ?? '') : null) ?? hoje;
      novosCli.push({
        id: uid(),
        nome,
        telefone: tel,
        email,
        cadastro,
        ultimaAtiv: cadastro,
        status: 'ativo',
      });
    }

    if (!novosCli.length && !duplicados && !semNome) {
      return alert('Nenhum cliente encontrado no arquivo.');
    }
    update((d) => ({
      ...d,
      clientes: [...novosCli, ...d.clientes],
      assinaturas: [...novasAss, ...d.assinaturas],
    }));
    alert(
      `Importação concluída:\n${novosCli.length} cliente(s) novo(s)` +
        (novasAss.length ? `\n${novasAss.length} assinatura(s) de plano` : '') +
        (planoEmDup
          ? `\n${planoEmDup} plano(s) em cliente(s) já existente(s)`
          : '') +
        `\n${duplicados} já existiam (cadastro mantido)` +
        (semNome ? `\n${semNome} linha(s) sem nome` : '') +
        (planoFora ? `\n${planoFora} plano(s) sem cadastro no painel` : '')
    );
  };

  const hoje = new Date();
  const hoje0 = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const agora = Date.now();
  const mesIni = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  const mesFim = new Date(
    hoje.getFullYear(),
    hoje.getMonth() + 1,
    0,
    23,
    59,
    59,
    999
  );

  /** telefone de quem tem agendamento futuro */
  const futuros = useMemo(
    () =>
      new Set(
        agendamentos
          .filter(
            (a) => a.status !== 'cancelado' && new Date(a.inicio).getTime() > agora
          )
          .map((a) => digitos(a.whatsapp))
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [agendamentos, agora]
  );

  /* ---------- base enriquecida ---------- */
  const base: Cli[] = useMemo(() => {
    return clientes.map((c) => {
      const cad = dataISO(c.cadastro).getTime();
      const ult = dataISO(c.ultimaAtiv).getTime();
      const dias = Math.max(0, Math.floor((hoje0.getTime() - ult) / 86_400_000));
      const d = digitos(c.telefone);
      return {
        ...c,
        dias,
        novoMes: cad >= mesIni.getTime() && cad <= mesFim.getTime(),
        ativo30: dias <= 30,
        ausente: dias >= 30,
        agendado: d.length >= 10 && futuros.has(d),
        busca: semAcento(`${c.nome} ${c.telefone} ${c.email} ${d}`),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientes, futuros]);

  /* ---------- resumo ---------- */
  const resumo = useMemo(
    () => ({
      total: base.length,
      novos: base.filter((c) => c.novoMes).length,
      ativos: base.filter((c) => c.ativo30).length,
      ausentes: base.filter((c) => c.ausente).length,
    }),
    [base]
  );

  /* ---------- quem tem plano (assinaturas) ----------
     vencimento = contratação + 1 mês; ordenado pelo mais próximo */
  const comPlano = useMemo(() => {
    const venceDe = (criadoEm: string) => {
      const d = new Date(criadoEm);
      d.setMonth(d.getMonth() + 1);
      return d.getTime();
    };
    return assinaturas
      .filter((a) => a.status !== 'cancelado')
      .map((a) => ({
        ...a,
        tel: a.whatsapp ?? '',
        vence: venceDe(a.criadoEm),
        diasVence: Math.ceil((venceDe(a.criadoEm) - agora) / 86_400_000),
      }))
      .sort((x, y) => x.vence - y.vence);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assinaturas, agora]);

  const planosResumo = useMemo(
    () => ({
      ativos: comPlano.filter((a) => a.status === 'confirmado').length,
      pendentes: comPlano.filter((a) => a.status === 'pendente').length,
      vencendo: comPlano.filter((a) => a.diasVence >= 0 && a.diasVence <= 7)
        .length,
    }),
    [comPlano]
  );

  /* ---------- aniversariantes do dia (de quem informou no agendamento) ---------- */
  const aniversariantes = useMemo(() => {
    const m = new Map<string, { nome: string; ano: number; tel: string }>();
    for (const a of agendamentos) {
      if (!a.aniversario) continue;
      const [ano, mes, dia] = a.aniversario.split('-').map(Number);
      if (mes !== hoje.getMonth() + 1 || dia !== hoje.getDate()) continue;
      const k = digitos(a.whatsapp) || a.nome.trim().toLowerCase();
      if (!m.has(k)) m.set(k, { nome: a.nome, ano, tel: a.whatsapp });
    }
    return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agendamentos]);

  /* ---------- top 5 (visitas + gasto na agenda) ---------- */
  const top5 = useMemo(() => {
    const m = new Map<string, { nome: string; tel: string; visitas: number; gasto: number }>();
    for (const a of agendamentos) {
      if (a.status === 'cancelado') continue;
      const k = digitos(a.whatsapp) || a.nome.trim().toLowerCase();
      let c = m.get(k);
      if (!c) {
        c = { nome: a.nome, tel: a.whatsapp, visitas: 0, gasto: 0 };
        m.set(k, c);
      }
      c.visitas++;
      c.gasto += a.preco;
    }
    return [...m.values()]
      .sort((a, b) => b.visitas - a.visitas || b.gasto - a.gasto)
      .slice(0, 5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agendamentos]);

  /* ---------- busca + filtro ---------- */
  const lista = useMemo(() => {
    const q = semAcento(busca.trim());
    let out = base.filter((c) => (q ? c.busca.includes(q) : true));
    if (filtro === 'novos') out = out.filter((c) => c.novoMes);
    else if (filtro === 'ativos') out = out.filter((c) => c.ativo30);
    else if (filtro === 'ausentes') out = out.filter((c) => c.ausente);
    else if (filtro === 'agendados') out = out.filter((c) => c.agendado);

    if (filtro === 'ausentes') {
      out = [...out].sort((a, b) => b.dias - a.dias);
    } else {
      out = [...out].sort((a, b) => b.ultimaAtiv.localeCompare(a.ultimaAtiv));
    }
    return out;
  }, [base, busca, filtro]);

  /* ---------- ausentes 30+ (sempre por dias, decrescente) ---------- */
  const ausentes = useMemo(
    () => [...base.filter((c) => c.ausente)].sort((a, b) => b.dias - a.dias),
    [base]
  );

  const mostrar = lista.slice(0, limite);

  /* ---------- linha de cliente (com WhatsApp na frente) ---------- */
  const Row = ({ c }: { c: Cli }) => {
    const semNome = !c.nome || c.nome === '(sem nome)';
    return (
      <div className="card cli-row">
        <div className="cli-av" aria-hidden>
          {iniciais(semNome ? '??' : c.nome)}
        </div>

        <div className="cli-body">
          <b>{semNome ? 'Cliente sem nome' : c.nome}</b>
          <div className="cli-meta">
            <span>{c.telefone}</span>
            <a href={`mailto:${c.email}`}>{c.email}</a>
          </div>
          <div className="cli-meta">
            <span>cadastrado em {fmtData(c.cadastro)}</span>
            <span>
              última atividade {fmtData(c.ultimaAtiv)} ({c.dias}d)
            </span>
          </div>
        </div>

        <div className="cli-side">
          {c.agendado && <span className="badge badge--ok">agendado</span>}
          {c.novoMes && <span className="badge badge--ok">novo</span>}
          {c.ausente ? (
            <span className="badge badge--off">{c.dias} dias</span>
          ) : (
            <span className="badge">ativo</span>
          )}
        </div>

        <WhatsBtn tel={c.telefone} />
        <button
          type="button"
          className="cli-remove"
          title="Remover cliente"
          aria-label={`Remover ${c.nome} da base`}
          onClick={() => removerCliente(c.id)}
        >
          <Trash2 size={14} />
        </button>
      </div>
    );
  };

  /* ---------- botão ocultar/mostrar ---------- */
  const Toggle = ({
    aberto,
    set,
    rotulo,
  }: {
    aberto: boolean;
    set: (v: boolean) => void;
    rotulo: string;
  }) => (
    <button
      type="button"
      className="btn btn--ghost btn--sm cli-toggle"
      onClick={() => set(!aberto)}
      aria-expanded={aberto}
    >
      {aberto ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
      {aberto ? `Ocultar ${rotulo}` : `Mostrar ${rotulo}`}
    </button>
  );

  const Stat = ({
    ico: Ico,
    k,
    v,
    h,
  }: {
    ico: typeof Users;
    k: string;
    v: number;
    h: string;
  }) => (
    <div className="card" style={{ padding: 14 }}>
      <div className="cli-stat__k">
        <Ico size={14} /> {k}
      </div>
      <div className="dash-stat__v">{v}</div>
      <div className="dash-stat__h">{h}</div>
    </div>
  );

  return (
    <AdminShell title="Clientes">
      {/* ---- resumo ---- */}
      <div className="kpi-row cli-resumo" style={{ marginTop: 6 }}>
        <Stat ico={Users} k="Total na base" v={resumo.total} h="clientes ativos" />
        <Stat ico={UserPlus} k="Novos no mês" v={resumo.novos} h="cadastro no mês" />
        <Stat
          ico={CalendarCheck}
          k="Ativos (30 dias)"
          v={resumo.ativos}
          h={`${resumo.ausentes} ausentes 30+`}
        />
        <Stat
          ico={Star}
          k="Com plano"
          v={planosResumo.ativos}
          h={`${planosResumo.pendentes} pendente(s) · ${planosResumo.vencendo} vencendo`}
        />
      </div>

      {/* ---- quem tem plano (lista separada, recolhível) ---- */}
      <div className="card cli-sec" style={{ marginTop: 12, padding: 14 }}>
        <div className="cli-sec__head">
          <b className="cli-sec__title">
            <Star size={15} /> Clientes com plano{' '}
            <span className="badge badge--ok">{comPlano.length}</span>
          </b>
          <Toggle
            aberto={planosAberto}
            set={setPlanosAberto}
            rotulo="planos"
          />
        </div>

        {planosAberto && (
          <div className="cli-list" style={{ marginTop: 10 }}>
            {comPlano.length === 0 ? (
              <div className="dash-empty">
                Nenhum cliente com plano no momento.
              </div>
            ) : (
              comPlano.map((a) => {
                const d = new Date(a.criadoEm);
                const venc = new Date(a.vence);
                return (
                  <div className="card cli-row" key={a.id}>
                    <div className="cli-av" aria-hidden>
                      {iniciais(a.nome || '??')}
                    </div>

                    <div className="cli-body">
                      <b>{a.nome}</b>
                      <div className="cli-meta">
                        <span>
                          <Star
                            size={11}
                            style={{ verticalAlign: '-1px' }}
                          />{' '}
                          {a.planoNome}
                        </span>
                        <span>
                          R$ {a.valor.toFixed(2).replace('.', ',')}/mês
                        </span>
                      </div>
                      <div className="cli-meta">
                        <span>contratado em {d.toLocaleDateString('pt-BR')}</span>
                        <span>
                          vence {venc.toLocaleDateString('pt-BR')}
                          {a.diasVence >= 0 &&
                            ` (${a.diasVence === 0 ? 'hoje' : `${a.diasVence}d`})`}
                        </span>
                      </div>
                      <div className="cli-meta">
                        <span>
                          {a.codigo ? `código ${a.codigo}` : 'sem código'}
                        </span>
                        {!a.codigo && (
                          <button
                            className="btn btn--ghost btn--sm"
                            onClick={() => gerarCodigoAss(a.id)}
                          >
                            gerar código
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="cli-side">
                      {a.status === 'pendente' ? (
                        <span className="badge badge--warn">pendente pix</span>
                      ) : (
                        <span className="badge badge--ok">confirmado</span>
                      )}
                      {a.diasVence >= 0 && a.diasVence <= 7 && (
                        <span className="badge badge--warn">
                          vence em {a.diasVence}d
                        </span>
                      )}
                    </div>

                    <WhatsBtn tel={a.tel} />
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* ---- crédito de clientes (saldo + geração manual) ---- */}
      <div className="card cli-sec" style={{ marginTop: 12, padding: 14 }}>
        <div className="cli-sec__head">
          <b className="cli-sec__title">
            <PiggyBank size={15} /> Crédito de clientes{' '}
            <span className="badge badge--ok">{comCredito.length}</span>
          </b>
          <Toggle
            aberto={credAberto}
            set={setCredAberto}
            rotulo="créditos"
          />
        </div>

        {credAberto && (
          <>
            <div
              className="card"
              style={{ padding: 12, marginTop: 10, display: 'grid', gap: 8 }}
            >
              <b style={{ fontSize: 16 }}>Gerar crédito</b>
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  flexWrap: 'wrap',
                  alignItems: 'end',
                }}
              >
                <div className="field" style={{ marginBottom: 0, flex: '1 1 150px', minWidth: 0 }}>
                  <label>Telefone *</label>
                  <input
                    value={cred.tel}
                    onChange={(e) => setCred({ ...cred, tel: e.target.value })}
                    placeholder="(99) 99999-9999"
                    inputMode="tel"
                  />
                </div>
                <div className="field" style={{ marginBottom: 0, flex: '1 1 150px', minWidth: 0 }}>
                  <label>Nome</label>
                  <input
                    value={cred.nome}
                    onChange={(e) => setCred({ ...cred, nome: e.target.value })}
                    placeholder="Nome do cliente"
                  />
                </div>
                <div className="field" style={{ marginBottom: 0, flex: '0 1 110px', minWidth: 0 }}>
                  <label>Valor (R$) *</label>
                  <input
                    value={cred.valor}
                    onChange={(e) => setCred({ ...cred, valor: e.target.value })}
                    placeholder="55,00"
                    inputMode="decimal"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') gerarCredito();
                    }}
                  />
                </div>
                <button className="btn btn--sm" onClick={gerarCredito}>
                  <PiggyBank size={14} /> Gerar
                </button>
              </div>
              <p className="muted" style={{ fontSize: 14, margin: 0 }}>
                O crédito aparece na hora na escolha de pagamento do cliente
                (forma “Crédito Cliente”) quando cobrir o total do serviço.
                Faltou em Pix ou crédito já gera sozinho.
              </p>
            </div>

            <div className="cli-list" style={{ marginTop: 10 }}>
              {comCredito.length === 0 ? (
                <div className="dash-empty">Nenhum cliente com saldo de crédito.</div>
              ) : (
                comCredito.map((c) => (
                  <div className="card cli-row" key={c.tel}>
                    <div className="cli-av" aria-hidden>
                      {iniciais(c.nome)}
                    </div>
                    <div className="cli-body">
                      <b>{c.nome}</b>
                      <div className="cli-meta">
                        <span>{c.tel}</span>
                        <span>saldo disponível</span>
                      </div>
                    </div>
                    <div className="cli-side">
                      <span className="badge badge--ok">{fmtBRL(c.saldo)}</span>
                    </div>
                    <WhatsBtn tel={c.tel} />
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>

      {/* ---- aniversariantes + top 5 ---- */}
      <div className="cli-duo">
        <div className="card" style={{ padding: 14 }}>
          <div className="cli-sec__head">
            <b className="cli-sec__title">
              <Cake size={15} /> Aniversariantes do dia
            </b>
          </div>
          <div style={{ marginTop: 8 }}>
            {aniversariantes.length === 0 ? (
              <div className="dash-empty">
                Ninguém faz aniversário hoje. (aniversário de quem informou ao
                agendar)
              </div>
            ) : (
              aniversariantes.map((p) => (
                <div className="dash-row" key={p.nome + p.ano}>
                  <span className="dash-row__main">
                    <b>{p.nome}</b>
                    <span className="muted" style={{ fontSize: 15 }}>
                      {hoje.getFullYear() - p.ano} anos · {p.tel}
                    </span>
                  </span>
                  <WhatsBtn tel={p.tel} />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="card" style={{ padding: 14 }}>
          <div className="cli-sec__head">
            <b className="cli-sec__title">
              <Trophy size={15} /> Top 5 clientes
            </b>
          </div>
          <div style={{ marginTop: 8 }}>
            {top5.length === 0 ? (
              <div className="dash-empty">Ainda sem histórico de clientes.</div>
            ) : (
              top5.map((c, i) => (
                <div className="dash-row" key={c.nome + i}>
                  <span className="dash-row__t" style={{ width: 22 }}>
                    {i + 1}º
                  </span>
                  <span className="dash-row__main">
                    <b>{c.nome}</b>
                    <span className="muted" style={{ fontSize: 15 }}>
                      {c.visitas} visita(s) · R${' '}
                      {c.gasto.toFixed(2).replace('.', ',')}
                    </span>
                  </span>
                  <WhatsBtn tel={c.tel} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ---- ausentes 30+ (recolhível) ---- */}
      <div className="card cli-sec" style={{ marginTop: 12, padding: 14 }}>
        <div className="cli-sec__head">
          <b className="cli-sec__title">
            <UserX size={15} /> Ausentes 30 dias ou mais{' '}
            <span className="badge badge--off">{ausentes.length}</span>
          </b>
          <Toggle
            aberto={ausAberto}
            set={setAusAberto}
            rotulo="ausentes"
          />
        </div>

        {ausAberto && (
          <div className="cli-list" style={{ marginTop: 10 }}>
            {ausentes.length === 0 ? (
              <div className="dash-empty">Ninguém está sumido há 30+ dias.</div>
            ) : (
              <>
                {ausentes.slice(0, limAus).map((c) => (
                  <Row key={`aus-${c.id}`} c={c} />
                ))}
                {ausentes.length > limAus && (
                  <button
                    className="btn btn--ghost"
                    onClick={() => setLimAus((l) => l + 20)}
                  >
                    Mostrar mais ({ausentes.length - limAus} restantes)
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* ---- lista completa (recolhível) ---- */}
      <div className="card cli-sec" style={{ marginTop: 12, padding: 14 }}>
        <div className="cli-sec__head">
          <b className="cli-sec__title">
            <Users size={15} /> Lista de clientes{' '}
            <span className="badge">{lista.length}</span>
          </b>
          <Toggle aberto={listaAberta} set={setListaAberta} rotulo="lista" />
        </div>

        {listaAberta && (
          <>
            <div className="cli-toolbar">
              <div className="field" style={{ marginBottom: 0 }}>
                <label>Buscar</label>
                <div className="cli-search">
                  <Search size={15} />
                  <input
                    value={busca}
                    onChange={(e) => {
                      setBusca(e.target.value);
                      setLimite(50);
                    }}
                    placeholder="Nome, telefone ou e-mail…"
                  />
                </div>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label>Situação</label>
                <select
                  value={filtro}
                  onChange={(e) => {
                    setFiltro(e.target.value as FiltroId);
                    setLimite(50);
                  }}
                >
                  {FILTROS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div
              style={{
                marginTop: 10,
                display: 'flex',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <button
                className="btn btn--sm"
                onClick={() => setNovoCli({ nome: '', tel: '', email: '' })}
              >
                <UserPlus size={14} /> Novo cliente
              </button>
              <button
                className="btn btn--ghost btn--sm"
                onClick={exportarCSV}
                title="Baixar todos os clientes em CSV (com plano)"
              >
                <Download size={14} /> Exportar CSV
              </button>
              <label
                className="btn btn--ghost btn--sm"
                style={{
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
                title="Importar clientes de um CSV (colunas Nome, Telefone, E-mail, Plano…)"
              >
                <Upload size={14} /> Importar CSV
                <input
                  type="file"
                  accept=".csv,.txt"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void importarCSV(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            {novoCli && (
              <div
                className="card"
                style={{ padding: 12, marginTop: 10, display: 'grid', gap: 8 }}
              >
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>Nome *</label>
                  <input
                    value={novoCli.nome}
                    onChange={(e) => setNovoCli({ ...novoCli, nome: e.target.value })}
                    placeholder="Nome do cliente"
                    autoFocus
                  />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>Telefone</label>
                  <input
                    value={novoCli.tel}
                    onChange={(e) => setNovoCli({ ...novoCli, tel: e.target.value })}
                    placeholder="(99) 99999-9999"
                    inputMode="tel"
                  />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>E-mail</label>
                  <input
                    value={novoCli.email}
                    onChange={(e) => setNovoCli({ ...novoCli, email: e.target.value })}
                    placeholder="cliente@email.com"
                    inputMode="email"
                  />
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn--sm" onClick={addCliente}>
                    Salvar
                  </button>
                  <button
                    className="btn btn--ghost btn--sm"
                    onClick={() => setNovoCli(null)}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            <div className="cli-list" style={{ marginTop: 10 }}>
              {mostrar.length === 0 && (
                <div className="dash-empty">
                  <UserX size={15} style={{ verticalAlign: '-3px' }} /> Nenhum
                  cliente encontrado.
                </div>
              )}
              {mostrar.map((c) => (
                <Row key={c.id} c={c} />
              ))}
              {lista.length > limite && (
                <button
                  className="btn btn--ghost"
                  onClick={() => setLimite((l) => l + 50)}
                >
                  Carregar mais ({lista.length - limite} restantes)
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </AdminShell>
  );
}
