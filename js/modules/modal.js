// js/modules/modal.js
let currentModalType = null;
let currentEditingTaskId = null;
let currentEditingFinanceAccountId = null;
let currentEditingFinanceTransactionId = null;

function openModal(type, taskId = null) {
    currentModalType = type;
    currentEditingTaskId = type === 'edit-task' ? String(taskId || '') : null;
    currentEditingFinanceAccountId = type === 'edit-account' ? String(taskId || '') : null;
    currentEditingFinanceTransactionId = type === 'finance' && taskId ? String(taskId) : null;
    const modal = document.getElementById('app-modal');
    const title = document.getElementById('modal-title');
    const body = document.getElementById('modal-body');

    body.innerHTML = '';
    modal.classList.remove('hidden');

    if (type === 'task' || type === 'quick-add') {
        title.textContent = 'Criar Nova Tarefa';
        body.innerHTML = `
            <div>
                <label class="text-xs text-gray-400 font-semibold">Título</label>
                <input type="text" name="title" required class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
            </div>
            <div class="grid grid-cols-2 gap-2">
                <div>
                    <label class="text-xs text-gray-400 font-semibold">Prioridade</label>
                    <select name="priority" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
                        <option value="Alta">Alta</option>
                        <option value="Média" selected>Média</option>
                        <option value="Baixa">Baixa</option>
                    </select>
                </div>
                <div>
                    <label class="text-xs text-gray-400 font-semibold">Categoria</label>
                    <input type="text" name="category" value="Geral" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
                </div>
            </div>
            <div>
                <label class="text-xs text-gray-400 font-semibold">Data de vencimento (opcional)</label>
                <input type="date" name="dueDate" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
            </div>
        `;
    } else if (type === 'edit-task') {
        const task = state.tasks.find(item => item.id === currentEditingTaskId);
        if (!task) { closeModal(); return; }
        title.textContent = 'Editar Tarefa';
        body.innerHTML = `
            <div><label class="text-xs text-gray-400 font-semibold">Título</label><input type="text" name="title" required maxlength="160" value="${escapeHtml(task.title)}" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1"></div>
            <div class="grid grid-cols-2 gap-2">
                <div><label class="text-xs text-gray-400 font-semibold">Prioridade</label><select name="priority" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1"><option value="Alta" ${task.priority === 'Alta' ? 'selected' : ''}>Alta</option><option value="Média" ${task.priority === 'Média' ? 'selected' : ''}>Média</option><option value="Baixa" ${task.priority === 'Baixa' ? 'selected' : ''}>Baixa</option></select></div>
                <div><label class="text-xs text-gray-400 font-semibold">Categoria</label><input type="text" name="category" maxlength="60" value="${escapeHtml(task.category || 'Geral')}" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1"></div>
            </div>
            <div><label class="text-xs text-gray-400 font-semibold">Data de vencimento (opcional)</label><input type="date" name="dueDate" value="${/^\d{4}-\d{2}-\d{2}$/.test(task.dueDate || '') ? task.dueDate : ''}" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1"></div>
        `;
    } else if (type === 'finance') {
        const transaction = currentEditingFinanceTransactionId
            ? getFinanceTransactionById(currentEditingFinanceTransactionId)
            : null;
        if (currentEditingFinanceTransactionId && !transaction) { closeModal(); return; }
        title.textContent = transaction ? 'Editar Transação' : 'Nova Transação';
        const transactionType = transaction?.type || 'expense';
        const accounts = getFinanceAccounts();
        const selectedAccountId = transaction?.accountId || '';
        const selectedSourceId = transaction?.sourceAccountId || transaction?.fromAccountId || '';
        const selectedDestinationId = transaction?.destinationAccountId || transaction?.toAccountId || '';
        const accountOptions = selected => '<option value="">Selecione uma conta</option>' +
            accounts.map(account => '<option value="' + escapeHtml(account.id) + '" ' +
                (account.id === selected ? 'selected' : '') + '>' + escapeHtml(account.name) + '</option>').join('');
        const transactionCategories = [...getFinanceCategories(transactionType)];
        if (transaction?.category && !transactionCategories.includes(transaction.category)) transactionCategories.push(transaction.category);
        const categoryOptions = transactionCategories.map(category =>
            '<option value="' + escapeHtml(category) + '" ' +
            (category === (transaction?.category || 'Outros') ? 'selected' : '') + '>' +
            escapeHtml(category) + '</option>').join('');
        const allowUnlinked = Boolean(transaction && !transaction.accountId && transaction.type !== 'transfer');
        body.innerHTML = `
            <div>
                <label class="text-xs text-gray-400 font-semibold">Tipo de movimentação *</label>
                <select id="finance-transaction-type" name="type" required onchange="updateFinanceTransactionFormFields(); updateFinanceTransactionCategories()" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
                    <option value="income" ${transactionType === 'income' ? 'selected' : ''}>Receita</option>
                    <option value="expense" ${transactionType === 'expense' ? 'selected' : ''}>Despesa</option>
                    <option value="transfer" ${transactionType === 'transfer' ? 'selected' : ''}>Transferência</option>
                </select>
            </div>
            <div>
                <label id="finance-transaction-title-label" class="text-xs text-gray-400 font-semibold">Descrição ${transactionType === 'transfer' ? '(opcional)' : '*'}</label>
                <input id="finance-transaction-title" type="text" name="title" maxlength="100" ${transactionType !== 'transfer' ? 'required' : ''} value="${escapeHtml(transaction?.title || '')}" placeholder="Ex.: Mercado, salário..." class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
            </div>
            <div>
                <label class="text-xs text-gray-400 font-semibold">Valor (R$) *</label>
                <input type="number" name="amount" min="0.01" step="0.01" required value="${transaction ? Number(transaction.amount).toFixed(2) : ''}" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
            </div>
            <div id="finance-transaction-category-field" ${transactionType === 'transfer' ? 'hidden' : ''}>
                <label class="text-xs text-gray-400 font-semibold">Categoria *</label>
                <select id="finance-transaction-category" name="category" required class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">${categoryOptions}</select>
            </div>
            <div id="finance-single-account-field" ${transactionType === 'transfer' ? 'hidden' : ''}>
                <label id="finance-transaction-account-label" for="finance-transaction-account" class="text-xs text-gray-400 font-semibold">${allowUnlinked ? 'Conta (opcional apenas para preservar registro antigo)' : 'Conta *'}</label>
                <select id="finance-transaction-account" name="accountId" ${transactionType !== 'transfer' && !allowUnlinked ? 'required' : ''} data-allow-unlinked-type="${allowUnlinked ? transaction.type : ''}" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">${accountOptions(selectedAccountId)}</select>
            </div>
            <div id="finance-transfer-accounts-field" class="space-y-3" ${transactionType === 'transfer' ? '' : 'hidden'}>
                <div>
                    <label class="text-xs text-gray-400 font-semibold">Conta de origem *</label>
                    <select id="finance-transaction-source" name="sourceAccountId" ${transactionType === 'transfer' ? 'required' : ''} class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">${accountOptions(selectedSourceId)}</select>
                </div>
                <div>
                    <label class="text-xs text-gray-400 font-semibold">Conta de destino *</label>
                    <select id="finance-transaction-destination" name="destinationAccountId" ${transactionType === 'transfer' ? 'required' : ''} class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">${accountOptions(selectedDestinationId)}</select>
                </div>
            </div>
            <div>
                <label class="text-xs text-gray-400 font-semibold">Data da movimentação *</label>
                <input type="date" name="date" value="${escapeHtml(transaction?.date || getLocalDateKey())}" required class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
            </div>
        `;
        updateFinanceTransactionFormFields();
    } else if (type === 'account' || type === 'edit-account') {
        const account = type === 'edit-account' ? getFinanceAccountById(currentEditingFinanceAccountId) : null;
        if (type === 'edit-account' && !account) { closeModal(); return; }
        title.textContent = account ? 'Editar Conta' : 'Nova Conta';
        const accountType = account?.type || 'wallet';
        const openingBalance = account ? financeFromCents(account.openingBalanceCents).toFixed(2) : '0.00';
        body.innerHTML = `
            <div>
                <label class="text-xs text-gray-400 font-semibold">Nome da conta</label>
                <input type="text" name="name" maxlength="80" required value="${escapeHtml(account?.name || '')}" placeholder="Ex.: Nubank, Carteira..." class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
            </div>
            <div>
                <label class="text-xs text-gray-400 font-semibold">Tipo</label>
                <select name="type" required class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
                    <option value="wallet" ${accountType === 'wallet' ? 'selected' : ''}>Carteira</option>
                    <option value="checking" ${accountType === 'checking' ? 'selected' : ''}>Conta corrente</option>
                    <option value="savings" ${accountType === 'savings' ? 'selected' : ''}>Conta poupança</option>
                    <option value="other" ${accountType === 'other' ? 'selected' : ''}>Outra conta</option>
                </select>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                    <label class="text-xs text-gray-400 font-semibold">Saldo inicial (R$)</label>
                    <input type="number" name="openingBalance" step="0.01" required value="${openingBalance}" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
                </div>
                <div>
                    <label class="text-xs text-gray-400 font-semibold">Data do saldo inicial</label>
                    <input type="date" name="openingDate" required value="${escapeHtml(account?.openingDate || getLocalDateKey())}" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
                </div>
            </div>
            <div>
                <label class="text-xs text-gray-400 font-semibold">Cor de identificação</label>
                <input type="color" name="color" value="${escapeHtml(account?.color || '#6366f1')}" class="w-full h-10 bg-dark-bg border border-dark-border rounded-lg p-1 mt-1">
            </div>
        `;
    } else if (type === 'habit') {
        title.textContent = 'Novo Hábito';
        body.innerHTML = `
            <div>
                <label class="text-xs text-gray-400 font-semibold">Nome do Hábito</label>
                <input type="text" name="title" required class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
            </div>
            <div>
                <label class="text-xs text-gray-400 font-semibold">Categoria</label>
                <input type="text" name="category" value="Saúde" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
            </div>
        `;
    } else if (type === 'note') {
        title.textContent = 'Nova Nota';
        body.innerHTML = `
            <div>
                <label class="text-xs text-gray-400 font-semibold">Título</label>
                <input type="text" name="title" required class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
            </div>
            <div>
                <label class="text-xs text-gray-400 font-semibold">Conteúdo</label>
                <textarea name="content" rows="4" required class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1"></textarea>
            </div>
            <div>
                <label class="text-xs text-gray-400 font-semibold">Tags (separadas por vírgula)</label>
                <input type="text" name="tags" placeholder="trabalho, ideias" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
            </div>
        `;
    } else if (type === 'wish') {
        title.textContent = 'Novo Desejo / Meta';
        body.innerHTML = `
            <div>
                <label class="text-xs text-gray-400 font-semibold">Nome do Item / Meta</label>
                <input type="text" name="title" placeholder="ex: MacBook Pro, Viagem Japão" required class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
            </div>
            <div class="grid grid-cols-2 gap-2">
                <div>
                    <label class="text-xs text-gray-400 font-semibold">Valor Total (R$)</label>
                    <input type="number" step="0.01" name="targetAmount" required class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
                </div>
                <div>
                    <label class="text-xs text-gray-400 font-semibold">Já Economizado (R$)</label>
                    <input type="number" step="0.01" name="savedAmount" value="0" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
                </div>
            </div>
            <div class="grid grid-cols-2 gap-2">
                <div>
                    <label class="text-xs text-gray-400 font-semibold">Categoria</label>
                    <select name="category" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
                        <option value="Tecnologia">Tecnologia</option>
                        <option value="Viagens">Viagens</option>
                        <option value="Lazer">Lazer</option>
                        <option value="Casa">Casa</option>
                        <option value="Estudos">Estudos</option>
                        <option value="Vestuário">Vestuário</option>
                        <option value="Outros">Outros</option>
                    </select>
                </div>
                <div>
                    <label class="text-xs text-gray-400 font-semibold">Prioridade</label>
                    <select name="priority" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
                        <option value="Alta">Alta</option>
                        <option value="Média" selected>Média</option>
                        <option value="Baixa">Baixa</option>
                    </select>
                </div>
            </div>
            <div>
                <label class="text-xs text-gray-400 font-semibold">Link / URL do Produto (opcional)</label>
                <input type="url" name="url" placeholder="https://..." class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
            </div>
            <div>
                <label class="text-xs text-gray-400 font-semibold">Observações / Motivação</label>
                <textarea name="notes" rows="2" placeholder="Por que deseja conquistar este item?" class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1"></textarea>
            </div>
        `;
    } else if (type === 'add-savings') {
        const wish = state.wishlist.find(w => w.id === activeWishSavingsId);
        const remaining = wish ? wish.targetAmount - wish.savedAmount : 0;
        title.textContent = `Adicionar Economia: ${wish ? wish.title : ''}`;
        body.innerHTML = `
            <p class="text-xs text-gray-400">Restante para alcançar a meta: <strong class="text-accent-pink">R$ ${remaining.toLocaleString('pt-BR')}</strong></p>
            <div>
                <label class="text-xs text-gray-400 font-semibold">Valor a Adicionar (R$)</label>
                <input type="number" step="0.01" name="addedAmount" required class="w-full bg-dark-bg border border-dark-border rounded-lg p-2 text-xs text-white mt-1">
            </div>
        `;
    }
}

