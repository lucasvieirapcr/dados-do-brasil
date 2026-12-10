const { serieSgs, ibge, ErroFonte } = require('./fontes.js');

const INDICADORES = {
  ipca: { codigo: 433, nome: 'IPCA no mês (inflação oficial)', unidade: '%', mensal: true, fonte: 'IBGE, série 433 do SGS/Banco Central' },
  ipca_12m: { codigo: 13522, nome: 'IPCA acumulado em 12 meses', unidade: '%', mensal: true, fonte: 'IBGE, série 13522 do SGS/Banco Central' },
  igpm: { codigo: 189, nome: 'IGP-M no mês', unidade: '%', mensal: true, fonte: 'FGV, série 189 do SGS/Banco Central' },
  selic: { codigo: 432, nome: 'Meta da taxa Selic', unidade: '% ao ano', mensal: false, fonte: 'Copom, série 432 do SGS/Banco Central' },
  cdi: { codigo: 4389, nome: 'CDI anualizado (base 252)', unidade: '% ao ano', mensal: false, fonte: 'B3, série 4389 do SGS/Banco Central' },
  dolar: { codigo: 1, nome: 'Dólar comercial (PTAX, venda)', unidade: 'R$', mensal: false, fonte: 'Banco Central, série 1 do SGS' },
  desemprego: { codigo: 24369, nome: 'Taxa de desocupação (PNAD Contínua, trimestre móvel)', unidade: '%', mensal: true, fonte: 'IBGE, série 24369 do SGS/Banco Central' },
  salario_minimo: { codigo: 1619, nome: 'Salário mínimo', unidade: 'R$', mensal: true, fonte: 'série 1619 do SGS/Banco Central' }
};

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const iso = (d) => d.toISOString().slice(0, 10);
const mesAno = (d) => `${MESES[d.getUTCMonth()]}/${d.getUTCFullYear()}`;
const diaMesAno = (d) => d.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
const numero = (v, casas = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
const formatarValor = (v, unidade) => (unidade === 'R$' ? `R$ ${numero(v, v < 100 ? 4 : 2)}` : `${numero(v)}${unidade.startsWith('%') ? unidade.replace(/^%/, '%') : ' ' + unidade}`);
const semAcento = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

class ErroEntrada extends Error {}

function hoje() {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function lerMes(texto, campo) {
  const m = /^(\d{4})-(\d{1,2})$/.exec(String(texto || '').trim());
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) throw new ErroEntrada(`"${campo}" deve estar no formato AAAA-MM, por exemplo 2020-01.`);
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1));
}

async function indicador({ nome, meses = 12 } = {}) {
  const ind = INDICADORES[nome];
  if (!ind) throw new ErroEntrada(`Indicador desconhecido. Use um destes: ${Object.keys(INDICADORES).join(', ')}.`);
  const n = Math.round(Number(meses));
  if (!Number.isFinite(n) || n < 1 || n > 120) throw new ErroEntrada('"meses" deve ficar entre 1 e 120.');

  const fim = hoje();
  const inicio = new Date(Date.UTC(fim.getUTCFullYear(), fim.getUTCMonth() - n - (ind.mensal ? 2 : 0), fim.getUTCDate()));
  let serie = await serieSgs(ind.codigo, inicio, fim);
  if (!serie.length) throw new ErroFonte('O Banco Central não devolveu dados para esse período.', 'O Banco Central');
  if (ind.mensal) serie = serie.slice(-n);

  const fmtData = ind.mensal ? mesAno : diaMesAno;
  const ultimo = serie[serie.length - 1];
  const primeiro = serie[0];
  const minimo = serie.reduce((a, b) => (b.valor < a.valor ? b : a));
  const maximo = serie.reduce((a, b) => (b.valor > a.valor ? b : a));

  const dados = {
    indicador: nome,
    nome: ind.nome,
    unidade: ind.unidade,
    fonte: ind.fonte,
    codigo_sgs: ind.codigo,
    ultimo: { data: iso(ultimo.data), valor: ultimo.valor },
    minimo: { data: iso(minimo.data), valor: minimo.valor },
    maximo: { data: iso(maximo.data), valor: maximo.valor },
    serie: serie.map((p) => ({ data: iso(p.data), valor: p.valor }))
  };

  const linhas = [
    `${ind.nome}: ${formatarValor(ultimo.valor, ind.unidade)} (${fmtData(ultimo.data)}).`,
    `No período de ${fmtData(primeiro.data)} a ${fmtData(ultimo.data)}, o menor valor foi ${formatarValor(minimo.valor, ind.unidade)} (${fmtData(minimo.data)}) e o maior, ${formatarValor(maximo.valor, ind.unidade)} (${fmtData(maximo.data)}).`
  ];
  if (ind.unidade === 'R$' && primeiro.valor > 0) {
    const variacao = (ultimo.valor / primeiro.valor - 1) * 100;
    linhas.push(`Variação no período: ${variacao >= 0 ? '+' : ''}${numero(variacao)}%.`);
  }
  if (ind.mensal && ind.unidade === '%' && nome !== 'desemprego' && nome !== 'ipca_12m') {
    const acumulado = (serie.reduce((f, p) => f * (1 + p.valor / 100), 1) - 1) * 100;
    linhas.push(`Acumulado nos ${serie.length} meses: ${numero(acumulado)}%.`);
  }
  linhas.push(`Fonte: ${ind.fonte}.`);
  return { dados, texto: linhas.join('\n') };
}

