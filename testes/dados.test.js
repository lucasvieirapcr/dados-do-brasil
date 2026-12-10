const test = require('node:test');
const assert = require('node:assert/strict');

const respostas = [];
global.fetch = async (url) => {
  const r = respostas.find((x) => x.padrao.test(url));
  if (!r) throw new Error('sem rede: ' + url);
  if (r.falha) throw new Error('timeout');
  return { ok: r.status === undefined || r.status === 200, status: r.status || 200, json: async () => r.corpo };
};
const responder = (padrao, corpo, extra = {}) => respostas.unshift({ padrao, corpo, ...extra });

const D = require('../lib/dados.js');
const mcp = require('../api/mcp.js');
const consulta = require('../api/consulta.js');

const sgs = (pares) => pares.map(([data, valor]) => ({ data, valor: String(valor) }));

function chamar(handler, { method = 'POST', body, query } = {}) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200, headers: {}, corpo: undefined,
      setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      status(c) { this.statusCode = c; return this; },
      json(d) { this.corpo = d; resolve(this); return this; },
      end() { resolve(this); return this; }
    };
    handler({ method, body, query: query || {} }, res);
  });
}

test('Weibull recupera parâmetros conhecidos', () => {
  const k = 0.8, lambda = 5;
  const taxas = [1, 2, 3, 4, 5].map((t) => 100 * Math.exp(-((t / lambda) ** k)));
  const m = D.ajustarWeibull(taxas);
  assert.ok(Math.abs(m.k - k) < 1e-9);
  assert.ok(Math.abs(m.lambda - lambda) < 1e-9);
  assert.ok(Math.abs(m.r2 - 1) < 1e-9);
});

test('Weibull precisa de pelo menos 3 pontos válidos', () => {
  assert.equal(D.ajustarWeibull([80, null, null, null, null]), null);
});

