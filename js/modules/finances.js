// js/modules/finances.js
let finChartInstance = null;

function financeMonthLabel(monthKey) {
    const [year, month] = monthKey.split('-').map(Number);
    return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })
        .format(new Date(year, month - 1, 1));
}

function renderFinancePatrimonyHistory() {
    const container = document.getElementById('finance-patrimony-history');
    if (!container) return;
    if (typeof getFinanceMonthlyPatrimonyHistory !== 'function') return;
    const history = getFinanceMonthlyPatrimonyHistory();
    if (!history.length) {
        container.innerHTML = '<p class="text-xs text-gray-400 py-3">Cadastre uma conta com saldo inicial para começar o histórico patrimonial.</p>';
        return;
    }

    container.innerHTML = history.map(item => {
        const date = item.asOfDate.split('-').reverse().join('/');
        const label = item.isCurrentMonth ? 'Parcial até ' + date : 'Fechamento em ' + date;
        return `
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-3 border-b border-dark-border last:border-0">
                <div>
                    <p class="text-xs font-bold text-white capitalize">${escapeHtml(financeMonthLabel(item.month))}</p>
                    <p class="text-[10px] text-gray-400">${escapeHtml(label)}</p>
                </div>
                <p class="text-sm font-bold text-brand-400">${financeFormatCurrency(financeFromCents(item.patrimonyCents))}</p>
            </div>
        `;
    }).join('');
}

