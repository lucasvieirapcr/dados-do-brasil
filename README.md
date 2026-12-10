# Dados do Brasil

Projeto que consulta dados do Banco Central e do IBGE direto na fonte, a cada pergunta, e entrega o resultado em português. Dá para usar pelo site ou como conector MCP em agentes de IA (usei no Muse, da Meta).

Publicado em https://dados-do-brasil-ecru.vercel.app

## O que tem

- `indicador_economico`: IPCA, IPCA 12 meses, IGP-M, Selic, CDI, dólar, desemprego e salário mínimo, com histórico de até 10 anos (SGS, Banco Central).
- `inflacao_acumulada`: inflação entre dois meses e correção de valores por IPCA ou IGP-M (SGS, Banco Central).
- `sobrevivencia_empresas`: sobrevivência de 1 a 5 anos por setor e porte, com ajuste de Weibull para a mediana e projeção de 10 anos (IBGE, tabela 9949).
- `populacao_municipio`: população estimada mais recente de um município ou do Brasil (IBGE, tabela 6579).

## Como acessar

- MCP: `POST /api/mcp` (Streamable HTTP, sem sessão)
- API: `GET /api/consulta?ferramenta=inflacao_acumulada&de=2020-01&valor=1000`
- Para configurar no Muse, veja o [MUSE.md](MUSE.md)

## Rodar e testar

```
npm run local     # site e API em http://localhost:8130
npm test          # testes com as fontes simuladas, não usam internet
npm run conferir  # compara com a Calculadora do Cidadão e com o IPCA 12 meses oficial
```

O resultado da conferência está em [conferencia/RESULTADO.md](conferencia/RESULTADO.md). A correção de valores bateu com a Calculadora do Cidadão.

Deploy: `npx vercel deploy --prod`. As funções rodam em São Paulo (`gru1`).
