import { useState } from 'react';
import { Check, Star, CalendarDays, X, Hourglass, PartyPopper, Plus } from 'lucide-react';
import { AdminShell } from './AdminShell';
import { useStore, uid } from '../../lib/store';

/** Métodos padrão — o id canônico dá ícone, descrição e a taxa da maquininha */
const PADROES: Array<[string, string]> = [
  ['credito', 'Cartão de crédito'],
  ['debito', 'Cartão de débito'],
  ['dinheiro', 'Dinheiro'],
  ['cartao', 'Cartão (crédito ou débito)'],
  ['pix', 'Pix (valor calculado)'],
  ['vale', 'Vale / crédito do cliente'],
  ['pago_agendamento', 'Pago no Agendamento'],
  ['fiado', 'Fiado'],
  ['fiado_recebido', 'Fiado Recebido'],
  ['pacote', 'Pacote'],
  ['credito_cliente', 'Crédito Cliente'],
];

/** Formas de pagamento — ativar/desativar e configurar Pix (pedido #3) */
export default function AdminPagamentos() {
  const [data, update] = useStore();
  const [chave, setChave] = useState(data.pix.chave);
  const [nome, setNome] = useState(data.pix.nome);
  const [cidade, setCidade] = useState(data.pix.cidade);
  const [salvo, setSalvo] = useState(false);
  const [padraoSel, setPadraoSel] = useState('');
  const [novoNome, setNovoNome] = useState('');

  const salvarPix = () => {
    update((d) => ({ ...d, pix: { chave: chave.trim(), nome, cidade } }));
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2200);
  };

  const toggle = (id: string) =>
    update((d) => ({
      ...d,
      formasPagamento: d.formasPagamento.map((f) =>
        f.id === id ? { ...f, ativo: !f.ativo } : f
      ),
    }));

  const remove = (id: string) => {
    if (!confirm('Remover esta forma de pagamento?')) return;
    update((d) => ({ ...d, formasPagamento: d.formasPagamento.filter((f) => f.id !== id) }));
  };

  const add = () => {
    const id = padraoSel;
    const nomeNovo = (
      id ? (PADROES.find((p) => p[0] === id)?.[1] ?? '') : novoNome
    ).trim();
    if (!nomeNovo) return;
    update((d) => {
      const existente =
        d.formasPagamento.find((f) => f.id === id) ??
        d.formasPagamento.find(
          (f) => f.nome.trim().toLowerCase() === nomeNovo.toLowerCase()
        );
      // já existe (mesmo id ou mesmo nome) → reativa em vez de duplicar
      if (existente) {
        return {
          ...d,
          formasPagamento: d.formasPagamento.map((f) =>
            f.id === existente.id ? { ...f, ativo: true } : f
          ),
        };
      }
      return {
        ...d,
        formasPagamento: [
          ...d.formasPagamento,
          { id: id || uid(), nome: nomeNovo, ativo: true, obs: '' },
        ],
      };
    });
    setPadraoSel('');
    setNovoNome('');
  };

  // padrões que ainda não estão ativos (aparecem no select de adição)
  const disponiveis = PADROES.filter(([id]) => {
    const f = data.formasPagamento.find((x) => x.id === id);
    return !f || !f.ativo;
  });

  return (
    <AdminShell title="Formas de pagamento">
      <div className="card mb">
        <b>Pix com valor calculado</b>
        <p className="muted" style={{ fontSize: 16, margin: '6px 0 0' }}>
          O QR sai com o valor dos cortes (ou do plano) já preenchido. O pagamento
          é confirmado manualmente aqui no painel.
        </p>

        <div className="field" style={{ marginTop: 12 }}>
          <label>Chave Pix (a que você recebe no banco)</label>
          <input
            value={chave}
            onChange={(e) => setChave(e.target.value)}
            placeholder="CPF, CNPJ, telefone, e-mail ou chave aleatória"
            autoComplete="off"
          />
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <div className="field" style={{ flex: 2 }}>
            <label>Nome do recebedor (máx. 25)</label>
            <input
              value={nome}
              maxLength={25}
              onChange={(e) => setNome(e.target.value)}
              placeholder="TEXAS BARBEARIA"
            />
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label>Cidade (máx. 15)</label>
            <input
              value={cidade}
              maxLength={15}
              onChange={(e) => setCidade(e.target.value)}
              placeholder="IMPERATRIZ"
            />
          </div>
        </div>
        <button className="btn" onClick={salvarPix}>
          {salvo ? (
            <>
              <Check size={16} /> Salvo!
            </>
          ) : (
            'Salvar chave Pix'
          )}
        </button>
        <p className="muted" style={{ fontSize: 14, margin: '10px 0 0' }}>
          {data.pix.chave ? (
            <>
              <Check size={13} style={{ verticalAlign: '-2px' }} /> Configurada —
              o QR já sai com valor no app do cliente.
            </>
          ) : (
            <>
              <Hourglass size={13} style={{ verticalAlign: '-2px' }} /> Sem chave:
              o cliente vê aviso em vez do QR.
            </>
          )}
        </p>
      </div>

      <h2 className="section-title">Pedidos Pix — confirmar recebimento</h2>
      {(() => {
        const pendentesAss = data.assinaturas.filter((a) => a.status === 'pendente');
        const pendentesAg = data.agendamentos.filter(
          (a) => a.pagamento === 'pix' && a.status === 'pendente'
        );
        if (pendentesAss.length === 0 && pendentesAg.length === 0) {
          return (
            <div className="card center muted" style={{ fontSize: 16 }}>
              <PartyPopper size={16} style={{ verticalAlign: '-3px' }} />{' '}
              Nenhum pedido Pix pendente.
            </div>
          );
        }
        const confirmarAss = (id: string) =>
          update((d) => ({
            ...d,
            assinaturas: d.assinaturas.map((a) =>
              a.id === id ? { ...a, status: 'confirmado' as const } : a
            ),
          }));
        const recusarAss = (id: string) =>
          update((d) => ({
            ...d,
            assinaturas: d.assinaturas.map((a) =>
              a.id === id ? { ...a, status: 'cancelado' as const } : a
            ),
          }));
        const confirmarAg = (id: string) =>
          update((d) => ({
            ...d,
            agendamentos: d.agendamentos.map((a) =>
              a.id === id ? { ...a, status: 'confirmado' as const } : a
            ),
          }));
        const recusarAg = (id: string) =>
          update((d) => ({
            ...d,
            agendamentos: d.agendamentos.map((a) =>
              a.id === id ? { ...a, status: 'cancelado' as const } : a
            ),
          }));

        return (
          <>
            {pendentesAss.map((a) => (
              <div className="card" key={a.id} style={{ marginBottom: 10, padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <div>
                    <b>
                      <Star size={14} style={{ verticalAlign: '-2px' }} />{' '}
                      {a.planoNome}
                    </b>
                    <div className="muted" style={{ fontSize: 15 }}>
                      {a.nome} · {a.whatsapp}
                    </div>
                    <div className="muted" style={{ fontSize: 14 }}>
                      txid {a.txid} · {new Date(a.criadoEm).toLocaleString('pt-BR')}
                    </div>
                  </div>
                  <b style={{ whiteSpace: 'nowrap' }}>
                    R$ {a.valor.toFixed(2).replace('.', ',')}
                  </b>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button
                    className="btn btn--sm"
                    style={{ background: '#22c55e', color: '#052e16' }}
                    onClick={() => confirmarAss(a.id)}
                  >
                    <Check size={15} /> Recebi
                  </button>
                  <button
                    className="btn btn--ghost btn--sm"
                    onClick={() => recusarAss(a.id)}
                  >
                    Recusar
                  </button>
                </div>
              </div>
            ))}

            {pendentesAg.map((a) => (
              <div className="card" key={a.id} style={{ marginBottom: 10, padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <div>
                    <b>
                      <CalendarDays
                        size={14}
                        style={{ verticalAlign: '-2px' }}
                      />{' '}
                      {a.servicoNome}
                    </b>
                    <div className="muted" style={{ fontSize: 15 }}>
                      {a.nome} · {a.whatsapp} ·{' '}
                      {new Date(a.inicio).toLocaleString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                  <b style={{ whiteSpace: 'nowrap' }}>
                    R$ {a.preco.toFixed(2).replace('.', ',')}
                  </b>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button
                    className="btn btn--sm"
                    style={{ background: '#22c55e', color: '#052e16' }}
                    onClick={() => confirmarAg(a.id)}
                  >
                    <Check size={15} /> Recebi
                  </button>
                  <button
                    className="btn btn--ghost btn--sm"
                    onClick={() => recusarAg(a.id)}
                  >
                    Recusar
                  </button>
                </div>
              </div>
            ))}
          </>
        );
      })()}

      <h2 className="section-title">Aceitar no app</h2>
      {data.formasPagamento.map((f) => (
        <div className="card" key={f.id} style={{ marginBottom: 10, padding: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ flex: 1 }}>
              <b>{f.nome}</b>
              {f.obs && (
                <div className="muted" style={{ fontSize: 15 }}>
                  {f.obs}
                </div>
              )}
            </div>
            <button
              className={`btn btn--sm ${f.ativo ? '' : 'btn--ghost'}`}
              onClick={() => toggle(f.id)}
              style={
                f.ativo
                  ? { background: '#22c55e', color: '#052e16' }
                  : undefined
              }
            >
              {f.ativo ? 'Ativa' : 'Inativa'}
            </button>
            <button className="btn btn--danger btn--sm" onClick={() => remove(f.id)}>
              <X size={16} />
            </button>
          </div>
        </div>
      ))}
      {/* ---- caixa de seleção e adição ---- */}
      <div className="card" style={{ padding: 14 }}>
        <b>
          <Plus size={15} style={{ verticalAlign: '-3px' }} /> Adicionar forma de
          pagamento
        </b>
        <div
          style={{
            display: 'flex',
            gap: 10,
            flexWrap: 'wrap',
            alignItems: 'end',
            marginTop: 10,
          }}
        >
          <div className="field" style={{ marginBottom: 0, flex: '1 1 200px', minWidth: 0 }}>
            <label>Selecionar padrão</label>
            <select value={padraoSel} onChange={(e) => setPadraoSel(e.target.value)}>
              <option value="">— escolher —</option>
              {disponiveis.map(([id, n]) => (
                <option key={id} value={id}>
                  {n}
                </option>
              ))}
              {disponiveis.length === 0 && (
                <option value="" disabled>
                  Todos os padrões já estão ativos
                </option>
              )}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0, flex: '1 1 200px', minWidth: 0 }}>
            <label>Ou nome personalizado</label>
            <input
              value={novoNome}
              onChange={(e) => setNovoNome(e.target.value)}
              placeholder="Ex.: Vale-presente"
              disabled={!!padraoSel}
              onKeyDown={(e) => {
                if (e.key === 'Enter') add();
              }}
            />
          </div>
          <button className="btn" onClick={add}>
            <Plus size={16} /> Adicionar
          </button>
        </div>
        <p className="muted" style={{ fontSize: 14, margin: '10px 0 0' }}>
          A forma nova aparece na escolha de pagamento do cliente e no relatório
          do caixa. Se o nome já existir, ela só é reativada.
        </p>
      </div>
    </AdminShell>
  );
}
