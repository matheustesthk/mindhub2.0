// js/modules/finance/accounts.js
// Contas financeiras em armazenamento independente: não migra nem regrava o histórico legado.
const FINANCE_ACCOUNTS_STORAGE_KEY = 'mindhub_finance_accounts_v1';
const FINANCE_ACCOUNT_TYPES = Object.freeze({
    wallet: 'Carteira',
    checking: 'Conta corrente',
    savings: 'Conta poupança',
    other: 'Outra conta'
});

let financeAccounts = loadFinanceAccounts();

function loadFinanceAccounts() {
    try {
        const raw = localStorage.getItem(FINANCE_ACCOUNTS_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(item => item && typeof item === 'object' && !Array.isArray(item)).map(item => ({
            ...item,
            id: String(item.id || ''),
            name: String(item.name || ''),
            type: Object.prototype.hasOwnProperty.call(FINANCE_ACCOUNT_TYPES, item.type) ? item.type : 'other',
            openingBalanceCents: Number.isSafeInteger(item.openingBalanceCents) ? item.openingBalanceCents : 0,
            openingDate: financeNormalizeDate(item.openingDate) || '',
            color: /^#[0-9a-fA-F]{6}$/.test(item.color || '') ? item.color : '#6366f1'
        })).filter(item => item.id && item.name);
    } catch (error) {
        console.error('Não foi possível carregar as contas financeiras:', error);
        return [];
    }
}

function saveFinanceAccounts() {
    try {
        localStorage.setItem(FINANCE_ACCOUNTS_STORAGE_KEY, JSON.stringify(financeAccounts));
        renderFinanceAccounts();
        if (typeof renderFinances === 'function') renderFinances();
        return true;
    } catch (error) {
        console.error('Não foi possível salvar as contas financeiras:', error);
        alert('Não foi possível salvar as contas. Verifique o espaço disponível no navegador.');
        return false;
    }
}

function getFinanceAccounts() {
    return financeAccounts;
}

function getFinanceAccountById(id) {
    return financeAccounts.find(account => account.id === String(id || '')) || null;
}

function normalizeFinanceAccountInput(input) {
    const name = String(input?.name || '').trim().slice(0, 80);
    const type = String(input?.type || '');
    const openingDate = financeNormalizeDate(String(input?.openingDate || ''));
    const color = /^#[0-9a-fA-F]{6}$/.test(input?.color || '') ? input.color : '#6366f1';
    if (!name) throw new TypeError('Informe um nome para a conta.');
    if (!Object.prototype.hasOwnProperty.call(FINANCE_ACCOUNT_TYPES, type)) throw new TypeError('Selecione um tipo de conta válido.');
    if (!openingDate) throw new TypeError('Informe uma data válida para o saldo inicial.');
    const openingBalanceCents = financeToCents(input?.openingBalance);
    if (!Number.isSafeInteger(openingBalanceCents)) throw new TypeError('Informe um saldo inicial válido.');
    return { name, type, openingDate, openingBalanceCents, color };
}

function createFinanceAccount(input) {
    const normalized = normalizeFinanceAccountInput(input);
    const id = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : 'account-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
    const account = { id, ...normalized, createdAt: new Date().toISOString() };
    financeAccounts.push(account);
    return account;
}

function updateFinanceAccount(id, input) {
    const index = financeAccounts.findIndex(account => account.id === String(id || ''));
    if (index < 0) throw new Error('Conta não encontrada.');

    const current = financeAccounts[index];
    const normalized = normalizeFinanceAccountInput(input);
    const linkedTransactions = getFinanceTransactions().filter(transaction =>
        transaction.accountId === current.id ||
        (transaction.type === 'transfer' && (
            transaction.sourceAccountId === current.id || transaction.destinationAccountId === current.id ||
            transaction.fromAccountId === current.id || transaction.toAccountId === current.id
        ))
    );
    const openingDataChanged = normalized.openingDate !== current.openingDate
        || normalized.openingBalanceCents !== current.openingBalanceCents;

    if (openingDataChanged && linkedTransactions.length) {
        const excludedByNewDate = linkedTransactions.filter(transaction => {
            const date = financeNormalizeDate(transaction.date);
            return date && date < normalized.openingDate;
        }).length;
        const impact = excludedByNewDate
            ? '\n\nA nova data deixará ' + excludedByNewDate + ' movimentação(ões) anterior(es) fora do saldo calculado desta conta.'
            : '\n\nO saldo será recalculado com os novos dados iniciais.';
        const message = 'Você está alterando o saldo inicial ou sua data. ' +
            linkedTransactions.length + ' movimentação(ões) vinculada(s) serão mantidas no histórico.' +
            impact + '\n\nDeseja confirmar a alteração?';
        if (!confirm(message)) return null;
    }

    financeAccounts[index] = { ...current, ...normalized };
    return financeAccounts[index];
}

function deleteFinanceAccount(id) {
    const account = getFinanceAccountById(id);
    if (!account) return false;
    if (!confirm('Excluir a conta "' + account.name + '"? O histórico de transações será preservado, sem associação automática a outra conta.')) return false;
    financeAccounts = financeAccounts.filter(item => item.id !== account.id);
    return saveFinanceAccounts();
}

function calculateFinanceAccountBalanceCents(accountOrId, asOfDate = getLocalDateKey()) {
    const account = typeof accountOrId === 'string' ? getFinanceAccountById(accountOrId) : accountOrId;
    const cutoff = financeNormalizeDate(asOfDate);
    if (!account || !cutoff || !financeNormalizeDate(account.openingDate)) return 0;

    let balance = account.openingBalanceCents;
    getFinanceTransactions().forEach(transaction => {
        const isTransfer = transaction.type === 'transfer';
        const sourceId = transaction.sourceAccountId || transaction.fromAccountId;
        const destinationId = transaction.destinationAccountId || transaction.toAccountId;
        if (isTransfer) {
            if (sourceId !== account.id && destinationId !== account.id) return;
        } else if (transaction.accountId !== account.id) {
            return;
        }
        const date = financeNormalizeDate(transaction.date);
        if (!date || date < account.openingDate || date > cutoff) return;
        try {
            const cents = financeToCents(transaction.amount);
            if (cents <= 0) return;
            if (transaction.type === 'income' && transaction.accountId === account.id) {
                balance += cents;
            } else if (transaction.type === 'expense' && transaction.accountId === account.id) {
                balance -= cents;
            } else if (transaction.type === 'transfer') {
                const sourceId = transaction.sourceAccountId || transaction.fromAccountId;
                const destinationId = transaction.destinationAccountId || transaction.toAccountId;
                if (sourceId === account.id) balance -= cents;
                if (destinationId === account.id) balance += cents;
            }
        } catch (_) {
            // Registros inválidos não alteram o saldo calculado.
        }
    });
    if (!Number.isSafeInteger(balance)) throw new RangeError('Saldo da conta excede o limite seguro de centavos.');
    return balance;
}

function renderFinanceAccounts() {
    const container = document.getElementById('finance-accounts-list');
    if (!container) return;
    if (!financeAccounts.length) {
        container.innerHTML = '<p class="text-xs text-gray-400 py-4">Nenhuma conta cadastrada. Crie uma conta para começar a acompanhar seus saldos.</p>';
        return;
    }

    container.innerHTML = financeAccounts.map(account => {
        const balance = financeFromCents(calculateFinanceAccountBalanceCents(account));
        const balanceClass = balance < 0 ? 'text-rose-400' : 'text-brand-400';
        return `
            <article class="glass-card border border-dark-border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style="background:${escapeHtml(account.color)}22;color:${escapeHtml(account.color)}">
                    <i class="fa-solid fa-wallet"></i>
                </div>
                <div class="flex-1 min-w-0">
                    <p class="text-sm font-bold text-white truncate">${escapeHtml(account.name)}</p>
                    <p class="text-[10px] text-gray-400">${escapeHtml(FINANCE_ACCOUNT_TYPES[account.type])} • Saldo inicial em ${escapeHtml(account.openingDate)}</p>
                </div>
                <div class="sm:text-right">
                    <p class="text-[10px] text-gray-400">Saldo atual</p>
                    <p class="text-base font-black ${balanceClass}">${financeFormatCurrency(balance)}</p>
                </div>
                <div class="flex gap-2 sm:ml-2">
                    <button type="button" onclick="openModal('edit-account', '${escapeHtml(account.id)}')" class="text-xs text-gray-400 hover:text-white px-2 py-1 rounded border border-dark-border">Editar</button>
                    <button type="button" onclick="deleteFinanceAccount('${escapeHtml(account.id)}')" class="text-xs text-gray-400 hover:text-rose-400 px-2 py-1 rounded border border-dark-border">Excluir</button>
                </div>
            </article>
        `;
    }).join('');
}
