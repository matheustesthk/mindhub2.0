// js/modules/finance/finance-utils.js
// Utilitários puros para a evolução financeira. Valores legados permanecem intactos.
function financeToCents(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount)) throw new TypeError('Valor financeiro inválido.');
    return Math.round((amount + Number.EPSILON) * 100);
}

function financeFromCents(cents) {
    const value = Number(cents);
    if (!Number.isSafeInteger(value)) throw new TypeError('Valor em centavos inválido.');
    return value / 100;
}

function financeFormatCurrency(value, currency = 'BRL', locale = 'pt-BR') {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(0);
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
}

function financeNormalizeDate(value) {
    const date = String(value || '');
    return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '';
}
