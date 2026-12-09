// js/modules/finance/transactions.js
// Regras de domínio para receitas, despesas e transferências.
// Os registros continuam em state.finances para preservar a persistência legada.
const FINANCE_TRANSACTION_CATEGORIES = Object.freeze({
    income: Object.freeze(['Salário', 'Trabalho', 'Vendas', 'Serviços', 'Reembolso', 'Outros']),
    expense: Object.freeze(['Alimentação', 'Moradia', 'Contas', 'Transporte', 'Saúde', 'Educação', 'Compras', 'Lazer', 'Serviços', 'Outros'])
});

function getFinanceCategories(type) {
    return FINANCE_TRANSACTION_CATEGORIES[type] || [];
}


function updateFinanceTransactionFormFields() {
    const typeField = document.getElementById('finance-transaction-type');
    if (!typeField) return;
    const type = typeField.value;
    const isTransfer = type === 'transfer';
    const categoryField = document.getElementById('finance-transaction-category-field');
    const categoryInput = document.getElementById('finance-transaction-category');
    const singleField = document.getElementById('finance-single-account-field');
    const transferField = document.getElementById('finance-transfer-accounts-field');
    const titleField = document.getElementById('finance-transaction-title');
    const titleLabel = document.getElementById('finance-transaction-title-label');
    const singleAccount = document.getElementById('finance-transaction-account');
    const singleAccountLabel = document.getElementById('finance-transaction-account-label');
    const source = document.getElementById('finance-transaction-source');
    const destination = document.getElementById('finance-transaction-destination');

    if (categoryField) categoryField.hidden = isTransfer;
    if (categoryInput) categoryInput.required = !isTransfer;
    if (singleField) singleField.hidden = isTransfer;
    if (transferField) transferField.hidden = !isTransfer;
    if (titleField) titleField.required = !isTransfer;
    if (titleLabel) titleLabel.textContent = isTransfer ? 'Descrição (opcional)' : 'Descrição *';
    const legacyUnlinkedAllowed = !isTransfer && singleAccount
        && singleAccount.dataset.allowUnlinkedType === type
        && !singleAccount.value;
    if (singleAccount) singleAccount.required = !isTransfer && !legacyUnlinkedAllowed;
    if (singleAccountLabel) {
        singleAccountLabel.textContent = legacyUnlinkedAllowed
            ? 'Conta (opcional apenas para preservar registro antigo)'
            : 'Conta *';
    }
    if (source) source.required = isTransfer;
    if (destination) destination.required = isTransfer;
}

function updateFinanceTransactionCategories() {
    const typeField = document.getElementById('finance-transaction-type');
    const category = document.getElementById('finance-transaction-category');
    if (!typeField || !category || typeField.value === 'transfer') return;
    const selected = category.value;
    category.innerHTML = getFinanceCategories(typeField.value).map(item =>
        '<option value="' + escapeHtml(item) + '">' + escapeHtml(item) + '</option>'
    ).join('');
    if (getFinanceCategories(typeField.value).includes(selected)) category.value = selected;
}

function getFinanceTransactionById(id) {
    return getFinanceTransactions().find(item => String(item.id) === String(id)) || null;
}

function createFinanceTransactionId() {
    return typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : 'transaction-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
}

