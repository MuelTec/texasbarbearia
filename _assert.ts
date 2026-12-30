// Auto-verificação da lógica nova (taxa somada + crédito de cliente).
// Rodar: npx --yes tsx _assert.ts
import {
  taxaCartao,
  totalComTaxa,
  formaCartao,
  tipoCartao,
  bandeirasDoTipo,
  saldoCredito,
  creditarFaltou,
  mascaraTel,
  telValido,
  type Agendamento,
  type Bandeira,
  type Config,
} from './src/lib/store';

let ok = 0;
let falhas = 0;
const eq = (rot: string, obt: unknown, esp: unknown) => {
  const passa = JSON.stringify(obt) === JSON.stringify(esp);
  if (passa) ok++;
  else {
    falhas++;
    console.error(`✗ ${rot}: obtido ${JSON.stringify(obt)} ≠ esperado ${JSON.stringify(esp)}`);
  }
};

// a bandeira é a única fonte de taxa de cartão
const cfg = {
  bandeiras: [{ id: 'visa', nome: 'Visa', taxa: { tipo: 'percent', valor: 5 } }],
} as unknown as Config;
const cfgFixo = {
  bandeiras: [{ id: 'f', nome: 'Fixa', taxa: { tipo: 'fixo', valor: 2 } }],
} as unknown as Config;

// ---- taxa somada no cliente ----
eq('taxa da bandeira soma no total', totalComTaxa(cfg, 55, 'visa'), 57.75);
eq('arredonda pro centavo', totalComTaxa(cfg, 49.99, 'visa'), 52.49);
eq('taxa fixa R$2', totalComTaxa(cfgFixo, 55, 'f'), 57);
eq('taxaCartao fixa tem teto no valor', taxaCartao(cfgFixo, 1, 'f'), 1);
eq('sem bandeira = sem taxa', totalComTaxa(cfg, 55), 55);
eq('bandeira desconhecida = sem taxa', totalComTaxa(cfg, 55, 'xxx'), 55);
eq(
  'taxa zerada na bandeira = desligada',
  taxaCartao(
    { ...cfg, bandeiras: [{ id: 'z', nome: 'Z', taxa: { tipo: 'percent', valor: 0 } }] } as Config,
    55,
    'z'
  ),
  0
);

// ---- saldo de crédito ----
const ag = (p: Partial<Agendamento>): Agendamento => ({
  id: 'a1',
  servicoId: 's1',
  servicoNome: 'Corte',
  preco: 55,
  inicio: '',
  fim: '',
  nome: 'João',
  whatsapp: '(11) 99999-9999',
  pagamento: 'pix',
  status: 'pendente',
  criadoEm: '',
  ...p,
});
const mov = (tel: string, valor: number, id = 'm1') => ({
  id,
  telefone: tel,
  nome: 'João',
  valor,
  motivo: 'teste',
  criadoEm: '',
});

eq('só lançamento = saldo cheio', saldoCredito({ agendamentos: [], creditos: [mov('11999999999', 50)] }, '11999999999'), 50);
eq('agendamento pago com crédito desconta', saldoCredito({ agendamentos: [ag({ pagamento: 'credito_cliente' })], creditos: [mov('11999999999', 50)] }, '11999999999'), -5);
eq('cancelado devolve o crédito', saldoCredito({ agendamentos: [ag({ pagamento: 'credito_cliente', status: 'cancelado' })], creditos: [mov('11999999999', 50)] }, '11999999999'), 50);
eq('estornada devolve o crédito', saldoCredito({ agendamentos: [ag({ pagamento: 'credito_cliente', status: 'estornada' })], creditos: [mov('11999999999', 50)] }, '11999999999'), 50);
eq('faltou continua consumido', saldoCredito({ agendamentos: [ag({ pagamento: 'credito_cliente', status: 'faltou' })], creditos: [mov('11999999999', 50)] }, '11999999999'), -5);
eq('telefone com 55 do país casa', saldoCredito({ agendamentos: [ag({ pagamento: 'credito_cliente', whatsapp: '5511999999999' })], creditos: [mov('11999999999', 50)] }, '(11) 99999-9999'), -5);
eq('telefone diferente não mexe', saldoCredito({ agendamentos: [], creditos: [mov('11999999999', 50)] }, '21988887777'), 0);
eq('telefone vazio = 0', saldoCredito({ agendamentos: [], creditos: [mov('11999999999', 50)] }, ''), 0);
eq('sem lançamento e sem crédito usado = 0', saldoCredito({ agendamentos: [], creditos: undefined }, '11999999999'), 0);

