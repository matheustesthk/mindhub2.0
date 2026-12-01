# Módulo de Transações — MindHub 2.0

## Persistência e compatibilidade

As transações continuam armazenadas em `state.finances`, persistidas pela chave existente `mindhub_gui_data_v2`. O módulo não cria uma segunda coleção, não migra registros antigos e não altera os saldos iniciais armazenados em `mindhub_finance_accounts_v1`.

Registros antigos sem conta vinculada permanecem preservados e aparecem no histórico como "Sem conta vinculada". Eles não passam a afetar os saldos das contas automaticamente. Na edição, a exceção de conta ausente só é mantida enquanto o registro permanecer no tipo original; ao trocar entre receita e despesa, uma conta passa a ser obrigatória.

## Formatos de movimentação

- Receita: `type: "income"`, `amount` positivo, `accountId`, `date`, `title` e `category`.
- Despesa: `type: "expense"`, `amount` positivo, `accountId`, `date`, `title` e `category`.
- Transferência: `type: "transfer"`, `amount` positivo, `sourceAccountId`, `destinationAccountId` e `date`; a descrição é opcional.

Os valores são normalizados para precisão de centavos. Transferências não são somadas às receitas nem às despesas.

## Regras de saldo

O saldo de cada conta é calculado a partir do saldo inicial e das movimentações vinculadas com data igual ou posterior à data do saldo inicial e até a data de referência:

- Receita vinculada: soma o valor à conta.
- Despesa vinculada: subtrai o valor da conta.
- Transferência: subtrai da origem e soma no destino.

A data de uma nova movimentação não pode anteceder a data do saldo inicial das contas envolvidas. Transferências entre a mesma conta são rejeitadas. Edição substitui o registro original e exclusão remove o registro após confirmação; os saldos são recalculados a partir da coleção, sem operações incrementais que possam duplicar efeitos.

## Categorias iniciais

Receitas: Salário, Trabalho, Vendas, Serviços, Reembolso e Outros.

Despesas: Alimentação, Moradia, Contas, Transporte, Saúde, Educação, Compras, Lazer, Serviços e Outros.

As categorias são constantes iniciais do módulo e podem ser ampliadas posteriormente. Transferências usam a categoria própria "Transferência".
