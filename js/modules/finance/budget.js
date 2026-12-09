// js/modules/finance/budget.js
// Orçamento de referência: dados separados das movimentações e saldos das contas.
const FINANCE_BUDGET_STORAGE_KEY = 'mindhub_finance_budget_v1';
const FINANCE_BUDGET_INITIAL_DATA = {
    schemaVersion: 1,
    title: 'Meu orçamento familiar',
    income: [],
    expenses: [],
    debts: [],
    notes: ['Preencha seus valores diretamente neste navegador.', 'Este orçamento é separado das movimentações e dos saldos das contas.'],
    createdAt: new Date().toISOString()
};

function financeBudgetLoad() {
    try {
        const raw = localStorage.getItem(FINANCE_BUDGET_STORAGE_KEY);
        if (!raw) {
            const initial = JSON.parse(JSON.stringify(FINANCE_BUDGET_INITIAL_DATA));
            localStorage.setItem(FINANCE_BUDGET_STORAGE_KEY, JSON.stringify(initial));
            return initial;
        }
        const parsed = JSON.parse(raw);
        if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.income) || !Array.isArray(parsed.expenses) || !Array.isArray(parsed.debts)) {
            throw new TypeError('Estrutura de orçamento inválida.');
        }
        return parsed;
    } catch (error) {
        console.error('Não foi possível carregar o orçamento:', error);
        return null;
    }
}

function financeBudgetCentsTotal(items) {
    return items.reduce((sum, item) => sum + (Number.isSafeInteger(item.amountCents) && item.amountCents > 0 ? item.amountCents : 0), 0);
}

function financeBudgetMoney(cents) {
    return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function financeBudgetEscape(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function renderFinanceBudget() {
    const root = document.getElementById('finance-budget-content');
    if (!root) return;
    const data = financeBudgetLoad();
    if (!data) {
        root.innerHTML = '<p class="text-sm text-rose-400">Não foi possível carregar o orçamento. Os demais dados financeiros foram preservados.</p>';
        return;
    }

    const income = financeBudgetCentsTotal(data.income);
    const expenses = financeBudgetCentsTotal(data.expenses);
    const balance = income - expenses;
    const money = financeBudgetMoney;
    const renderRows = (items, empty) => items.length
        ? items.map(item => '<li class="flex justify-between gap-3 border-t border-dark-border py-2"><span class="text-gray-200">' + financeBudgetEscape(item.name) + '</span><strong class="text-gray-100">' + money(item.amountCents || 0) + '</strong></li>').join('')
        : '<li class="py-2 text-xs text-gray-500">' + empty + '</li>';

    root.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="rounded-xl bg-dark-bg/60 p-4"><p class="text-xs text-gray-400">Receitas mensais</p><p class="mt-1 text-xl font-black text-emerald-400">${money(income)}</p></div>
            <div class="rounded-xl bg-dark-bg/60 p-4"><p class="text-xs text-gray-400">Despesas mensais</p><p class="mt-1 text-xl font-black text-rose-400">${money(expenses)}</p></div>
            <div class="rounded-xl bg-dark-bg/60 p-4"><p class="text-xs text-gray-400">Saldo do orçamento</p><p class="mt-1 text-xl font-black ${balance < 0 ? 'text-rose-400' : 'text-emerald-400'}">${money(balance)}</p></div>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section class="rounded-xl border border-dark-border p-4"><h4 class="mb-2 text-sm font-bold text-white">Receitas</h4><ul>${renderRows(data.income, 'Nenhuma receita cadastrada.')}</ul></section>
            <section class="rounded-xl border border-dark-border p-4"><h4 class="mb-2 text-sm font-bold text-white">Despesas</h4><ul>${renderRows(data.expenses, 'Nenhuma despesa cadastrada.')}</ul></section>
        </div>
        <section class="rounded-xl border border-dark-border p-4"><h4 class="mb-2 text-sm font-bold text-white">Dívidas e compromissos</h4><ul>${renderRows(data.debts, 'Nenhuma dívida cadastrada.')}</ul></section>
        <p class="text-xs text-gray-400">Os dados deste orçamento ficam somente neste navegador e não alteram suas contas ou movimentações. O preenchimento e a edição serão habilitados na próxima etapa.</p>
    `;
}
