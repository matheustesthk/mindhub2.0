// js/modules/finance/reports.js
// Relatórios e fechamentos patrimoniais mensais, sem alterar as transações existentes.
const FINANCE_PATRIMONY_HISTORY_KEY = 'mindhub_finance_patrimony_history_v1';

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

    return { month: monthKey, incomeCents, expenseCents, balanceCents: incomeCents - expenseCents };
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
    return year.toString().padStart(4, '0') + '-' + month.toString().padStart(2, '0') + '-' + String(lastDay).padStart(2, '0');
}

function loadFinancePatrimonyClosings() {
    try {
        const raw = localStorage.getItem(FINANCE_PATRIMONY_HISTORY_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(item =>
            item && /^\d{4}-\d{2}$/.test(item.month) &&
            financeNormalizeDate(item.asOfDate) &&
            Number.isSafeInteger(item.patrimonyCents)
        );
    } catch (error) {
        console.error('Não foi possível carregar o histórico patrimonial:', error);
        return [];
    }
}

function saveFinancePatrimonyClosings(closings) {
    try {
        localStorage.setItem(FINANCE_PATRIMONY_HISTORY_KEY, JSON.stringify(closings));
        return true;
    } catch (error) {
        console.error('Não foi possível salvar os fechamentos patrimoniais:', error);
        return false;
    }
}

// Executado na inicialização. Se o usuário não abrir o MindHub no último dia,
// o fechamento é registrado na próxima abertura, usando o último dia do mês encerrado.
function ensureFinanceMonthlyClosings(referenceDate = getLocalDateKey()) {
    const cutoff = financeNormalizeDate(referenceDate);
    if (!cutoff) return loadFinancePatrimonyClosings();

    const accountDates = getFinanceAccounts().map(account => financeNormalizeDate(account.openingDate)).filter(Boolean);
    if (!accountDates.length) return loadFinancePatrimonyClosings();

    const earliestMonth = accountDates.sort()[0].slice(0, 7);
    const [startYear, startMonth] = earliestMonth.split('-').map(Number);
    const [currentYear, currentMonth] = cutoff.slice(0, 7).split('-').map(Number);
    const firstIndex = startYear * 12 + startMonth - 1;
    const lastClosedIndex = currentYear * 12 + currentMonth - 2;
    const closings = loadFinancePatrimonyClosings();
    const knownMonths = new Set(closings.map(item => item.month));
    let changed = false;

    for (let index = firstIndex; index <= lastClosedIndex; index++) {
        const year = Math.floor(index / 12);
        const month = index % 12 + 1;
        const monthKey = year.toString().padStart(4, '0') + '-' + String(month).padStart(2, '0');
        if (knownMonths.has(monthKey)) continue;
        const asOfDate = financeMonthEndDate(monthKey);
        closings.push({
            month: monthKey,
            asOfDate,
            patrimonyCents: getFinancePatrimonyCents(asOfDate),
            generatedAt: new Date().toISOString()
        });
        knownMonths.add(monthKey);
        changed = true;
    }

    if (changed) saveFinancePatrimonyClosings(closings);
    return closings;
}

function getFinanceMonthlyPatrimonyHistory(referenceDate = getLocalDateKey()) {
    const cutoff = financeNormalizeDate(referenceDate);
    if (!cutoff) throw new TypeError('Informe uma data de referência válida.');

    if (!getFinanceAccounts().length) {
        return loadFinancePatrimonyClosings()
            .sort((a, b) => b.month.localeCompare(a.month))
            .map(item => ({ ...item, isCurrentMonth: false }));
    }
    const closings = ensureFinanceMonthlyClosings(cutoff);
    const closedMonths = closings.map(item => ({ ...item, isCurrentMonth: false }));
    const currentMonth = cutoff.slice(0, 7);
    const currentSnapshot = {
        month: currentMonth,
        asOfDate: cutoff,
        patrimonyCents: getFinancePatrimonyCents(cutoff),
        isCurrentMonth: true
    };

    return [currentSnapshot, ...closedMonths.filter(item => item.month < currentMonth)]
        .sort((a, b) => b.month.localeCompare(a.month));
}
