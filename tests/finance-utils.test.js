const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('js/modules/finance/finance-utils.js', 'utf8');
const finance = {};
vm.createContext(finance);
vm.runInContext(source, finance, { filename: 'finance-utils.js' });

test('converte reais em centavos com arredondamento decimal', () => {
    assert.equal(finance.financeToCents(12.34), 1234);
    assert.equal(finance.financeToCents('0.10'), 10);
    assert.equal(finance.financeToCents(1.005), 101);
    assert.equal(finance.financeToCents(0), 0);
});

test('converte centavos em reais, incluindo valores negativos', () => {
    assert.equal(finance.financeFromCents(1234), 12.34);
    assert.equal(finance.financeFromCents(-1234), -12.34);
    assert.equal(finance.financeFromCents(0), 0);
});

const isTypeError = error => error && error.name === 'TypeError';

test('rejeita entradas inválidas nas conversões monetárias', () => {
    for (const value of [null, undefined, '', true, NaN, Infinity, 'abc']) {
        assert.throws(() => finance.financeToCents(value), isTypeError);
    }
    for (const value of [1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '123']) {
        assert.throws(() => finance.financeFromCents(value), isTypeError);
    }
});

test('mantém o sinal de valores negativos na conversão para centavos', () => {
    assert.equal(finance.financeToCents(-12.34), -1234);
    assert.equal(finance.financeToCents(-1.005), -101);
});

test('formata valores em BRL', () => {
    assert.equal(finance.financeFormatCurrency(1234.5), 'R$ 1.234,50');
    assert.equal(finance.financeFormatCurrency(-12.3), '-R$ 12,30');
    assert.throws(() => finance.financeFormatCurrency('valor'), isTypeError);
});

test('valida datas reais no padrão ISO', () => {
    assert.equal(finance.financeNormalizeDate('2024-02-29'), '2024-02-29');
    assert.equal(finance.financeNormalizeDate('2026-12-01'), '2026-12-01');
    for (const value of [
        '2025-02-29', '2026-02-29', '2026-04-31',
        '2026-13-01', '2026-00-10', '2026-01-00',
        '0000-01-01', '2026-2-01', '01/12/2026', '', null
    ]) {
        assert.equal(finance.financeNormalizeDate(value), '', String(value));
    }
});
