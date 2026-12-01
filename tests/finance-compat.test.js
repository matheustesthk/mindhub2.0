const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const stateSource = fs.readFileSync('js/state.js', 'utf8');
const storageSource = fs.readFileSync('js/modules/finance/finance-storage.js', 'utf8');
const indexSource = fs.readFileSync('js/modules/finance/index.js', 'utf8');
const financesSource = fs.readFileSync('js/modules/finances.js', 'utf8');

function createStateContext(initialStorage) {
    const persisted = new Map();
    if (initialStorage !== null) persisted.set('mindhub_gui_data_v2', JSON.stringify(initialStorage));

    const context = {
        localStorage: {
            getItem: key => persisted.has(key) ? persisted.get(key) : null,
            setItem: (key, value) => persisted.set(key, String(value))
        },
        Date, JSON, Math, Number, String, Boolean, Array, Object, console,
        alert: () => {},
        confirm: () => true,
        refreshUI: () => {}
    };
    vm.createContext(context);
    vm.runInContext(stateSource, context, { filename: 'state.js' });
    return { context, persisted };
}

function toPlain(value) {
    return JSON.parse(JSON.stringify(value));
}

test('ciclo completo loadState/saveState/loadState preserva tipos, valores e campos adicionais', () => {
    const saved = {
        tasks: [{ id: 'task-1', title: 'Tarefa preservada', customTaskField: 'task-extra' }],
        finances: [
            { id: 'f-income', title: 'Receita', amount: 100.25, type: 'income', category: 'Salário', date: '2026-12-01', metadata: { origin: 'import' } },
            { id: 'f-expense', title: 'Despesa', amount: 20.5, type: 'expense', category: 'Casa', date: '2026-12-01', installment: 2 },
            { id: 'f-transfer', title: 'Transferência', amount: 75, type: 'transfer', category: 'Entre contas', date: '2026-12-01', sourceAccountId: 'account-a', destinationAccountId: 'account-b' },
            { id: 'f-custom', title: 'Tipo futuro', amount: -2.5, type: 'adjustment', category: 'Outros', date: '2026-12-01', auditTag: 'preservar', nested: { code: 9 } }
        ],
        habits: [{ id: 'h-1', title: 'Hábito preservado', completedDates: ['2026-12-01'], customHabitField: true }],
        notes: [{ id: 'n-1', title: 'Nota preservada', content: 'texto', customNoteField: 'note-extra' }],
        pomodoro: { focusMinutesToday: 12, sessionsToday: 1, customSetting: 'preservar' },
        wishlist: [{ id: 'w-1', title: 'Desejo preservado', targetAmount: 10, savedAmount: 2, customWishField: 'wish-extra' }]
    };

    const persisted = new Map([['mindhub_gui_data_v2', JSON.stringify(saved)]]);
    const context = {
        localStorage: {
            getItem: key => persisted.has(key) ? persisted.get(key) : null,
            setItem: (key, value) => persisted.set(key, String(value))
        },
        Date, JSON, Math, Number, String, Boolean, Array, Object, console,
        alert: () => {},
        confirm: () => true,
        refreshUI: () => {}
    };
    vm.createContext(context);

    // Primeiro carregamento e salvamento real usam a mesma instância de state.js.
    vm.runInContext(stateSource, context, { filename: 'state-initial-load.js' });
    const loadedBeforeSave = toPlain(vm.runInContext('state', context));
    const originalFinanceRecords = toPlain(loadedBeforeSave.finances);
    assert.deepEqual(loadedBeforeSave.finances, toPlain(saved.finances));
    assert.equal(loadedBeforeSave.tasks[0].customTaskField, 'task-extra');
    vm.runInContext('saveState()', context);
    assert.equal(persisted.has('mindhub_gui_data_v2'), true);

    const reloadedContext = {
        localStorage: { getItem: key => persisted.has(key) ? persisted.get(key) : null },
        Date, JSON, Math, Number, String, Boolean, Array, Object, console
    };
    vm.createContext(reloadedContext);
    vm.runInContext(stateSource, reloadedContext, { filename: 'state-reloaded.js' });

    const reloaded = toPlain(vm.runInContext('state', reloadedContext));
    assert.deepEqual(reloaded.finances, originalFinanceRecords);
    assert.deepEqual(reloaded.finances.map(item => item.type), ['income', 'expense', 'transfer', 'adjustment']);
    assert.deepEqual(reloaded.finances.map(item => item.amount), [100.25, 20.5, 75, -2.5]);
    assert.equal(reloaded.finances[0].metadata.origin, 'import');
    assert.equal(reloaded.finances[1].installment, 2);
    assert.equal(reloaded.finances[2].sourceAccountId, 'account-a');
    assert.equal(reloaded.finances[2].destinationAccountId, 'account-b');
    assert.equal(reloaded.finances[3].auditTag, 'preservar');
    assert.equal(reloaded.finances[3].nested.code, 9);

    assert.equal(reloaded.tasks[0].customTaskField, 'task-extra');
    assert.equal(reloaded.habits[0].customHabitField, true);
    assert.equal(reloaded.notes[0].customNoteField, 'note-extra');
    assert.equal(reloaded.pomodoro.customSetting, 'preservar');
    assert.equal(reloaded.wishlist[0].customWishField, 'wish-extra');
});

test('a inicialização financeira é idempotente e mantém a referência da coleção', () => {
    const transactions = [{ id: 'keep', type: 'income', amount: 42 }];
    const context = { state: { finances: transactions }, Array, Object, TypeError, console };
    vm.createContext(context);
    vm.runInContext(storageSource, context, { filename: 'finance-storage.js' });
    vm.runInContext(indexSource, context, { filename: 'finance-index.js' });

    const first = vm.runInContext('initializeFinanceModule()', context);
    const second = vm.runInContext('initializeFinanceModule()', context);
    assert.equal(first, transactions);
    assert.equal(second, transactions);
    assert.equal(context.state.finances, transactions);
    assert.equal(context.state.finances.length, 1);
});