// ---- crédito automático por faltou ----
const movs = creditarFaltou({}, ag({ status: 'pendente' }), ag({ status: 'faltou' }));
eq('faltou em Pix gera crédito', movs.length, 1);
eq('crédito = preço cobrado', movs[0]?.valor, 55);
eq('lançamento aponta o agendamento', movs[0]?.agId, 'a1');

eq('faltou de novo não duplica', creditarFaltou({ creditos: movs }, ag({ status: 'faltou' }), ag({ status: 'faltou' })).length, 1);
eq('desmarcar faltou remove o crédito', creditarFaltou({ creditos: movs }, ag({ status: 'faltou' }), ag({ status: 'confirmado' })).length, 0);
eq('faltou em dinheiro não gera crédito', creditarFaltou({}, ag({ pagamento: 'dinheiro' }), ag({ pagamento: 'dinheiro', status: 'faltou' })).length, 0);
eq('faltou com crédito do cliente gera crédito', creditarFaltou({}, ag({ pagamento: 'credito_cliente' }), ag({ pagamento: 'credito_cliente', status: 'faltou' })).length, 1);
eq('sair de faltou sem crédito prévio não apaga nada', creditarFaltou({}, ag({ status: 'confirmado' }), ag({ status: 'confirmado' })).length, 0);

// ---- ciclo completo: gerar → usar → faltou → desfazer ----
const tel = '11999999999';
const gerado = creditarFaltou({}, ag({ id: 'px', status: 'pendente' }), ag({ id: 'px', status: 'faltou' }));
const usando = ag({ id: 'c1', pagamento: 'credito_cliente', status: 'confirmado' });
eq('saldo depois de usar = 0', saldoCredito({ agendamentos: [usando], creditos: gerado }, tel), 0);
const desfaz = creditarFaltou({ creditos: gerado }, ag({ id: 'px', status: 'faltou' }), ag({ id: 'px', status: 'pendente' }));
eq('desfazer faltou devolve o saldo', saldoCredito({ agendamentos: [usando], creditos: desfaz }, tel), -55);

// ---- taxa por bandeira (cada bandeira sua taxa) ----
const cfgBanda = {
  bandeiras: [
    { id: 'visa', nome: 'Visa', taxa: { tipo: 'percent', valor: 4 } },
    { id: 'elo', nome: 'Elo', taxa: { tipo: 'fixo', valor: 2 } },
    { id: 'sem', nome: 'Sem taxa' },
  ],
} as unknown as Config;
eq('bandeira percentual', taxaCartao(cfgBanda, 100, 'visa'), 4);
eq('bandeira com taxa fixa', totalComTaxa(cfgBanda, 100, 'elo'), 102);
eq('bandeira sem taxa = 0', taxaCartao(cfgBanda, 100, 'sem'), 0);
eq('bandeira desconhecida = 0', taxaCartao(cfgBanda, 100, 'xxx'), 0);
eq('sem bandeira = 0', taxaCartao(cfgBanda, 100), 0);

// ---- reconhece qualquer forma de cartão (ids extras do painel) ----
eq('id canônico crédito é cartão', formaCartao({ id: 'credito', nome: 'x' }), true);
eq('forma extra Cartão de Credito é cartão', formaCartao({ id: 'w0n6z2mw', nome: 'Cartão de Credito' }), true);
eq('legado cartao é cartão', formaCartao({ id: 'cartao', nome: 'Cartão (crédito ou débito)' }), true);
eq('pix não é cartão', formaCartao({ id: 'pix', nome: 'Pix' }), false);
eq('vale não é cartão', formaCartao({ id: 'vale', nome: 'Vale / crédito do cliente' }), false);

