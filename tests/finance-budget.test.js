const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('js/modules/finance/budget.js', 'utf8');
const store = new Map();
const sandbox = {
  localStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
  console, Date, Math, Number, String, JSON, TypeError, Error,
  Intl, globalThis: {}
};
vm.createContext(sandbox);
vm.runInContext(source, sandbox, { filename: 'budget.js' });
const run = expression => vm.runInContext(expression, sandbox);

test('inicializa vazio e persiste somente na chave isolada', () => {
  const data = run('financeBudgetLoad()');
  assert.deepEqual(Array.from(data.income), []);
  assert.deepEqual(Array.from(data.expenses), []);
  assert.deepEqual(Array.from(data.debts), []);
  assert.equal(store.size, 1);
  assert.ok(store.has('mindhub_finance_budget_v1'));
});

test('converte valores brasileiros para centavos e rejeita entradas inválidas', () => {
  assert.equal(run("financeBudgetParseCents('1.234,56')"), 123456);
  assert.equal(run("financeBudgetParseCents('25,9')"), 2590);
  for (const value of ['', 'abc', '0', '-2', '1,999']) {
    assert.throws(() => run('financeBudgetParseCents(' + JSON.stringify(value) + ')'));
  }
});

test('adiciona, calcula, edita e exclui itens sem misturar categorias', () => {
  const first = run("financeBudgetUpsert('income', {name:'Salário fictício', amountCents:250000, id:'income-1'})");
  run("financeBudgetUpsert('expenses', {name:'Despesa teste', amountCents:75000, id:'expense-1'})");
  assert.equal(run('financeBudgetCentsTotal(financeBudgetLoad().income)'), 250000);
  assert.equal(run('financeBudgetCentsTotal(financeBudgetLoad().expenses)'), 75000);
  run("financeBudgetUpsert('income', {name:'Renda atualizada', amountCents:300000, id:'income-1'})");
  assert.equal(run("financeBudgetLoad().income[0].name"), 'Renda atualizada');
  run("financeBudgetDelete('income', 'income-1')");
  assert.equal(run('financeBudgetLoad().income.length'), 0);
  assert.equal(run('financeBudgetLoad().expenses.length'), 1);
  assert.equal(first.id, 'income-1');
});

test('valida descrição e valores positivos seguros', () => {
  assert.throws(() => run("financeBudgetUpsert('debts', {name:' ', amountCents:100})"));
  assert.throws(() => run("financeBudgetUpsert('debts', {name:'Teste', amountCents:0})"));
  assert.throws(() => run("financeBudgetUpsert('other', {name:'Teste', amountCents:100})"));
});

test('escapa conteúdo inserido pelo usuário antes de renderizar', () => {
  assert.equal(run("financeBudgetEscape('<img src=x onerror=1>')"), '&lt;img src=x onerror=1&gt;');
});
