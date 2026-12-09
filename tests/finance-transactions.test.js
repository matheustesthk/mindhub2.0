const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const utilsSource = fs.readFileSync('js/modules/finance/finance-utils.js', 'utf8');
const storageSource = fs.readFileSync('js/modules/finance/finance-storage.js', 'utf8');
const accountsSource = fs.readFileSync('js/modules/finance/accounts.js', 'utf8');
const transactionsSource = fs.readFileSync('js/modules/finance/transactions.js', 'utf8');
const financesSource = fs.readFileSync('js/modules/finances.js', 'utf8');
const modalSource = fs.readFileSync('js/modules/modal.js', 'utf8');

function createFinanceContext({ accounts, transactions = [], today = '2026-12-01', confirmFn = () => true } = {}) {
    const persisted = new Map([
        ['mindhub_finance_accounts_v1', JSON.stringify(accounts || [])],
        ['mindhub_gui_data_v2', JSON.stringify({ finances: transactions })]
    ]);
    let context;
    context = {
        localStorage: {
            getItem: key => persisted.has(key) ? persisted.get(key) : null,
            setItem: (key, value) => persisted.set(key, String(value))
        },
        state: { finances: transactions },
        Date: class extends Date {
            constructor(...args) { super(...(args.length ? args : [today + 'T12:00:00Z'])); }
            static now() { return new Date(today + 'T12:00:00Z').getTime(); }
        },
        JSON, Math, Number, String, Boolean, Array, Object, TypeError, RangeError, Intl,
        console, alert: () => {}, confirm: confirmFn, getLocalDateKey: () => today,
        getLocalMonthKey: () => today.slice(0, 7),
        escapeHtml: value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
        document: { getElementById: () => null },
        refreshUI: () => {},
        saveState() {
            persisted.set('mindhub_gui_data_v2', JSON.stringify(context.state));
            return true;
        }
    };
    vm.createContext(context);
    vm.runInContext(utilsSource, context);
    vm.runInContext(storageSource, context);
    vm.runInContext(accountsSource, context);
    vm.runInContext(transactionsSource, context);
    return { context, persisted };
}

const baseAccounts = [
    { id: 'checking-a', name: 'Conta A', type: 'checking', openingBalanceCents: 100000, openingDate: '2026-12-01', color: '#123456' },
    { id: 'checking-b', name: 'Conta B', type: 'savings', openingBalanceCents: 25000, openingDate: '2026-12-01', color: '#654321' }
];

test('cadastra receita e aumenta o saldo da conta selecionada', () => {
    const { context } = createFinanceContext({ accounts: baseAccounts });
    vm.runInContext("createFinanceTransaction({type:'income',title:'Salário',amount:'500.25',category:'Salário',accountId:'checking-a',date:'2026-12-01'})", context);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('checking-a')", context), 150025);
    assert.equal(vm.runInContext('getFinanceTransactions().length', context), 1);
});

test('cadastra despesa e reduz o saldo da conta selecionada', () => {
    const { context } = createFinanceContext({ accounts: baseAccounts });
    vm.runInContext("createFinanceTransaction({type:'expense',title:'Mercado',amount:'75.50',category:'Alimentação',accountId:'checking-a',date:'2026-12-01'})", context);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('checking-a')", context), 92450);
});

test('cadastra transferência e move saldo entre contas sem criar receita ou despesa', () => {
    const { context } = createFinanceContext({ accounts: baseAccounts });
    vm.runInContext("createFinanceTransaction({type:'transfer',title:'Reserva',amount:'200.00',sourceAccountId:'checking-a',destinationAccountId:'checking-b',date:'2026-12-01'})", context);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('checking-a')", context), 80000);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('checking-b')", context), 45000);
    assert.equal(vm.runInContext("getFinanceTransactions()[0].type", context), 'transfer');
});

test('editar receita ou despesa substitui o registro e recalcula os saldos sem duplicar efeitos', () => {
    const { context } = createFinanceContext({ accounts: baseAccounts });
    vm.runInContext("createFinanceTransaction({type:'income',title:'Extra',amount:100,category:'Trabalho',accountId:'checking-a',date:'2026-12-01'})", context);
    const id = vm.runInContext('getFinanceTransactions()[0].id', context);
    vm.runInContext("updateFinanceTransaction('" + id + "',{type:'expense',title:'Compra',amount:40,category:'Compras',accountId:'checking-b',date:'2026-12-01'})", context);
    assert.equal(vm.runInContext('getFinanceTransactions().length', context), 1);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('checking-a')", context), 100000);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('checking-b')", context), 21000);
});

