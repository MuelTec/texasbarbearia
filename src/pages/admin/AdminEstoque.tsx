import { useState, type ReactNode } from 'react';
import { Package, Tag, Plus, Minus, Camera } from 'lucide-react';
import { AdminShell } from './AdminShell';
import {
  useStore,
  uid,
  fmtBRL,
  type Caixa,
  type Data,
  type Produto,
} from '../../lib/store';
import { precoEfetivo, maisVendidos, movimentacao } from '../../lib/estoque';
import { miniFoto } from '../../lib/foto';

/** '49.9' → '49,90' / 5 → '5' (exibição pt-BR nos campos de valor) */
const numBR = (v: number, casas = 2) =>
  v.toFixed(casas).replace(/\.?0+$/, (m) => (m.includes('.') ? '' : m)) ||
  '0';
/** '49,90' | '49.90' | '1.234,56' → número (vazio/lixo vira 0) */
const parseNum = (s: string) => {
  let t = s.trim();
  // com vírgula: ponto é milhar (1.234,56 → 1234.56); sem vírgula: ponto é decimal
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : 0;
};

/**
 * ESTOQUE — produtos à venda no balcão (creme, minoxidil, pomada…).
 * Adicionar / editar / remover, promoção, foto e estoque com +/− rápido.
 * A venda em si acontece ao finalizar um agendamento (oferece os produtos).
 */
