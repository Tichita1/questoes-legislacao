# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Quem estuda para concurso público e treina por questões. Hoje, duas pessoas: uma se prepara para Procurador Municipal de Santa Luzia/MG e a outra mantém o app. O uso se divide por igual entre o celular, em sessões curtas, e o computador, em sessões longas.

## Product Purpose

Treinar questões no estilo da banca, entender cada erro com a explicação e o trecho da lei, e rever na hora certa. Dá certo quando a pessoa abre o app e sabe em segundos o que fazer, responde sem distração e volta no dia seguinte.

## Positioning

As questões são escritas a partir do texto da lei já consolidado com as alterações, e cada correção mostra o trecho que a sustenta.

## Operating Context

- Rotina: retomar o que ficou pela metade, revisar as questões do dia, fazer questões novas em blocos de 10, simulado de tempos em tempos.
- A data da prova dá o ritmo.
- Funciona sem internet e pode ser instalado na tela de início.
- Entrada pelo Google, obrigatória (decidido em 31/12/2026). Depois de entrar uma vez, funciona sem internet.

## Capabilities and Constraints

- HTML, CSS e JavaScript sem biblioteca nem etapa de montagem. Fontes e imagens, só hospedadas no próprio app.
- Telas: entrada, início, lei, questão, correção, fim do bloco, simulado, resultado, erradas, progresso, conta, comentários, mensagens e painel de quem mantém.
- 500 questões em cinco leis, em três níveis. Assunto e nível só aparecem na correção, para não dar pista.
- Vários concursos (confirmado em 31/12/2026): a pessoa escolhe em qual quer treinar. A organização passa a ser concurso, matéria e assunto, e um concurso pode ter leis e outras matérias.
- Uma lei que cai em dois concursos tem um progresso só. O simulado é separado por concurso.
- Hoje existe um único concurso. O segundo ainda não foi definido.
- O progresso já salvo não pode ser perdido.

## Brand Commitments

- Nome: Questões de Legislação. Em aberto: se o nome continua servindo quando houver outras matérias.
- Pedido do usuário: modo claro e escuro, e cores não muito fortes.
- Texto em português do Brasil, direto e sem jargão.

## Evidence on Hand

- Questões reais em `dados/*.json` e catálogo em `dados/catalogo.json`.
- Não há depoimentos nem números de aprovação. Não inventar.

## Product Principles

1. Uma sugestão clara por vez; o resto fica à mão, sem disputar atenção.
2. A leitura da questão vem antes de qualquer enfeite.
3. O erro ensina: explicação e trecho da lei sempre visíveis na correção.
4. A pessoa enxerga o próprio avanço de relance.
5. As funções ficam onde se costuma procurar.

## Accessibility & Inclusion

Contraste mínimo de 4,5:1 em textos, uso completo por teclado, texto a 200% sem rolagem lateral e nenhuma informação só por cor.
