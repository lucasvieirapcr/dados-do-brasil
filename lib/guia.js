const D = require('./dados.js');

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const num = (v, casas = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
const mes = (iso) => `${MESES[Number(iso.slice(5, 7)) - 1]}/${iso.slice(0, 4)}`;
const dia = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

async function tentar(fn) {
  try { return await fn(); } catch { return null; }
}

async function guia() {
  const [ipca, selic, dolar, desemprego, correcao, ranking, populacao] = await Promise.all([
    tentar(() => D.indicador({ nome: 'ipca_12m', meses: 1 })),
    tentar(() => D.indicador({ nome: 'selic', meses: 1 })),
    tentar(() => D.indicador({ nome: 'dolar', meses: 1 })),
    tentar(() => D.indicador({ nome: 'desemprego', meses: 1 })),
    tentar(() => D.inflacaoAcumulada({ indice: 'ipca', de: '2020-01', valor: 1000 })),
    tentar(() => D.sobrevivencia({})),
    tentar(() => D.populacao({ municipio: 'Brasil' }))
  ]);

  const agora = [];
  if (ipca) agora.push(`inflação em 12 meses de ${num(ipca.dados.ultimo.valor)}% (${mes(ipca.dados.ultimo.data)})`);
  if (selic) agora.push(`Selic em ${num(selic.dados.ultimo.valor)}% ao ano`);
  if (dolar) agora.push(`dólar a R$ ${num(dolar.dados.ultimo.valor)} (${dia(dolar.dados.ultimo.data)})`);
  if (desemprego) agora.push(`desemprego de ${num(desemprego.dados.ultimo.valor, 1)}% (${mes(desemprego.dados.ultimo.data)})`);

  const primeiro = ranking?.dados.ranking[0];
  const ultimo = ranking?.dados.ranking[ranking.dados.ranking.length - 1];

  const ferramentas = [
    {
      ferramenta: 'indicador_economico',
      titulo: 'Indicadores econômicos',
      o_que_faz: 'Inflação (IPCA e IGP-M), Selic, CDI, dólar, desemprego e salário mínimo, com histórico de até 10 anos.',
      dado_de_hoje: agora.length ? `Hoje: ${agora.join(', ')}.` : null,
      perguntas: ['Qual a inflação dos últimos 12 meses?', 'Como o dólar se comportou no último ano?', 'A Selic subiu ou caiu nos últimos 3 anos?', 'Qual é o salário mínimo hoje?']
    },
    {
      ferramenta: 'inflacao_acumulada',
      titulo: 'Inflação acumulada e correção de valores',
      o_que_faz: 'Corrige um valor pelo IPCA ou IGP-M, mês a mês, com o mesmo resultado da Calculadora do Cidadão do Banco Central.',
      dado_de_hoje: correcao ? `Exemplo: R$ 1.000 de jan/2020 valem R$ ${num(correcao.dados.valor_corrigido)} em ${mes(correcao.dados.ate + '-01')} (IPCA de ${num(correcao.dados.percentual)}%).` : null,
      perguntas: ['Quanto valem hoje R$ 1.000 de janeiro de 2020?', 'Meu aluguel de R$ 2.000 de 2023 deveria estar em quanto pelo IGP-M?', 'Qual foi a inflação acumulada desde 2015?']
    },
    {
      ferramenta: 'sobrevivencia_empresas',
      titulo: 'Sobrevivência das empresas',
      o_que_faz: 'Quantas empresas sobrevivem de 1 a 5 anos, por setor e porte (IBGE), com modelo de Weibull para estimar em quantos anos metade fecha e quantas chegam a 10 anos.',
      dado_de_hoje: ranking ? `Exemplo: só ${num(ranking.dados.total_5_anos, 1)}% das empresas abertas em ${ranking.dados.coorte} chegaram a 5 anos; o setor que mais sobrevive é ${primeiro.nome} (${num(primeiro.sobrevivencia_5_anos, 1)}%) e o que menos sobrevive, ${ultimo.nome} (${num(ultimo.sobrevivencia_5_anos, 1)}%).` : null,
      perguntas: ['Quantas empresas de comércio fecham antes de 5 anos?', 'Qual setor tem mais empresas sobrevivendo?', 'Uma empresa de tecnologia com até 9 funcionários dura quanto tempo?']
    },
    {
      ferramenta: 'populacao_municipio',
      titulo: 'População dos municípios',
      o_que_faz: 'População estimada mais recente de qualquer município brasileiro ou do Brasil (IBGE).',
      dado_de_hoje: populacao ? `Exemplo: o Brasil tem ${Number(populacao.dados.populacao).toLocaleString('pt-BR')} habitantes (estimativa de ${populacao.dados.ano}).` : null,
      perguntas: ['Qual a população de Anápolis?', 'Quantos habitantes tem Brasília?', 'Qual a população de Santa Rita na Paraíba?']
    }
  ];

  const linhas = ['Dados do Brasil: dados oficiais do Banco Central e do IBGE, consultados na fonte a cada pergunta.', ''];
  ferramentas.forEach((f, i) => {
    linhas.push(`${i + 1}. ${f.titulo}: ${f.o_que_faz}`);
    if (f.dado_de_hoje) linhas.push(`   ${f.dado_de_hoje}`);
    linhas.push(`   Pergunte, por exemplo: ${f.perguntas.map((p) => `"${p}"`).join(' / ')}`, '');
  });
  linhas.push('Fontes: SGS do Banco Central (séries 433, 13522, 28655, 432, 4389, 1, 24369 e 1619) e SIDRA do IBGE (tabelas 9949 e 6579). Cada resposta traz a fonte e a data do dado.');
  return { dados: { ferramentas }, texto: linhas.join('\n') };
}

module.exports = { guia };