export default function AdminEstoque() {
  const [data, update] = useStore();
  const [edit, setEdit] = useState<Produto | null>(null);
  const [fotoErro, setFotoErro] = useState('');
  // campos numéricos como TEXTO durante a edição: começa vazio (não "0"),
  // apaga de verdade e "05" não acontece — parse na hora de salvar
  const [txt, setTxt] = useState({ preco: '', promo: '', estoque: '' });

  const abrir = (p: Produto) => {
    setEdit(p);
    setFotoErro('');
    setTxt({
      preco: p.preco ? numBR(p.preco) : '',
      promo: p.promo ? numBR(p.promo) : '',
      estoque: p.estoque ? String(p.estoque) : '',
    });
  };

  const novo = () =>
    abrir({ id: uid(), nome: '', preco: 0, promo: 0, estoque: 0 });

  const save = () => {
    if (!edit || !edit.nome.trim()) return;
    const preco = Math.max(0, parseNum(txt.preco));
    const promo = Math.max(0, parseNum(txt.promo));
    const limpo: Produto = {
      ...edit,
      nome: edit.nome.trim(),
      preco,
      // promoção só vale se for menor que o preço normal
      promo: promo > 0 && promo < preco ? promo : undefined,
      estoque: Math.max(0, Math.floor(parseNum(txt.estoque))),
    };
    update((d) => {
      const existe = d.produtos.some((x) => x.id === limpo.id);
      const antes = d.produtos.find((x) => x.id === limpo.id);
      return {
        ...d,
        produtos: existe
          ? d.produtos.map((x) => (x.id === limpo.id ? limpo : x))
          : [...d.produtos, limpo],
        // troca de estoque pelo formulário também entra na movimentação
        caixa:
          antes && antes.estoque !== limpo.estoque
            ? comMov(d, limpo.nome, limpo.estoque - antes.estoque)
            : d.caixa,
      };
    });
    setEdit(null);
  };

  const remove = (id: string) => {
    if (!confirm('Remover este produto do estoque?')) return;
    update((d) => ({ ...d, produtos: d.produtos.filter((x) => x.id !== id) }));
  };

  /** registra ajuste manual no histórico de movimentação (máx. 300:
      o doc do Firestore limita a 1 MB — loga só o que é ajuste, venda já
      fica em caixa.vendas) */
  const comMov = (d: Data, produto: string, delta: number): Caixa => {
    if (!delta) return d.caixa;
    const mov = {
      id: uid(),
      produto,
      delta,
      criadoEm: new Date().toISOString(),
    };
    return { ...d.caixa, movs: [...(d.caixa.movs ?? []), mov].slice(-300) };
  };

  const mudarEstoque = (id: string, delta: number) =>
    update((d) => {
      const p = d.produtos.find((x) => x.id === id);
      if (!p) return d;
      const estoque = Math.max(0, p.estoque + delta);
      return {
        ...d,
        produtos: d.produtos.map((x) =>
          x.id === id ? { ...x, estoque } : x
        ),
        caixa: comMov(d, p.nome, estoque - p.estoque),
      };
    });

  const totalUnidades = data.produtos.reduce((s, p) => s + p.estoque, 0);
  const valorEstoque = data.produtos.reduce(
    (s, p) => s + precoEfetivo(p) * p.estoque,
    0
  );
  /** até quantas unidades um produto precisa de reposição */
  const BAIXO = 3;
  const reposicao = data.produtos
    .filter((p) => p.estoque <= BAIXO)
    .sort((a, b) => a.estoque - b.estoque);
  const vendidos = maisVendidos(data.caixa.vendas ?? []).slice(0, 8);
  const movs = movimentacao(data.caixa).slice(0, 12);

  /** linha simples de lista (nome à direita o valor/badge) */
  const linha = (chave: string, esq: ReactNode, dir: ReactNode) => (
    <div
      key={chave}
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        gap: 8,
        fontSize: 16,
        padding: '6px 0',
        borderBottom: '1px solid var(--border)',
        alignItems: 'center',
      }}
    >
      <span
        style={{
          minWidth: 0,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {esq}
      </span>
      <span style={{ whiteSpace: 'nowrap' }}>{dir}</span>
    </div>
  );

  return (
    <AdminShell title="Estoque">
      <p className="muted" style={{ fontSize: 16 }}>
        {data.produtos.length} produto(s) · {totalUnidades} unidade(s) · a
        venda é oferecida ao finalizar um agendamento
      </p>

      <div className="dash-grid dash-grid--3 mt">
        <div className="card" style={{ padding: 14 }}>
          <div className="dash-stat__k">Valor em estoque</div>
          <div className="dash-stat__v">{fmtBRL(valorEstoque)}</div>
          <div className="dash-stat__h">preço atual × unidades em estoque</div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div className="dash-stat__k">Unidades</div>
          <div className="dash-stat__v">{totalUnidades}</div>
          <div className="dash-stat__h">{data.produtos.length} produto(s) cadastrado(s)</div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div className="dash-stat__k">Para reposição</div>
          <div className="dash-stat__v">{reposicao.length}</div>
          <div className="dash-stat__h">
            {reposicao.length
              ? `com ${BAIXO} unidade(s) ou menos`
              : 'nada baixo — tudo em dia'}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
        <div className="card" style={{ flex: '1 1 260px', minWidth: 0, padding: 14 }}>
          <div className="dash-stat__k">Mais vendidos</div>
          <div style={{ marginTop: 8 }}>
            {vendidos.length === 0 && (
              <div className="muted" style={{ fontSize: 16 }}>
                Nenhuma venda de produto registrada ainda.
              </div>
            )}
            {vendidos.map((v) =>
              linha(
                v.nome,
                v.nome,
                <b>
                  {v.qtd} un · {fmtBRL(v.valor)}
                </b>
              )
            )}
          </div>
        </div>

        <div className="card" style={{ flex: '1 1 260px', minWidth: 0, padding: 14 }}>
          <div className="dash-stat__k">Para reposição</div>
          <div style={{ marginTop: 8 }}>
            {reposicao.length === 0 && (
              <div className="muted" style={{ fontSize: 16 }}>
                Nenhum item baixo — tudo em dia.
              </div>
            )}
            {reposicao.map((p) =>
              linha(
                p.id,
                p.nome,
                <span
                  className={`badge ${p.estoque === 0 ? 'badge--warn' : 'badge--off'}`}
                >
                  {p.estoque === 0 ? 'esgotado' : `${p.estoque} un`}
                </span>
              )
            )}
          </div>
        </div>
      </div>

      <div className="card mt" style={{ padding: 14 }}>
        <div className="dash-stat__k">Movimentação</div>
        <div style={{ marginTop: 8 }}>
          {movs.length === 0 && (
            <div className="muted" style={{ fontSize: 16 }}>
              Sem movimentação registrada.
            </div>
          )}
          {movs.map((m) =>
            linha(
              m.id,
              m.texto,
              <span className="muted">
                {new Date(m.quando).toLocaleString('pt-BR', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                {m.valor ? ` · ${fmtBRL(m.valor)}` : ''}
              </span>
            )
          )}
        </div>
      </div>

      <button className="btn mt" onClick={novo}>
        + Novo produto
      </button>

      {edit && (
        <div className="card mt">
          <div className="field">
            <label>Nome do produto</label>
            <input
              value={edit.nome}
              autoFocus
              placeholder="Creme, Minoxidil, Pomada…"
              onChange={(e) => setEdit({ ...edit, nome: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <div className="field" style={{ flex: 1 }}>
              <label>Preço (R$)</label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="Ex.: 49,90"
                value={txt.preco}
                onChange={(e) => setTxt({ ...txt, preco: e.target.value })}
              />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label>Estoque (unidades)</label>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Ex.: 10"
                value={txt.estoque}
                onChange={(e) => setTxt({ ...txt, estoque: e.target.value })}
              />
            </div>
          </div>

          <div
            className="field"
            style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              borderRadius: 10,
              padding: 12,
            }}
          >
            <label style={{ marginBottom: 8 }}>
              <Tag size={14} style={{ verticalAlign: '-2px' }} /> Promoção
              (opcional)
            </label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="Preço promo (0 ou vazio = sem promoção)"
              value={txt.promo}
              onChange={(e) => setTxt({ ...txt, promo: e.target.value })}
            />
            <p className="muted" style={{ fontSize: 14, margin: '8px 0 0' }}>
              Vale só quando for menor que o preço normal. Ex.: R$ 49,90 por R$
              39,90.
            </p>
          </div>

          <div
            className="field"
            style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              borderRadius: 10,
              padding: 12,
            }}
          >
            <label style={{ marginBottom: 8 }}>
              <Camera size={14} style={{ verticalAlign: '-2px' }} /> Foto do
              produto (opcional)
            </label>
            <div className="foto-pick">
              {edit.foto ? (
                <img className="thumb thumb--lg" src={edit.foto} alt="" />
              ) : (
                <div
                  className="thumb thumb--lg center muted"
                  style={{ display: 'grid', placeItems: 'center', fontSize: 23 }}
                >
                  <Camera size={22} />
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
                <label className="btn btn--ghost btn--sm" style={{ cursor: 'pointer' }}>
                  {edit.foto ? 'Trocar foto' : 'Escolher foto'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        setFotoErro('');
                        setEdit({ ...edit, foto: await miniFoto(f) });
                      } catch (err) {
                        setFotoErro(
                          err instanceof Error ? err.message : 'Falha ao ler a imagem.'
                        );
                      }
                      e.target.value = '';
                    }}
                  />
                </label>
                {edit.foto && (
                  <button
                    className="btn btn--danger btn--sm"
                    onClick={() => setEdit({ ...edit, foto: undefined })}
                  >
                    Remover foto
                  </button>
                )}
              </div>
            </div>
            {fotoErro && (
              <p style={{ color: 'var(--danger)', fontSize: 15, margin: '8px 0 0' }}>
                {fotoErro}
              </p>
            )}
            <p className="muted" style={{ fontSize: 14, margin: '8px 0 0' }}>
              Aparece na lista do estoque e na oferta ao finalizar o
              atendimento.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn" onClick={save}>
              Salvar
            </button>
            <button className="btn btn--ghost" onClick={() => setEdit(null)}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      <div className="mt">
        {data.produtos.length === 0 && (
          <div className="dash-empty">
            Nenhum produto cadastrado ainda — adicione o primeiro acima.
          </div>
        )}
        {data.produtos.map((p) => {
          const efetivo = precoEfetivo(p);
          const comPromo = efetivo !== p.preco;
          return (
            <div className="card" key={p.id} style={{ marginBottom: 10, padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ minWidth: 0, display: 'flex', gap: 10, alignItems: 'center' }}>
                  {p.foto ? (
                    <img className="thumb" src={p.foto} alt="" />
                  ) : (
                    <Package size={18} className="muted" style={{ flex: '0 0 auto' }} />
                  )}
                  <div>
                    <b>{p.nome}</b>
                    <div className="muted" style={{ fontSize: 15 }}>
                      {p.estoque > 0 ? (
                        <>
                          {p.estoque} unidade(s)
                        </>
                      ) : (
                        <span className="badge badge--warn">esgotado</span>
                      )}
                    </div>
                  </div>
                </div>
                <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {comPromo ? (
                    <>
                      <span
                        className="muted"
                        style={{ textDecoration: 'line-through', fontSize: 15 }}
                      >
                        {fmtBRL(p.preco)}
                      </span>{' '}
                      <b style={{ color: '#22c55e' }}>{fmtBRL(efetivo)}</b>
                      <div style={{ fontSize: 14 }} className="muted">
                        <Tag size={11} style={{ verticalAlign: '-1px' }} /> promoção
                      </div>
                    </>
                  ) : (
                    <b>{fmtBRL(p.preco)}</b>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  className="btn btn--ghost btn--sm"
                  onClick={() => mudarEstoque(p.id, -1)}
                  title="Baixar 1 do estoque"
                  aria-label={`Baixar estoque de ${p.nome}`}
                >
                  <Minus size={14} />
                </button>
                <span style={{ fontSize: 16, minWidth: 24, textAlign: 'center' }}>
                  {p.estoque}
                </span>
                <button
                  className="btn btn--ghost btn--sm"
                  onClick={() => mudarEstoque(p.id, 1)}
                  title="Entrar 1 no estoque"
                  aria-label={`Entrar estoque de ${p.nome}`}
                >
                  <Plus size={14} />
                </button>
                <button
                  className="btn btn--ghost btn--sm"
                  onClick={() => abrir(p)}
                  style={{ marginLeft: 8 }}
                >
                  Editar
                </button>
                <button
                  className="btn btn--danger btn--sm"
                  onClick={() => remove(p.id)}
                  style={{ marginLeft: 'auto' }}
                >
                  Remover
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </AdminShell>
  );
}
