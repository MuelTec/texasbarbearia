import { useState } from 'react';
import { Package, Tag, Plus, Minus } from 'lucide-react';
import { AdminShell } from './AdminShell';
import {
  useStore,
  uid,
  fmtBRL,
  type Produto,
} from '../../lib/store';
import { precoEfetivo } from '../../lib/estoque';

/**
 * ESTOQUE — produtos à venda no balcão (creme, minoxidil, pomada…).
 * Adicionar / editar / remover, promoção e estoque com +/− rápido.
 * A venda em si acontece ao finalizar um agendamento (oferece os produtos).
 */
export default function AdminEstoque() {
  const [data, update] = useStore();
  const [edit, setEdit] = useState<Produto | null>(null);

  const novo = (): Produto => ({
    id: uid(),
    nome: '',
    preco: 0,
    promo: 0,
    estoque: 1,
  });

  const save = () => {
    if (!edit || !edit.nome.trim()) return;
    const limpo: Produto = {
      ...edit,
      nome: edit.nome.trim(),
      preco: Math.max(0, edit.preco),
      // promoção só vale se for menor que o preço normal
      promo:
        edit.promo && edit.promo > 0 && edit.promo < edit.preco
          ? edit.promo
          : undefined,
      estoque: Math.max(0, Math.floor(edit.estoque)),
    };
    update((d) => {
      const existe = d.produtos.some((x) => x.id === limpo.id);
      return {
        ...d,
        produtos: existe
          ? d.produtos.map((x) => (x.id === limpo.id ? limpo : x))
          : [...d.produtos, limpo],
      };
    });
    setEdit(null);
  };

  const remove = (id: string) => {
    if (!confirm('Remover este produto do estoque?')) return;
    update((d) => ({ ...d, produtos: d.produtos.filter((x) => x.id !== id) }));
  };

  const mudarEstoque = (id: string, delta: number) =>
    update((d) => ({
      ...d,
      produtos: d.produtos.map((x) =>
        x.id === id ? { ...x, estoque: Math.max(0, x.estoque + delta) } : x
      ),
    }));

  const totalUnidades = data.produtos.reduce((s, p) => s + p.estoque, 0);

  return (
    <AdminShell title="Estoque">
      <p className="muted" style={{ fontSize: 13 }}>
        {data.produtos.length} produto(s) · {totalUnidades} unidade(s) · a
        venda é oferecida ao finalizar um agendamento
      </p>

      <button className="btn" onClick={() => setEdit(novo())}>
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
                type="number"
                min={0}
                step={0.5}
                value={edit.preco}
                onChange={(e) => setEdit({ ...edit, preco: Number(e.target.value) })}
              />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label>Estoque (unidades)</label>
              <input
                type="number"
                min={0}
                step={1}
                value={edit.estoque}
                onChange={(e) => setEdit({ ...edit, estoque: Number(e.target.value) })}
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
              type="number"
              min={0}
              step={0.5}
              placeholder="Preço promo (0 = sem promoção)"
              value={edit.promo ?? 0}
              onChange={(e) => setEdit({ ...edit, promo: Number(e.target.value) })}
            />
            <p className="muted" style={{ fontSize: 11, margin: '8px 0 0' }}>
              Vale só quando for menor que o preço normal. Ex.: R$ 49,90 por R$
              39,90.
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
                  <Package size={18} className="muted" style={{ flex: '0 0 auto' }} />
                  <div>
                    <b>{p.nome}</b>
                    <div className="muted" style={{ fontSize: 12 }}>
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
                        style={{ textDecoration: 'line-through', fontSize: 12 }}
                      >
                        {fmtBRL(p.preco)}
                      </span>{' '}
                      <b style={{ color: '#22c55e' }}>{fmtBRL(efetivo)}</b>
                      <div style={{ fontSize: 11 }} className="muted">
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
                <span style={{ fontSize: 13, minWidth: 24, textAlign: 'center' }}>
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
                  onClick={() => setEdit(p)}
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
