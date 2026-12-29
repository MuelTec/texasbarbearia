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

const cfg = {
  taxaCredito: { tipo: 'percent', valor: 5 },
  taxaDebito: { tipo: 'percent', valor: 3 },
} as unknown as Config;
const cfgFixo = {
  taxaCredito: { tipo: 'fixo', valor: 2 },
  taxaDebito: { tipo: 'percent', valor: 0 },
} as unknown as Config;

// ---- taxa somada no cliente ----
eq('crédito 5% soma no total', totalComTaxa(cfg, 'credito', 55), 57.75);
eq('débito 3% soma no total', totalComTaxa(cfg, 'debito', 55), 56.65);
eq('pix não leva taxa', totalComTaxa(cfg, 'pix', 55), 55);
eq('arredonda pro centavo', totalComTaxa(cfg, 'credito', 49.99), 52.49);
eq('taxa fixa R$2', totalComTaxa(cfgFixo, 'credito', 55), 57);
eq('taxa 0 = desligada', totalComTaxa(cfgFixo, 'debito', 55), 55);
eq('taxaCartao fixa tem teto no valor', taxaCartao(cfgFixo, 'credito', 1), 1);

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
  taxaCredito: { tipo: 'percent', valor: 5 },
  taxaDebito: { tipo: 'percent', valor: 3 },
  bandeiras: [
    { id: 'visa', nome: 'Visa', taxa: { tipo: 'percent', valor: 4 } },
    { id: 'elo', nome: 'Elo', taxa: { tipo: 'fixo', valor: 2 } },
    { id: 'sem', nome: 'Sem taxa' },
  ],
} as unknown as Config;
eq('bandeira percentual substitui a padrão', taxaCartao(cfgBanda, 'credito', 100, 'visa'), 4);
eq('bandeira com taxa fixa', totalComTaxa(cfgBanda, 'debito', 100, 'elo'), 102);
eq('bandeira sem taxa cai na padrão', taxaCartao(cfgBanda, 'credito', 100, 'sem'), 5);
eq('bandeira desconhecida cai na padrão', taxaCartao(cfgBanda, 'debito', 100, 'xxx'), 3);
eq('sem bandeira mantém a taxa padrão', taxaCartao(cfgBanda, 'credito', 100), 5);
eq('forma fora do cartão não tem taxa', taxaCartao(cfgBanda, 'pix', 100), 0);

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
