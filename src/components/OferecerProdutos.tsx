import { useState } from 'react';
import { ShoppingCart, X, Tag, Minus, Plus } from 'lucide-react';
import { useStore, fmtBRL } from '../lib/store';
import { precoEfetivo } from '../lib/estoque';

interface Props {
  nomeCliente: string;
  /** registra a venda (itens + forma) e finaliza o agendamento */
  onConcluir: (itens: { produtoId: string; qtd: number }[], metodo: string) => void;
  /** finaliza sem vender nada (também usado no X / clique fora) */
  onPular: () => void;
}

/**
 * Oferece os produtos do estoque ANTES de fechar o agendamento.
 * Sem produto em estoque o pai nem renderiza este modal.
 */
export function OferecerProdutos({ nomeCliente, onConcluir, onPular }: Props) {
  const [{ produtos, formasPagamento, caixa }] = useStore();
  const [qtds, setQtds] = useState<Record<string, number>>({});
  const [metodo, setMetodo] = useState('dinheiro');

  const disp = produtos.filter((p) => p.estoque > 0);
  const itens = disp
    .map((p) => ({ p, q: qtds[p.id] ?? 0 }))
    .filter((x) => x.q > 0);
  const total = itens.reduce((s, x) => s + precoEfetivo(x.p) * x.q, 0);

  // delta funcional: cliques rápidos em sequência não podem usar o valor
  // fechado do render (senão 2 cliques viram 1)
  const mudarQtd = (id: string, delta: number, max: number) =>
    setQtds((m) => ({
      ...m,
      [id]: Math.max(0, Math.min((m[id] ?? 0) + delta, max)),
    }));

  const formas = formasPagamento.filter((f) => f.ativo);
  // mantém o método válido: se o escolhido sumiu da lista, volta pra 1ª forma
  const metodoOk = formas.some((f) => f.id === metodo)
    ? metodo
    : (formas[0]?.id ?? 'dinheiro');

  return (
    <div
      className="ag-overlay"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onPular();
      }}
    >
      <div className="ag-form card">
        <div className="ag-form__head">
          <b>
            <ShoppingCart size={16} style={{ verticalAlign: '-3px' }} />{' '}
            Oferecer produtos
          </b>
          <button className="aviso__x" onClick={onPular} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        <p className="muted" style={{ fontSize: 16, marginTop: 0 }}>
          Antes de fechar: <b>{nomeCliente}</b> levou algum produto?
        </p>

        {disp.length === 0 ? (
          <div className="dash-empty">Nenhum produto em estoque.</div>
        ) : (
          <div className="cli-list">
            {disp.map((p) => {
              const q = qtds[p.id] ?? 0;
              const efetivo = precoEfetivo(p);
              return (
                <div className="card cli-row" key={p.id} style={{ padding: 10 }}>
                  <div className="cli-body">
                    <b>{p.nome}</b>
                    <div className="cli-meta">
                      <span>
                        {efetivo !== p.preco && (
                          <>
                            <s className="muted">{fmtBRL(p.preco)}</s>{' '}
                          </>
                        )}
                        <b style={{ color: efetivo !== p.preco ? '#22c55e' : undefined }}>
                          {fmtBRL(efetivo)}
                        </b>
                        {efetivo !== p.preco && (
                          <>
                            {' '}
                            <Tag size={11} style={{ verticalAlign: '-1px' }} />
                          </>
                        )}
                      </span>
                      <span className="muted">{p.estoque} em estoque</span>
                    </div>
                  </div>
                  <div className="cli-side" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <button
                      className="btn btn--ghost btn--sm"
                      onClick={() => mudarQtd(p.id, -1, p.estoque)}
                      aria-label={`Menos ${p.nome}`}
                    >
                      <Minus size={14} />
                    </button>
                    <span style={{ minWidth: 16, textAlign: 'center', fontSize: 17 }}>
                      {q}
                    </span>
                    <button
                      className="btn btn--ghost btn--sm"
                      onClick={() => mudarQtd(p.id, 1, p.estoque)}
                      aria-label={`Mais ${p.nome}`}
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {itens.length > 0 && (
          <>
            <div className="field" style={{ marginTop: 12 }}>
              <label>Forma de pagamento da venda</label>
              <select value={metodoOk} onChange={(e) => setMetodo(e.target.value)}>
                {formas.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nome}
                  </option>
                ))}
              </select>
            </div>
            {!caixa.aberto && (
              <p
                style={{ color: '#f59e0b', fontSize: 15, margin: '8px 0 0' }}
              >
                ⚠ Caixa fechado — abra o caixa pra venda entrar no total do dia.
              </p>
            )}
          </>
        )}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            margin: '14px 0 12px',
          }}
        >
          <span className="muted" style={{ fontSize: 16 }}>
            {itens.length} item(ns)
          </span>
          <b style={{ fontSize: 21 }}>{fmtBRL(total)}</b>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn--ghost" onClick={onPular}>
            Finalizar sem venda
          </button>
          <button
            className="btn"
            disabled={total <= 0}
            onClick={() =>
              onConcluir(
                itens.map((x) => ({ produtoId: x.p.id, qtd: x.q })),
                metodoOk
              )
            }
            style={{ flex: 1 }}
          >
            {total > 0
              ? `Finalizar e registrar ${fmtBRL(total)}`
              : 'Finalizar'}
          </button>
        </div>
      </div>
    </div>
  );
}
