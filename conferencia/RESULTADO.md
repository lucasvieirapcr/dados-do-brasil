# Conferência com as ferramentas oficiais

Data: 09/12/2026. Para repetir: `npm run conferir`.

## Correção de valores x Calculadora do Cidadão (Banco Central)

| Índice | Período | Valor | Este projeto | Calculadora do Cidadão |
|---|---|---|---|---|
| IPCA | jan/2020 a out/2026 | R$ 1.000,00 | R$ 1.448,54 | R$ 1.448,54 |
| IPCA | jul/2015 a dez/2024 | R$ 2.500,00 | R$ 4.118,24 | R$ 4.118,24 |
| IPCA | jan/1995 a dez/2005 | R$ 100,00 | R$ 249,44 | R$ 249,44 |
| IGP-M | jan/2020 a out/2026 | R$ 1.000,00 | R$ 1.638,63 | R$ 1.638,63 |
| IGP-M | mar/2010 a ago/2019 | R$ 5.000,00 | R$ 8.940,32 | R$ 8.940,32 |

Os fatores de correção diferem a partir da 8ª casa decimal.

A primeira versão usava para o IGP-M a série 189, que tem só duas casas decimais, e ficava até 0,03% acima da Calculadora do Cidadão. A conferência mostrou isso e o projeto passou a usar a série 28655, a mesma da calculadora oficial.

## IPCA de 12 meses

O IPCA acumulado em 12 meses foi calculado a partir das variações mensais (série 433) e comparado com a série oficial de 12 meses do IBGE (13522). Os 24 meses conferidos ficaram iguais, com tolerância de 0,01 ponto para arredondamento.

## Modelo de Weibull x relatório em R

O ajuste em JavaScript foi comparado com o do relatório `relatorio-sobrevivencia-empresas`, escrito em R. Os resultados são idênticos:

| Setor | k | λ | R² | Mediana | 10 anos |
|---|---|---|---|---|---|
| Todos | 0,8045 | 4,8208 | 0,9936 | 3,06 anos | 16,55% |
| Comércio | 0,8202 | 4,7478 | 0,9912 | 3,04 anos | 15,85% |
| Informação e comunicação | 0,7749 | 6,2221 | 0,9977 | 3,88 anos | 23,59% |
