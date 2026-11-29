// js/modules/habits.js
function calculateHabitStreak(habit, referenceDate = new Date()) {
    const completed = new Set(habit.completedDates || []);
    const todayKey = getLocalDateKey(referenceDate);
    const yesterdayKey = getLocalDateKey(addLocalDays(referenceDate, -1));
    let cursor = completed.has(todayKey) ? new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate())
        : completed.has(yesterdayKey) ? addLocalDays(referenceDate, -1) : null;
    if (!cursor) return 0;

    let streak = 0;
    while (completed.has(getLocalDateKey(cursor)) && streak < 3650) {
        streak++;
        cursor = addLocalDays(cursor, -1);
    }
    return streak;
}

function renderHabits() {
    const daysName = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const container = document.getElementById('habits-matrix-container');
    if (!container) return;
    container.innerHTML = '';

    const monday = getMondayOfWeek();
    state.habits.forEach(h => {
        if (!Array.isArray(h.completedDates)) h.completedDates = [];
        const daysHtml = Array.from({ length: 7 }, (_, index) => {
            const date = addLocalDays(monday, index);
            const dateKey = getLocalDateKey(date);
            const isDone = h.completedDates.includes(dateKey);
            const isToday = dateKey === getLocalDateKey();
            const label = daysName[date.getDay()];
            return `
                <button onclick="toggleHabitDay('${escapeHtml(h.id)}', '${dateKey}')" aria-label="${label}, ${date.getDate()}: ${isDone ? 'concluído' : 'não concluído'}" aria-pressed="${isDone}" class="flex flex-col items-center gap-1 p-2 rounded-xl border transition ${isDone ? 'bg-brand-500/20 border-brand-500 text-brand-400' : 'bg-dark-bg border-dark-border text-gray-500 hover:text-white'} ${isToday ? 'ring-1 ring-brand-500/50' : ''}">
                    <span class="text-[10px] font-bold">${label}</span>
                    <span class="text-[10px]">${date.getDate()}</span>
                    <i class="fa-solid ${isDone ? 'fa-check' : 'fa-minus'} text-xs"></i>
                </button>
            `;
        }).join('');

        h.streak = calculateHabitStreak(h);
        container.innerHTML += `
            <div class="glass-card p-4 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div class="flex items-center justify-between md:justify-start gap-4">
                    <div>
                        <h4 class="font-bold text-white text-sm">${escapeHtml(h.title)}</h4>
                        <span class="text-[10px] text-gray-400">${escapeHtml(h.category)}</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <div class="bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1"><i class="fa-solid fa-fire"></i> ${h.streak}d</div>
                        <button onclick="editHabit('${escapeHtml(h.id)}')" class="p-2 rounded-lg bg-dark-bg border border-dark-border text-gray-400 hover:text-brand-400 transition" title="Editar hábito"><i class="fa-solid fa-pen"></i></button>
                        <button onclick="deleteHabit('${escapeHtml(h.id)}')" class="p-2 rounded-lg bg-dark-bg border border-dark-border text-gray-400 hover:text-rose-400 transition" title="Excluir hábito"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>
                <div class="grid grid-cols-7 gap-1.5 sm:gap-2">
                    ${daysHtml}
                </div>
            </div>
        `;
    });
}

function toggleHabitDay(habitId, dateKey) {
    const habit = state.habits.find(h => h.id === String(habitId));
    if (!habit || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
    if (!Array.isArray(habit.completedDates)) habit.completedDates = [];

    if (habit.completedDates.includes(dateKey)) {
        habit.completedDates = habit.completedDates.filter(date => date !== dateKey);
    } else {
        habit.completedDates.push(dateKey);
        habit.completedDates.sort();
    }

    habit.streak = calculateHabitStreak(habit);
    saveState();
}

function editHabit(id) {
    const habit = state.habits.find(item => item.id === String(id));
    if (!habit) return;
    const title = prompt('Nome do hábito:', habit.title);
    if (title === null) return;
    if (!title.trim()) return alert('O nome não pode ficar vazio.');
    const category = prompt('Categoria:', habit.category || 'Geral');
    if (category === null) return;
    habit.title = title.trim().slice(0, 160);
    habit.category = category.trim().slice(0, 60) || 'Geral';
    saveState();
}

function deleteHabit(id) {
    const habit = state.habits.find(item => item.id === String(id));
    if (!habit) return;
    if (!confirm('Deseja excluir o hábito ' + habit.title + '? Esta ação não pode ser desfeita.')) return;
    state.habits = state.habits.filter(item => item.id !== String(id));
    saveState();
}
