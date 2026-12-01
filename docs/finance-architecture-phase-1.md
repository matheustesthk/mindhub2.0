# Arquitetura da Gestão Financeira — Fase 1

## Estado atual analisado

O MindHub é uma aplicação estática com scripts clássicos carregados em ordem no `index.html`.
O estado completo é persistido por `js/state.js` na chave `mindhub_gui_data_v2`.
As movimentações legadas ficam em `state.finances` e têm os campos `id`, `title`, `amount`, `type` (`income` ou `expense`), `category` e `date`.

O dashboard geral e a tela financeira leem diretamente essa coleção. A criação ocorre em
`js/modules/modal.js`; a atualização de telas ocorre por `refreshUI()` em `js/app.js`.
A navegação chama `refreshUI()` após cada troca de aba.

## Decisões desta fase

- Manter `mindhub_gui_data_v2` como única chave persistida.
- Manter `state.finances` como fonte de verdade e preservar o formato legado.
- Não executar migração destrutiva, normalização em massa ou conversão automática de valores.
- Introduzir funções de acesso ao repositório financeiro sem alterar o contrato existente.
- Manter scripts clássicos para respeitar a ordem de carregamento e o escopo global atual.
- Usar centavos como representação interna nos novos cálculos, sem regravar os números legados.
- Reservar os novos domínios (contas, cartões, dívidas, orçamento, planejamento e relatórios) para fases posteriores.

## Estrutura inicial

- `index.js`: inicialização/coordenação financeira.
- `finance-storage.js`: acesso compatível à coleção atual.
- `finance-utils.js`: conversão monetária, formatação e validação de datas.

Os próximos módulos devem ser adicionados somente quando houver implementação funcional concreta.
A estrutura não cria arquivos vazios para funcionalidades futuras.

## Compatibilidade e preservação

A Fase 1 não muda `loadState()`, `saveState()`, `defaultState`, backup ou restauração.
Nenhuma chave LocalStorage é removida ou renomeada. Os demais campos do objeto principal permanecem
sob responsabilidade do mecanismo atual de persistência. Não se toca no armazenamento da Minha Garagem,
que opera em seu próprio contexto.

O contrato legado continua sendo aceito. Transferências e entidades mais complexas não são
introduzidas até existir uma modelagem e uma migração testável, com backup recuperável.

## Integração e cache

Os scripts da nova camada devem ser carregados depois de `state.js` e antes dos módulos que a utilizam.
O Service Worker deve incluir os novos caminhos no app shell e receber uma nova versão de cache
para impedir que clientes mantenham arquivos antigos em cache.

## Limitações conscientes

Esta fase prepara a arquitetura, mas não implementa telas ou operações de contas, cartões, parcelas,
dívidas, orçamento, patrimônio ou relatórios. A representação monetária em centavos está disponível
como utilitário, mas o formato persistido legado permanece decimal para evitar incompatibilidade.
