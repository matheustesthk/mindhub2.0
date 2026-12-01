const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const utilsSource = fs.readFileSync('js/modules/finance/finance-utils.js', 'utf8');
const storageSource = fs.readFileSync('js/modules/finance/finance-storage.js', 'utf8');
const accountsSource = fs.readFileSync('js/modules/finance/accounts.js', 'utf8');
const stateSource = fs.readFileSync('js/state.js', 'utf8');

function createContext({ accounts = [], transactions = [], today = '2026-12-01' } = {}) {
    const values = new Map([
        ['mindhub_finance_accounts_v1', JSON.stringify(accounts)],
        ['mindhub_gui_data_v2', JSON.stringify({ finances: transactions })]
    ]);
    const context = {
        localStorage: {
            getItem: key => values.has(key) ? values.get(key) : null,
            setItem: (key, value) => values.set(key, String(value))
        },
        state: { finances: transactions },
        Date: class extends Date {
            constructor(...args) { super(...(args.length ? args : [today + 'T12:00:00Z'])); }
            static now() { return new Date(today + 'T12:00:00Z').getTime(); }
        },
        JSON, Math, Number, String, Boolean, Array, Object, TypeError, RangeError, Intl,
        console, alert: () => {}, confirm: () => true, getLocalDateKey: () => today,
        document: { getElementById: () => null },
        escapeHtml: value => String(value ?? ''),
        financeAccountsRenderCalls: 0
    };
    vm.createContext(context);
    vm.runInContext(utilsSource, context);
    vm.runInContext(storageSource, context);
    vm.runInContext(accountsSource, context);
    return { context, values };
}

test('CRUD de contas cria, edita e exclui sem alterar transações', () => {
    const originalTransactions = [
        { id: 'legacy', title: 'Histórico antigo', amount: 25, type: 'income', date: '2026-11-01' }
    ];
    const { context, values } = createContext({ transactions: originalTransactions });
    const account = vm.runInContext("createFinanceAccount({name:'Nubank',type:'checking',openingBalance:'125.50',openingDate:'2026-11-01',color:'#123456'})", context);
    assert.equal(account.name, 'Nubank');
    assert.equal(account.openingBalanceCents, 12550);
    vm.runInContext("updateFinanceAccount('" + account.id + "', {name:'Nubank Principal',type:'savings',openingBalance:'200.00',openingDate:'2026-11-02',color:'#abcdef'})", context);
    assert.equal(vm.runInContext("getFinanceAccountById('" + account.id + "').name", context), 'Nubank Principal');
    assert.equal(vm.runInContext("getFinanceAccountById('" + account.id + "').type", context), 'savings');
    vm.runInContext("deleteFinanceAccount('" + account.id + "')", context);
    assert.equal(vm.runInContext('getFinanceAccounts().length', context), 0);
    assert.deepEqual(JSON.parse(values.get('mindhub_gui_data_v2')).finances, originalTransactions);
});

test('saldo considera saldo inicial e receitas/despesas vinculadas, sem contar transações futuras', () => {
    const accounts = [{ id: 'a1', name: 'Conta', type: 'checking', openingBalanceCents: 10000, openingDate: '2026-11-01', color: '#123456' }];
    const transactions = [
        { id: 'i1', type: 'income', amount: 50.25, date: '2026-11-05', accountId: 'a1' },
        { id: 'e1', type: 'expense', amount: 20.10, date: '2026-11-06', accountId: 'a1' },
        { id: 'future', type: 'income', amount: 900, date: '2026-12-02', accountId: 'a1' },
        { id: 'before', type: 'income', amount: 700, date: '2026-10-31', accountId: 'a1' },
        { id: 'other-account', type: 'income', amount: 500, date: '2026-11-08', accountId: 'a2' },
        { id: 'transfer', type: 'transfer', amount: 1000, date: '2026-11-08', accountId: 'a1' }
    ];
    const { context } = createContext({ accounts, transactions, today: '2026-12-01' });
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('a1')", context), 13015);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('a1','2026-11-06')", context), 13015);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('a1','2026-11-05')", context), 15025);
});

