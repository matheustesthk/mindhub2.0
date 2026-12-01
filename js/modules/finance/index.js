// js/modules/finance/index.js
// Ponto de entrada da nova arquitetura financeira.
// A interface legada continua ativa durante a fase de preparação.
function initializeFinanceModule() {
    if (!Array.isArray(state.finances)) {
        console.warn('state.finances não está disponível; mantendo coleção vazia em memória.');
        state.finances = [];
    }
    return getFinanceTransactions();
}