function normalizeFinanceTransactionInput(input, options = {}) {
    const type = String(input?.type || '');
    if (!['income', 'expense', 'transfer'].includes(type)) {
        throw new TypeError('Selecione receita, despesa ou transferência.');
    }

    const amountCents = financeToCents(input?.amount);
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
        throw new TypeError('Informe um valor maior que zero, com até duas casas decimais.');
    }

    const date = financeNormalizeDate(String(input?.date || ''));
    if (!date) throw new TypeError('Informe uma data válida para a movimentação.');

    const title = String(input?.title || '').trim().slice(0, 100);
    if (type !== 'transfer' && !title) throw new TypeError('Informe uma descrição para a movimentação.');

    const normalized = {
        type,
        amount: financeFromCents(amountCents),
        title: title || 'Transferência entre contas',
        category: type === 'transfer'
            ? 'Transferência'
            : String(input?.category || 'Outros').trim().slice(0, 60) || 'Outros',
        date
    };

    if (type === 'income' || type === 'expense') {
        const accountId = String(input?.accountId || '');
        if (!accountId && options.allowUnlinkedType === type) return normalized;
        const account = getFinanceAccountById(accountId);
        if (!account) throw new TypeError('Selecione uma conta válida para a movimentação.');
        if (date < account.openingDate) {
            throw new TypeError('A data da movimentação não pode ser anterior ao saldo inicial da conta (' + account.openingDate + ').');
        }
        normalized.accountId = account.id;
        return normalized;
    }

    const sourceAccountId = String(input?.sourceAccountId || '');
    const destinationAccountId = String(input?.destinationAccountId || '');
    if (!sourceAccountId || !destinationAccountId) {
        throw new TypeError('Selecione as contas de origem e destino.');
    }
    if (sourceAccountId === destinationAccountId) {
        throw new TypeError('A conta de origem e a conta de destino devem ser diferentes.');
    }
    const source = getFinanceAccountById(sourceAccountId);
    const destination = getFinanceAccountById(destinationAccountId);
    if (!source || !destination) throw new TypeError('As contas selecionadas não existem mais.');
    if (date < source.openingDate || date < destination.openingDate) {
        throw new TypeError('A data da transferência não pode ser anterior à data do saldo inicial das contas envolvidas.');
    }
    normalized.sourceAccountId = source.id;
    normalized.destinationAccountId = destination.id;
    return normalized;
}

function createFinanceTransaction(input) {
    const normalized = normalizeFinanceTransactionInput(input);
    const transaction = { id: createFinanceTransactionId(), ...normalized, createdAt: new Date().toISOString() };
    const next = [...getFinanceTransactions(), transaction];
    replaceFinanceTransactions(next);
    if (!saveState()) {
        replaceFinanceTransactions(next.filter(item => item.id !== transaction.id));
        throw new Error('Não foi possível salvar a movimentação. Os dados anteriores foram preservados.');
    }
    return transaction;
}

function updateFinanceTransaction(id, input) {
    const current = getFinanceTransactionById(id);
    if (!current) throw new Error('Transação não encontrada.');
    // Só preserva a ausência de conta ao editar um registro legado sem mudar seu tipo.
    // Ao trocar receita por despesa (ou vice-versa), a conta passa a ser obrigatória.
    const allowUnlinkedType = (current.type === 'income' || current.type === 'expense') && !current.accountId
        ? current.type
        : null;
    const normalized = normalizeFinanceTransactionInput(input, { allowUnlinkedType });
    const updated = { ...current, ...normalized, id: current.id, updatedAt: new Date().toISOString() };
    delete updated.accountId;
    delete updated.sourceAccountId;
    delete updated.destinationAccountId;
    if (normalized.accountId) updated.accountId = normalized.accountId;
    if (normalized.sourceAccountId) updated.sourceAccountId = normalized.sourceAccountId;
    if (normalized.destinationAccountId) updated.destinationAccountId = normalized.destinationAccountId;

    const previous = getFinanceTransactions();
    const next = previous.map(item => item.id === current.id ? updated : item);
    replaceFinanceTransactions(next);
    if (!saveState()) {
        replaceFinanceTransactions(previous);
        throw new Error('Não foi possível salvar a alteração. Os dados anteriores foram restaurados.');
    }
    return updated;
}

function deleteFinanceTransaction(id) {
    const current = getFinanceTransactionById(id);
    if (!current) return false;
    const label = current.title || 'Transferência entre contas';
    if (!confirm('Excluir a transação "' + label + '"? O saldo das contas será recalculado automaticamente.')) return false;

    const previous = getFinanceTransactions();
    const next = previous.filter(item => item.id !== current.id);
    replaceFinanceTransactions(next);
    if (!saveState()) {
        replaceFinanceTransactions(previous);
        alert('Não foi possível excluir a transação. O registro anterior foi restaurado.');
        return false;
    }
    return true;
}