test('saldo usa centavos inteiros e respeita sinal sem reclassificar receitas ou despesas', () => {
    const accounts = [{ id: 'a1', name: 'Conta', type: 'wallet', openingBalanceCents: 0, openingDate: '2026-01-01', color: '#123456' }];
    const transactions = [
        { id: 'i', type: 'income', amount: -1.25, date: '2026-01-02', accountId: 'a1' },
        { id: 'e', type: 'expense', amount: -0.25, date: '2026-01-03', accountId: 'a1' },
        { id: 'other', type: 'loan', amount: 500, date: '2026-01-03', accountId: 'a1' }
    ];
    const { context } = createContext({ accounts, transactions });
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('a1')", context), -100);
});

test('contas persistem em chave independente e não migram transações antigas', () => {
    const legacy = [
        { id: 'old-1', type: 'income', amount: 10, date: '2026-11-01' },
        { id: 'old-2', type: 'transfer', amount: 30, date: '2026-11-02' }
    ];
    const { context, values } = createContext({ transactions: legacy });
    vm.runInContext("createFinanceAccount({name:'Carteira',type:'wallet',openingBalance:'0',openingDate:'2026-11-01'})", context);
    vm.runInContext('saveFinanceAccounts()', context);
    assert.ok(values.has('mindhub_finance_accounts_v1'));
    assert.deepEqual(JSON.parse(values.get('mindhub_gui_data_v2')).finances, legacy);
    const reloaded = createContext({ transactions: legacy, accounts: JSON.parse(values.get('mindhub_finance_accounts_v1')) });
    assert.equal(vm.runInContext('getFinanceAccounts().length', reloaded.context), 1);
    assert.equal(vm.runInContext("getFinanceTransactions().every(item => !item.accountId)", reloaded.context), true);
});

test('atualização do state preserva dados financeiros antigos e campos extras', () => {
    const legacy = {
        finances: [
            { id: 'x', title: 'Empréstimo legado', type: 'loan', amount: -42, category: 'Outros', date: '2026-10-01', metadata: { keep: true } },
            { id: 'y', title: 'Transferência legada', type: 'transfer', amount: 20, category: 'Contas', date: '2026-10-02', sourceAccountId: 'old-a' }
        ],
        tasks: [{ id: 't', title: 'Preservada', custom: 'ok' }]
    };
    const storage = new Map([['mindhub_gui_data_v2', JSON.stringify(legacy)]]);
    const stateContext = {
        localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
        Date, JSON, Math, Number, String, Boolean, Array, Object, console, alert: () => {}, confirm: () => true, refreshUI: () => {}
    };
    vm.createContext(stateContext);
    vm.runInContext(stateSource, stateContext);
    vm.runInContext('saveState()', stateContext);
    const saved = JSON.parse(storage.get('mindhub_gui_data_v2'));
    assert.deepEqual(saved.finances, [
        { id: 'x', title: 'Empréstimo legado', type: 'loan', amount: -42, category: 'Outros', date: '2026-10-01', metadata: { keep: true } },
        { id: 'y', title: 'Transferência legada', type: 'transfer', amount: 20, category: 'Contas', date: '2026-10-02', sourceAccountId: 'old-a' }
    ]);
    assert.equal(saved.tasks[0].custom, 'ok');
});