test('editar transferência restaura os efeitos anteriores e aplica os novos uma única vez', () => {
    const { context } = createFinanceContext({ accounts: baseAccounts });
    vm.runInContext("createFinanceTransaction({type:'transfer',amount:300,title:'Reserva',sourceAccountId:'checking-a',destinationAccountId:'checking-b',date:'2026-12-01'})", context);
    const id = vm.runInContext('getFinanceTransactions()[0].id', context);
    vm.runInContext("updateFinanceTransaction('" + id + "',{type:'transfer',amount:125,sourceAccountId:'checking-b',destinationAccountId:'checking-a',date:'2026-12-01'})", context);
    assert.equal(vm.runInContext('getFinanceTransactions().length', context), 1);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('checking-a')", context), 112500);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('checking-b')", context), 12500);
});

test('excluir transação restaura o saldo anterior e exige confirmação', () => {
    let allowDelete = false;
    const { context } = createFinanceContext({ accounts: baseAccounts, confirmFn: () => allowDelete });
    vm.runInContext("createFinanceTransaction({type:'expense',title:'Conta',amount:80,category:'Contas',accountId:'checking-a',date:'2026-12-01'})", context);
    const id = vm.runInContext('getFinanceTransactions()[0].id', context);
    assert.equal(vm.runInContext("deleteFinanceTransaction('" + id + "')", context), false);
    assert.equal(vm.runInContext('getFinanceTransactions().length', context), 1);
    allowDelete = true;
    assert.equal(vm.runInContext("deleteFinanceTransaction('" + id + "')", context), true);
    assert.equal(vm.runInContext('getFinanceTransactions().length', context), 0);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('checking-a')", context), 100000);
});

test('excluir transferência restaura os saldos das duas contas', () => {
    const { context } = createFinanceContext({ accounts: baseAccounts });
    vm.runInContext("createFinanceTransaction({type:'transfer',amount:175,sourceAccountId:'checking-a',destinationAccountId:'checking-b',date:'2026-12-01'})", context);
    const id = vm.runInContext('getFinanceTransactions()[0].id', context);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('checking-a')", context), 82500);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('checking-b')", context), 42500);
    assert.equal(vm.runInContext("deleteFinanceTransaction('" + id + "')", context), true);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('checking-a')", context), 100000);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('checking-b')", context), 25000);
});

test('transações persistem e mantêm seus efeitos após recarregar o estado', () => {
    const first = createFinanceContext({ accounts: baseAccounts });
    vm.runInContext("createFinanceTransaction({type:'transfer',amount:50,sourceAccountId:'checking-a',destinationAccountId:'checking-b',date:'2026-12-01'})", first.context);
    const savedTransactions = JSON.parse(first.persisted.get('mindhub_gui_data_v2')).finances;
    const savedAccounts = JSON.parse(first.persisted.get('mindhub_finance_accounts_v1'));
    const reloaded = createFinanceContext({ accounts: savedAccounts, transactions: savedTransactions });
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('checking-a')", reloaded.context), 95000);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('checking-b')", reloaded.context), 30000);
});

test('rejeita valores inválidos, contas ausentes, transferência para mesma conta e datas anteriores ao saldo inicial', () => {
    const { context } = createFinanceContext({ accounts: baseAccounts });
    const invalidInputs = [
        "{type:'income',title:'Zero',amount:0,accountId:'checking-a',date:'2026-12-01'}",
        "{type:'income',title:'Vazia',amount:'',accountId:'checking-a',date:'2026-12-01'}",
        "{type:'expense',title:'Negativa',amount:-1,accountId:'checking-a',date:'2026-12-01'}",
        "{type:'income',title:'Sem conta',amount:1,date:'2026-12-01'}",
        "{type:'transfer',amount:10,sourceAccountId:'checking-a',destinationAccountId:'checking-a',date:'2026-12-01'}",
        "{type:'transfer',amount:10,sourceAccountId:'checking-a',destinationAccountId:'missing',date:'2026-12-01'}",
        "{type:'expense',title:'Data antiga',amount:1,accountId:'checking-a',date:'2026-11-30'}",
        "{type:'transfer',amount:10,sourceAccountId:'checking-a',destinationAccountId:'checking-b',date:'2026-11-30'}"
    ];
    for (const input of invalidInputs) {
        assert.throws(() => vm.runInContext('createFinanceTransaction(' + input + ')', context));
    }
    assert.equal(vm.runInContext('getFinanceTransactions().length', context), 0);
});

