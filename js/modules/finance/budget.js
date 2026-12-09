// js/modules/finance/budget.js
// Orçamento independente: não modifica state.finances, contas ou transações.
const FINANCE_BUDGET_STORAGE_KEY = 'mindhub_finance_budget_v1';
const FINANCE_BUDGET_INITIAL_DATA = {
    schemaVersion: 1,
    title: 'Meu orçamento familiar',
    income: [],
    expenses: [],
    debts: [],
    notes: ['Dados armazenados somente neste navegador.'],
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
        if (!parsed || parsed.schemaVersion !== 1 ||
            !['income', 'expenses', 'debts'].every(key => Array.isArray(parsed[key]))) {
            throw new TypeError('Estrutura de orçamento inválida.');
        }
        return parsed;
    } catch (error) {
        console.error('Não foi possível carregar o orçamento:', error);
        return null;
    }
}

function financeBudgetSave(data) {
    if (!data || data.schemaVersion !== 1 ||
        !['income', 'expenses', 'debts'].every(key => Array.isArray(data[key]))) {
        throw new TypeError('Orçamento inválido.');
    }
    localStorage.setItem(FINANCE_BUDGET_STORAGE_KEY, JSON.stringify(data));
    return data;
}

function financeBudgetParseCents(value) {
    const normalized = String(value ?? '').trim().replace(/\s/g, '').replace(/^R\$/i, '');
    if (!normalized) throw new TypeError('Informe um valor.');
    let numeric = normalized;
    if (numeric.includes(',')) numeric = numeric.replace(/\./g, '').replace(',', '.');
    if (!/^\d+(\.\d{1,2})?$/.test(numeric)) throw new TypeError('Informe um valor válido, com até duas casas decimais.');
    const amount = Math.round(Number(numeric) * 100);
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new TypeError('O valor deve ser maior que zero.');
    return amount;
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

function financeBudgetUpsert(type, item) {
    if (!['income', 'expenses', 'debts'].includes(type)) throw new TypeError('Tipo inválido.');
    const name = String(item.name ?? '').trim();
    if (!name) throw new TypeError('Informe a descrição.');
    const amountCents = Number(item.amountCents);
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new TypeError('Informe um valor válido.');
    const data = financeBudgetLoad();
    if (!data) throw new Error('Não foi possível carregar o orçamento.');
    const id = item.id || (globalThis.crypto?.randomUUID?.() || 'item-' + Date.now() + '-' + Math.random().toString(36).slice(2));
    const entry = { id, name, amountCents, cadence: String(item.cadence || 'Mensal').slice(0, 30) };
    const index = data[type].findIndex(row => row.id === id);
    if (index >= 0) data[type][index] = entry;
    else data[type].push(entry);
    financeBudgetSave(data);
    return entry;
}

function financeBudgetDelete(type, id) {
    if (!['income', 'expenses', 'debts'].includes(type)) throw new TypeError('Tipo inválido.');
    const data = financeBudgetLoad();
    if (!data) throw new Error('Não foi possível carregar o orçamento.');
    data[type] = data[type].filter(item => item.id !== id);
    financeBudgetSave(data);
}

function financeBudgetForm(type, label) {
    return `
      <form class="finance-budget-form mt-3 grid grid-cols-1 sm:grid-cols-[1fr_130px_120px_auto] gap-2" data-budget-type="${type}">
        <label class="sr-only" for="budget-name-${type}">Descrição de ${label}</label>
        <input id="budget-name-${type}" name="name" required maxlength="80" placeholder="Descrição" class="min-w-0 bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-xs text-white" />
        <label class="sr-only" for="budget-value-${type}">Valor em reais</label>
        <input id="budget-value-${type}" name="amount" required inputmode="decimal" placeholder="Valor (R$)" class="min-w-0 bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-xs text-white" />
        <label class="sr-only" for="budget-cadence-${type}">Frequência</label>
        <select id="budget-cadence-${type}" name="cadence" class="min-w-0 bg-dark-bg border border-dark-border rounded-lg px-2 py-2 text-xs text-white">
          <option>Mensal</option><option>Semanal</option><option>Quinzenal</option><option>Anual</option><option>Único</option>
        </select>
        <button class="rounded-lg bg-brand-600 hover:bg-brand-500 px-3 py-2 text-xs font-bold text-white" type="submit">Adicionar</button>
      </form>`;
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
    const sections = [
        ['income', 'Receitas', 'receita'],
        ['expenses', 'Despesas', 'despesa'],
        ['debts', 'Dívidas e compromissos', 'dívida']
    ];
    const rows = (items, type) => items.length ? items.map(item => `
      <li class="flex flex-wrap items-center justify-between gap-2 border-t border-dark-border py-2">
        <span class="min-w-0 flex-1 text-xs text-gray-200">${financeBudgetEscape(item.name)} <small class="text-gray-500">· ${financeBudgetEscape(item.cadence || 'Mensal')}</small></span>
        <strong class="text-xs text-gray-100">${financeBudgetMoney(item.amountCents)}</strong>
        <button type="button" data-edit-type="${type}" data-edit-id="${financeBudgetEscape(item.id)}" class="text-xs text-brand-400 hover:underline">Editar</button>
        <button type="button" data-delete-type="${type}" data-delete-id="${financeBudgetEscape(item.id)}" class="text-xs text-rose-400 hover:underline">Excluir</button>
      </li>`).join('') : '<li class="py-2 text-xs text-gray-500">Nenhum item cadastrado.</li>';
    root.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="rounded-xl bg-dark-bg/60 p-4"><p class="text-xs text-gray-400">Receitas</p><p class="mt-1 text-xl font-black text-emerald-400">${financeBudgetMoney(income)}</p></div>
        <div class="rounded-xl bg-dark-bg/60 p-4"><p class="text-xs text-gray-400">Despesas</p><p class="mt-1 text-xl font-black text-rose-400">${financeBudgetMoney(expenses)}</p></div>
        <div class="rounded-xl bg-dark-bg/60 p-4"><p class="text-xs text-gray-400">Saldo do orçamento</p><p class="mt-1 text-xl font-black ${balance < 0 ? 'text-rose-400' : 'text-emerald-400'}">${financeBudgetMoney(balance)}</p></div>
      </div>
      ${sections.map(([type, title, label]) => `
        <section class="rounded-xl border border-dark-border p-4">
          <h4 class="text-sm font-bold text-white">${title}</h4>
          <ul class="mt-2">${rows(data[type], type)}</ul>
          ${financeBudgetForm(type, label)}
        </section>`).join('')}
      <p id="finance-budget-message" class="text-xs text-gray-400" role="status">Os dados ficam somente neste navegador. Este orçamento não altera contas, saldos ou movimentações.</p>`;
    if (!root.dataset.bound) {
        root.addEventListener('submit', financeBudgetHandleSubmit);
        root.addEventListener('click', financeBudgetHandleClick);
        root.dataset.bound = 'true';
    }
}

function financeBudgetHandleSubmit(event) {
    const form = event.target.closest('.finance-budget-form');
    if (!form) return;
    event.preventDefault();
    const fields = new FormData(form);
    try {
        financeBudgetUpsert(form.dataset.budgetType, {
            name: fields.get('name'),
            amountCents: financeBudgetParseCents(fields.get('amount')),
            cadence: fields.get('cadence'),
            id: form.dataset.editId || undefined
        });
        renderFinanceBudget();
    } catch (error) {
        const message = document.getElementById('finance-budget-message');
        if (message) { message.textContent = error.message; message.className = 'text-xs text-rose-400'; }
    }
}

function financeBudgetHandleClick(event) {
    const edit = event.target.closest('[data-edit-id]');
    const remove = event.target.closest('[data-delete-id]');
    if (edit) {
        const data = financeBudgetLoad();
        const type = edit.dataset.editType;
        const item = data?.[type]?.find(row => row.id === edit.dataset.editId);
        const form = edit.closest('section')?.querySelector('form');
        if (!item || !form) return;
        form.dataset.editId = item.id;
        form.elements.name.value = item.name;
        form.elements.amount.value = (item.amountCents / 100).toFixed(2).replace('.', ',');
        form.elements.cadence.value = item.cadence || 'Mensal';
        form.querySelector('button[type="submit"]').textContent = 'Salvar';
        form.elements.name.focus();
    } else if (remove && window.confirm('Excluir este item do orçamento?')) {
        financeBudgetDelete(remove.dataset.deleteType, remove.dataset.deleteId);
        renderFinanceBudget();
    }
}
