const { executar, listar } = require('../lib/ferramentas.js');

const VERSOES = ['2025-06-18', '2025-03-26', '2024-11-05'];
const SERVIDOR = { name: 'dados-do-brasil', title: 'Dados do Brasil', version: '1.0.0' };
const INSTRUCOES = 'Dados do Brasil traz dados oficiais do Banco Central e do IBGE. Na primeira vez que o usuário usar este conector, logo depois de criá-lo, ou quando ele pedir ajuda ou perguntar o que o conector faz, chame o_que_posso_perguntar e mostre as 4 ferramentas com os números de hoje e os exemplos de perguntas. Para indicadores econômicos (inflação, Selic, CDI, dólar, desemprego, salário mínimo), inflação acumulada e correção de valores, sobrevivência de empresas por setor e população de municípios, use as ferramentas em vez de responder de memória. Sempre cite a fonte e a data do dado que a ferramenta devolver.';

const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const erro = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

async function tratar(msg) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return erro(msg?.id, -32600, 'Requisição JSON-RPC inválida.');
  const notificacao = msg.id === undefined || msg.id === null;
  switch (msg.method) {
    case 'initialize': {
      const pedida = msg.params?.protocolVersion;
      return ok(msg.id, {
        protocolVersion: VERSOES.includes(pedida) ? pedida : VERSOES[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVIDOR,
        instructions: INSTRUCOES
      });
    }
    case 'ping':
      return notificacao ? null : ok(msg.id, {});
    case 'tools/list':
      return ok(msg.id, { tools: listar() });
    case 'tools/call': {
      const nome = msg.params?.name;
      const r = await executar(nome, msg.params?.arguments);
      if (r.status === 404) return erro(msg.id, -32602, r.erro);
      if (!r.ok) return ok(msg.id, { content: [{ type: 'text', text: r.erro }], isError: true });
      return ok(msg.id, { content: [{ type: 'text', text: r.texto }], structuredContent: r.dados });
    }
    default:
      return notificacao ? null : erro(msg.id, -32601, `Método não suportado: ${msg.method}`);
  }
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Authorization');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json(erro(null, -32000, 'Este servidor MCP usa apenas POST (Streamable HTTP, sem sessão).'));
  }
  let corpo = req.body;
  if (typeof corpo === 'string') {
    try { corpo = JSON.parse(corpo); } catch { return res.status(400).json(erro(null, -32700, 'JSON inválido.')); }
  }
  if (corpo === undefined || corpo === null) return res.status(400).json(erro(null, -32700, 'Corpo vazio.'));
  if (Array.isArray(corpo)) {
    const respostas = (await Promise.all(corpo.map(tratar))).filter(Boolean);
    return respostas.length ? res.status(200).json(respostas) : res.status(202).end();
  }
  const resposta = await tratar(corpo);
  return resposta ? res.status(200).json(resposta) : res.status(202).end();
};
