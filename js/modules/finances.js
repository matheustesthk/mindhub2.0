// js/modules/finances.js
let finChartInstance = null;

function renderFinances() {
    const currentMonth = getLocalMonthKey();
    const monthFinances = state.finances.filter(f => String(f.date || '').slice(0, 7) === currentMonth);
    // Transferências movimentam contas, mas não são receitas nem despesas.
    const inc = state.finances.filter(f => f.type === 'income').reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const exp = state.finances.filter(f => f.type === 'expense').reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const bal = inc - exp;

    document.getElementById('fin-income').textContent = `R$ ${inc.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    document.getElementById('fin-expense').textContent = `R$ ${exp.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    document.getElementById('fin-balance').textContent = `R$ ${bal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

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
    if (ctx && typeof Chart !== 'undefined') {
        const categories = {};
        monthFinances.filter(item => item.type === 'expense').forEach(item => {
            categories[item.category || 'Outros'] = (categories[item.category || 'Outros'] || 0) + Number(item.amount || 0);
        });

        if (finChartInstance) finChartInstance.destroy();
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

// Compatibilidade com chamadas antigas; a exclusão agora exige confirmação.
function deleteFinance(id) {
    return deleteFinanceTransaction(id);
}