test('cálculos financeiros não reclassificam valores negativos nem tipos futuros', () => {
    const records = [
        { type: 'income', amount: 100, date: '2026-12-01', category: 'Trabalho' },
        { type: 'income', amount: -15, date: '2026-12-01', category: 'Estorno de receita' },
        { type: 'expense', amount: 40, date: '2026-12-01', category: 'Casa' },
        { type: 'expense', amount: -5, date: '2026-12-01', category: 'Estorno de despesa' },
        { type: 'transfer', amount: -500, date: '2026-12-01', category: 'Transferência' },
        { type: 'adjustment', amount: -1000, date: '2026-12-01', category: 'Ajuste' }
    ];
    const context = {
        state: { finances: records },
        getLocalMonthKey: () => '2026-12',
        financeFormatCurrency: value => 'R$ ' + Number(value).toFixed(2),
        document: { getElementById: () => ({ textContent: '', innerHTML: '' }) },
        escapeHtml: value => String(value ?? ''),
        Chart: undefined,
        Number, String, Object, Array, Math
    };
    vm.createContext(context);
    vm.runInContext(financesSource, context, { filename: 'finances.js' });

    const totals = vm.runInContext(`(() => {
        const monthFinances = state.finances.filter(f => String(f.date || '').slice(0, 7) === getLocalMonthKey());
        const income = monthFinances.filter(f => f.type === 'income').reduce((sum, item) => sum + Number(item.amount || 0), 0);
        const expenses = monthFinances.filter(f => f.type === 'expense').reduce((sum, item) => sum + Number(item.amount || 0), 0);
        return { income, expenses, balance: income - expenses };
    })()`, context);

    assert.deepEqual(toPlain(totals), { income: 85, expenses: 35, balance: 50 });
});

test('cartões totalizam o histórico inteiro, mesmo com transações de outros meses', () => {
    const elements = {
        'fin-income': { textContent: '' },
        'fin-expense': { textContent: '' },
        'fin-balance': { textContent: '' },
        'finance-list': { innerHTML: '' },
        'finance-chart-main': null
    };
    const context = {
        state: {
            finances: [
                { id: 'expense-old', title: 'Despesa antiga', amount: 1800, type: 'expense', category: 'Casa', date: '2026-10-15' },
                { id: 'income-old', title: 'Receita antiga', amount: 1800, type: 'income', category: 'Trabalho', date: '2026-10-20' },
                { id: 'income-recent', title: 'Receita recente', amount: 200, type: 'income', category: 'Extra', date: '2026-11-28' }
            ]
        },
        getLocalMonthKey: () => '2026-12',
        financeFormatCurrency: value => 'R$ ' + Number(value).toFixed(2),
        getFinanceAccountById: () => null,
        document: { getElementById: id => elements[id] || null },
        escapeHtml: value => String(value ?? ''),
        Chart: undefined,
        Number, String, Object, Array, Math
    };
    vm.createContext(context);
    vm.runInContext(financesSource, context, { filename: 'finances-all-time-totals.js' });

    assert.doesNotThrow(() => vm.runInContext('renderFinances()', context));
    assert.equal(elements['fin-income'].textContent, 'R$ 2.000,00');
    assert.equal(elements['fin-expense'].textContent, 'R$ 1.800,00');
    assert.equal(elements['fin-balance'].textContent, 'R$ 200,00');
});

test('renderFinances identifica transferências e tipos desconhecidos sem somá-los como receitas ou despesas', () => {
    const elements = {
        'fin-income': { textContent: '' },
        'fin-expense': { textContent: '' },
        'fin-balance': { textContent: '' },
        'finance-list': { innerHTML: '' },
        'finance-chart-main': null
    };
    const context = {
        state: {
            finances: [
                { id: '1', title: 'Receita', amount: 100, type: 'income', category: 'Trabalho', date: '2026-12-01' },
                { id: '2', title: 'Despesa', amount: 30, type: 'expense', category: 'Casa', date: '2026-12-01' },
                { id: '3', title: 'Transferência', amount: 500, type: 'transfer', category: 'Contas', date: '2026-12-01' },
                { id: '4', title: 'Ajuste futuro', amount: -7, type: 'adjustment', category: 'Outros', date: '2026-12-01' }
            ]
        },
        getLocalMonthKey: () => '2026-12',
        financeFormatCurrency: value => 'R$ ' + Number(value).toFixed(2),
        getFinanceAccountById: () => null,
        document: { getElementById: id => elements[id] || null },
        escapeHtml: value => String(value ?? ''),
        Chart: undefined,
        Number, String, Object, Array, Math
    };
    vm.createContext(context);
    vm.runInContext(financesSource, context, { filename: 'finances-render.js' });

    assert.doesNotThrow(() => vm.runInContext('renderFinances()', context));
    assert.match(elements['finance-list'].innerHTML, /Transferência/);
    assert.match(elements['finance-list'].innerHTML, /Transferência • Transferência/);
    assert.doesNotMatch(elements['finance-list'].innerHTML, /Tipo não classificado: transfer/);
    assert.match(elements['finance-list'].innerHTML, /Tipo não classificado: adjustment/);
    assert.equal(elements['fin-income'].textContent, 'R$ 100,00');
    assert.equal(elements['fin-expense'].textContent, 'R$ 30,00');
    assert.equal(elements['fin-balance'].textContent, 'R$ 70,00');
});
