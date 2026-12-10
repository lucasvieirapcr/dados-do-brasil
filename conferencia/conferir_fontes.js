const D = require('../lib/dados.js');
const { serieSgs } = require('../lib/fontes.js');

const CIDADAO = 'https://www3.bcb.gov.br/CALCIDADAO/publico/corrigirPorIndice.do?method=corrigirPorIndice&aba=1';
const CODIGOS = { ipca: '00433IPCA', igpm: '28655IGP-M' };

async function calculadoraDoCidadao(indice, de, ate, valor) {
  const [a1, m1] = de.split('-');
  const [a2, m2] = ate.split('-');
  const url = `${CIDADAO}&selIndice=${CODIGOS[indice]}&dataInicial=${m1}/${a1}&dataFinal=${m2}/${a2}&valorCorrecao=${String(valor.toFixed(2)).replace('.', ',')}`;
  const html = await (await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } })).text();
  const texto = html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&[a-z]+;/gi, '_').replace(/\s+/g, ' ');
  const fator = /corre\S+ no per\S+ ([\d.,]+)/i.exec(texto);
  const corrigido = /Valor corrigido na data final R\$ ([\d.,]+)/i.exec(texto);
  if (!fator || !corrigido) throw new Error('A Calculadora do Cidadão não devolveu o resultado.');
  const n = (s) => Number(s.replace(/\./g, '').replace(',', '.'));
  return { fator: n(fator[1]), corrigido: n(corrigido[1]) };
}

async function main() {
  console.log('1) Correção de valores x Calculadora do Cidadão (Banco Central)\n');
  const casos = [['ipca', '2020-01', '2026-10', 1000], ['ipca', '2015-07', '2024-12', 2500], ['ipca', '1995-01', '2005-12', 100],
    ['igpm', '2020-01', '2026-10', 1000], ['igpm', '2010-03', '2019-08', 5000]];
  for (const [indice, de, ate, valor] of casos) {
    const nosso = (await D.inflacaoAcumulada({ indice, de, ate, valor })).dados;
    let oficial;
    try { oficial = await calculadoraDoCidadao(indice, de, ate, valor); } catch (e) { console.log(`${indice} ${de} a ${ate}: ${e.message}`); continue; }
    const ok = Math.abs(nosso.fator - oficial.fator) < 1e-6 && Math.abs(nosso.valor_corrigido - oficial.corrigido) < 0.005;
    console.log(`${ok ? 'OK ' : 'DIF'} ${indice.toUpperCase().padEnd(5)} ${de} a ${ate}  R$ ${valor} -> nosso R$ ${nosso.valor_corrigido.toFixed(2)} (fator ${nosso.fator.toFixed(8)}) | oficial R$ ${oficial.corrigido.toFixed(2)} (fator ${oficial.fator.toFixed(8)})`);
  }

  console.log('\n2) IPCA de 12 meses calculado com os meses x série oficial 13522 (IBGE)\n');
  const fim = new Date();
  const inicio = new Date(Date.UTC(fim.getUTCFullYear() - 3, fim.getUTCMonth(), 1));
  const mensal = await serieSgs(433, inicio, fim);
  const oficial12 = await serieSgs(13522, inicio, fim);
  let iguais = 0, total = 0;
  for (const o of oficial12) {
    const i = mensal.findIndex((p) => p.data.getTime() === o.data.getTime());
    if (i < 11) continue;
    const calc = (mensal.slice(i - 11, i + 1).reduce((f, p) => f * (1 + p.valor / 100), 1) - 1) * 100;
    total++;
    if (Math.abs(Number(calc.toFixed(2)) - o.valor) <= 0.01) iguais++;
    else console.log(`DIF ${o.data.toISOString().slice(0, 7)}: calculado ${calc.toFixed(2)} x oficial ${o.valor}`);
  }
  console.log(`${iguais} de ${total} meses iguais (tolerância de 0,01 ponto por arredondamento).`);
}

main().catch((e) => { console.error(e); process.exit(1); });
