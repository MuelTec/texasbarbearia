import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, Trash2, UserPlus, Clock, CalendarOff, X, CreditCard, Plus, Camera } from 'lucide-react';
import { AdminShell } from './AdminShell';
import { useStore, DIAS, uid, type Bandeira, type DiaHorario, type Taxa } from '../../lib/store';
import { DEFAULT_HORARIOS } from '../../lib/slots';
import { miniFoto } from '../../lib/foto';

/** 'YYYY-MM-DD' → 'dd/mm/aaaa' */
const dataCurtaCfg = (iso: string) => {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
};
import {
  adicionarAdmin,
  adminsDoEnv,
  listarAdmins,
  removerAdmin,
} from '../../lib/admins';

/** Opções da §5.5 — janela e ação de cancelamento (inclui estorno) */
const JANELAS = [
  ['livre', 'Livre (até qualquer momento)'],
  ['24', 'Até 24 horas antes'],
  ['12', 'Até 12 horas antes'],
  ['6', 'Até 6 horas antes'],
  ['4', 'Até 4 horas antes'],
  ['2', 'Até 2 horas antes'],
  ['nenhuma', 'Sem cancelamento pelo app (só ligando)'],
];

const ACOES = [
  ['estorno', 'Estorno — devolver o valor pago'],
  ['manter', 'Manter valor pago (o salão fica com o valor)'],
  ['creditar', 'Crédito no salão (saldo pro próximo)'],
  ['so-avisar', 'Aviso + sem cobrança (só registra a falta)'],
];