async function inflacaoAcumulada({ indice = 'ipca', de, ate, valor } = {}) {
  if (!['ipca', 'igpm'].includes(indice)) throw new ErroEntrada('"indice" deve ser ipca ou igpm.');
  const ind = indice === 'igpm'
    ? { codigo: 28655, fonte: 'FGV, série 28655 do SGS/Banco Central (IGP-M com todas as casas decimais, a mesma da Calculadora do Cidadão)' }
    : INDICADORES.ipca;
  const inicio = lerMes(de, 'de');
  const pedidoFim = ate ? lerMes(ate, 'ate') : hoje();
  if (pedidoFim < inicio) throw new ErroEntrada('"ate" deve ser igual ou posterior a "de".');
  if (inicio.getUTCFullYear() < 1995) throw new ErroEntrada('Use datas a partir de 1995 (depois do Plano Real).');
  const quantia = valor === undefined || valor === null || valor === '' ? null : Number(valor);
  if (quantia !== null && (!Number.isFinite(quantia) || quantia < 0)) throw new ErroEntrada('"valor" deve ser um número positivo.');

  const fimBusca = new Date(Date.UTC(pedidoFim.getUTCFullYear(), pedidoFim.getUTCMonth() + 1, 0));
  const serie = await serieSgs(ind.codigo, inicio, fimBusca);
  if (!serie.length) throw new ErroFonte(`Ainda não há ${indice.toUpperCase()} publicado para esse período.`, 'O Banco Central');

  const fator = serie.reduce((f, p) => f * (1 + p.valor / 100), 1);
  const percentual = (fator - 1) * 100;
  const ultimo = serie[serie.length - 1].data;
  const avisos = [];
  if (ate && (ultimo.getUTCFullYear() < pedidoFim.getUTCFullYear() || ultimo.getUTCMonth() < pedidoFim.getUTCMonth())) {
    avisos.push(`O ${indice.toUpperCase()} só foi publicado até ${mesAno(ultimo)}; o cálculo vai até esse mês.`);
  }

  const dados = {
    indice,
    de: iso(serie[0].data).slice(0, 7),
    ate: iso(ultimo).slice(0, 7),
    meses: serie.length,
    fator: Number(fator.toFixed(8)),
    percentual: Number(percentual.toFixed(4)),
    valor_original: quantia,
    valor_corrigido: quantia === null ? null : Number((quantia * fator).toFixed(2)),
    avisos,
    fonte: ind.fonte
  };
  const linhas = [`${indice === 'ipca' ? 'IPCA' : 'IGP-M'} acumulado de ${mesAno(serie[0].data)} a ${mesAno(ultimo)} (${serie.length} meses): ${numero(percentual)}%.`];
  if (quantia !== null) linhas.push(`R$ ${numero(quantia)} corrigidos pelo período viram R$ ${numero(dados.valor_corrigido)}.`);
  linhas.push(...avisos, `Cálculo: produto de (1 + variação mensal) de cada mês, inclusive o primeiro e o último. Fonte: ${ind.fonte}.`);
  return { dados, texto: linhas.join('\n') };
}

