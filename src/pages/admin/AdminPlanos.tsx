import { useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { AdminShell } from './AdminShell';
import {
  useStore,
  uid,
  DIAS,
  diasNome,
  fmtBRL,
  venceAssinatura,
  type Plano,
  type Assinatura,
} from '../../lib/store';

export default function AdminPlanos() {
  const [data, update] = useStore();
  const [edit, setEdit] = useState<Plano | null>(null);
  const [adicionandoClienteParaPlano, setAdicionandoClienteParaPlano] = useState<string | null>(null);
  const [cliNome, setCliNome] = useState('');
  const [cliWhats, setCliWhats] = useState('');

  const novo = (): Plano => ({
    id: uid(),
    nome: '',
    servicoIds: [],
    dias: ['ter', 'qua', 'qui', 'sex', 'sab'],
    precoMensal: 0,
    ativo: true,
  });

  const save = () => {
    if (!edit || !edit.nome.trim()) return;
    update((d) => {
      const exists = d.planos.some((p) => p.id === edit.id);
      return {
        ...d,
        planos: exists
          ? d.planos.map((p) => (p.id === edit.id ? edit : p))
          : [...d.planos, edit],
      };
    });
    setEdit(null);
  };

  const remove = (id: string) => {
    if (!confirm('Remover este plano? (quem já assinou não é afetado)')) return;
    update((d) => ({ ...d, planos: d.planos.filter((p) => p.id !== id) }));
  };

  const toggleDia = (cod: string) => {
    if (!edit) return;
    const dias = edit.dias.includes(cod)
      ? edit.dias.filter((x) => x !== cod)
      : [...edit.dias, cod].sort(
          (a, b) =>
            DIAS.findIndex(([c]) => c === a) - DIAS.findIndex(([c]) => c === b)
        );
    setEdit({ ...edit, dias });
  };

  const toggleServico = (id: string) => {
    if (!edit) return;
    setEdit({
      ...edit,
      servicoIds: edit.servicoIds.includes(id)
        ? edit.servicoIds.filter((x) => x !== id)
        : [...edit.servicoIds, id],
    });
  };

  const assinantesAtivos = (planoId: string) => {
    return (data.assinaturas ?? []).filter(
      (a) => a.planoId === planoId && a.status === 'confirmado'
    ).length;
  };

  /** assinantes (qualquer status que não seja cancelado) de um plano */
  const assinantesDoPlano = (planoId: string) =>
    (data.assinaturas ?? []).filter(
      (a) => a.planoId === planoId && a.status !== 'cancelado'
    );

  /* ---------- resumo do mês (KPIs) ---------- */
  const naoCanceladas = (data.assinaturas ?? []).filter(
    (a) => a.status !== 'cancelado'
  );
  const confirmadas = naoCanceladas.filter((a) => a.status === 'confirmado');
  const pendentes = naoCanceladas.filter((a) => a.status === 'pendente');
  /** não cancelada e com vencimento passado = não pagou a mensalidade */
  const inadimplentes = naoCanceladas.filter(
    (a) => venceAssinatura(a.criadoEm) < Date.now()
  );
  /** quanto entra por mês com os planos vigentes */
  const valorMes = naoCanceladas.reduce((s, a) => s + (a.valor ?? 0), 0);
  const nomesInad = inadimplentes
    .map((a) => a.nome)
    .slice(0, 3)
    .join(', ');
  /** assinatura de plano que não existe mais no painel (ex.: CSV importado
      com nome fora do cadastro) — sem isso ela só apareceria no KPI */
  const orfas = naoCanceladas.filter(
    (a) => !data.planos.some((p) => p.id === a.planoId)
  );

  const removerAssinante = (id: string) => {
    if (!confirm('Remover este assinante do plano?')) return;
    update((d) => ({
      ...d,
      assinaturas: d.assinaturas.filter((a) => a.id !== id),
    }));
  };

  const adicionarAssinanteDireto = (plano: Plano) => {
    if (!cliNome.trim() || !cliWhats.trim()) {
      alert('Preencha o nome e o WhatsApp do cliente.');
      return;
    }
    const novaAssinatura: Assinatura = {
      id: uid(),
      planoId: plano.id,
      planoNome: plano.nome,
      valor: plano.precoMensal,
      nome: cliNome.trim(),
      whatsapp: cliWhats.trim(),
      txid: 'MANUAL_' + uid(),
      status: 'confirmado',
      criadoEm: new Date().toISOString(),
    };

    update((d) => ({
      ...d,
      assinaturas: [novaAssinatura, ...(d.assinaturas ?? [])],
    }));

    setCliNome('');
    setCliWhats('');
    setAdicionandoClienteParaPlano(null);
  };

  return (
    <AdminShell title="Planos">
      <p className="muted" style={{ fontSize: 16 }}>
        {data.planos.length} plano(s) · assinantes calculados automaticamente
      </p>

      <div className="dash-grid dash-grid--3 mt">
        <div className="card" style={{ padding: 14 }}>
          <div className="dash-stat__k">Assinantes</div>
          <div className="dash-stat__v">{naoCanceladas.length}</div>
          <div className="dash-stat__h">
            {confirmadas.length} confirmado(s) · {pendentes.length} pendente(s)
            de pagamento
          </div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div className="dash-stat__k">A receber / mês</div>
          <div className="dash-stat__v">{fmtBRL(valorMes)}</div>
          <div className="dash-stat__h">soma dos planos vigentes</div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div className="dash-stat__k">Inadimplentes</div>
          <div className="dash-stat__v">{inadimplentes.length}</div>
          <div className="dash-stat__h">
            {inadimplentes.length
              ? nomesInad + (inadimplentes.length > 3 ? '…' : '')
              : 'todos em dia'}
          </div>
        </div>
      </div>

      <button className="btn mt" onClick={() => setEdit(novo())}>
        + Novo plano
      </button>

      {edit && (
        <div className="card mt">
          <div className="field">
            <label>Nome do plano</label>
            <input
              value={edit.nome}
              autoFocus
              placeholder="Corte + Barba (Terça a Sábado)…"
              onChange={(e) => setEdit({ ...edit, nome: e.target.value })}
            />
          </div>

          <div className="field">
            <label>Detalhe (ex.: ilimitado, 4 por mês…)</label>
            <input
              value={edit.obs ?? ''}
              placeholder="Ilimitado"
              onChange={(e) => setEdit({ ...edit, obs: e.target.value })}
            />
          </div>

          <div className="field">
            <label>Preço mensal (R$)</label>
            <input
              type="number"
              min={0}
              step={0.01}
              value={edit.precoMensal}
              onChange={(e) =>
                setEdit({ ...edit, precoMensal: Number(e.target.value) })
              }
            />
          </div>

          <div className="field">
            <label>Serviços inclusos ({edit.servicoIds.length})</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {data.servicos
                .filter((s) => s.ativo)
                .map((s) => {
                  const on = edit.servicoIds.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleServico(s.id)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: 99,
                        fontSize: 15,
                        cursor: 'pointer',
                        border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`,
                        background: on ? 'var(--accent)' : 'var(--surface-2)',
                        color: on ? 'var(--accent-ink)' : 'var(--ink-muted)',
                        fontWeight: on ? 700 : 400,
                      }}
                    >
                      {s.nome}
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="field">
            <label>Dias que o plano vale</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {DIAS.map(([cod, label]) => {
                const on = edit.dias.includes(cod);
                return (
                  <button
                    key={cod}
                    type="button"
                    onClick={() => toggleDia(cod)}
                    style={{
                      padding: '6px 10px',
                      borderRadius: 99,
                      fontSize: 15,
                      cursor: 'pointer',
                      border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`,
                      background: on ? 'var(--accent)' : 'var(--surface-2)',
                      color: on ? 'var(--accent-ink)' : 'var(--ink-muted)',
                      fontWeight: on ? 700 : 400,
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <label style={{ fontSize: 16, display: 'block', margin: '14px 0 12px' }}>
            <input
              type="checkbox"
              checked={edit.ativo}
              onChange={(e) => setEdit({ ...edit, ativo: e.target.checked })}
            />{' '}
            Ativo (aparece no app)
          </label>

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

      {adicionandoClienteParaPlano && (
        <div className="ag-overlay" onClick={() => setAdicionandoClienteParaPlano(null)}>
          <div className="card ag-form" onClick={(e) => e.stopPropagation()}>
            <div className="ag-form__head">
              <b><UserPlus size={16} /> Adicionar assinante ao plano</b>
              <button className="ag-form__x" onClick={() => setAdicionandoClienteParaPlano(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="field">
              <label>Nome do cliente</label>
              <input
                value={cliNome}
                onChange={(e) => setCliNome(e.target.value)}
                placeholder="Ex: João Silva"
              />
            </div>
            <div className="field">
              <label>WhatsApp (com DDD)</label>
              <input
                value={cliWhats}
                onChange={(e) => setCliWhats(e.target.value)}
                placeholder="Ex: (99) 99999-9999"
              />
            </div>
            <div className="ag-form__acoes">
              <button
                className="btn btn--ghost"
                onClick={() => setAdicionandoClienteParaPlano(null)}
              >
                Cancelar
              </button>
              <button
                className="btn"
                onClick={() => {
                  const p = data.planos.find((x) => x.id === adicionandoClienteParaPlano);
                  if (p) adicionarAssinanteDireto(p);
                }}
              >
                Confirmar Assinatura
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mt">
        {data.planos.length === 0 && !edit && (
          <div className="card center muted">Nenhum plano cadastrado ainda.</div>
        )}        {data.planos.map((p) => {
          const qtd = assinantesAtivos(p.id);
          const assinantes = assinantesDoPlano(p.id);
          return (
            <div className="card" key={p.id} style={{ marginBottom: 10, padding: 14 }}>
              <b>{p.nome}</b>
              <div className="muted" style={{ fontSize: 15, marginTop: 4 }}>
                {p.servicoIds.length} serviço(s) •{' '}
                {p.obs ? `${p.obs} • ` : ''}
                {p.dias.length ? diasNome(p.dias) : 'sem dias'} • {fmtBRL(p.precoMensal)}
                /mês
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="badge badge--ok">{qtd} ativos</span>
                <b style={{ fontSize: 16 }}>
                  {fmtBRL(qtd * p.precoMensal)}
                  <span className="muted" style={{ fontWeight: 400 }}>
                    /mês a receber
                  </span>
                </b>
                {!p.ativo && <span className="badge badge--off">inativo</span>}

                <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    className="btn btn--ghost btn--sm"
                    onClick={() => setAdicionandoClienteParaPlano(p.id)}
                  >
                    <UserPlus size={13} style={{ verticalAlign: '-2px' }} /> Adicionar cliente
                  </button>
                  <button className="btn btn--ghost btn--sm" onClick={() => setEdit(p)}>
                    Editar
                  </button>
                  <button
                    className="btn btn--danger btn--sm"
                    onClick={() => remove(p.id)}
                  >
                    Remover
                  </button>
                </div>
              </div>

              {assinantes.length > 0 && (
                <div
                  style={{
                    borderTop: '1px solid var(--border)',
                    marginTop: 10,
                    paddingTop: 6,
                  }}
                >
                  {assinantes.map((a) => {
                    const vence = venceAssinatura(a.criadoEm);
                    const vencida = vence < Date.now();
                    return (
                      <div
                        key={a.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          fontSize: 15,
                          padding: '5px 0',
                          flexWrap: 'wrap',
                        }}
                      >
                        <b>{a.nome}</b>
                        <span className="muted">{a.whatsapp}</span>
                        <span className="muted">
                          entrou {new Date(a.criadoEm).toLocaleDateString('pt-BR')}
                        </span>
                        <span className="muted">
                          vence {new Date(vence).toLocaleDateString('pt-BR')}
                        </span>
                        <span
                          className={`badge ${
                            a.status === 'pendente'
                              ? 'badge--warn'
                              : vencida
                              ? 'badge--off'
                              : 'badge--ok'
                          }`}
                        >
                          {a.status === 'pendente'
                            ? 'pendente pix'
                            : vencida
                            ? 'vencida'
                            : 'ativa'}
                        </span>
                        <button
                          className="btn btn--danger btn--sm"
                          style={{ marginLeft: 'auto' }}
                          onClick={() => removerAssinante(a.id)}
                        >
                          Remover
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {orfas.length > 0 && (
        <div className="card mt" style={{ padding: 14 }}>
          <b>Fora do cadastro de planos</b>
          <div className="muted" style={{ fontSize: 15, marginTop: 4 }}>
            assinaturas cujo plano não existe mais no painel (ex.: CSV
            importado com outro nome) — continuam valendo e contam nos KPIs
          </div>
          {orfas.map((a) => {
            const vence = venceAssinatura(a.criadoEm);
            const vencida = vence < Date.now();
            return (
              <div
                key={a.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 15,
                  padding: '5px 0',
                  flexWrap: 'wrap',
                }}
              >
                <b>{a.nome}</b>
                <span className="muted">{a.planoNome}</span>
                <span className="muted">{a.whatsapp}</span>
                <span
                  className={`badge ${vencida ? 'badge--off' : 'badge--ok'}`}
                >
                  {vencida ? 'vencida' : 'ativa'}
                </span>
                <button
                  className="btn btn--danger btn--sm"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => removerAssinante(a.id)}
                >
                  Remover
                </button>
              </div>
            );
          })}
        </div>
      )}
    </AdminShell>
  );
}