test('inflação acumulada compõe os meses e corrige o valor', async () => {
  responder(/sgs\.433\//, sgs([['01/01/2024', 1], ['01/02/2024', 2], ['01/03/2024', -0.5]]));
  const r = await D.inflacaoAcumulada({ indice: 'ipca', de: '2024-01', ate: '2024-03', valor: 1000 });
  const fator = 1.01 * 1.02 * 0.995;
  assert.ok(Math.abs(r.dados.fator - fator) < 1e-8);
  assert.equal(r.dados.valor_corrigido, Number((1000 * fator).toFixed(2)));
  assert.equal(r.dados.meses, 3);
  assert.match(r.texto, /R\$ 1\.000,00/);
});

test('IGP-M usa a série de alta precisão 28655', async () => {
  responder(/sgs\.28655\//, sgs([['01/01/2024', 0.123456]]));
  const r = await D.inflacaoAcumulada({ indice: 'igpm', de: '2024-01', ate: '2024-01' });
  assert.equal(r.dados.percentual, 0.1235);
});

test('avisa quando o último mês pedido ainda não foi publicado', async () => {
  responder(/sgs\.433\//, sgs([['01/01/2024', 1]]));
  const r = await D.inflacaoAcumulada({ de: '2024-01', ate: '2024-05' });
  assert.equal(r.dados.ate, '2024-01');
  assert.ok(r.dados.avisos.length === 1);
});

test('entradas inválidas viram ErroEntrada', async () => {
  await assert.rejects(D.inflacaoAcumulada({ de: '01/2020' }), D.ErroEntrada);
  await assert.rejects(D.inflacaoAcumulada({ de: '2024-05', ate: '2024-01' }), D.ErroEntrada);
  await assert.rejects(D.indicador({ nome: 'bitcoin' }), D.ErroEntrada);
  await assert.rejects(D.indicador({ nome: 'ipca', meses: 500 }), D.ErroEntrada);
});

test('indicador mensal devolve último, mínimo, máximo e fonte', async () => {
  responder(/sgs\.13522\//, sgs([['01/01/2024', 4.5], ['01/02/2024', 3.9], ['01/03/2024', 4.2]]));
  const r = await D.indicador({ nome: 'ipca_12m', meses: 3 });
  assert.equal(r.dados.ultimo.valor, 4.2);
  assert.equal(r.dados.minimo.valor, 3.9);
  assert.equal(r.dados.maximo.valor, 4.5);
  assert.match(r.texto, /mar\/2024/);
  assert.match(r.texto, /SGS/);
});

test('fonte fora do ar vira ErroFonte com mensagem clara', async () => {
  responder(/sgs\.1\//, null, { falha: true });
  await assert.rejects(D.indicador({ nome: 'dolar' }), (e) => e instanceof D.ErroFonte && /não respondeu/.test(e.message));
});

test('município repetido pede a UF', async () => {
  responder(/localidades\/municipios/, [
    { 'municipio-id': 1, 'municipio-nome': 'Santa Rita', 'UF-sigla': 'PB' },
    { 'municipio-id': 2, 'municipio-nome': 'Santa Rita', 'UF-sigla': 'MA' },
    { 'municipio-id': 3, 'municipio-nome': 'Anápolis', 'UF-sigla': 'GO' }
  ]);
  responder(/agregados\/6579/, [{ resultados: [{ series: [{ serie: { 2026: '424647' } }] }] }]);
  await assert.rejects(D.populacao({ municipio: 'santa rita' }), /Santa Rita\/PB, Santa Rita\/MA.*"uf"/);
  const r = await D.populacao({ municipio: 'ANAPOLIS' });
  assert.equal(r.dados.local, 'Anápolis/GO');
  assert.equal(r.dados.populacao, 424647);
});

test('MCP: initialize, tools/list e notificação', async () => {
  const a = await chamar(mcp, { body: { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } } });
  assert.equal(a.corpo.result.protocolVersion, '2025-03-26');
  const b = await chamar(mcp, { body: { jsonrpc: '2.0', id: 2, method: 'tools/list' } });
  assert.deepEqual(b.corpo.result.tools.map((t) => t.name), ['o_que_posso_perguntar', 'indicador_economico', 'inflacao_acumulada', 'sobrevivencia_empresas', 'populacao_municipio']);
  assert.match(a.corpo.result.instructions, /o_que_posso_perguntar/);
  const c = await chamar(mcp, { body: { jsonrpc: '2.0', method: 'notifications/initialized' } });
  assert.equal(c.statusCode, 202);
});

test('MCP: tools/call devolve texto e dados; erro de entrada vira isError', async () => {
  responder(/sgs\.433\//, sgs([['01/01/2024', 1]]));
  const ok = await chamar(mcp, { body: { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'inflacao_acumulada', arguments: { de: '2024-01', ate: '2024-01', valor: 100 } } } });
  assert.equal(ok.corpo.result.structuredContent.valor_corrigido, 101);
  const ruim = await chamar(mcp, { body: { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'inflacao_acumulada', arguments: { de: 'ontem' } } } });
  assert.equal(ruim.corpo.result.isError, true);
  const desconhecida = await chamar(mcp, { body: { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'x' } } });
  assert.equal(desconhecida.corpo.error.code, -32602);
});

test('MCP: GET 405 e JSON quebrado', async () => {
  assert.equal((await chamar(mcp, { method: 'GET' })).statusCode, 405);
  assert.equal((await chamar(mcp, { body: '{x' })).corpo.error.code, -32700);
});

test('API: documentação, consulta e erros', async () => {
  const doc = await chamar(consulta, { method: 'GET' });
  assert.equal(doc.corpo.ferramentas.length, 5);
  responder(/sgs\.433\//, sgs([['01/01/2024', 1]]));
  const r = await chamar(consulta, { method: 'GET', query: { ferramenta: 'inflacao_acumulada', de: '2024-01', ate: '2024-01', valor: '200' } });
  assert.equal(r.corpo.dados.valor_corrigido, 202);
  const ruim = await chamar(consulta, { method: 'GET', query: { ferramenta: 'inflacao_acumulada', de: 'x' } });
  assert.equal(ruim.statusCode, 400);
  const fora = await chamar(consulta, { method: 'GET', query: { ferramenta: 'nada' } });
  assert.equal(fora.statusCode, 404);
});

test('guia mostra as 4 ferramentas com perguntas mesmo com as fontes fora do ar', async () => {
  respostas.length = 0;
  const { guia } = require('../lib/guia.js');
  const r = await guia();
  assert.equal(r.dados.ferramentas.length, 4);
  for (const f of r.dados.ferramentas) {
    assert.ok(f.perguntas.length >= 3);
    assert.equal(f.dado_de_hoje, null);
  }
  assert.match(r.texto, /Pergunte, por exemplo/);
});

test('sinônimos de setor', async () => {
  const linhas = [];
  for (const [id, s] of [['13234', 'nascimentos'], ['13235', 's1'], ['13236', 's2'], ['13237', 's3'], ['13238', 's4'], ['13239', 's5']]) {
    linhas.push({ id, resultados: [{ classificacoes: [{ id: '12762', categoria: { 1: 'J Informação e comunicação' } }, { id: '370', categoria: { 1: 'Total' } }], series: [{ serie: { 2017: s === 'nascimentos' ? '1000' : String(90 - Number(s[1]) * 10) } }] }] });
  }
  responder(/agregados\/9949/, linhas);
  const r = await D.sobrevivencia({ setor: 'empresa de tecnologia' });
  assert.equal(r.dados.setor, 'J');
  await assert.rejects(D.sobrevivencia({ setor: 'barbearia espacial' }), D.ErroEntrada);
});
