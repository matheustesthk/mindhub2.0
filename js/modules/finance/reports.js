// js/modules/finance/reports.js
// Relatórios calculados a partir das contas e transações existentes.
// Nenhum fechamento é gravado: os saldos históricos são reconstruídos por data,
// evitando duplicidade, alterações retroativas e novas chaves de armazenamento.

function getFinanceMonthSummary(monthKey) {
    if (!/^\d{4}-\d{2}$/.test(String(monthKey || ''))) {
        throw new TypeError('Informe um mês válido para o resumo financeiro.');
    }

    let incomeCents = 0;
    let expenseCents = 0;
    getFinanceTransactions().forEach(transaction => {
        if (String(transaction.date || '').slice(0, 7) !== monthKey) return;
        if (transaction.type !== 'income' && transaction.type !== 'expense') return;
        try {
            const cents = financeToCents(transaction.amount);
            if (cents <= 0) return;
            if (transaction.type === 'income') incomeCents += cents;
            else expenseCents += cents;
        } catch (_) {
            // Lançamentos inválidos ou legados não numéricos não entram nos totais.
        }
    });

    return {
        month: monthKey,
        incomeCents,
        expenseCents,
        balanceCents: incomeCents - expenseCents
    };
}

function getFinancePatrimonyCents(asOfDate = getLocalDateKey()) {
    const cutoff = financeNormalizeDate(asOfDate);
    if (!cutoff) throw new TypeError('Informe uma data válida para calcular o patrimônio.');
    return getFinanceAccounts().reduce((total, account) => {
        return total + calculateFinanceAccountBalanceCents(account, cutoff);
    }, 0);
}

function financeMonthEndDate(monthKey) {
    if (!/^\d{4}-\d{2}$/.test(String(monthKey || ''))) return '';
    const [year, month] = monthKey.split('-').map(Number);
    const lastDay = new Date(year, month, 0).getDate();
    return year.toString().padStart(4, '0') + '-' +
        month.toString().padStart(2, '0') + '-' + String(lastDay).padStart(2, '0');
}

function getFinanceMonthlyPatrimonyHistory(referenceDate = getLocalDateKey()) {
    const cutoff = financeNormalizeDate(referenceDate);
    if (!cutoff) throw new TypeError('Informe uma data de referência válida.');

    const accountDates = getFinanceAccounts()
        .map(account => financeNormalizeDate(account.openingDate))
        .filter(Boolean);
    if (!accountDates.length) return [];

    const earliest = accountDates.sort()[0].slice(0, 7);
    const [startYear, startMonth] = earliest.split('-').map(Number);
    const [endYear, endMonth] = cutoff.slice(0, 7).split('-').map(Number);
    const startIndex = startYear * 12 + startMonth - 1;
    const endIndex = endYear * 12 + endMonth - 1;
    const history = [];

    for (let index = startIndex; index <= endIndex; index++) {
        const year = Math.floor(index / 12);
        const month = index % 12 + 1;
        const monthKey = year.toString().padStart(4, '0') + '-' + String(month).padStart(2, '0');
        const monthEnd = financeMonthEndDate(monthKey);
        const asOfDate = monthEnd > cutoff ? cutoff : monthEnd;
        history.push({
            month: monthKey,
            asOfDate,
            patrimonyCents: getFinancePatrimonyCents(asOfDate),
            isCurrentMonth: monthKey === cutoff.slice(0, 7)
        });
    }

    return history.reverse();
}
