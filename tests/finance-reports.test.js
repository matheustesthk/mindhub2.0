// tests/finance-reports.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const utilsSource = fs.readFileSync('js/modules/finance/finance-utils.js', 'utf8');
const storageSource = fs.readFileSync('js/modules/finance/finance-storage.js', 'utf8');
const accountsSource = fs.readFileSync('js/modules/finance/accounts.js', 'utf8');
const reportsSource = fs.readFileSync('js/modules/finance/reports.js', 'utf8');

function makeContext({ accounts = [], transactions = [], today = '2026-12-08' } = {}) {
    const values = new Map([
        ['mindhub_finance_accounts_v1', JSON.stringify(accounts)],
        ['mindhub_gui_data_v2', JSON.stringify({ finances: transactions })]
    ]);
    const context = {
        localStorage: { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, String(value)) },
        state: { finances: transactions },
        Date, JSON, Math, Number, String, Boolean, Array, Object, TypeError, RangeError, Intl,
        console, alert: () => {}, confirm: () => true,
        getLocalDateKey: () => today,
        financeFormatCurrency: value => 'R$ ' + Number(value).toFixed(2)
    };
    vm.createContext(context);
    vm.runInContext(utilsSource, context);
    vm.runInContext(storageSource, context);
    vm.runInContext(accountsSource, context);
    vm.runInContext(reportsSource, context);
    return context;
}

const accounts = [
    { id: 'cash', name: 'Caixa', type: 'wallet', openingBalanceCents: 25725, openingDate: '2026-12-01', color: '#123456' },
    { id: 'bank', name: 'Itaú', type: 'checking', openingBalanceCents: 274225, openingDate: '2026-12-01', color: '#123456' },
    { id: 'broker', name: 'Rico', type: 'savings', openingBalanceCents: 50000, openingDate: '2026-12-01', color: '#123456' }
];

test('resumo mensal considera somente receitas e despesas do mês selecionado', () => {
    const context = makeContext({ accounts, transactions: [
        { type: 'income', amount: 1500, date: '2026-12-02' },
        { type: 'expense', amount: 200, date: '2026-12-03' },
        { type: 'transfer', amount: 100, date: '2026-12-04' },
        { type: 'income', amount: 999, date: '2026-11-30' }
    ] });
    const result = vm.runInContext("getFinanceMonthSummary('2026-12')", context);
    assert.equal(result.incomeCents, 150000);
    assert.equal(result.expenseCents, 20000);
    assert.equal(result.balanceCents, 130000);
});

test('patrimônio atual soma os saldos das contas sem contar transferência duas vezes', () => {
    const context = makeContext({ accounts, transactions: [
        { type: 'transfer', amount: 100, date: '2026-12-05', sourceAccountId: 'cash', destinationAccountId: 'bank' },
        { type: 'expense', amount: 25, date: '2026-12-06', accountId: 'bank' }
    ] });
    assert.equal(vm.runInContext("getFinancePatrimonyCents('2026-12-08')", context), 347450);
});

test('histórico mensal reconstrói saldos no fechamento e usa a data atual no mês em andamento', () => {
    const context = makeContext({ accounts: [
        { id: 'cash', name: 'Caixa', type: 'wallet', openingBalanceCents: 10000, openingDate: '2026-11-15', color: '#123456' }
    ], transactions: [
        { type: 'income', amount: 50, date: '2026-11-20', accountId: 'cash' },
        { type: 'expense', amount: 10, date: '2026-12-03', accountId: 'cash' }
    ] });
    const history = vm.runInContext("getFinanceMonthlyPatrimonyHistory('2026-12-08')", context);
    assert.equal(history.length, 2);
    assert.equal(history[0].month, '2026-12');
    assert.equal(history[0].asOfDate, '2026-12-08');
    assert.equal(history[0].patrimonyCents, 14000);
    assert.equal(history[1].month, '2026-11');
    assert.equal(history[1].asOfDate, '2026-11-30');
    assert.equal(history[1].patrimonyCents, 15000);
});

test('não cria histórico patrimonial quando não existem contas', () => {
    const context = makeContext();
    assert.deepEqual(JSON.parse(JSON.stringify(vm.runInContext("getFinanceMonthlyPatrimonyHistory('2026-12-08')", context))), []);
});

test('salva automaticamente o fechamento de mês encerrado e não o duplica ao reabrir', () => {
    const context = makeContext({ accounts: [
        { id: 'cash', name: 'Caixa', type: 'wallet', openingBalanceCents: 10000, openingDate: '2026-12-01', color: '#123456' }
    ], transactions: [
        { id: 'income', type: 'income', amount: 100, date: '2026-12-15', accountId: 'cash' }
    ], today: '2027-01-02' });

    vm.runInContext('ensureFinanceMonthlyClosings()', context);
    const first = JSON.parse(context.localStorage.getItem('mindhub_finance_patrimony_history_v1'));
    assert.equal(first.length, 1);
    assert.equal(first[0].month, '2026-12');
    assert.equal(first[0].asOfDate, '2026-12-31');
    assert.equal(first[0].patrimonyCents, 20000);

    context.state.finances[0].amount = 250;
    vm.runInContext('ensureFinanceMonthlyClosings()', context);
    const second = JSON.parse(context.localStorage.getItem('mindhub_finance_patrimony_history_v1'));
    assert.equal(second.length, 1);
    assert.equal(second[0].patrimonyCents, 20000);
});
