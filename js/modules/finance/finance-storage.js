// js/modules/finance/finance-storage.js
// Camada de compatibilidade: o armazenamento continua no estado global do MindHub.
// Não cria nova chave e não transforma registros legados automaticamente.
const FINANCE_STORAGE_CONTRACT = Object.freeze({
    storageKey: 'mindhub_gui_data_v2',
    statePath: 'state.finances',
    legacyTypes: Object.freeze(['income', 'expense']),
    supportedTypes: Object.freeze(['income', 'expense', 'transfer']),
    schemaVersion: 1
});

function getFinanceTransactions() {
    return Array.isArray(state?.finances) ? state.finances : [];
}

function appendFinanceTransaction(transaction) {
    if (!transaction || typeof transaction !== 'object') {
        throw new TypeError('A movimentação financeira deve ser um objeto.');
    }
    if (!Array.isArray(state.finances)) state.finances = [];
    state.finances.push(transaction);
    return transaction;
}

function replaceFinanceTransactions(transactions) {
    if (!Array.isArray(transactions)) {
        throw new TypeError('A lista de movimentações deve ser um array.');
    }
    state.finances = transactions;
    return state.finances;
}