function renderFinances() {
    const monthInput = document.getElementById('finance-month-filter');
    const currentMonth = getLocalMonthKey();
    if (monthInput && !/^\d{4}-\d{2}$/.test(monthInput.value || '')) monthInput.value = currentMonth;
    const selectedMonth = monthInput?.value || currentMonth;
    const hasFinanceReports = typeof getFinanceMonthSummary === 'function';
    const summary = hasFinanceReports
        ? getFinanceMonthSummary(selectedMonth)
        : state.finances.reduce((totals, item) => {
            if (item.type === 'income') totals.income += Number(item.amount || 0);
            if (item.type === 'expense') totals.expense += Number(item.amount || 0);
            return totals;
        }, { income: 0, expense: 0 });

    const income = hasFinanceReports ? financeFromCents(summary.incomeCents) : summary.income;
    const expense = hasFinanceReports ? financeFromCents(summary.expenseCents) : summary.expense;
    const balance = hasFinanceReports ? financeFromCents(summary.balanceCents) : income - expense;
    const formatSummaryCurrency = value => hasFinanceReports
        ? financeFormatCurrency(value)
        : 'R$ ' + Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    document.getElementById('fin-income').textContent = formatSummaryCurrency(income);
    document.getElementById('fin-expense').textContent = formatSummaryCurrency(expense);
    document.getElementById('fin-balance').textContent = formatSummaryCurrency(balance);

    const monthLabel = document.getElementById('finance-summary-month');
    if (monthLabel && hasFinanceReports) monthLabel.textContent = financeMonthLabel(selectedMonth);

    const patrimonyElement = document.getElementById('fin-patrimony');
    if (patrimonyElement && typeof getFinancePatrimonyCents === 'function') {
        patrimonyElement.textContent = financeFormatCurrency(financeFromCents(getFinancePatrimonyCents()));
    }

    const listContainer = document.getElementById('finance-list');
    const sortedTransactions = [...state.finances].sort((a, b) =>
        String(b.date || '').localeCompare(String(a.date || '')) ||
        String(b.createdAt || b.id || '').localeCompare(String(a.createdAt || a.id || ''))
    );

    listContainer.innerHTML = sortedTransactions.map(transaction => {
        const isIncome = transaction.type === 'income';
        const isExpense = transaction.type === 'expense';
        const isTransfer = transaction.type === 'transfer';
        const supported = isIncome || isExpense || isTransfer;
        const colorClass = isIncome ? 'text-brand-400' : isExpense ? 'text-rose-400' : isTransfer ? 'text-sky-400' : 'text-gray-400';
        const iconClass = isIncome ? 'fa-arrow-down-left' : isExpense ? 'fa-arrow-up-right' : isTransfer ? 'fa-right-left' : 'fa-circle-question';
        const iconBackground = isIncome ? 'bg-brand-500/10' : isExpense ? 'bg-rose-500/10' : isTransfer ? 'bg-sky-500/10' : 'bg-gray-500/10';
        const typeLabel = isIncome ? 'Receita' : isExpense ? 'Despesa' : isTransfer ? 'Transferência' : 'Tipo não classificado: ' + String(transaction.type || 'ausente');
        const amountPrefix = isIncome ? '+' : isExpense ? '−' : '';
        let accountLabel = 'Sem conta vinculada';

        if (isTransfer) {
            const source = getFinanceAccountById(transaction.sourceAccountId || transaction.fromAccountId);
            const destination = getFinanceAccountById(transaction.destinationAccountId || transaction.toAccountId);
            accountLabel = (source ? source.name : 'Conta excluída') + ' → ' +
                (destination ? destination.name : 'Conta excluída');
        } else if (transaction.accountId) {
            const account = getFinanceAccountById(transaction.accountId);
            accountLabel = account ? account.name : 'Conta excluída';
        }

        const description = transaction.title || (isTransfer ? 'Transferência entre contas' : 'Movimentação');
        const category = isTransfer ? 'Transferência' : (transaction.category || 'Outros');
        const actions = supported ? `
            <div class="flex items-center gap-2 shrink-0">
                <button type="button" onclick="openModal('finance', '${escapeHtml(transaction.id)}')" aria-label="Editar transação" title="Editar" class="text-gray-500 hover:text-brand-400 px-2 py-1 rounded border border-dark-border"><i class="fa-solid fa-pen"></i></button>
                <button type="button" onclick="deleteFinanceTransaction('${escapeHtml(transaction.id)}')" aria-label="Excluir transação" title="Excluir" class="text-gray-500 hover:text-rose-400 px-2 py-1 rounded border border-dark-border"><i class="fa-solid fa-trash"></i></button>
            </div>` : '';

        return `
            <article class="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div class="flex items-start gap-3 min-w-0">
                    <div class="w-9 h-9 rounded-lg ${iconBackground} ${colorClass} flex items-center justify-center shrink-0">
                        <i class="fa-solid ${iconClass}"></i>
                    </div>
                    <div class="min-w-0">
                        <p class="font-bold text-white break-words">${escapeHtml(description)}</p>
                        <p class="text-[10px] text-gray-400 break-words">${escapeHtml(typeLabel)} • ${escapeHtml(category)} • ${escapeHtml(transaction.date || 'Sem data')}</p>
                        <p class="text-[10px] text-gray-400 break-words">${escapeHtml(accountLabel)}</p>
                    </div>
                </div>
                <div class="flex items-center justify-between sm:justify-end gap-3 sm:ml-3">
                    <span class="font-bold ${colorClass} whitespace-nowrap">${amountPrefix} ${financeFormatCurrency(Number(transaction.amount || 0))}</span>
                    ${actions}
                </div>
            </article>
        `;
    }).join('');

    const ctx = document.getElementById('finance-chart-main');
    const emptyChart = document.getElementById('finance-chart-empty');
    if (ctx && typeof Chart !== 'undefined') {
        const categories = {};
        state.finances.filter(item => item.type === 'expense' && String(item.date || '').slice(0, 7) === selectedMonth).forEach(item => {
            const amount = Number(item.amount || 0);
            if (!Number.isFinite(amount) || amount <= 0) return;
            const category = item.category || 'Outros';
            categories[category] = (categories[category] || 0) + amount;
        });

        if (finChartInstance) {
            finChartInstance.destroy();
            finChartInstance = null;
        }
        const hasExpenses = Object.keys(categories).length > 0;
        ctx.hidden = !hasExpenses;
        if (emptyChart) emptyChart.hidden = hasExpenses;
        if (hasExpenses) {
            finChartInstance = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: Object.keys(categories),
                    datasets: [{
                        label: 'Gastos R$',
                        data: Object.values(categories),
                        backgroundColor: '#f43f5e',
                        borderRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: {
                        x: { ticks: { color: '#9ca3af', font: { size: 10 } }, grid: { display: false } },
                        y: { ticks: { color: '#9ca3af', font: { size: 10 } }, grid: { color: '#1f2937' } }
                    }
                }
            });
        }
    }

    renderFinancePatrimonyHistory();
}

// Compatibilidade com chamadas antigas; a exclusão agora exige confirmação.
function deleteFinance(id) {
    return deleteFinanceTransaction(id);
}
