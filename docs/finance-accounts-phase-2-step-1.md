# Fase 2 — Etapa 1: Contas e Saldos

## Persistência
- Contas são salvas separadamente em `mindhub_finance_accounts_v1`.
- O estado legado `mindhub_gui_data_v2` e a coleção `state.finances` não passam por migração.
- Transações antigas não recebem `accountId` automaticamente.
- Transações novas podem ter `accountId` opcional; sem seleção, o campo não é gravado.

## Modelo de conta
Cada registro contém `id`, `name`, `type`, `openingBalanceCents`, `openingDate` e `color`. Tipos: `wallet`, `checking`, `savings` e `other`.

## Regra do saldo
O saldo é calculado em centavos inteiros: saldo inicial + receitas vinculadas − despesas vinculadas. Só entram lançamentos de tipo `income` ou `expense` cuja data seja igual ou posterior à data do saldo inicial e não posterior à data de referência. Tipos como `transfer`, empréstimos ou tipos desconhecidos não entram no cálculo.

## Exclusão
Excluir uma conta não apaga transações. Os registros que apontavam para ela permanecem no histórico com o mesmo `accountId`; não são atribuídos a outra conta.

## Limites
Esta etapa não implementa transferências entre contas, cartões, parcelamentos, empréstimos/dívidas, orçamentos, relatórios patrimoniais, importação de extratos, sincronização em nuvem ou autenticação.