test('novas receitas e despesas recebem vínculo opcional à conta escolhida', () => {
    const formValues = {
        title: 'Movimentação nova',
        amount: '19.90',
        type: 'expense',
        category: 'Casa',
        date: '2026-12-03',
        accountId: 'acct-1'
    };
    const context = {
        state: { finances: [] },
        FormData: class { get(name) { return formValues[name] ?? null; } },
        document: { getElementById: () => ({ classList: { add() {}, remove() {} } }) },
        getLocalDateKey: () => '2026-12-01',
        financeNormalizeDate: value => /^2026-12-\\d{2}$/.test(value) ? value : '',
        getFinanceAccountById: id => id === 'acct-1' ? { id: 'acct-1', name: 'Conta teste' } : null,
        closeModal: () => {},
        saveState: () => {},
        alert: message => { throw new Error(message); },
        Date, JSON, Math, Number, String, Boolean, Array, Object, console
    };
    vm.createContext(context);
    vm.runInContext("// js/modules/modal.js\nlet currentModalType = null;\nlet currentEditingTaskId = null;\nlet currentEditingFinanceAccountId = null;\n\nfunction openModal(type, taskId = null) {\n    currentModalType = type;\n    currentEditingTaskId = type === 'edit-task' ? String(taskId || '') : null;\n    currentEditingFinanceAccountId = type === 'edit-account' ? String(taskId || '') : null;\n    const modal = document.getElementById('app-modal');\n    const title = document.getElementById('modal-title');\n    const body = document.getElementById('modal-body');\n\n    body.innerHTML = '';\n    modal.classList.remove('hidden');\n\n    if (type === 'task' || type === 'quick-add') {\n        title.textContent = 'Criar Nova Tarefa';\n        body.innerHTML = `\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Título</label>\n                <input type=\"text\" name=\"title\" required class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n            </div>\n            <div class=\"grid grid-cols-2 gap-2\">\n                <div>\n                    <label class=\"text-xs text-gray-400 font-semibold\">Prioridade</label>\n                    <select name=\"priority\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n                        <option value=\"Alta\">Alta</option>\n                        <option value=\"Média\" selected>Média</option>\n                        <option value=\"Baixa\">Baixa</option>\n                    </select>\n                </div>\n                <div>\n                    <label class=\"text-xs text-gray-400 font-semibold\">Categoria</label>\n                    <input type=\"text\" name=\"category\" value=\"Geral\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n                </div>\n            </div>\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Data de vencimento (opcional)</label>\n                <input type=\"date\" name=\"dueDate\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n            </div>\n        `;\n    } else if (type === 'edit-task') {\n        const task = state.tasks.find(item => item.id === currentEditingTaskId);\n        if (!task) { closeModal(); return; }\n        title.textContent = 'Editar Tarefa';\n        body.innerHTML = `\n            <div><label class=\"text-xs text-gray-400 font-semibold\">Título</label><input type=\"text\" name=\"title\" required maxlength=\"160\" value=\"${escapeHtml(task.title)}\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\"></div>\n            <div class=\"grid grid-cols-2 gap-2\">\n                <div><label class=\"text-xs text-gray-400 font-semibold\">Prioridade</label><select name=\"priority\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\"><option value=\"Alta\" ${task.priority === 'Alta' ? 'selected' : ''}>Alta</option><option value=\"Média\" ${task.priority === 'Média' ? 'selected' : ''}>Média</option><option value=\"Baixa\" ${task.priority === 'Baixa' ? 'selected' : ''}>Baixa</option></select></div>\n                <div><label class=\"text-xs text-gray-400 font-semibold\">Categoria</label><input type=\"text\" name=\"category\" maxlength=\"60\" value=\"${escapeHtml(task.category || 'Geral')}\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\"></div>\n            </div>\n            <div><label class=\"text-xs text-gray-400 font-semibold\">Data de vencimento (opcional)</label><input type=\"date\" name=\"dueDate\" value=\"${/^\\d{4}-\\d{2}-\\d{2}$/.test(task.dueDate || '') ? task.dueDate : ''}\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\"></div>\n        `;\n    } else if (type === 'finance') {\n        title.textContent = 'Nova Transação';\n        body.innerHTML = `\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Descrição</label>\n                <input type=\"text\" name=\"title\" required class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n            </div>\n            <div class=\"grid grid-cols-2 gap-2\">\n                <div>\n                    <label class=\"text-xs text-gray-400 font-semibold\">Valor (R$)</label>\n                    <input type=\"number\" step=\"0.01\" name=\"amount\" required class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n                </div>\n                <div>\n                    <label class=\"text-xs text-gray-400 font-semibold\">Tipo</label>\n                    <select name=\"type\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n                        <option value=\"expense\">Despesa</option>\n                        <option value=\"income\">Receita</option>\n                    </select>\n                </div>\n            </div>\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Categoria</label>\n                <input type=\"text\" name=\"category\" value=\"Outros\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n            </div>\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Data da movimentação</label>\n                <input type=\"date\" name=\"date\" value=\"${getLocalDateKey()}\" required class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n            </div>\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Conta (opcional)</label>\n                <select name=\"accountId\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n                    <option value=\"\">Sem conta vinculada</option>\n                    ${getFinanceAccounts().map(account => `<option value=\"${escapeHtml(account.id)}\">${escapeHtml(account.name)}</option>`).join('')}\n                </select>\n            </div>\n        `;\n    } else if (type === 'account' || type === 'edit-account') {\n        const account = type === 'edit-account' ? getFinanceAccountById(currentEditingFinanceAccountId) : null;\n        if (type === 'edit-account' && !account) { closeModal(); return; }\n        title.textContent = account ? 'Editar Conta' : 'Nova Conta';\n        const accountType = account?.type || 'wallet';\n        const openingBalance = account ? financeFromCents(account.openingBalanceCents).toFixed(2) : '0.00';\n        body.innerHTML = `\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Nome da conta</label>\n                <input type=\"text\" name=\"name\" maxlength=\"80\" required value=\"${escapeHtml(account?.name || '')}\" placeholder=\"Ex.: Nubank, Carteira...\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n            </div>\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Tipo</label>\n                <select name=\"type\" required class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n                    <option value=\"wallet\" ${accountType === 'wallet' ? 'selected' : ''}>Carteira</option>\n                    <option value=\"checking\" ${accountType === 'checking' ? 'selected' : ''}>Conta corrente</option>\n                    <option value=\"savings\" ${accountType === 'savings' ? 'selected' : ''}>Conta poupança</option>\n                    <option value=\"other\" ${accountType === 'other' ? 'selected' : ''}>Outra conta</option>\n                </select>\n            </div>\n            <div class=\"grid grid-cols-1 sm:grid-cols-2 gap-3\">\n                <div>\n                    <label class=\"text-xs text-gray-400 font-semibold\">Saldo inicial (R$)</label>\n                    <input type=\"number\" name=\"openingBalance\" step=\"0.01\" required value=\"${openingBalance}\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n                </div>\n                <div>\n                    <label class=\"text-xs text-gray-400 font-semibold\">Data do saldo inicial</label>\n                    <input type=\"date\" name=\"openingDate\" required value=\"${escapeHtml(account?.openingDate || getLocalDateKey())}\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n                </div>\n            </div>\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Cor de identificação</label>\n                <input type=\"color\" name=\"color\" value=\"${escapeHtml(account?.color || '#6366f1')}\" class=\"w-full h-10 bg-dark-bg border border-dark-border rounded-lg p-1 mt-1\">\n            </div>\n        `;\n    } else if (type === 'habit') {\n        title.textContent = 'Novo Hábito';\n        body.innerHTML = `\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Nome do Hábito</label>\n                <input type=\"text\" name=\"title\" required class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n            </div>\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Categoria</label>\n                <input type=\"text\" name=\"category\" value=\"Saúde\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n            </div>\n        `;\n    } else if (type === 'note') {\n        title.textContent = 'Nova Nota';\n        body.innerHTML = `\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Título</label>\n                <input type=\"text\" name=\"title\" required class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n            </div>\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Conteúdo</label>\n                <textarea name=\"content\" rows=\"4\" required class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\"></textarea>\n            </div>\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Tags (separadas por vírgula)</label>\n                <input type=\"text\" name=\"tags\" placeholder=\"trabalho, ideias\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n            </div>\n        `;\n    } else if (type === 'wish') {\n        title.textContent = 'Novo Desejo / Meta';\n        body.innerHTML = `\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Nome do Item / Meta</label>\n                <input type=\"text\" name=\"title\" placeholder=\"ex: MacBook Pro, Viagem Japão\" required class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n            </div>\n            <div class=\"grid grid-cols-2 gap-2\">\n                <div>\n                    <label class=\"text-xs text-gray-400 font-semibold\">Valor Total (R$)</label>\n                    <input type=\"number\" step=\"0.01\" name=\"targetAmount\" required class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n                </div>\n                <div>\n                    <label class=\"text-xs text-gray-400 font-semibold\">Já Economizado (R$)</label>\n                    <input type=\"number\" step=\"0.01\" name=\"savedAmount\" value=\"0\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n                </div>\n            </div>\n            <div class=\"grid grid-cols-2 gap-2\">\n                <div>\n                    <label class=\"text-xs text-gray-400 font-semibold\">Categoria</label>\n                    <select name=\"category\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n                        <option value=\"Tecnologia\">Tecnologia</option>\n                        <option value=\"Viagens\">Viagens</option>\n                        <option value=\"Lazer\">Lazer</option>\n                        <option value=\"Casa\">Casa</option>\n                        <option value=\"Estudos\">Estudos</option>\n                        <option value=\"Vestuário\">Vestuário</option>\n                        <option value=\"Outros\">Outros</option>\n                    </select>\n                </div>\n                <div>\n                    <label class=\"text-xs text-gray-400 font-semibold\">Prioridade</label>\n                    <select name=\"priority\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n                        <option value=\"Alta\">Alta</option>\n                        <option value=\"Média\" selected>Média</option>\n                        <option value=\"Baixa\">Baixa</option>\n                    </select>\n                </div>\n            </div>\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Link / URL do Produto (opcional)</label>\n                <input type=\"url\" name=\"url\" placeholder=\"https://...\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n            </div>\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Observações / Motivação</label>\n                <textarea name=\"notes\" rows=\"2\" placeholder=\"Por que deseja conquistar este item?\" class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\"></textarea>\n            </div>\n        `;\n    } else if (type === 'add-savings') {\n        const wish = state.wishlist.find(w => w.id === activeWishSavingsId);\n        const remaining = wish ? wish.targetAmount - wish.savedAmount : 0;\n        title.textContent = `Adicionar Economia: ${wish ? wish.title : ''}`;\n        body.innerHTML = `\n            <p class=\"text-xs text-gray-400\">Restante para alcançar a meta: <strong class=\"text-accent-pink\">R$ ${remaining.toLocaleString('pt-BR')}</strong></p>\n            <div>\n                <label class=\"text-xs text-gray-400 font-semibold\">Valor a Adicionar (R$)</label>\n                <input type=\"number\" step=\"0.01\" name=\"addedAmount\" required class=\"w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1\">\n            </div>\n        `;\n    }\n}\n\nfunction closeModal() {\n    document.getElementById('app-modal').classList.add('hidden');\n    currentEditingTaskId = null;\n    currentEditingFinanceAccountId = null;\n}\n\nfunction handleModalSubmit(e) {\n    e.preventDefault();\n    const formData = new FormData(e.target);\n\n    if (currentModalType === 'task' || currentModalType === 'quick-add') {\n        state.tasks.push({\n            id: Date.now().toString(),\n            title: formData.get('title'),\n            priority: formData.get('priority'),\n            status: 'To Do',\n            category: String(formData.get('category') || 'Geral').trim().slice(0, 60) || 'Geral',\n            dueDate: formData.get('dueDate') || ''\n        });\n    } else if (currentModalType === 'edit-task') {\n        const task = state.tasks.find(item => item.id === currentEditingTaskId);\n        const taskTitle = String(formData.get('title') || '').trim();\n        if (!task || !taskTitle) return alert('Informe um título para a tarefa.');\n        task.title = taskTitle.slice(0, 160);\n        task.priority = formData.get('priority') || 'Média';\n        task.category = String(formData.get('category') || 'Geral').trim().slice(0, 60) || 'Geral';\n        task.dueDate = formData.get('dueDate') || '';\n    } else if (currentModalType === 'finance') {\n        const date = financeNormalizeDate(String(formData.get('date') || ''));\n        const amount = Number(formData.get('amount'));\n        const type = String(formData.get('type') || '');\n        const accountId = String(formData.get('accountId') || '');\n        if (!date || !Number.isFinite(amount) || amount <= 0 || !['income', 'expense'].includes(type)) {\n            return alert('Informe uma data, um valor positivo e um tipo de transação válido.');\n        }\n        const transaction = {\n            id: Date.now().toString(),\n            title: formData.get('title'),\n            amount,\n            type,\n            category: formData.get('category') || 'Outros',\n            date\n        };\n        if (accountId && getFinanceAccountById(accountId)) transaction.accountId = accountId;\n        state.finances.push(transaction);\n    } else if (currentModalType === 'account' || currentModalType === 'edit-account') {\n        try {\n            const accountInput = {\n                name: formData.get('name'),\n                type: formData.get('type'),\n                openingBalance: formData.get('openingBalance'),\n                openingDate: formData.get('openingDate'),\n                color: formData.get('color')\n            };\n            if (currentModalType === 'edit-account') updateFinanceAccount(currentEditingFinanceAccountId, accountInput);\n            else createFinanceAccount(accountInput);\n            if (!saveFinanceAccounts()) return;\n        } catch (error) {\n            return alert(error.message || 'Não foi possível salvar a conta.');\n        }\n    } else if (currentModalType === 'habit') {\n        state.habits.push({\n            id: Date.now().toString(),\n            title: formData.get('title'),\n            category: formData.get('category') || 'Geral',\n            streak: 0,\n            completedDates: [],\n            completedDays: []\n        });\n    } else if (currentModalType === 'note') {\n        const tagsStr = formData.get('tags') || '';\n        state.notes.push({\n            id: Date.now().toString(),\n            title: formData.get('title'),\n            content: formData.get('content'),\n            tags: tagsStr.split(',').map(t => t.trim()).filter(Boolean),\n            favorite: false,\n            date: getLocalDateKey()\n        });\n    } else if (currentModalType === 'wish') {\n        const targetAmount = parseFloat(formData.get('targetAmount')) || 0;\n        const savedAmount = parseFloat(formData.get('savedAmount')) || 0;\n        const conquered = savedAmount >= targetAmount && targetAmount > 0;\n\n        state.wishlist.push({\n            id: Date.now().toString(),\n            title: formData.get('title'),\n            targetAmount: targetAmount,\n            savedAmount: savedAmount,\n            category: formData.get('category') || 'Outros',\n            priority: formData.get('priority') || 'Média',\n            conquered: conquered,\n            url: formData.get('url') || '',\n            notes: formData.get('notes') || ''\n        });\n\n        if (conquered) triggerConfetti();\n    } else if (currentModalType === 'add-savings') {\n        const added = parseFloat(formData.get('addedAmount')) || 0;\n        const wish = state.wishlist.find(w => w.id === activeWishSavingsId);\n        if (wish) {\n            wish.savedAmount += added;\n            if (wish.savedAmount >= wish.targetAmount) {\n                wish.savedAmount = wish.targetAmount;\n                wish.conquered = true;\n                triggerConfetti();\n            }\n        }\n    }\n\n    closeModal();\n    saveState();\n}\n", context, { filename: 'modal.js' });
    vm.runInContext("currentModalType = 'finance'", context);
    vm.runInContext("handleModalSubmit({ preventDefault() {}, target: {} })", context);
    assert.equal(context.state.finances[0].accountId, 'acct-1');
    assert.equal(context.state.finances[0].date, '2026-12-03');
    assert.equal(context.state.finances[0].amount, 19.9);

    formValues.type = 'income';
    formValues.accountId = '';
    vm.runInContext("currentModalType = 'finance'", context);
    vm.runInContext("handleModalSubmit({ preventDefault() {}, target: {} })", context);
    assert.equal(context.state.finances[1].type, 'income');
    assert.equal(Object.hasOwn(context.state.finances[1], 'accountId'), false);
});
