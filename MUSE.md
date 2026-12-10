# Usar o Dados do Brasil dentro do Muse

- Site: https://dados-do-brasil-ecru.vercel.app
- Servidor MCP: https://dados-do-brasil-ecru.vercel.app/api/mcp
- API simples: https://dados-do-brasil-ecru.vercel.app/api/consulta

Não precisa de chave nem de login, e nada é guardado.

## 1. Criar o conector

Cole no chat do Muse:

```
Crie um conector personalizado chamado "Dados do Brasil" para o servidor MCP remoto
https://dados-do-brasil-ecru.vercel.app/api/mcp
Ele usa Streamable HTTP (só POST, sem sessão) e não precisa de autenticação.
Salve como skill para eu usar nas próximas conversas.
Depois de criar, use a ferramenta o_que_posso_perguntar e me mostre o que posso perguntar.
```

Se o Muse não aceitar o MCP, use a API simples:

```
Crie um conector personalizado chamado "Dados do Brasil" que chama
GET https://dados-do-brasil-ecru.vercel.app/api/consulta
Abra esse endereço sem parâmetros para ver as ferramentas e os parâmetros aceitos.
A resposta traz o campo "texto" com o resumo em português.
```

O Muse deve responder com as 4 ferramentas (indicadores, correção de valores, sobrevivência de empresas e população), os números oficiais de hoje e exemplos de perguntas. Em uma conversa nova, basta dizer "o que posso perguntar ao Dados do Brasil?".

## 2. Perguntas de teste

- Quanto valem hoje R$ 1.000 de janeiro de 2020? (resposta esperada: R$ 1.448,54 pelo IPCA até out/2026)
- Qual a inflação dos últimos 12 meses?
- Quantas empresas de comércio fecham antes de 5 anos?
- Qual setor tem mais empresas sobrevivendo depois de 5 anos?
- Como o dólar se comportou no último ano?
- Qual a população de Anápolis?

## 3. Teste antes e depois

Para o post, vale fazer a mesma pergunta ao Muse sem o conector e depois com ele. Por exemplo: "Quanto valem hoje R$ 1.000 de janeiro de 2020 pelo IPCA?". Compare as duas respostas com a Calculadora do Cidadão do Banco Central.