const SETORES = {
  Total: 'Todos os setores', A: 'Agropecuária', B: 'Indústrias extrativas', C: 'Indústria de transformação',
  D: 'Eletricidade e gás', E: 'Água, esgoto e resíduos', F: 'Construção', G: 'Comércio',
  H: 'Transporte e armazenagem', I: 'Alojamento e alimentação', J: 'Informação e comunicação',
  K: 'Finanças e seguros', L: 'Atividades imobiliárias', M: 'Serviços profissionais e técnicos',
  N: 'Serviços administrativos', O: 'Administração pública', P: 'Educação', Q: 'Saúde e serviços sociais',
  R: 'Artes, cultura e esporte', S: 'Outros serviços', T: 'Serviços domésticos', U: 'Organismos internacionais'
};
const SINONIMOS = {
  J: ['tecnologia', 'software', 'informatica', 'ti ', 'startup', 'telecom'],
  I: ['restaurante', 'bar', 'lanchonete', 'hotel', 'pousada', 'alimentacao'],
  G: ['loja', 'varejo', 'atacado', 'comercio', 'mercado'],
  F: ['construtora', 'obra', 'engenharia civil'],
  Q: ['clinica', 'saude', 'hospital', 'consultorio'],
  P: ['escola', 'curso', 'educacao', 'faculdade'],
  M: ['contabilidade', 'advocacia', 'consultoria', 'escritorio', 'arquitetura'],
  C: ['industria', 'fabrica', 'manufatura'],
  H: ['transporte', 'logistica', 'transportadora'],
  A: ['agro', 'fazenda', 'agricultura', 'pecuaria']
};
const PORTES = { 'Total': 'total', '1 a 9 pessoas': '1-9', '10 a 49 pessoas': '10-49', '50 ou mais pessoas': '50+' };
const ROTULO_PORTE = { total: 'todos os portes', '1-9': '1 a 9 empregados', '10-49': '10 a 49 empregados', '50+': '50 ou mais empregados' };
const VARIAVEIS = { 13234: 'nascimentos', 13235: 's1', 13236: 's2', 13237: 's3', 13238: 's4', 13239: 's5' };
const URL_9949 = 'v3/agregados/9949/periodos/all/variaveis/13234%7C13235%7C13236%7C13237%7C13238%7C13239?localidades=N1%5Ball%5D&classificacao=12762%5Ball%5D%7C370%5Ball%5D';

async function tabelaSobrevivencia() {
  const bruto = await ibge(URL_9949);
  const linhas = new Map();
  for (const v of bruto) {
    const campo = VARIAVEIS[v.id];
    for (const r of v.resultados) {
      const setorNome = Object.values(r.classificacoes.find((c) => c.id === '12762').categoria)[0];
      const porteNome = Object.values(r.classificacoes.find((c) => c.id === '370').categoria)[0];
      const setor = setorNome === 'Total' ? 'Total' : setorNome.split(' ')[0];
      const porte = PORTES[porteNome];
      for (const [coorte, valor] of Object.entries(r.series[0].serie)) {
        const chave = `${setor}|${porte}|${coorte}`;
        if (!linhas.has(chave)) linhas.set(chave, { setor, porte, coorte: Number(coorte) });
        const n = Number(valor);
        linhas.get(chave)[campo] = Number.isFinite(n) ? n : null;
      }
    }
  }
  return [...linhas.values()];
}

function ajustarWeibull(taxas) {
  const pontos = taxas.map((s, i) => ({ t: i + 1, s })).filter((p) => p.s !== null && p.s > 0 && p.s < 100);
  if (pontos.length < 3) return null;
  const x = pontos.map((p) => Math.log(p.t));
  const y = pontos.map((p) => Math.log(-Math.log(p.s / 100)));
  const mx = x.reduce((a, b) => a + b, 0) / x.length;
  const my = y.reduce((a, b) => a + b, 0) / y.length;
  const sxy = x.reduce((a, xi, i) => a + (xi - mx) * (y[i] - my), 0);
  const sxx = x.reduce((a, xi) => a + (xi - mx) ** 2, 0);
  const k = sxy / sxx;
  const b = my - k * mx;
  const lambda = Math.exp(-b / k);
  const syy = y.reduce((a, yi) => a + (yi - my) ** 2, 0);
  const r2 = syy > 0 ? (sxy * sxy) / (sxx * syy) : 1;
  const prever = (t) => 100 * Math.exp(-((t / lambda) ** k));
  return { k, lambda, r2, mediana: lambda * Math.log(2) ** (1 / k), prever };
}

