import { Link } from 'react-router-dom';
import { asset } from '../lib/asset';
import { MapPin, CalendarDays, Star } from 'lucide-react';
import { AppBar } from '../components/AppBar';
import { Carrossel } from '../components/Carrossel';
import { useStore, DIAS } from '../lib/store';
import { DEFAULT_HORARIOS } from '../lib/slots';
import { useAuth } from '../lib/auth';

export default function Vitrine() {
  const [data] = useStore();
  const { role, demo } = useAuth();
  const cfg = data.config ?? {};
  const horarios = { ...DEFAULT_HORARIOS, ...(cfg.horarios ?? {}) };
  const verPainel = demo || role === 'admin';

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
    </>
  );
}
