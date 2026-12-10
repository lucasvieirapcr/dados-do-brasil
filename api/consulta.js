const { executar, listar } = require('../lib/ferramentas.js');

const NUMEROS = new Set(['meses', 'valor']);

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ ok: false, erro: 'Use GET.' });

  const { ferramenta, ...resto } = req.query || {};
  if (!ferramenta) {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(200).json({
      descricao: 'Dados oficiais do Banco Central e do IBGE. Escolha a ferramenta e passe os parâmetros na URL.',
      exemplo: '/api/consulta?ferramenta=inflacao_acumulada&de=2020-01&valor=1000',
      ferramentas: listar()
    });
  }
  const args = {};
  for (const [k, v] of Object.entries(resto)) {
    if (v === '') continue;
    args[k] = NUMEROS.has(k) ? Number(v) : v;
  }
  const r = await executar(ferramenta, args);
  if (!r.ok) return res.status(r.status).json({ ok: false, erro: r.erro });
  res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
  return res.status(200).json({ ok: true, texto: r.texto, dados: r.dados });
};