function encontrarSetor(texto) {
  if (texto === undefined || texto === null || texto === '') return null;
  const t = String(texto).trim();
  if (SETORES[t.toUpperCase()]) return t.toUpperCase();
  if (/^(total|todos)/i.test(t)) return 'Total';
  const alvo = semAcento(t);
  const frase = ` ${alvo.replace(/[^a-z0-9]+/g, ' ')} `;
  const sinonimo = Object.entries(SINONIMOS).find(([, palavras]) => palavras.some((p) => frase.includes(` ${p.trim()} `)));
  if (sinonimo) return sinonimo[0];
  const achado = Object.entries(SETORES).find(([, nome]) => semAcento(nome).includes(alvo) || alvo.includes(semAcento(nome)));
  if (!achado) throw new ErroEntrada(`Setor não encontrado. Use a letra da CNAE ou um destes nomes: ${Object.values(SETORES).join(', ')}.`);
  return achado[0];
}

async function sobrevivencia({ setor, porte = 'total' } = {}) {
  if (!ROTULO_PORTE[porte]) throw new ErroEntrada('"porte" deve ser total, 1-9, 10-49 ou 50+.');
  const codigo = encontrarSetor(setor);
  const tabela = await tabelaSobrevivencia();
  const completa = (l) => l.s5 !== null && l.s5 !== undefined;
  const coorte = Math.max(...tabela.filter(completa).map((l) => l.coorte));
  const recente = Math.max(...tabela.map((l) => l.coorte));

  if (codigo === null) {
    const ranking = tabela
      .filter((l) => l.porte === porte && l.coorte === coorte && l.setor !== 'Total' && completa(l))
      .map((l) => ({ setor: l.setor, nome: SETORES[l.setor], sobrevivencia_5_anos: Number(l.s5.toFixed(1)) }))
      .sort((a, b) => b.sobrevivencia_5_anos - a.sobrevivencia_5_anos);
    const total = tabela.find((l) => l.setor === 'Total' && l.porte === porte && l.coorte === coorte);
    const linhas = [
      `Empresas empregadoras abertas em ${coorte} (${ROTULO_PORTE[porte]}): ${numero(total.s5, 1)}% ainda funcionavam 5 anos depois.`,
      'Por setor, do maior para o menor:',
      ...ranking.map((r) => `- ${r.nome}: ${numero(r.sobrevivencia_5_anos, 1)}%`),
      'Fonte: IBGE, Demografia das Empresas, tabela 9949 do SIDRA. Considera só empresas com empregado assalariado.'
    ];
    return { dados: { coorte, porte, total_5_anos: total.s5, ranking }, texto: linhas.join('\n') };
  }

  const linha = tabela.find((l) => l.setor === codigo && l.porte === porte && l.coorte === coorte);
  const maisRecente = tabela.find((l) => l.setor === codigo && l.porte === porte && l.coorte === recente);
  if (!linha) throw new ErroFonte('O IBGE não tem dados para esse setor e porte.', 'O IBGE');
  const taxas = [linha.s1, linha.s2, linha.s3, linha.s4, linha.s5];
  const modelo = ajustarWeibull(taxas);

  const dados = {
    setor: codigo,
    nome: SETORES[codigo],
    porte,
    coorte,
    nascimentos: linha.nascimentos,
    sobrevivencia: taxas.map((s, i) => ({ anos: i + 1, percentual: s === null ? null : Number(s.toFixed(2)) })),
    sobrevivencia_1_ano_mais_recente: maisRecente && maisRecente.s1 !== null ? { coorte: recente, percentual: Number(maisRecente.s1.toFixed(2)) } : null,
    modelo_weibull: modelo && {
      k: Number(modelo.k.toFixed(4)),
      lambda: Number(modelo.lambda.toFixed(4)),
      r2: Number(modelo.r2.toFixed(4)),
      mediana_anos: Number(modelo.mediana.toFixed(1)),
      previsao_10_anos: Number(modelo.prever(10).toFixed(1))
    },
    fonte: 'IBGE, Demografia das Empresas e Estatísticas de Empreendedorismo, tabela 9949 do SIDRA'
  };

  const linhas = [
    `${SETORES[codigo]} (${ROTULO_PORTE[porte]}): das ${Number(linha.nascimentos).toLocaleString('pt-BR')} empresas empregadoras abertas em ${coorte}, ${numero(linha.s1, 1)}% sobreviveram ao 1º ano, ${numero(linha.s3, 1)}% ao 3º e ${numero(linha.s5, 1)}% ao 5º.`
  ];
  if (modelo) {
    linhas.push(`Modelo de Weibull ajustado a essas taxas (R² = ${numero(modelo.r2, 3)}): metade das empresas fecha em cerca de ${numero(modelo.mediana, 1)} anos, e a projeção é de ${numero(modelo.prever(10), 1)}% ainda abertas após 10 anos.`);
    linhas.push(modelo.k < 1
      ? 'O formato da curva (k < 1) mostra que o risco de fechar é maior nos primeiros anos e diminui com o tempo.'
      : 'O formato da curva (k ≥ 1) mostra que o risco de fechar não diminui com o tempo.');
  }
  if (dados.sobrevivencia_1_ano_mais_recente) linhas.push(`Dado mais recente: ${numero(dados.sobrevivencia_1_ano_mais_recente.percentual, 1)}% das abertas em ${recente} sobreviveram ao 1º ano.`);
  linhas.push(`Fonte: ${dados.fonte}. Considera só empresas com empregado assalariado; a projeção de 10 anos é um modelo, não um dado do IBGE.`);
  return { dados, texto: linhas.join('\n') };
}

