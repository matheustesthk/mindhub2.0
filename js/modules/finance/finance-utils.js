// js/modules/finance/finance-utils.js
// Conversões genéricas preservam o sinal: valores negativos são válidos
// nesta camada matemática. Regras de cada tipo de movimentação pertencem ao domínio.
function financeToCents(value) {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
        throw new TypeError('Valor financeiro inválido.');
    }
    const amount = Number(value);
    if (!Number.isFinite(amount)) throw new TypeError('Valor financeiro inválido.');

    // Arredondamento decimal simétrico, inclusive para valores negativos.
    return Math.sign(amount) * Math.round((Math.abs(amount) + Number.EPSILON) * 100);
}

function financeFromCents(cents) {
    if (!Number.isSafeInteger(cents)) throw new TypeError('Valor em centavos inválido.');
    return cents / 100;
}

function financeFormatCurrency(value, currency = 'BRL', locale = 'pt-BR') {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
        throw new TypeError('Valor financeiro inválido.');
    }
    const amount = Number(value);
    if (!Number.isFinite(amount)) throw new TypeError('Valor financeiro inválido.');
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
}

function financeNormalizeDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';

    const [year, month, day] = value.split('-').map(Number);
    if (year < 1 || month < 1 || month > 12) return '';

    const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return day >= 1 && day <= daysInMonth[month - 1] ? value : '';
}
