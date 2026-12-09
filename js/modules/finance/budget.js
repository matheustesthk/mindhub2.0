// js/modules/finance/budget.js
// Diagnóstico e orçamento de referência: separado das movimentações e dos saldos das contas.
const FINANCE_BUDGET_STORAGE_KEY = 'mindhub_finance_budget_v1';
const FINANCE_BUDGET_INITIAL_DATA = {
    schemaVersion: 1,
    title: 'Diagnóstico financeiro inicial',
    income: [
        { id: 'salary', name: 'Salário líquido', amountCents: 225558, cadence: 'Mensal' },
        { id: 'inss', name: 'Benefício INSS', amountCents: 112740, cadence: 'Mensal' },
        { id: 'rent', name: 'Aluguel recebido', amountCents: 150000, cadence: 'Mensal' }
    ],
    expenses: [
        { id: 'food', name: 'Alimentação', category: 'Alimentação', amountCents: 125000, status: 'Referência' },
        { id: 'water-gas', name: 'Água e gás', category: 'Contas', amountCents: 17250, status: 'Referência' },
        { id: 'internet-phone', name: 'Internet e telefone', category: 'Contas', amountCents: 19667, status: 'Referência' },
        { id: 'condo', name: 'Condomínio', category: 'Moradia', amountCents: 27800, status: 'Referência' },
        { id: 'fuel', name: 'Combustível', category: 'Transporte', amountCents: 56772, status: 'Referência' },
        { id: 'oil', name: 'Óleo', category: 'Transporte', amountCents: 15000, status: 'Referência' },
        { id: 'health', name: 'Saúde', category: 'Saúde', amountCents: 4000, status: 'Referência' },
        { id: 'pharmacy', name: 'Farmácia', category: 'Saúde', amountCents: 7000, status: 'Referência' },
        { id: 'hygiene', name: 'Higiene', category: 'Compras', amountCents: 15000, status: 'Referência' },
        { id: 'cleaning', name: 'Limpeza', category: 'Compras', amountCents: 10000, status: 'Referência' },
        { id: 'children-clothes', name: 'Roupas e crianças', category: 'Família', amountCents: 50000, status: 'Referência' },
        { id: 'school', name: 'Material escolar', category: 'Educação', amountCents: 3150, status: 'Referência' },
        { id: 'hair', name: 'Cabelo', category: 'Cuidados pessoais', amountCents: 5000, status: 'Referência' },
        { id: 'subscriptions', name: 'Assinaturas (Netflix e Crunchyroll)', category: 'Serviços', amountCents: 3750, status: 'Pausa pretendida; confirmar cancelamento' },
        { id: 'caixa-financing', name: 'Financiamento Caixa', category: 'Compromissos financeiros', amountCents: 93400, status: 'Referência' },
        { id: 'house-entry', name: 'Entrada da casa', category: 'Compromissos financeiros', amountCents: 42744, status: 'Referência' },
        { id: 'marcos-installment', name: 'Empréstimo Marcos', category: 'Dívidas pessoais', amountCents: 41670, status: 'Referência' }
    ],
    debts: [
        { id: 'negative-debts', name: 'Total de dívidas negativadas', amountCents: 2125437, detail: 'Total informado anteriormente; composição não discriminada.' },
        { id: 'itau', name: 'Empréstimo Itaú', amountCents: null, installmentCents: 30944, detail: 'Parcela registrada anteriormente; saldo devedor não informado.' },
        { id: 'marcos', name: 'Empréstimo com Marcos Junior', amountCents: 250000, installmentCents: 41670, detail: 'Valor original informado: R$ 2.500,00 em 6 parcelas. Situação histórica; não somar ao total negativado.' },
        { id: 'pan', name: 'Banco Pan', amountCents: null, installmentCents: null, detail: 'Pendência registrada; valor não informado.' }
    ],
    notes: [
        'Reserva financeira registrada: R$ 0,00.',
        'Rendas extras eventuais não entram na receita fixa.',
        'Os valores são dados do diagnóstico anterior e ainda não foram conciliados com extratos.',
        'Não converter este orçamento em movimentações pagas nem alterar saldos das contas.',
        'A decisão de pausar assinaturas foi registrada como intenção; a economia só deve ser aplicada após confirmação do cancelamento.'
    ],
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
        console.error('Não foi possível carregar o diagnóstico financeiro:', error);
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
        root.innerHTML = '<p class="text-sm text-rose-400">Não foi possível carregar o diagnóstico. Os demais dados financeiros foram preservados.</p>';
        return;
    }

    const income = financeBudgetCentsTotal(data.income);
    const expenses = financeBudgetCentsTotal(data.expenses);
    const deficit = expenses - income;
    const money = financeBudgetMoney;
    const rows = data.expenses.map(item => `
        <tr class="border-t border-dark-border">
            <td class="py-2 pr-3 text-gray-200">${financeBudgetEscape(item.name)}<span class="block text-[10px] text-gray-500">${financeBudgetEscape(item.category)}</span></td>
            <td class="py-2 text-right font-semibold text-gray-100 whitespace-nowrap">${money(item.amountCents)}</td>
            <td class="py-2 pl-3 text-right text-[10px] text-gray-400">${financeBudgetEscape(item.status)}</td>
        </tr>`).join('');
    const incomeRows = data.income.map(item => `
        <tr class="border-t border-dark-border"><td class="py-2 text-gray-200">${financeBudgetEscape(item.name)}</td><td class="py-2 text-right font-semibold text-gray-100">${money(item.amountCents)}</td></tr>`).join('');
    const debtRows = data.debts.map(item => `
        <article class="rounded-xl border border-dark-border p-3">
            <div class="flex items-start justify-between gap-3"><strong class="text-sm text-gray-100">${financeBudgetEscape(item.name)}</strong><span class="text-sm font-bold text-gray-100 text-right">${item.amountCents === null ? 'Não informado' : money(item.amountCents)}</span></div>
            ${item.installmentCents === null ? '' : '<p class="mt-1 text-xs text-gray-400">Parcela registrada: ' + money(item.installmentCents) + '</p>'}
            <p class="mt-1 text-xs text-gray-500">${financeBudgetEscape(item.detail)}</p>
        </article>`).join('');

    root.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="rounded-xl bg-dark-bg/60 p-4"><p class="text-xs text-gray-400">Receitas mensais</p><p class="mt-1 text-xl font-black text-emerald-400">${money(income)}</p></div>
            <div class="rounded-xl bg-dark-bg/60 p-4"><p class="text-xs text-gray-400">Despesas mensais</p><p class="mt-1 text-xl font-black text-rose-400">${money(expenses)}</p></div>
            <div class="rounded-xl bg-dark-bg/60 p-4"><p class="text-xs text-gray-400">Déficit mensal</p><p class="mt-1 text-xl font-black ${deficit > 0 ? 'text-rose-400' : 'text-emerald-400'}">${money(deficit)}</p></div>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-xs text-gray-400">Diagnóstico inicial • valores de referência, sem cortes aplicados</p>
            <button type="button" onclick="window.print()" class="rounded-lg border border-dark-border px-3 py-2 text-xs font-semibold text-gray-300 hover:text-white"><i class="fa-solid fa-file-pdf mr-1"></i> Imprimir / salvar relatório</button>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section class="rounded-xl border border-dark-border p-4"><h4 class="mb-2 text-sm font-bold text-white">Receitas</h4><table class="w-full text-sm"><tbody>${incomeRows}</tbody><tfoot><tr class="border-t border-dark-border"><td class="pt-3 font-bold text-white">Total</td><td class="pt-3 text-right font-black text-emerald-400">${money(income)}</td></tr></tfoot></table></section>
            <section class="rounded-xl border border-dark-border p-4"><h4 class="mb-2 text-sm font-bold text-white">Despesas</h4><div class="overflow-x-auto"><table class="w-full text-xs"><thead><tr class="text-[10px] uppercase text-gray-500"><th class="pb-2 text-left">Descrição</th><th class="pb-2 text-right">Valor</th><th class="pb-2 pl-3 text-right">Situação</th></tr></thead><tbody>${rows}</tbody><tfoot><tr class="border-t border-dark-border"><td class="pt-3 font-bold text-white">Total</td><td class="pt-3 text-right font-black text-rose-400">${money(expenses)}</td><td></td></tr></tfoot></table></div></section>
        </div>
        <section class="rounded-xl border border-dark-border p-4 space-y-3"><div><h4 class="text-sm font-bold text-white">Dívidas e compromissos registrados</h4><p class="mt-1 text-[10px] text-gray-500">Não some os valores individuais ao total negativado: pode haver sobreposição.</p></div><div class="grid grid-cols-1 md:grid-cols-2 gap-2">${debtRows}</div></section>
        <section class="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4"><h4 class="text-sm font-bold text-amber-300">Observações do diagnóstico</h4><ul class="mt-2 list-disc pl-5 space-y-1 text-xs text-gray-300">${data.notes.map(note => '<li>' + financeBudgetEscape(note) + '</li>').join('')}</ul></section>
        <p class="text-[10px] text-gray-500">Dados guardados somente neste navegador, em uma chave separada das movimentações e contas. Faça backup do navegador para evitar perda local.</p>
    `;
}