async function municipios() {
  const lista = await ibge('v1/localidades/municipios?view=nivelado');
  return lista.map((m) => ({ id: m['municipio-id'], nome: m['municipio-nome'], uf: m['UF-sigla'] }));
}

async function populacao({ municipio, uf } = {}) {
  if (!municipio) throw new ErroEntrada('Informe o "municipio".');
  const alvo = semAcento(municipio);
  let id;
  let rotulo;
  if (alvo === 'brasil') {
    id = null;
    rotulo = 'Brasil';
  } else {
    const lista = await municipios();
    let achados = lista.filter((m) => semAcento(m.nome) === alvo);
    if (!achados.length) achados = lista.filter((m) => semAcento(m.nome).includes(alvo));
    if (uf) achados = achados.filter((m) => m.uf === String(uf).toUpperCase());
    if (!achados.length) throw new ErroEntrada(`Município "${municipio}" não encontrado${uf ? ' em ' + uf : ''}.`);
    if (achados.length > 1) {
      throw new ErroEntrada(`Há mais de um município com esse nome: ${achados.slice(0, 10).map((m) => `${m.nome}/${m.uf}`).join(', ')}. Informe também a "uf".`);
    }
    id = achados[0].id;
    rotulo = `${achados[0].nome}/${achados[0].uf}`;
  }
  const local = id ? `N6%5B${id}%5D` : 'N1%5Ball%5D';
  const bruto = await ibge(`v3/agregados/6579/periodos/-1/variaveis/9324?localidades=${local}`);
  const serie = bruto[0].resultados[0].series[0].serie;
  const [ano, valor] = Object.entries(serie)[0];
  const dados = { local: rotulo, codigo_ibge: id, ano: Number(ano), populacao: Number(valor), fonte: 'IBGE, Estimativas da População, tabela 6579 do SIDRA' };
  return { dados, texto: `População estimada de ${rotulo} em ${ano}: ${Number(valor).toLocaleString('pt-BR')} habitantes.\nFonte: ${dados.fonte}.` };
}

module.exports = { INDICADORES, SETORES, indicador, inflacaoAcumulada, sobrevivencia, populacao, ajustarWeibull, ErroEntrada, ErroFonte };
