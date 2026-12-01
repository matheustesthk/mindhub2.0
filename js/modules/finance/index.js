// js/modules/finance/index.js
// Ponto de entrada da nova arquitetura financeira.
// Chamado uma única vez pelo ciclo principal da aplicação.
let financeModuleInitialized = false;

function initializeFinanceModule() {
    if (financeModuleInitialized) return getFinanceTransactions();

    // state.js carrega antes deste módulo. Não substituímos uma coleção válida.
    if (!Array.isArray(state.finances)) state.finances = [];

    financeModuleInitialized = true;
    return getFinanceTransactions();
}
