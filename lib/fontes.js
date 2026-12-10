const TEMPO_LIMITE = 12000;
const VALIDADE_CACHE = 60 * 60 * 1000;
const cache = new Map();

class ErroFonte extends Error {
  constructor(mensagem, fonte) {
    super(mensagem);
    this.fonte = fonte;
  }
}

async function buscarJson(url, fonte) {
  const guardado = cache.get(url);
  if (guardado && Date.now() - guardado.quando < VALIDADE_CACHE) return guardado.dados;
  let resposta;
  try {
    resposta = await fetch(url, { signal: AbortSignal.timeout(TEMPO_LIMITE), headers: { Accept: 'application/json' } });
  } catch (e) {
    throw new ErroFonte(`${fonte} não respondeu a tempo. Tente de novo em instantes.`, fonte);
  }
  if (!resposta.ok) throw new ErroFonte(`${fonte} respondeu com erro ${resposta.status}.`, fonte);
  let dados;
  try {
    dados = await resposta.json();
  } catch {
    throw new ErroFonte(`${fonte} devolveu uma resposta que não é JSON.`, fonte);
  }
  cache.set(url, { quando: Date.now(), dados });
  return dados;
}

const doisDigitos = (n) => String(n).padStart(2, '0');
const paraBcb = (d) => `${doisDigitos(d.getUTCDate())}/${doisDigitos(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
const deBcb = (s) => {
  const [dia, mes, ano] = s.split('/').map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia));
};

async function serieSgs(codigo, inicio, fim) {
  const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${codigo}/dados?formato=json&dataInicial=${paraBcb(inicio)}&dataFinal=${paraBcb(fim)}`;
  const dados = await buscarJson(url, 'O Banco Central');
  if (!Array.isArray(dados)) throw new ErroFonte('O Banco Central devolveu um formato inesperado.', 'O Banco Central');
  return dados
    .map((p) => ({ data: deBcb(p.data), valor: Number(p.valor) }))
    .filter((p) => Number.isFinite(p.valor) && p.data <= fim);
}

async function ibge(caminho) {
  return buscarJson(`https://servicodados.ibge.gov.br/api/${caminho}`, 'O IBGE');
}

module.exports = { serieSgs, ibge, ErroFonte, paraBcb };