// ---- bandeira: tipo (crédito/débito) filtra pela forma escolhida ----
eq('id canônico crédito', tipoCartao({ id: 'credito', nome: 'x' }), 'credito');
eq('forma extra Cartão de Credito é crédito', tipoCartao({ id: 'w0n6z2mw', nome: 'Cartão de Credito' }), 'credito');
eq('forma Débito é débito', tipoCartao({ id: 'abc', nome: 'Débito' }), 'debito');
eq('genérico crédito ou débito não tem tipo', tipoCartao({ id: 'cartao', nome: 'Cartão (crédito ou débito)' }), null);
eq('pix não tem tipo de cartão', tipoCartao({ id: 'pix', nome: 'Pix' }), null);
const tipoBandeiras = [
  { id: 'visa', nome: 'Visa', tipo: 'credito' },
  { id: 'elo', nome: 'Elo', tipo: 'debito' },
  { id: 'hiper', nome: 'Hipercard' },
] as Bandeira[];
eq(
  'crédito vê só crédito + sem tipo',
  bandeirasDoTipo(tipoBandeiras, 'credito').map((b) => b.id),
  ['visa', 'hiper']
);
eq(
  'débito vê só débito + sem tipo',
  bandeirasDoTipo(tipoBandeiras, 'debito').map((b) => b.id),
  ['elo', 'hiper']
);
eq(
  'forma genérica vê todas',
  bandeirasDoTipo(tipoBandeiras, null).map((b) => b.id),
  ['visa', 'elo', 'hiper']
);

// ---- parcelamento: juro por parcela da bandeira (2x/3x/4x, até 4x) ----
const cfgParc = {
  bandeiras: [
    {
      id: 'mc',
      nome: 'Mastercard',
      tipo: 'credito',
      taxa: { tipo: 'percent', valor: 2.45 },
      j2: 2.75,
      j3: 3.05,
      j4: 3.25,
    },
    {
      id: 'zero',
      nome: 'Sem juros',
      tipo: 'credito',
      taxa: { tipo: 'percent', valor: 2.45 },
      j2: 0,
    },
  ],
} as unknown as Config;
eq('à vista usa a taxa base da bandeira', taxaCartao(cfgParc, 1000, 'mc', 1), 24.5);
eq('2x usa o j2', taxaCartao(cfgParc, 1000, 'mc', 2), 27.5);
eq('3x usa o j3 (mais que2x)', taxaCartao(cfgParc, 1000, 'mc', 3), 30.5);
eq('4x usa o j4 (mais que3x)', taxaCartao(cfgParc, 1000, 'mc', 4), 32.5);
eq(
  'sem j4 cai no j3',
  taxaCartao(
    { ...cfgParc, bandeiras: [{ id: 's', nome: 's', taxa: { tipo: 'percent', valor: 2 }, j3: 5 }] } as Config,
    100,
    's',
    4
  ),
  5
);
eq(
  'sem j3 cai no j2',
  taxaCartao(
    { ...cfgParc, bandeiras: [{ id: 's', nome: 's', taxa: { tipo: 'percent', valor: 2 }, j2: 4 }] } as Config,
    100,
    's',
    3
  ),
  4
);
eq('juro zerado = parcelado sem juros', taxaCartao(cfgParc, 1000, 'zero', 3), 0);
eq('parcelas sem bandeira = sem taxa', taxaCartao(cfgParc, 1000, undefined, 4), 0);
eq('total já soma o juros do parcelado', totalComTaxa(cfgParc, 1000, 'mc', 3), 1030.5);

// ---- telefone: máscara e validação ----
eq('máscara parcial (DDD)', mascaraTel('11'), '(11');
eq('máscara fixo', mascaraTel('112345678'), '(11) 2345-678');
eq('máscara celular', mascaraTel('11912345678'), '(11) 91234-5678');
eq('máscara corta em 11 dígitos', mascaraTel('119123456789999'), '(11) 91234-5678');
eq('máscara ignora letras', mascaraTel('abc11912345678'), '(11) 91234-5678');
eq('máscara vazio', mascaraTel(''), '');
eq('celular válido', telValido('(11) 91234-5678'), true);
eq('fixo válido', telValido('(11) 2345-6789'), true);
eq('com 55 do país', telValido('55 (11) 91234-5678'), true);
eq('DDD inexistente', telValido('(00) 91234-5678'), false);
eq('celular sem 9 inicial', telValido('(11) 81234-5678'), false);
eq('curto demais', telValido('(11) 9123-456'), false);
eq('sem DDD', telValido('91234-5678'), false);

console.log(`\n${ok} ok, ${falhas} falha(s)`);
if (falhas > 0) process.exit(1);
