const D = require('./dados.js');
const { guia } = require('./guia.js');

const SOMENTE_LEITURA = { readOnlyHint: true, openWorldHint: true, idempotentHint: true };

const FERRAMENTAS = {
  o_que_posso_perguntar: {
    title: 'O que posso perguntar',
    description: 'Apresenta as 4 ferramentas do Dados do Brasil, com os números oficiais de hoje e exemplos de perguntas. Use logo que o conector for criado ou ativado, quando o usuário disser "oi", pedir ajuda ou perguntar o que este conector faz. Mostre o resultado ao usuário como uma lista organizada.',
    inputSchema: { type: 'object', properties: {} },
    executar: () => guia()
  },
  indicador_economico: {
    title: 'Indicador econômico oficial',
    description: 'Busca no Banco Central (SGS) o valor mais recente e a evolução de um indicador econômico brasileiro: inflação (IPCA, IPCA 12 meses, IGP-M), Selic, CDI, dólar, desemprego ou salário mínimo. Use sempre que o usuário perguntar o valor atual ou recente de um desses indicadores, em vez de responder de memória.',
    inputSchema: {
      type: 'object',
      properties: {
        indicador: { type: 'string', enum: Object.keys(D.INDICADORES), description: 'ipca (mensal), ipca_12m, igpm, selic (meta), cdi, dolar (PTAX), desemprego (PNAD) ou salario_minimo.' },
        meses: { type: 'integer', minimum: 1, maximum: 120, description: 'Quantos meses de histórico trazer. Padrão 12.' }
      },
      required: ['indicador']
    },
    executar: (a) => D.indicador({ nome: a.indicador, meses: a.meses ?? 12 })
  },
  inflacao_acumulada: {
    title: 'Inflação acumulada e correção de valores',
    description: 'Calcula a inflação acumulada (IPCA ou IGP-M) entre dois meses, com os índices oficiais mês a mês, e corrige um valor em reais pelo período. Use para perguntas como "quanto valem hoje R$ 1.000 de 2020?" ou "qual a inflação desde janeiro de 2022?".',
    inputSchema: {
      type: 'object',
      properties: {
        indice: { type: 'string', enum: ['ipca', 'igpm'], description: 'Índice de correção. Padrão ipca.' },
        de: { type: 'string', pattern: '^\\d{4}-\\d{1,2}$', description: 'Primeiro mês, no formato AAAA-MM (o mês entra no cálculo).' },
        ate: { type: 'string', pattern: '^\\d{4}-\\d{1,2}$', description: 'Último mês, no formato AAAA-MM. Padrão: último mês publicado.' },
        valor: { type: 'number', minimum: 0, description: 'Valor em reais a corrigir (opcional).' }
      },
      required: ['de']
    },
    executar: (a) => D.inflacaoAcumulada(a)
  },
  sobrevivencia_empresas: {
    title: 'Sobrevivência das empresas brasileiras',
    description: 'Mostra quantas empresas sobrevivem 1, 2, 3, 4 e 5 anos após abrir, por setor e porte, com dados do IBGE (Demografia das Empresas), e ajusta um modelo de Weibull para estimar em quantos anos metade fecha e quantas chegam a 10 anos. Sem setor, devolve o ranking de todos os setores.',
    inputSchema: {
      type: 'object',
      properties: {
        setor: { type: 'string', description: `Letra da seção CNAE ou nome do setor: ${Object.entries(D.SETORES).map(([k, v]) => `${k} = ${v}`).join('; ')}. Omita para o ranking.` },
        porte: { type: 'string', enum: ['total', '1-9', '10-49', '50+'], description: 'Faixa de empregados assalariados. Padrão total.' }
      }
    },
    executar: (a) => D.sobrevivencia({ setor: a.setor, porte: a.porte || 'total' })
  },
  populacao_municipio: {
    title: 'População de município',
    description: 'Busca a população estimada mais recente de um município brasileiro (ou do Brasil) nas estimativas oficiais do IBGE.',
    inputSchema: {
      type: 'object',
      properties: {
        municipio: { type: 'string', description: 'Nome do município, com ou sem acento, ou "Brasil".' },
        uf: { type: 'string', minLength: 2, maxLength: 2, description: 'Sigla do estado, para desempatar nomes repetidos.' }
      },
      required: ['municipio']
    },
    executar: (a) => D.populacao(a)
  }
};

async function executar(nome, argumentos = {}) {
  const f = FERRAMENTAS[nome];
  if (!f) return { ok: false, status: 404, erro: `Ferramenta desconhecida: ${nome}` };
  try {
    const r = await f.executar(argumentos || {});
    return { ok: true, status: 200, ...r };
  } catch (e) {
    if (e instanceof D.ErroEntrada) return { ok: false, status: 400, erro: e.message };
    if (e instanceof D.ErroFonte) return { ok: false, status: 502, erro: e.message };
    return { ok: false, status: 500, erro: 'Erro inesperado ao consultar os dados.' };
  }
}

const listar = () => Object.entries(FERRAMENTAS).map(([name, f]) => ({
  name, title: f.title, description: f.description, inputSchema: f.inputSchema, annotations: SOMENTE_LEITURA
}));

module.exports = { FERRAMENTAS, executar, listar };