function closeModal() {
    document.getElementById('app-modal').classList.add('hidden');
    currentEditingTaskId = null;
    currentEditingFinanceAccountId = null;
    currentEditingFinanceTransactionId = null;
}

function handleModalSubmit(e) {
    e.preventDefault();
    const formData = new FormData(e.target);

    if (currentModalType === 'task' || currentModalType === 'quick-add') {
        state.tasks.push({
            id: Date.now().toString(),
            title: formData.get('title'),
            priority: formData.get('priority'),
            status: 'To Do',
            category: String(formData.get('category') || 'Geral').trim().slice(0, 60) || 'Geral',
            dueDate: formData.get('dueDate') || ''
        });
    } else if (currentModalType === 'edit-task') {
        const task = state.tasks.find(item => item.id === currentEditingTaskId);
        const taskTitle = String(formData.get('title') || '').trim();
        if (!task || !taskTitle) return alert('Informe um título para a tarefa.');
        task.title = taskTitle.slice(0, 160);
        task.priority = formData.get('priority') || 'Média';
        task.category = String(formData.get('category') || 'Geral').trim().slice(0, 60) || 'Geral';
        task.dueDate = formData.get('dueDate') || '';
    } else if (currentModalType === 'finance') {
        try {
            const transactionInput = {
                type: formData.get('type'),
                title: formData.get('title'),
                amount: formData.get('amount'),
                category: formData.get('category'),
                accountId: formData.get('accountId'),
                sourceAccountId: formData.get('sourceAccountId'),
                destinationAccountId: formData.get('destinationAccountId'),
                date: formData.get('date')
            };
            if (currentEditingFinanceTransactionId) {
                updateFinanceTransaction(currentEditingFinanceTransactionId, transactionInput);
            } else {
                createFinanceTransaction(transactionInput);
            }
        } catch (error) {
            return alert(error.message || 'Não foi possível salvar a transação.');
        }
    } else if (currentModalType === 'account' || currentModalType === 'edit-account') {
        try {
            const accountInput = {
                name: formData.get('name'),
                type: formData.get('type'),
                openingBalance: formData.get('openingBalance'),
                openingDate: formData.get('openingDate'),
                color: formData.get('color')
            };
            if (currentModalType === 'edit-account') {
                const updatedAccount = updateFinanceAccount(currentEditingFinanceAccountId, accountInput);
                if (!updatedAccount) return;
            } else {
                createFinanceAccount(accountInput);
            }
            if (!saveFinanceAccounts()) return;
        } catch (error) {
            return alert(error.message || 'Não foi possível salvar a conta.');
        }
    } else if (currentModalType === 'habit') {
        state.habits.push({
            id: Date.now().toString(),
            title: formData.get('title'),
            category: formData.get('category') || 'Geral',
            streak: 0,
            completedDates: [],
            completedDays: []
        });
    } else if (currentModalType === 'note') {
        const tagsStr = formData.get('tags') || '';
        state.notes.push({
            id: Date.now().toString(),
            title: formData.get('title'),
            content: formData.get('content'),
            tags: tagsStr.split(',').map(t => t.trim()).filter(Boolean),
            favorite: false,
            date: getLocalDateKey()
        });
    } else if (currentModalType === 'wish') {
        const targetAmount = parseFloat(formData.get('targetAmount')) || 0;
        const savedAmount = parseFloat(formData.get('savedAmount')) || 0;
        const conquered = savedAmount >= targetAmount && targetAmount > 0;

        state.wishlist.push({
            id: Date.now().toString(),
            title: formData.get('title'),
            targetAmount: targetAmount,
            savedAmount: savedAmount,
            category: formData.get('category') || 'Outros',
            priority: formData.get('priority') || 'Média',
            conquered: conquered,
            url: formData.get('url') || '',
            notes: formData.get('notes') || ''
        });

        if (conquered) triggerConfetti();
    } else if (currentModalType === 'add-savings') {
        const added = parseFloat(formData.get('addedAmount')) || 0;
        const wish = state.wishlist.find(w => w.id === activeWishSavingsId);
        if (wish) {
            wish.savedAmount += added;
            if (wish.savedAmount >= wish.targetAmount) {
                wish.savedAmount = wish.targetAmount;
                wish.conquered = true;
                triggerConfetti();
            }
        }
    }

    closeModal();
    saveState();
}