export default function AdminConfig() {
  const [data, update] = useStore();
  const cfg = data.config;
  const set = (patch: Partial<typeof cfg>) =>
    update((d) => ({ ...d, config: { ...d.config, ...patch } }));

  /* ---------- administradores (coleção `admins` do Firestore) ---------- */
  const [admins, setAdmins] = useState<string[]>([]);
  const [novoAdmin, setNovoAdmin] = useState('');
  const [msgAdmin, setMsgAdmin] = useState('');

  const recarregarAdmins = () => {
    listarAdmins()
      .then(setAdmins)
      .catch(() => setAdmins([]));
  };
  useEffect(recarregarAdmins, []);

  const addAdmin = async () => {
    setMsgAdmin('');
    try {
      await adicionarAdmin(novoAdmin);
      setNovoAdmin('');
      setMsgAdmin('Admin adicionado. Ele entra no painel no próximo login.');
      recarregarAdmins();
    } catch (e) {
      setMsgAdmin(e instanceof Error ? e.message : 'Não foi possível adicionar.');
    }
  };

  const rmAdmin = async (email: string) => {
    if (!window.confirm(`Remover ${email} dos administradores?`)) return;
    setMsgAdmin('');
    try {
      await removerAdmin(email);
      recarregarAdmins();
    } catch {
      setMsgAdmin('Não foi possível remover.');
    }
  };

  const fixos = adminsDoEnv(); // dono (do .env) — não sai pela UI

  /* ---------- datas fechadas (folga do profissional) ---------- */
  const [novaFechada, setNovaFechada] = useState('');
  const datasFechadas = cfg.datasFechadas ?? [];

  const fecharData = () => {
    if (!novaFechada || datasFechadas.includes(novaFechada)) return;
    set({ datasFechadas: [...datasFechadas, novaFechada].sort() });
    setNovaFechada('');
  };
  const abrirData = (d: string) =>
    set({ datasFechadas: datasFechadas.filter((x) => x !== d) });

  /* ---------- bandeiras do cartão (taxa própria por bandeira) ---------- */
  const bandeiras = cfg.bandeiras ?? [];
  const setBandeiras = (bs: typeof bandeiras) => set({ bandeiras: bs });

  /* ---------- fotos da vitrine (tela inicial) — máx. 8 ---------- */
  const fotos = cfg.vitrineFotos ?? [];
  const fotoRef = useRef<HTMLInputElement>(null);
  const addFoto = async (file: File) => {
    if (fotos.length >= 8) return alert('Máximo de 8 fotos na vitrine.');
    try {
      const url = await miniFoto(file, 400);
      set({ vitrineFotos: [...fotos, url] });
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Não foi possível ler a imagem.');
    }
  };

  const atualizarDia = (cod: string, patch: Partial<DiaHorario>) => {
    const atual = cfg.horarios?.[cod] ?? DEFAULT_HORARIOS[cod];
    const novo = { ...atual, ...patch };
    set({
      horarios: {
        ...cfg.horarios,
        [cod]: novo,
      },
    });
  };

  return (
    <AdminShell title="Configurações">
      <h2 className="section-title">Política de cancelamento</h2>
      <div className="card">
        <div className="field">
          <label>① Cliente pode cancelar…</label>
          <select
            value={cfg.janelaCancelamento}
            onChange={(e) => set({ janelaCancelamento: e.target.value })}
          >
            {JANELAS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>② Cancelou fora da janela / faltou →</label>
          <select
            value={cfg.acaoCancelamento}
            onChange={(e) => set({ acaoCancelamento: e.target.value })}
          >
            {ACOES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="muted" style={{ fontSize: 15 }}>
        A política aparece pro cliente antes de confirmar o agendamento. Tudo é
        registrado em log.
      </p>

      <h2 className="section-title">Agenda</h2>
      <div className="card">
        <div className="field">
          <label>Folga entre cortes (min) — 0 = abre pela duração</label>
          <input
            type="number"
            min={0}
            max={60}
            step={5}
            value={cfg.bufferMin}
            onChange={(e) => set({ bufferMin: Number(e.target.value) })}
          />
        </div>
        <label style={{ fontSize: 16, display: 'block' }}>
          <input
            type="checkbox"
            checked={cfg.exigirPixPrevio}
            onChange={(e) => set({ exigirPixPrevio: e.target.checked })}
          />{' '}
          Exigir Pix antes de confirmar (sinal)
        </label>
        <div className="field" style={{ marginBottom: 0, marginTop: 10 }}>
          <label>Faltas antes de exigir pagamento adiantado (0 = desligado)</label>
          <input
            type="number"
            min={0}
            max={20}
            value={cfg.faltasLimite ?? 0}
            onChange={(e) => set({ faltasLimite: Number(e.target.value) })}
          />
          <p className="muted" style={{ fontSize: 15, margin: '6px 0 0' }}>
            Quando o cliente atinge o nº de faltas marcadas como “Faltou”, o
            próximo agendamento dele só pode ser confirmado com Pix pago agora.
          </p>
        </div>
      </div>

      <h2 className="section-title">Avisos</h2>
      <div className="card">
        <div className="field" style={{ marginBottom: 0 }}>
          <label>WhatsApp do profissional (com DDD)</label>
          <input
            value={cfg.whatsProf ?? ''}
            onChange={(e) => set({ whatsProf: e.target.value })}
            placeholder="(99) 99999-9999"
            inputMode="tel"
          />
          <p className="muted" style={{ fontSize: 15, margin: '6px 0 0' }}>
            Quando chegar um agendamento novo, o painel avisa e mostra um botão
            pra mandar a mensagem nesse número.
          </p>
        </div>
      </div>

      <h2 className="section-title">
        <CreditCard size={15} /> Cartão (maquininha)
      </h2>
      <div className="card">
        <p className="muted" style={{ fontSize: 15, margin: '0 0 12px' }}>
          O cartão é fechado direto na máquina no balcão. Configure a taxa da
          sua operadora — ela é descontada automaticamente do saldo do caixa.
        </p>
        {([
          ['credito', 'Crédito', cfg.taxaCredito],
          ['debito', 'Débito', cfg.taxaDebito],
        ] as const).map(([chave, rot, t]) => (
          <div
            key={chave}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px 12px',
              alignItems: 'end',
              marginBottom: 14,
            }}
          >
            <div className="field" style={{ marginBottom: 0, flex: '1 1 150px', minWidth: 0 }}>
              <label style={{ fontSize: 14 }}>Taxa — {rot}</label>
              <select
                value={t?.tipo ?? 'percent'}
                onChange={(e) =>
                  set(
                    chave === 'credito'
                      ? { taxaCredito: { tipo: e.target.value as Taxa['tipo'], valor: t?.valor ?? 0 } }
                      : { taxaDebito: { tipo: e.target.value as Taxa['tipo'], valor: t?.valor ?? 0 } }
                  )
                }
              >
                <option value="percent">Percentual (%)</option>
                <option value="fixo">Valor fixo (R$)</option>
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0, flex: '0 0 120px' }}>
              <label style={{ fontSize: 14 }}>
                {t?.tipo === 'fixo' ? 'R$ por venda' : '% por venda'}
              </label>
              <input
                type="number"
                min={0}
                step={0.01}
                inputMode="decimal"
                placeholder="0"
                value={t?.valor ?? 0}
                onChange={(e) =>
                  set(
                    chave === 'credito'
                      ? { taxaCredito: { tipo: t?.tipo ?? 'percent', valor: Number(e.target.value) || 0 } }
                      : { taxaDebito: { tipo: t?.tipo ?? 'percent', valor: Number(e.target.value) || 0 } }
                  )
                }
              />
            </div>
            <div
              className="muted"
              style={{ fontSize: 14, flex: '1 1 100%', textAlign: 'right', marginTop: -4 }}
            >
              {(t?.valor ?? 0) > 0
                ? t?.tipo === 'fixo'
                  ? `− R$ ${(t?.valor ?? 0).toFixed(2).replace('.', ',')}/venda`
                  : `− ${t?.valor}%/venda`
                : 'sem taxa'}
            </div>
          </div>
        ))}
        <p className="muted" style={{ fontSize: 15, margin: '4px 0 10px' }}>
          Bandeiras: o cliente escolhe no agendamento — cada uma tem tipo
          (crédito/débito), filtra pela forma escolhida e a taxa (juros) soma
          no total que ele vê.
        </p>
        {bandeiras.map((b, i) => (
          <div
            key={b.id}
            style={{
              display: 'flex',
              gap: 8,
              alignItems: 'flex-end',
              flexWrap: 'wrap',
              marginBottom: 10,
            }}
          >
            <div className="field" style={{ marginBottom: 0, flex: '1 1 130px', minWidth: 0 }}>
              <label style={{ fontSize: 14 }}>Bandeira</label>
              <input
                value={b.nome}
                placeholder="Visa"
                onChange={(e) =>
                  setBandeiras(
                    bandeiras.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x))
                  )
                }
              />
            </div>
            <div className="field" style={{ marginBottom: 0, flex: '0 0 110px' }}>
              <label style={{ fontSize: 14 }}>Tipo</label>
              <select
                value={b.tipo ?? 'credito'}
                onChange={(e) =>
                  setBandeiras(
                    bandeiras.map((x, j) =>
                      j === i ? { ...x, tipo: e.target.value as Bandeira['tipo'] } : x
                    )
                  )
                }
              >
                <option value="credito">Crédito</option>
                <option value="debito">Débito</option>
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0, flex: '0 0 110px' }}>
              <label style={{ fontSize: 14 }}>Taxa</label>
              <select
                value={b.taxa?.tipo ?? 'percent'}
                onChange={(e) =>
                  setBandeiras(
                    bandeiras.map((x, j) =>
                      j === i
                        ? { ...x, taxa: { tipo: e.target.value as Taxa['tipo'], valor: x.taxa?.valor ?? 0 } }
                        : x
                    )
                  )
                }
              >
                <option value="percent">Percentual (%)</option>
                <option value="fixo">Valor fixo (R$)</option>
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0, flex: '0 0 110px' }}>
              <label style={{ fontSize: 14 }}>
                {b.taxa?.tipo === 'fixo' ? 'R$ por venda' : '% por venda'}
              </label>
              <input
                type="number"
                min={0}
                step={0.01}
                inputMode="decimal"
                placeholder="0"
                value={b.taxa?.valor ?? 0}
                onChange={(e) =>
                  setBandeiras(
                    bandeiras.map((x, j) =>
                      j === i
                        ? {
                            ...x,
                            taxa: {
                              tipo: x.taxa?.tipo ?? 'percent',
                              valor: Number(e.target.value) || 0,
                            },
                          }
                        : x
                    )
                  )
                }
              />
            </div>
            <button
              className="cli-remove"
              onClick={() => setBandeiras(bandeiras.filter((_, j) => j !== i))}
              title="Remover bandeira"
              aria-label="Remover bandeira"
            >
              <X size={14} />
            </button>
          </div>
        ))}
        <button
          className="btn btn--ghost btn--sm"
          onClick={() =>
            setBandeiras([
              ...bandeiras,
              { id: uid(), nome: '', tipo: 'credito', taxa: { tipo: 'percent', valor: 0 } },
            ])
          }
        >
          <Plus size={14} /> Adicionar bandeira
        </button>
      </div>

      <h2 className="section-title">
        <Camera size={15} /> Fotos da vitrine (tela inicial)
      </h2>
      <div className="card">
        <p className="muted" style={{ fontSize: 15, margin: '0 0 10px' }}>
          Até 8 fotos — aparecem em 4 colunas na tela inicial (2 por linha no
          celular).
        </p>
        <input
          ref={fotoRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void addFoto(f);
            e.target.value = '';
          }}
        />
        <button
          className="btn btn--ghost btn--sm"
          onClick={() => fotoRef.current?.click()}
          disabled={fotos.length >= 8}
        >
          <Camera size={14} /> {fotos.length >= 8 ? 'Máximo de 8 fotos' : 'Adicionar foto'}
        </button>
        {fotos.length > 0 && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: 8,
              marginTop: 12,
            }}
          >
            {fotos.map((src, i) => (
              <div key={i} style={{ position: 'relative' }}>
                <img
                  src={src}
                  alt={`Foto ${i + 1}`}
                  style={{
                    width: '100%',
                    aspectRatio: '1',
                    objectFit: 'cover',
                    borderRadius: 10,
                  }}
                />
                <button
                  className="cli-remove"
                  style={{ position: 'absolute', top: 4, right: 4 }}
                  onClick={() =>
                    set({ vitrineFotos: fotos.filter((_, j) => j !== i) })
                  }
                  title="Remover foto"
                  aria-label={`Remover foto ${i + 1}`}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <h2 className="section-title">
        <Clock size={15} /> Horários
      </h2>
      <div className="card">
        {DIAS.map(([cod, label]) => {
          const h = cfg.horarios?.[cod] ?? DEFAULT_HORARIOS[cod];
          return (
            <div key={cod} style={{ marginBottom: 16 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16 }}>
                <input
                  type="checkbox"
                  checked={h.ativo}
                  onChange={(e) => atualizarDia(cod, { ativo: e.target.checked })}
                />
                {label}
              </label>
              {h.ativo && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 12px', marginTop: 10 }}>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label style={{ fontSize: 13 }}>Início</label>
                    <input
                      type="time"
                      value={h.inicio}
                      onChange={(e) => atualizarDia(cod, { inicio: e.target.value })}
                      style={{ padding: '8px' }}
                    />
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label style={{ fontSize: 13 }}>Fim</label>
                    <input
                      type="time"
                      value={h.fim}
                      onChange={(e) => atualizarDia(cod, { fim: e.target.value })}
                      style={{ padding: '8px' }}
                    />
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label style={{ fontSize: 13 }}>Almoço (Ini)</label>
                    <input
                      type="time"
                      value={h.almocoInicio || '12:00'}
                      onChange={(e) => atualizarDia(cod, { almocoInicio: e.target.value })}
                      style={{ padding: '8px' }}
                    />
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label style={{ fontSize: 13 }}>Almoço (Fim)</label>
                    <input
                      type="time"
                      value={h.almocoFim || '14:00'}
                      onChange={(e) => atualizarDia(cod, { almocoFim: e.target.value })}
                      style={{ padding: '8px' }}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <h2 className="section-title">
        <CalendarOff size={15} /> Datas fechadas (folga)
      </h2>
      <div className="card">
        <div className="field">
          <label>Fechar uma data para agendamento</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="date"
              value={novaFechada}
              onChange={(e) => setNovaFechada(e.target.value)}
            />
            <button className="btn btn--sm" onClick={fecharData}>
              Fechar
            </button>
          </div>
          <p className="muted" style={{ fontSize: 15, margin: '6px 0 0' }}>
            Data fechada some do calendário do app (ex.: folga do profissional).
          </p>
        </div>
        {datasFechadas.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {datasFechadas.map((d) => (
              <span key={d} className="badge badge--off" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {dataCurtaCfg(d)}
                <button
                  type="button"
                  onClick={() => abrirData(d)}
                  aria-label={`Reabrir ${d}`}
                  style={{ border: 0, background: 'none', color: 'inherit', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <h2 className="section-title">
        <ShieldCheck size={15} /> Administradores
      </h2>
      <div className="card">
        {fixos.map((e) => (
          <div className="info-row" key={e}>
            <span className="info-row__k">{e}</span>
            <span className="info-row__v">dono (fixo)</span>
          </div>
        ))}
        {admins
          .filter((e) => !fixos.includes(e))
          .map((e) => (
            <div className="info-row" key={e}>
              <span className="info-row__k">{e}</span>
              <button
                className="cli-remove"
                onClick={() => rmAdmin(e)}
                title="Remover admin"
                aria-label={`Remover ${e} dos administradores`}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        <div className="field" style={{ marginBottom: 0, marginTop: 10 }}>
          <label>Adicionar admin (e-mail Google)</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              value={novoAdmin}
              onChange={(e) => setNovoAdmin(e.target.value)}
              placeholder="email@gmail.com"
              inputMode="email"
              onKeyDown={(e) => {
                if (e.key === 'Enter') void addAdmin();
              }}
            />
            <button className="btn btn--sm" onClick={() => void addAdmin()}>
              <UserPlus size={14} /> Add
            </button>
          </div>
          {msgAdmin && (
            <p className="muted" style={{ fontSize: 15, margin: '6px 0 0' }}>
              {msgAdmin}
            </p>
          )}
        </div>
      </div>

      <h2 className="section-title">Identidade</h2>
      <div className="card">
        <div className="info-row">
          <span className="info-row__k">Nome</span>
          <span className="info-row__v">Texas Barbearia</span>
        </div>
        <div className="info-row">
          <span className="info-row__k">Local</span>
          <span className="info-row__v">Bacuri • Imperatriz–MA</span>
        </div>
        <div className="info-row">
          <span className="info-row__k">Horário</span>
          <span className="info-row__v">Ter–Sáb 9h–12h / 14h–20h</span>
        </div>
        <div className="info-row">
          <span className="info-row__k">Instagram</span>
          <span className="info-row__v">@texasbarbeariia</span>
        </div>
        <div className="info-row">
          <span className="info-row__k">Domínio</span>
          <span className="info-row__v">texasbarbearia.com</span>
        </div>
      </div>
      <div className="mt" />
    </AdminShell>
  );
}
