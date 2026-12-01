const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const utilsSource = fs.readFileSync('js/modules/finance/finance-utils.js', 'utf8');
const storageSource = fs.readFileSync('js/modules/finance/finance-storage.js', 'utf8');
const accountsSource = fs.readFileSync('js/modules/finance/accounts.js', 'utf8');
const transactionsSource = fs.readFileSync('js/modules/finance/transactions.js', 'utf8');
const stateSource = fs.readFileSync('js/state.js', 'utf8');
const modalSource = fs.readFileSync('js/modules/modal.js', 'utf8');

function createContext({ accounts = [], transactions = [], today = '2026-12-01', confirmFn = () => true } = {}) {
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
        console, alert: () => {}, confirm: confirmFn, getLocalDateKey: () => today,
        document: { getElementById: () => null },
        escapeHtml: value => String(value ?? ''),
        financeAccountsRenderCalls: 0,
        saveState() { return true; }
    };
    vm.createContext(context);
    vm.runInContext(utilsSource, context);
    vm.runInContext(storageSource, context);
    vm.runInContext(accountsSource, context);
    vm.runInContext(transactionsSource, context);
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

test('saldo ignora valores zero e negativos vinculados sem inverter o efeito financeiro', () => {
    const accounts = [{ id: 'a1', name: 'Conta', type: 'wallet', openingBalanceCents: 0, openingDate: '2026-01-01', color: '#123456' }];
    const transactions = [
        { id: 'i', type: 'income', amount: -1.25, date: '2026-01-02', accountId: 'a1' },
        { id: 'e', type: 'expense', amount: -0.25, date: '2026-01-03', accountId: 'a1' },
        { id: 'other', type: 'loan', amount: 500, date: '2026-01-03', accountId: 'a1' }
    ];
    const { context } = createContext({ accounts, transactions });
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('a1')", context), 0);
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

test('novas receitas e despesas exigem conta válida e salvam o vínculo escolhido', () => {
    const account = { id: 'acct-1', name: 'Conta teste', type: 'checking', openingBalanceCents: 0, openingDate: '2026-12-01', color: '#123456' };
    const { context } = createContext({ accounts: [account] });
    const formValues = { title: 'Movimentação nova', amount: '19.90', type: 'expense', category: 'Casa', date: '2026-12-03', accountId: 'acct-1' };
    context.FormData = class { get(name) { return formValues[name] ?? null; } };
    context.document = { getElementById: () => ({ classList: { add() {}, remove() {} } }) };
    vm.runInContext(modalSource, context, { filename: 'modal.js' });
    vm.runInContext("currentModalType = 'finance'; handleModalSubmit({ preventDefault() {}, target: {} })", context);
    assert.equal(context.state.finances[0].accountId, 'acct-1');
    assert.equal(context.state.finances[0].date, '2026-12-03');
    assert.equal(context.state.finances[0].amount, 19.9);

    formValues.type = 'income';
    formValues.title = 'Receita';
    vm.runInContext("currentModalType = 'finance'; handleModalSubmit({ preventDefault() {}, target: {} })", context);
    assert.equal(context.state.finances[1].type, 'income');
    assert.equal(context.state.finances[1].accountId, 'acct-1');
});

test('formulário de transações rejeita valores negativos, zero e ausência de conta', () => {
    const account = { id: 'acct-1', name: 'Conta teste', type: 'checking', openingBalanceCents: 0, openingDate: '2026-12-01', color: '#123456' };
    const alerts = [];
    const { context } = createContext({ accounts: [account] });
    const formValues = { title: 'Movimentação', amount: '-1.00', type: 'expense', category: 'Casa', date: '2026-12-03', accountId: 'acct-1' };
    context.alert = message => alerts.push(message);
    context.FormData = class { get(name) { return formValues[name] ?? null; } };
    context.document = { getElementById: () => ({ classList: { add() {}, remove() {} } }) };
    vm.runInContext(modalSource, context, { filename: 'modal.js' });
    for (const invalidAmount of ['-1.00', '0', '0.004']) {
        formValues.amount = invalidAmount;
        vm.runInContext("currentModalType = 'finance'; handleModalSubmit({ preventDefault() {}, target: {} })", context);
    }
    formValues.amount = '1.00';
    formValues.accountId = '';
    vm.runInContext("currentModalType = 'finance'; handleModalSubmit({ preventDefault() {}, target: {} })", context);
    assert.equal(context.state.finances.length, 0);
    assert.equal(alerts.length, 4);
    formValues.amount = '0.01';
    formValues.accountId = 'acct-1';
    vm.runInContext("currentModalType = 'finance'; handleModalSubmit({ preventDefault() {}, target: {} })", context);
    assert.equal(context.state.finances.length, 1);
    assert.equal(context.state.finances[0].amount, 0.01);
});

test('editar data do saldo inicial exige confirmação quando existem movimentações vinculadas', () => {
    const accounts = [{ id: 'a1', name: 'Conta', type: 'checking', openingBalanceCents: 10000, openingDate: '2026-11-01', color: '#123456' }];
    const transactions = [
        { id: 'old', type: 'income', amount: 50, date: '2026-11-10', accountId: 'a1' },
        { id: 'new', type: 'expense', amount: 10, date: '2026-11-20', accountId: 'a1' }
    ];
    let confirmationMessage = '';
    const { context } = createContext({
        accounts, transactions,
        confirmFn: message => { confirmationMessage = message; return false; }
    });
    const before = vm.runInContext("JSON.stringify(getFinanceAccountById('a1'))", context);
    const canceled = vm.runInContext("updateFinanceAccount('a1', {name:'Conta',type:'checking',openingBalance:'100.00',openingDate:'2026-11-15',color:'#123456'})", context);
    assert.equal(canceled, null);
    assert.match(confirmationMessage, /2 movimentação/);
    assert.match(confirmationMessage, /1 movimentação.*fora do saldo/);
    assert.equal(vm.runInContext("JSON.stringify(getFinanceAccountById('a1'))", context), before);
    assert.equal(vm.runInContext("getFinanceTransactions().length", context), 2);

    context.confirm = () => true;
    vm.runInContext("updateFinanceAccount('a1', {name:'Conta',type:'checking',openingBalance:'100.00',openingDate:'2026-11-15',color:'#123456'})", context);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('a1')", context), 9000);
    assert.equal(vm.runInContext("getFinanceTransactions().length", context), 2);
});

test('alterar saldo inicial também exige confirmação e preserva movimentações', () => {
    const accounts = [{ id: 'a1', name: 'Conta', type: 'wallet', openingBalanceCents: 10000, openingDate: '2026-11-01', color: '#123456' }];
    const transactions = [{ id: 'tx', type: 'income', amount: 25, date: '2026-11-02', accountId: 'a1' }];
    let confirmations = 0;
    const { context } = createContext({ accounts, transactions, confirmFn: () => { confirmations++; return true; } });
    vm.runInContext("updateFinanceAccount('a1', {name:'Conta',type:'wallet',openingBalance:'150.00',openingDate:'2026-11-01',color:'#123456'})", context);
    assert.equal(confirmations, 1);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('a1')", context), 17500);
    assert.equal(vm.runInContext("getFinanceTransactions().length", context), 1);
});

test('formulário rejeita valor negativo, zero e valor que arredonda para zero centavos', () => {
    const formValues = { title: 'Movimentação', amount: '-1.00', type: 'expense', category: 'Casa', date: '2026-12-03', accountId: 'acct-1' };
    const alerts = [];
    const context = {
        state: { finances: [] },
        FormData: class { get(name) { return formValues[name] ?? null; } },
        document: { getElementById: () => ({ classList: { add() {}, remove() {} } }) },
        financeNormalizeDate: value => value === '2026-12-03' ? value : '',
        financeToCents: value => Math.sign(Number(value)) * Math.round(Math.abs(Number(value)) * 100),
        getFinanceAccountById: id => id === 'acct-1' ? { id: 'acct-1' } : null,
        closeModal: () => {},
        saveState: () => {},
        alert: message => alerts.push(message),
        Date, JSON, Math, Number, String, Boolean, Array, Object, console
    };
    vm.createContext(context);
    vm.runInContext(modalSource, context, { filename: 'modal.js' });
    for (const invalidAmount of ['-1.00', '0', '0.004']) {
        formValues.amount = invalidAmount;
        vm.runInContext("currentModalType = 'finance'; handleModalSubmit({ preventDefault() {}, target: {} })", context);
    }
    assert.equal(context.state.finances.length, 0);
    assert.equal(alerts.length, 3);
    formValues.amount = '0.01';
    vm.runInContext("currentModalType = 'finance'; handleModalSubmit({ preventDefault() {}, target: {} })", context);
    assert.equal(context.state.finances.length, 1);
    assert.equal(context.state.finances[0].amount, 0.01);
});

test('histórico identifica claramente a conta excluída sem alterar a transação', () => {
    const transactions = [
        { id: 'orphan', title: 'Compra antiga', category: 'Casa', date: '2026-11-10', type: 'expense', amount: 15, accountId: 'deleted-account-id' }
    ];
    const list = { innerHTML: '' };
    const cards = { 'fin-income': {}, 'fin-expense': {}, 'fin-balance': {} };
    const context = {
        state: { finances: transactions },
        getLocalMonthKey: () => '2026-12',
        getFinanceAccountById: () => null,
        escapeHtml: value => String(value ?? ''),
        document: { getElementById: id => id === 'finance-list' ? list : (cards[id] || null) },
        Chart: undefined,
        Date, JSON, Math, Number, String, Boolean, Array, Object, Intl, console
    };
    vm.createContext(context);
    vm.runInContext(fs.readFileSync('js/modules/finances.js', 'utf8'), context);
    vm.runInContext('renderFinances()', context);
    assert.match(list.innerHTML, /Conta excluída/);
    assert.deepEqual(context.state.finances, transactions);
});

test('interface de contas mantém tokens de tema e breakpoints responsivos existentes', () => {
    const css = fs.readFileSync('css/custom.css', 'utf8');
    const html = fs.readFileSync('index.html', 'utf8');
    const accounts = fs.readFileSync('js/modules/finance/accounts.js', 'utf8');
    assert.ok(css.includes('html.light .text-white'));
    assert.ok(css.includes('html.light input,'));
    assert.ok(css.includes('html.light select,'));
    assert.ok(css.includes('html.light textarea'));
    assert.ok(html.includes('grid-cols-1 xl:grid-cols-2'));
    assert.ok(accounts.includes('flex flex-col sm:flex-row'));
    assert.ok(html.includes('max-h-[90vh] overflow-y-auto'));
});

test('excluir conta vinculada preserva transações e atualiza o histórico como conta excluída', () => {
    const accounts = [{ id: 'a1', name: 'Conta removida', type: 'checking', openingBalanceCents: 5000, openingDate: '2026-11-01', color: '#123456' }];
    const transactions = [{ id: 'tx', title: 'Compra', category: 'Casa', date: '2026-11-10', type: 'expense', amount: 15, accountId: 'a1' }];
    const list = { innerHTML: '' };
    const cards = { 'fin-income': {}, 'fin-expense': {}, 'fin-balance': {} };
    const values = new Map([
        ['mindhub_finance_accounts_v1', JSON.stringify(accounts)],
        ['mindhub_gui_data_v2', JSON.stringify({ finances: transactions })]
    ]);
    const context = {
        localStorage: { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, String(value)) },
        state: { finances: transactions },
        Date, JSON, Math, Number, String, Boolean, Array, Object, TypeError, RangeError, Intl,
        console, alert: () => {}, confirm: () => true, getLocalDateKey: () => '2026-12-01',
        getLocalMonthKey: () => '2026-12',
        document: { getElementById: id => id === 'finance-list' ? list : (cards[id] || null) },
        escapeHtml: value => String(value ?? '')
    };
    vm.createContext(context);
    vm.runInContext(utilsSource, context);
    vm.runInContext(storageSource, context);
    vm.runInContext(accountsSource, context);
    vm.runInContext(fs.readFileSync('js/modules/finances.js', 'utf8'), context);
    vm.runInContext("deleteFinanceAccount('a1')", context);
    assert.equal(vm.runInContext("getFinanceAccountById('a1')", context), null);
    assert.equal(JSON.parse(values.get('mindhub_gui_data_v2')).finances[0].accountId, 'a1');
    assert.equal(vm.runInContext('getFinanceTransactions().length', context), 1);
    assert.match(list.innerHTML, /Conta excluída/);
});