test('preserva transações antigas sem conta e não as associa automaticamente às contas existentes', () => {
    const legacy = [
        { id: 'old-income', title: 'Receita antiga', amount: 100, type: 'income', category: 'Outros', date: '2026-11-15' },
        { id: 'old-expense', title: 'Despesa antiga', amount: 30, type: 'expense', category: 'Outros', date: '2026-11-16' },
        { id: 'old-custom', title: 'Tipo futuro', amount: -5, type: 'adjustment', date: '2026-11-17', custom: true }
    ];
    const { context } = createFinanceContext({ accounts: baseAccounts, transactions: legacy });
    assert.deepEqual(JSON.parse(JSON.stringify(vm.runInContext('getFinanceTransactions()', context))), legacy);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('checking-a')", context), 100000);
});

test('editar transação legada sem conta só preserva a exceção enquanto o tipo não mudar', () => {
    const legacy = [{ id: 'legacy-income', title: 'Receita antiga', amount: 40, type: 'income', date: '2026-12-01' }];
    const { context } = createFinanceContext({ accounts: baseAccounts, transactions: legacy });
    vm.runInContext("updateFinanceTransaction('legacy-income',{type:'income',title:'Receita antiga ajustada',amount:45,category:'Outros',date:'2026-12-01'})", context);
    assert.equal(vm.runInContext('getFinanceTransactions().length', context), 1);
    assert.equal(vm.runInContext("getFinanceTransactions()[0].accountId", context), undefined);
    assert.throws(() => vm.runInContext("updateFinanceTransaction('legacy-income',{type:'expense',title:'Virou despesa',amount:45,category:'Outros',date:'2026-12-01'})", context), /Selecione uma conta válida/);
    assert.equal(vm.runInContext("getFinanceTransactions()[0].type", context), 'income');
    assert.equal(vm.runInContext('getFinanceTransactions().length', context), 1);
});

test('rótulos e obrigatoriedade da conta acompanham o tipo e preservam exceção legada limitada', () => {
    const fields = {
        'finance-transaction-type': { value: 'expense' },
        'finance-transaction-category-field': { hidden: false },
        'finance-transaction-category': { required: true },
        'finance-single-account-field': { hidden: false },
        'finance-transfer-accounts-field': { hidden: true },
        'finance-transaction-title': { required: true },
        'finance-transaction-title-label': { textContent: '' },
        'finance-transaction-account': { required: false, value: '', dataset: { allowUnlinkedType: 'income' } },
        'finance-transaction-account-label': { textContent: '' },
        'finance-transaction-source': { required: false },
        'finance-transaction-destination': { required: false }
    };
    const context = { document: { getElementById: id => fields[id] || null } };
    vm.createContext(context);
    vm.runInContext(transactionsSource, context);
    vm.runInContext('updateFinanceTransactionFormFields()', context);
    assert.equal(fields['finance-transaction-account'].required, true);
    assert.equal(fields['finance-transaction-category'].required, true);
    assert.equal(fields['finance-transaction-account-label'].textContent, 'Conta *');
    fields['finance-transaction-type'].value = 'income';
    vm.runInContext('updateFinanceTransactionFormFields()', context);
    assert.equal(fields['finance-transaction-account'].required, false);
    assert.match(fields['finance-transaction-account-label'].textContent, /opcional apenas para preservar registro antigo/);
    fields['finance-transaction-type'].value = 'transfer';
    vm.runInContext('updateFinanceTransactionFormFields()', context);
    assert.equal(fields['finance-single-account-field'].hidden, true);
    assert.equal(fields['finance-transaction-category'].required, false);
    assert.equal(fields['finance-transfer-accounts-field'].hidden, false);
    assert.equal(fields['finance-transaction-source'].required, true);
    assert.equal(fields['finance-transaction-destination'].required, true);
});

test('saldos iniciais fornecidos permanecem intactos sem transações vinculadas', () => {
    const accounts = [
        { id: 'itau', name: 'Itaú', type: 'checking', openingBalanceCents: 274225, openingDate: '2026-12-01', color: '#123456' },
        { id: 'caixa', name: 'Caixa', type: 'checking', openingBalanceCents: 25725, openingDate: '2026-12-01', color: '#123456' },
        { id: 'rico', name: 'Rico', type: 'savings', openingBalanceCents: 50000, openingDate: '2026-12-01', color: '#123456' }
    ];
    const { context, persisted } = createFinanceContext({ accounts, transactions: [] });
    assert.deepEqual(['itau', 'caixa', 'rico'].map(id => vm.runInContext("calculateFinanceAccountBalanceCents('" + id + "')", context)), [274225, 25725, 50000]);
    assert.deepEqual(JSON.parse(persisted.get('mindhub_finance_accounts_v1')).map(a => a.openingBalanceCents), [274225, 25725, 50000]);
});

