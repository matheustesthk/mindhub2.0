const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const stateSource = fs.readFileSync('js/state.js', 'utf8');
const storageSource = fs.readFileSync('js/modules/finance/finance-storage.js', 'utf8');
const indexSource = fs.readFileSync('js/modules/finance/index.js', 'utf8');

test('loadState preserva transferências, valores e campos adicionais dos registros financeiros', () => {
    const saved = {
        tasks: [{ id: 'task-1', title: 'Tarefa preservada' }],
        finances: [
            { id: 'f-1', title: 'Receita', amount: 100.25, type: 'income', category: 'Salário', date: '2026-12-01' },
            { id: 'f-2', title: 'Despesa', amount: 20.5, type: 'expense', category: 'Casa', date: '2026-12-01' },
            { id: 'f-3', title: 'Transferência futura', amount: 75, type: 'transfer', category: 'Entre contas', date: '2026-12-01', sourceAccountId: 'a', destinationAccountId: 'b' },
            { id: 'f-4', title: 'Ajuste assinado', amount: -2.5, type: 'adjustment', category: 'Outros', date: '2026-12-01', auditTag: 'preservar' }
        ],
        habits: [{ id: 'h-1', title: 'Hábito preservado' }],
        notes: [{ id: 'n-1', title: 'Nota preservada', content: 'texto' }],
        pomodoro: { focusMinutesToday: 12, sessionsToday: 1, customSetting: 'preservar' },
        wishlist: [{ id: 'w-1', title: 'Desejo preservado', targetAmount: 10, savedAmount: 2 }]
    };
    const context = {
        localStorage: { getItem: key => key === 'mindhub_gui_data_v2' ? JSON.stringify(saved) : null },
        Date,
        JSON,
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
        console
    };
    vm.createContext(context);
    vm.runInContext(stateSource, context, { filename: 'state.js' });
    const loaded = vm.runInContext('state', context);

    assert.equal(vm.runInContext('STORAGE_KEY', context), 'mindhub_gui_data_v2');
    assert.equal(loaded.finances.length, 4);
    assert.equal(loaded.finances[2].type, 'transfer');
    assert.equal(loaded.finances[2].amount, 75);
    assert.equal(loaded.finances[2].sourceAccountId, 'a');
    assert.equal(loaded.finances[3].type, 'adjustment');
    assert.equal(loaded.finances[3].amount, -2.5);
    assert.equal(loaded.finances[3].auditTag, 'preservar');
    assert.equal(loaded.tasks[0].title, 'Tarefa preservada');
    assert.equal(loaded.habits[0].title, 'Hábito preservado');
    assert.equal(loaded.notes[0].content, 'texto');
    assert.equal(loaded.pomodoro.customSetting, 'preservar');
    assert.equal(loaded.wishlist[0].title, 'Desejo preservado');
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
