// js/state.js
const STORAGE_KEY = 'mindhub_gui_data_v2';

function stateLocalDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function stateWeekDateKey(dayIndex, referenceDate = new Date()) {
    const monday = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + dayIndex);
    return stateLocalDateKey(monday);
}

const defaultState = {
    tasks: [],
    finances: [],
    habits: [],
    notes: [],
    pomodoro: {
        focusMinutesToday: 0,
        sessionsToday: 0,
        statsDate: stateLocalDateKey(),
        mode: 'focus',
        timeLeft: 25 * 60,
        isRunning: false,
        endAt: null
    },
    wishlist: []
};

let state = loadState();

function loadState() {
    const cloneDefaults = () => JSON.parse(JSON.stringify(defaultState));
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (!saved) return cloneDefaults();

        const parsed = JSON.parse(saved);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return cloneDefaults();

        const migrated = { ...cloneDefaults(), ...parsed };
        ['tasks', 'finances', 'habits', 'notes', 'wishlist'].forEach((key) => {
            if (!Array.isArray(migrated[key])) migrated[key] = cloneDefaults()[key];
        });

        const parsedPomodoro = parsed.pomodoro && typeof parsed.pomodoro === 'object' ? parsed.pomodoro : {};
        migrated.pomodoro = {
            ...cloneDefaults().pomodoro,
            ...parsedPomodoro,
            endAt: parsedPomodoro.endAt !== null && parsedPomodoro.endAt !== undefined && Number.isFinite(Number(parsedPomodoro.endAt)) ? Number(parsedPomodoro.endAt) : null,
            focusMinutesToday: Math.max(0, Number(parsedPomodoro.focusMinutesToday) || 0),
            sessionsToday: Math.max(0, Number(parsedPomodoro.sessionsToday) || 0),
            statsDate: /^\d{4}-\d{2}-\d{2}$/.test(parsedPomodoro.statsDate || '')
                ? parsedPomodoro.statsDate
                : stateLocalDateKey()
        };

        migrated.tasks = migrated.tasks.map((item) => ({
            ...item,
            id: String(item.id ?? Date.now()),
            title: String(item.title ?? ''),
            priority: ['Alta', 'Média', 'Baixa'].includes(item.priority) ? item.priority : 'Média',
            status: ['To Do', 'In Progress', 'Done'].includes(item.status) ? item.status : 'To Do',
            category: String(item.category || 'Geral'),
            dueDate: String(item.dueDate || '')
        }));

        migrated.finances = migrated.finances.map((item) => ({
            ...item,
            id: String(item.id ?? Date.now()),
            title: String(item.title ?? ''),
            amount: Number.isFinite(Number(item.amount)) ? Math.max(0, Number(item.amount)) : 0,
            type: item.type === 'income' ? 'income' : 'expense',
            category: String(item.category || 'Outros'),
            date: /^\d{4}-\d{2}-\d{2}$/.test(item.date || '') ? item.date : ''
        }));

        migrated.habits = migrated.habits.map((item) => {
            const legacyDays = Array.isArray(item.completedDays)
                ? item.completedDays.filter(day => Number.isInteger(day) && day >= 0 && day <= 6)
                : [];
            const completedDates = Array.isArray(item.completedDates)
                ? item.completedDates.filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date))
                : legacyDays.map(day => stateWeekDateKey(day));
            return {
                ...item,
                id: String(item.id ?? Date.now()),
                title: String(item.title ?? ''),
                category: String(item.category || 'Geral'),
                completedDates: [...new Set(completedDates)].sort(),
                // Keep the legacy field for compatibility with older app versions.
                completedDays: legacyDays,
                streak: Math.max(0, Number(item.streak) || 0)
            };
        });

        migrated.notes = migrated.notes.map((item) => ({
            ...item,
            id: String(item.id ?? Date.now()),
            title: String(item.title ?? ''),
            content: String(item.content ?? ''),
            tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
            favorite: Boolean(item.favorite),
            date: String(item.date || '')
        }));

        migrated.wishlist = migrated.wishlist.map((item) => ({
            ...item,
            id: String(item.id ?? Date.now()),
            title: String(item.title ?? ''),
            targetAmount: Math.max(0, Number(item.targetAmount) || 0),
            savedAmount: Math.max(0, Number(item.savedAmount) || 0),
            category: item.category || 'Outros',
            priority: item.priority || 'Média',
            conquered: Boolean(item.conquered),
            url: String(item.url ?? ''),
            notes: String(item.notes ?? '')
        }));

        return migrated;
    } catch (error) {
        console.error('Não foi possível carregar os dados salvos do MindHub:', error);
        return cloneDefaults();
    }
}

function saveState() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
        console.error('Não foi possível salvar os dados do MindHub:', error);
        alert('Não foi possível salvar os dados. Verifique o espaço disponível no navegador.');
        return;
    }
    refreshUI();
}

function resetDataModal() {
    if (confirm('Tem certeza que deseja resetar todos os dados para o padrão?')) {
        state = JSON.parse(JSON.stringify(defaultState));
        saveState();
    }
}
