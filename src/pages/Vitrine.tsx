import { Link } from 'react-router-dom';
import { asset } from '../lib/asset';
import { MapPin, CalendarDays, Star, Phone, MessageCircle } from 'lucide-react';
import { AppBar } from '../components/AppBar';
import { Carrossel } from '../components/Carrossel';
import { useStore, DIAS } from '../lib/store';
import { DEFAULT_HORARIOS } from '../lib/slots';
import { useAuth } from '../lib/auth';
import { zapLink } from '../lib/notify';

/** Depoimentos fixos (aprovação do dono antes de trocar) */
const DEPOIMENTOS = [
  { nome: 'Marcos A.', nota: 5, txt: 'Melhor barbearia do Bacuri. Corte caprichado e sempre no horário.' },
  { nome: 'João V.', nota: 5, txt: 'Atendimento nota 10, ambiente clean e preço justo. Recomendo!' },
  { nome: 'Pedro H.', nota: 5, txt: 'Faço meu hábito semanal aqui desde 2021. Nunca me decepcionaram.' },
];

export default function Vitrine() {
  const [data] = useStore();
  const { role, demo } = useAuth();
  const cfg = data.config ?? {};
  const horarios = { ...DEFAULT_HORARIOS, ...(cfg.horarios ?? {}) };
  const verPainel = demo || role === 'admin';
  // toque-para-ligar e WhatsApp (some se o número não estiver cadastrado)
  const tel = (cfg.whatsProf ?? '').replace(/\D/g, '');
  const telHref = tel.length >= 10 ? `tel:+55${tel.slice(-11)}` : '';
  const zap = zapLink(cfg.whatsProf, 'Olá! Vim pelo site da Texas Barbearia e queria informações.');

  return (
    <>
      {verPainel && (
        <Link to="/admin" className="btn btn--ghost btn--sm" style={{ position: 'absolute', top: 12, right: 12, zIndex: 10, backgroundColor: 'rgba(0,0,0,0.5)' }}>
          Painel
        </Link>
      )}
      <AppBar />
      <main className="container">
        <section className="hero">
          <img className="hero__logo" src={asset('logo.jpg')} alt="Logo Texas Barbearia" />
          <h1>Texas</h1>
          <p className="hero__tag">Excelência em estilo masculino</p>
          <div className="hero__meta">
            <span>
              <MapPin size={14} style={{ verticalAlign: '-2px' }} /> Bacuri •
              Imperatriz–MA
            </span>
            <span>EST. 2019</span>
          </div>
        </section>

        <Link to="/agendar" className="btn" style={{ marginBottom: 12 }}>
          <CalendarDays size={17} /> Agendar meu horário
        </Link>
        <Link to="/planos" className="btn btn--ghost" style={{ marginBottom: 8 }}>
          <Star size={17} /> Clube Texas (planos)
        </Link>

        {(telHref || zap) && (
          <div style={{ display: 'flex', gap: 10, marginBottom: 8 }}>
            {telHref && (
              <a className="btn btn--ghost" href={telHref}>
                <Phone size={17} /> Ligar
              </a>
            )}
            {zap && (
              <a className="btn btn--ghost" href={zap} target="_blank" rel="noreferrer">
                <MessageCircle size={17} /> WhatsApp
              </a>
            )}
          </div>
        )}

        <h2 className="section-title">O que dizem</h2>
        <div style={{ display: 'grid', gap: 10 }}>
          {DEPOIMENTOS.map((d) => (
            <div className="card depo" key={d.nome}>
              <span className="depo__nota">{'★'.repeat(d.nota)}</span>
              <p className="depo__txt">“{d.txt}”</p>
              <span className="depo__nome">— {d.nome}</span>
            </div>
          ))}
        </div>

        <h2 className="section-title">Cortes em destaque</h2>
        <Carrossel />

        <h2 className="section-title">Horário de funcionamento</h2>
        <div className="card" style={{ paddingBlock: 6 }}>
          {DIAS.map(([cod, label]) => {
            const h = horarios[cod];
            // Defesa contra h ser undefined (caso o spread não cubra alguma chave)
            const ativo = h?.ativo ?? false;
            const inicio = h?.inicio ?? '09:00';
            const fim = h?.fim ?? '20:00';
            const almocoInicio = h?.almocoInicio;
            const almocoFim = h?.almocoFim;
            const texto = ativo
              ? `${inicio} – ${fim}${almocoInicio ? `(Almoço: ${almocoInicio} – ${almocoFim})` : ''}`
              : 'Fechado';
            return (
              <div className="info-row" key={cod}>
                <span className="info-row__k">{label}</span>
                <span className="info-row__v" style={{ fontSize: 11 }}>{texto}</span>
              </div>
            );
          })}
        </div>

        <h2 className="section-title">Onde estamos</h2>
        <div className="card">
          <div className="info-row">
            <span className="info-row__k">Bairro</span>
            <span className="info-row__v">Bacuri, Imperatriz–MA</span>
          </div>
          <div className="info-row">
            <span className="info-row__k">Instagram</span>
            <a
              className="info-row__v"
              href="https://www.instagram.com/texasbarbeariia"
              target="_blank"
              rel="noreferrer"
            >
              @texasbarbeariia ↗
            </a>
          </div>
          <a
            className="btn btn--ghost mt"
            href="https://www.google.com/maps/search/texas+barbearia+bacuri+imperatriz"
            target="_blank"
            rel="noreferrer"
          >
            <MapPin size={17} /> Abrir no Google Maps
          </a>
        </div>

        <p className="center muted" style={{ fontSize: 12, margin: '28px 0 16px' }}>
          Instale o app: toque em <b>Compartilhar → Adicionar à Tela de Início</b>
        </p>
      </main>
      {/* CTA sempre visível no scroll (escondido na aba Agendar, que já tem o fluxo) */}
      <Link to="/agendar" className="cta-flutuante">
        <CalendarDays size={18} /> Agendar
      </Link>
    </>
  );
}