test('alterar data do saldo inicial considera transferências vinculadas e preserva o histórico', () => {
    const transfer = { id: 'transfer-linked', type: 'transfer', amount: 20, date: '2026-12-01', sourceAccountId: 'checking-a', destinationAccountId: 'checking-b' };
    const { context } = createFinanceContext({ accounts: baseAccounts, transactions: [transfer] });
    let message = '';
    context.confirm = value => { message = value; return false; };
    const result = vm.runInContext("updateFinanceAccount('checking-a',{name:'Conta A',type:'checking',openingBalance:'1000',openingDate:'2026-12-02',color:'#123456'})", context);
    assert.equal(result, null);
    assert.match(message, /1 movimentação/);
    assert.equal(vm.runInContext('getFinanceTransactions().length', context), 1);
    assert.equal(vm.runInContext("calculateFinanceAccountBalanceCents('checking-a')", context), 98000);
});

test('categorias iniciais são específicas para receitas e despesas e transferências têm categoria própria', () => {
    const { context } = createFinanceContext({ accounts: baseAccounts });
    assert.ok(vm.runInContext("getFinanceCategories('income').includes('Salário')", context));
    assert.ok(vm.runInContext("getFinanceCategories('expense').includes('Alimentação')", context));
    vm.runInContext("createFinanceTransaction({type:'transfer',amount:1,sourceAccountId:'checking-a',destinationAccountId:'checking-b',date:'2026-12-01'})", context);
    assert.equal(vm.runInContext("getFinanceTransactions()[0].category", context), 'Transferência');
});

test('histórico ordena por data decrescente e identifica transferências e ações de edição', () => {
    const elements = {
        'fin-income': { textContent: '' },
        'fin-expense': { textContent: '' },
        'fin-balance': { textContent: '' },
        'finance-list': { innerHTML: '' },
        'finance-chart-main': null
    };
    const transactions = [
        { id: 'old', title: 'Mais antiga', amount: 10, type: 'income', category: 'Trabalho', date: '2026-12-01', accountId: 'checking-a' },
        { id: 'new', title: 'Mais recente', amount: 5, type: 'transfer', category: 'Transferência', date: '2026-12-02', sourceAccountId: 'checking-a', destinationAccountId: 'checking-b' }
    ];
    const context = {
        state: { finances: transactions }, getLocalMonthKey: () => '2026-12',
        document: { getElementById: id => elements[id] || null },
        getFinanceAccountById: id => baseAccounts.find(account => account.id === id) || null,
        financeFormatCurrency: value => 'R$ ' + value.toFixed(2),
        escapeHtml: value => String(value ?? ''),
        Chart: undefined, Number, String, Object, Array, Math
    };
    vm.createContext(context);
    vm.runInContext(financesSource, context);
    vm.runInContext('renderFinances()', context);
    assert.ok(elements['finance-list'].innerHTML.indexOf('Mais recente') < elements['finance-list'].innerHTML.indexOf('Mais antiga'));
    assert.match(elements['finance-list'].innerHTML, /Transferência/);
    assert.match(elements['finance-list'].innerHTML, /Editar transação/);
});

test('interface de transações preserva temas, formulários e responsividade', () => {
    const css = fs.readFileSync('css/custom.css', 'utf8');
    const html = fs.readFileSync('index.html', 'utf8');
    const modal = fs.readFileSync('js/modules/modal.js', 'utf8');
    assert.ok(css.includes('html.light .text-white'));
    assert.ok(css.includes('html.light input,'));
    assert.ok(css.includes('html.light select,'));
    assert.ok(css.includes('html.light textarea'));
    assert.ok(html.includes('grid-cols-1 sm:grid-cols-3'));
    assert.ok(html.includes('max-h-[400px] overflow-y-auto'));
    assert.ok(modal.includes('grid grid-cols-2'));
    assert.ok(modal.includes('bg-dark-bg border border-dark-border'));
    assert.ok(modal.includes('maxlength="100"'));
    assert.ok(modal.includes('Conta *'));
    assert.ok(modal.includes('Conta de origem *'));
    assert.ok(modal.includes('Conta de destino *'));
    assert.ok(modal.includes('Categoria *'));
    assert.ok(modal.includes('name=\"category\" required'));
    assert.ok(modal.includes('Data da movimentação *'));
    assert.ok(modal.includes('data-allow-unlinked-type'));
    assert.ok(modal.includes('min="0.01" step="0.01"'));
    assert.ok(financesSource.includes('flex flex-col sm:flex-row'));
});
