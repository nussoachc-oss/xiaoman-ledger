(() => {
  'use strict';

  /* ========================================================================
     常量
     ======================================================================== */

  const STORAGE_KEY = 'xiaoman_ledger_v1';
  const APP_NAME = 'xiaoman-ledger';
  const VERSION = 1;
  const VIEWS = ['overview', 'transactions', 'savings', 'budgets'];
  const VIEW_TITLES = {
    overview: '总览',
    transactions: '收支明细',
    savings: '存钱计划',
    budgets: '预算管理'
  };

  const EXPENSE_CATEGORIES = [
    { id: 'food', name: '餐饮', icon: 'utensils', color: '#D97557', soft: '#FBEAE3' },
    { id: 'transport', name: '交通', icon: 'bus', color: '#5B8A77', soft: '#E8F1EC' },
    { id: 'shopping', name: '购物', icon: 'bag', color: '#C9963C', soft: '#F8EFD9' },
    { id: 'housing', name: '居住', icon: 'home', color: '#7C8A63', soft: '#EEF2E7' },
    { id: 'entertainment', name: '娱乐', icon: 'sparkles', color: '#B27E8E', soft: '#F5EAF0' },
    { id: 'health', name: '医疗', icon: 'heart', color: '#7197AD', soft: '#E8F0F4' },
    { id: 'study', name: '学习', icon: 'book', color: '#8B79B5', soft: '#EEEAF7' },
    { id: 'social', name: '人情', icon: 'gift', color: '#C88257', soft: '#F8EDE4' },
    { id: 'other', name: '其他', icon: 'dots', color: '#979286', soft: '#F0EEE8' }
  ];

  const INCOME_CATEGORIES = [
    { id: 'inc_salary', name: '工资', icon: 'briefcase', color: '#4B7C68', soft: '#E7F0EB' },
    { id: 'inc_bonus', name: '奖金', icon: 'sparkles', color: '#C49137', soft: '#F7EEDB' },
    { id: 'inc_side', name: '兼职', icon: 'laptop', color: '#7781AD', soft: '#ECEEF7' },
    { id: 'inc_invest', name: '理财', icon: 'trend', color: '#57958B', soft: '#E7F1EF' },
    { id: 'inc_gift', name: '红包', icon: 'envelope', color: '#D47360', soft: '#FAE8E2' },
    { id: 'inc_other', name: '其他', icon: 'coins', color: '#959082', soft: '#F0EEE8' }
  ];

  const ALL_CATEGORIES = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES];
  const CATEGORY_MAP = Object.fromEntries(ALL_CATEGORIES.map((category) => [category.id, category]));
  const CATEGORIES_BY_TYPE = {
    expense: EXPENSE_CATEGORIES,
    income: INCOME_CATEGORIES
  };
  const FALLBACK_CATEGORY_ID = {
    expense: 'other',
    income: 'inc_other'
  };

  const GOAL_ICONS = ['plane', 'shield', 'camera', 'home', 'book', 'gift', 'car', 'heart', 'star', 'leaf'];
  const GOAL_ICON_SET = new Set(GOAL_ICONS);
  const GOAL_PALETTE = [
    { color: '#D76B4B', soft: '#FBEAE3' },
    { color: '#4F8874', soft: '#E7F1EC' },
    { color: '#C7953A', soft: '#F8EFD9' },
    { color: '#7D82B3', soft: '#EEF0F9' },
    { color: '#B27E8E', soft: '#F5EAF0' },
    { color: '#7197AD', soft: '#E8F0F4' },
    { color: '#BE8357', soft: '#F8EDE4' },
    { color: '#7C8A63', soft: '#EEF2E7' }
  ];

  const ESCAPE_MAP = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };

  /* ========================================================================
     运行时变量
     ======================================================================== */

  let storageAvailable = true;
  try {
    const testKey = '__xiaoman_ledger_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
  } catch (error) {
    storageAvailable = false;
  }

  let state = null;
  let bootNotice = '';
  let bootSeeded = false;
  let storageWarned = false;
  let lastFocusedElement = null;
  let confirmCallback = null;

  const ui = {
    view: 'overview',
    month: currentMonth(),
    detail: {
      type: 'all',
      category: 'all',
      search: ''
    }
  };

  /* ========================================================================
     基础工具
     ======================================================================== */

  function pad2(number) {
    return String(number).padStart(2, '0');
  }

  function roundMoney(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return 0;
    return Math.round((number + Number.EPSILON) * 100) / 100;
  }

  function toISODate(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function todayISO() {
    return toISODate(new Date());
  }

  function currentMonth() {
    return todayISO().slice(0, 7);
  }

  function isValidISODate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  }

  function isValidMonthString(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}$/.test(value)) return false;
    const [, month] = value.split('-').map(Number);
    return month >= 1 && month <= 12;
  }

  function daysInMonth(month) {
    const [year, monthNumber] = month.split('-').map(Number);
    return new Date(year, monthNumber, 0).getDate();
  }

  function dateISOForMonth(month, day) {
    const [year, monthNumber] = month.split('-').map(Number);
    const maximum = new Date(year, monthNumber, 0).getDate();
    return `${year}-${pad2(monthNumber)}-${pad2(Math.min(Math.max(Number(day) || 1, 1), maximum))}`;
  }

  function shiftMonth(month, amount) {
    const [year, monthNumber] = month.split('-').map(Number);
    const date = new Date(year, monthNumber - 1 + amount, 1);
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
  }

  function formatMonth(month) {
    if (!isValidMonthString(month)) return '';
    const [year, monthNumber] = month.split('-').map(Number);
    return `${year}年${monthNumber}月`;
  }

  function formatMonthShort(month) {
    if (!isValidMonthString(month)) return '';
    return `${Number(month.split('-')[1])}月`;
  }

  function formatDateShort(value) {
    if (!isValidISODate(value)) return '';
    const [, month, day] = value.split('-').map(Number);
    return `${month}月${day}日`;
  }

  function formatDateFull(value) {
    if (!isValidISODate(value)) return '';
    const [year, month, day] = value.split('-').map(Number);
    return `${year}年${month}月${day}日`;
  }

  function weekdayLabel(value) {
    if (!isValidISODate(value)) return '';
    const [year, month, day] = value.split('-').map(Number);
    return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date(year, month - 1, day).getDay()];
  }

  function makeId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function escapeHTML(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => ESCAPE_MAP[character]);
  }

  const moneyFormatterCache = new Map();

  function formatMoney(value, decimals = 2) {
    const number = Number(value);
    if (!Number.isFinite(number)) return (0).toFixed(decimals);
    let formatter = moneyFormatterCache.get(decimals);
    if (!formatter) {
      formatter = new Intl.NumberFormat('zh-CN', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      });
      moneyFormatterCache.set(decimals, formatter);
    }
    return formatter.format(roundMoney(number));
  }

  function formatYuan(value, decimals = 2) {
    const number = Number(value);
    if (!Number.isFinite(number)) return `¥${formatMoney(0, decimals)}`;
    return `${number < 0 ? '-' : ''}¥${formatMoney(Math.abs(number), decimals)}`;
  }

  function formatYuanAuto(value) {
    const number = roundMoney(value);
    return formatYuan(number, Number.isInteger(number) ? 0 : 2);
  }

  function formatAxis(value) {
    if (value >= 100000) return `¥${Math.round(value / 10000)}万`;
    if (value >= 10000) return `¥${(value / 10000).toFixed(1).replace(/\.0$/, '')}万`;
    if (value >= 1000) return `¥${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
    return `¥${Math.round(value)}`;
  }

  function inputAmount(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return '';
    if (Number.isInteger(number)) return String(number);
    return number.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  }

  function parseAmount(value, allowEmpty = false) {
    const cleaned = String(value == null ? '' : value).replace(/[,\s¥￥]/g, '').trim();
    if (cleaned === '') return allowEmpty ? 0 : NaN;
    if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return NaN;
    const number = Number(cleaned);
    return Number.isFinite(number) ? roundMoney(number) : NaN;
  }

  function parseViewFromHash() {
    const raw = window.location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
    return VIEWS.includes(raw) ? raw : null;
  }

  function extractStateData(input) {
    if (input && typeof input === 'object' && input.app === APP_NAME && input.data && typeof input.data === 'object') {
      return input.data;
    }
    return input;
  }

  /* ========================================================================
     数据读写与初始化
     ======================================================================== */

  function createEmptyState() {
    return {
      version: VERSION,
      transactions: [],
      goals: [],
      budgets: { total: 0, categories: {} },
      settings: { demo: false }
    };
  }

  function normalizeTransaction(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const amount = roundMoney(Number(raw.amount));
    if (!Number.isFinite(amount) || amount <= 0) return null;

    const type = raw.type === 'income' ? 'income' : 'expense';
    const categories = getCategoriesByType(type);
    const category = categories.some((item) => item.id === raw.category)
      ? raw.category
      : FALLBACK_CATEGORY_ID[type];

    return {
      id: raw.id != null && String(raw.id) ? String(raw.id) : makeId('tx'),
      type,
      amount,
      category,
      date: isValidISODate(raw.date) ? raw.date : todayISO(),
      note: typeof raw.note === 'string' ? raw.note.trim().slice(0, 60) : '',
      createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now()
    };
  }

  function normalizeHistoryEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const amount = roundMoney(Number(raw.amount));
    if (!Number.isFinite(amount) || amount <= 0) return null;
    const type = raw.type === 'withdraw' ? 'withdraw' : 'deposit';
    return {
      id: raw.id != null && String(raw.id) ? String(raw.id) : makeId('hist'),
      type,
      amount,
      date: isValidISODate(raw.date) ? raw.date : todayISO(),
      note: typeof raw.note === 'string' ? raw.note.trim().slice(0, 40) : '',
      createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now()
    };
  }

  function normalizeGoal(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const target = roundMoney(Number(raw.target));
    if (!Number.isFinite(target) || target <= 0) return null;

    const history = Array.isArray(raw.history)
      ? raw.history.map(normalizeHistoryEntry).filter(Boolean)
      : [];

    let saved = Number(raw.saved);
    if (!Number.isFinite(saved) || saved < 0) {
      saved = history.reduce((sum, entry) => sum + (entry.type === 'deposit' ? entry.amount : -entry.amount), 0);
    }
    saved = Math.max(0, roundMoney(saved));

    const rawColor = typeof raw.color === 'string' ? raw.color.toUpperCase() : '';
    const palette = GOAL_PALETTE.find((item) => item.color.toUpperCase() === rawColor) || GOAL_PALETTE[0];

    return {
      id: raw.id != null && String(raw.id) ? String(raw.id) : makeId('goal'),
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 20) : '未命名目标',
      target,
      saved,
      icon: GOAL_ICON_SET.has(raw.icon) ? raw.icon : 'target',
      color: palette.color,
      soft: palette.soft,
      targetDate: isValidMonthString(raw.targetDate) ? raw.targetDate : '',
      monthlyPlan: Number.isFinite(Number(raw.monthlyPlan)) && Number(raw.monthlyPlan) > 0
        ? roundMoney(Number(raw.monthlyPlan))
        : 0,
      history,
      createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now()
    };
  }

  function normalizeBudgets(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const categories = {};
    let categoryTotal = 0;

    for (const category of EXPENSE_CATEGORIES) {
      const rawValue = source.categories && source.categories[category.id];
      const value = roundMoney(Number(rawValue));
      if (Number.isFinite(value) && value > 0) {
        categories[category.id] = value;
        categoryTotal += value;
      }
    }

    let total = roundMoney(Number(source.total));
    if (!Number.isFinite(total) || total < 0) total = 0;
    if (categoryTotal > total) total = roundMoney(categoryTotal);

    return { total, categories };
  }

  function normalizeState(input) {
    const raw = input && typeof input === 'object' ? input : {};
    return {
      version: VERSION,
      transactions: Array.isArray(raw.transactions)
        ? raw.transactions.map(normalizeTransaction).filter(Boolean)
        : [],
      goals: Array.isArray(raw.goals)
        ? raw.goals.map(normalizeGoal).filter(Boolean)
        : [],
      budgets: normalizeBudgets(raw.budgets),
      settings: { demo: Boolean(raw.settings && raw.settings.demo) }
    };
  }

  function readInitialState() {
    if (!storageAvailable) {
      return {
        state: createDemoState(),
        seeded: false,
        notice: '当前浏览器不允许本地存储，记录可能无法保存。建议使用 Chrome 或 Edge 打开这个账本。'
      };
    }

    let raw = null;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      return {
        state: createDemoState(),
        seeded: false,
        notice: '浏览器存储暂时不可用，记录可能无法保存。建议先检查浏览器的隐私设置。'
      };
    }

    if (raw === null) {
      return { state: createDemoState(), seeded: true, notice: '' };
    }

    try {
      const parsed = JSON.parse(raw);
      return { state: normalizeState(extractStateData(parsed)), seeded: false, notice: '' };
    } catch (error) {
      return {
        state: createEmptyState(),
        seeded: false,
        notice: '本地账本读取失败，已从空白账本开始。之前导出的备份仍可重新导入。'
      };
    }
  }

  function persist() {
    if (!storageAvailable) return false;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      if (!storageWarned) {
        storageWarned = true;
        showToast('浏览器存储空间不足或不可用，数据可能无法保存，请及时导出备份。', 'danger');
      }
      return false;
    }
  }

  function createDemoState() {
    const month = currentMonth();
    const todayDay = new Date().getDate();
    const generatedAt = Date.now();
    let sequence = 0;
    let historySequence = 0;
    const transactions = [];

    function pushTransaction(type, category, amount, txMonth, day, note) {
      sequence += 1;
      const boundedDay = txMonth === month ? Math.min(day, todayDay) : day;
      transactions.push({
        id: `tx_demo_${sequence}`,
        type,
        category,
        amount: roundMoney(amount),
        date: dateISOForMonth(txMonth, boundedDay),
        note,
        createdAt: generatedAt - sequence * 60000
      });
    }

    const currentTransactions = [
      ['income', 'inc_salary', 12000, 5, '月度工资'],
      ['expense', 'housing', 3200, 3, '房租'],
      ['expense', 'food', 216.4, 6, '周末买菜'],
      ['expense', 'shopping', 299, 7, '冬日外套'],
      ['expense', 'transport', 12, 8, '地铁通勤'],
      ['expense', 'other', 15.8, 9, '快递'],
      ['expense', 'food', 128, 10, '朋友聚餐'],
      ['expense', 'social', 200, 11, '生日礼物'],
      ['expense', 'entertainment', 68, 12, '周末电影'],
      ['expense', 'health', 89, 14, '药店'],
      ['expense', 'transport', 36, 15, '雨天打车'],
      ['expense', 'study', 58, 16, '电子书'],
      ['income', 'inc_side', 800, 17, '周末设计稿'],
      ['expense', 'entertainment', 25, 18, '视频会员'],
      ['income', 'inc_invest', 126.5, 20, '基金分红'],
      ['expense', 'food', 32.5, 31, '工作日午餐'],
      ['expense', 'food', 28, 31, '手冲咖啡']
    ];

    for (const [type, category, amount, day, note] of currentTransactions) {
      pushTransaction(type, category, amount, month, day, note);
    }

    const pastPatterns = [
      {
        ago: 1,
        income: [['inc_salary', 12000, 5, '月度工资']],
        expenses: [
          ['housing', 3200, 3, '房租'],
          ['food', 980, 8, '日常餐饮'],
          ['transport', 380, 12, '通勤与出行'],
          ['shopping', 520, 16, '生活采购'],
          ['entertainment', 210, 20, '周末娱乐']
        ]
      },
      {
        ago: 2,
        income: [['inc_salary', 12000, 5, '月度工资']],
        expenses: [
          ['housing', 3200, 3, '房租'],
          ['food', 1120, 9, '日常餐饮'],
          ['transport', 260, 13, '公交地铁'],
          ['shopping', 680, 17, '换季衣物'],
          ['health', 150, 22, '体检']
        ]
      },
      {
        ago: 3,
        income: [['inc_salary', 12000, 5, '月度工资'], ['inc_bonus', 2000, 15, '季度奖金']],
        expenses: [
          ['housing', 3200, 3, '房租'],
          ['food', 890, 8, '日常餐饮'],
          ['transport', 410, 12, '通勤与出行'],
          ['shopping', 430, 18, '日用品'],
          ['study', 128, 21, '线上课程']
        ]
      },
      {
        ago: 4,
        income: [['inc_salary', 12000, 5, '月度工资']],
        expenses: [
          ['housing', 3200, 3, '房租'],
          ['food', 1040, 9, '日常餐饮'],
          ['transport', 360, 14, '通勤与出行'],
          ['shopping', 760, 19, '家居小物'],
          ['social', 300, 23, '朋友聚会']
        ]
      },
      {
        ago: 5,
        income: [['inc_salary', 11800, 5, '月度工资']],
        expenses: [
          ['housing', 3200, 3, '房租'],
          ['food', 950, 8, '日常餐饮'],
          ['transport', 330, 12, '通勤与出行'],
          ['shopping', 590, 16, '生活采购'],
          ['entertainment', 180, 21, '周末娱乐']
        ]
      }
    ];

    for (const pattern of pastPatterns) {
      const pastMonth = shiftMonth(month, -pattern.ago);
      for (const [category, amount, day, note] of pattern.income) {
        pushTransaction('income', category, amount, pastMonth, day, note);
      }
      for (const [category, amount, day, note] of pattern.expenses) {
        pushTransaction('expense', category, amount, pastMonth, day, note);
      }
    }

    function makeHistory(type, amount, ago, day, note) {
      historySequence += 1;
      const historyMonth = shiftMonth(month, -ago);
      const boundedDay = ago === 0 ? Math.min(day, todayDay) : day;
      return {
        id: `hist_demo_${historySequence}`,
        type,
        amount: roundMoney(amount),
        date: dateISOForMonth(historyMonth, boundedDay),
        note,
        createdAt: generatedAt - historySequence * 3600000
      };
    }

    const travelHistory = [
      makeHistory('deposit', 1500, 3, 12, '计划启动'),
      makeHistory('deposit', 1500, 2, 12, '每月存入'),
      makeHistory('deposit', 1800, 1, 16, '额外存一点'),
      makeHistory('deposit', 2000, 0, 6, '年终小结')
    ];

    const emergencyHistory = [
      makeHistory('deposit', 4000, 3, 18, '安心起步'),
      makeHistory('deposit', 3000, 2, 18, '每月计划'),
      makeHistory('deposit', 2500, 1, 18, '奖金的一部分'),
      makeHistory('deposit', 2500, 0, 8, '本月计划')
    ];

    const cameraHistory = [
      makeHistory('deposit', 1200, 2, 20, '第一笔'),
      makeHistory('deposit', 1200, 1, 20, '每月存入'),
      makeHistory('deposit', 1200, 0, 10, '继续靠近一点')
    ];

    const goals = [
      {
        id: 'goal_demo_travel',
        name: '旅行基金',
        target: 12000,
        saved: 6800,
        icon: 'plane',
        color: GOAL_PALETTE[0].color,
        soft: GOAL_PALETTE[0].soft,
        targetDate: shiftMonth(month, 5),
        monthlyPlan: 800,
        history: travelHistory,
        createdAt: generatedAt - 100000
      },
      {
        id: 'goal_demo_emergency',
        name: '安心备用金',
        target: 30000,
        saved: 12000,
        icon: 'shield',
        color: GOAL_PALETTE[1].color,
        soft: GOAL_PALETTE[1].soft,
        targetDate: shiftMonth(month, 12),
        monthlyPlan: 1500,
        history: emergencyHistory,
        createdAt: generatedAt - 90000
      },
      {
        id: 'goal_demo_camera',
        name: '新相机',
        target: 6000,
        saved: 3600,
        icon: 'camera',
        color: GOAL_PALETTE[2].color,
        soft: GOAL_PALETTE[2].soft,
        targetDate: shiftMonth(month, 4),
        monthlyPlan: 600,
        history: cameraHistory,
        createdAt: generatedAt - 80000
      }
    ];

    return {
      version: VERSION,
      transactions,
      goals,
      budgets: {
        total: 6000,
        categories: {
          food: 1000,
          transport: 350,
          shopping: 600,
          housing: 3000,
          entertainment: 300,
          health: 200,
          study: 200,
          social: 200,
          other: 150
        }
      },
      settings: { demo: true }
    };
  }

  /* ========================================================================
     统计与选择器
     ======================================================================== */

  function getCategoriesByType(type) {
    return CATEGORIES_BY_TYPE[type] || CATEGORIES_BY_TYPE.expense;
  }

  function getTransactionCategory(transaction) {
    return CATEGORY_MAP[transaction.category] || CATEGORY_MAP[FALLBACK_CATEGORY_ID[transaction.type]];
  }

  function categoryColorStyle(category) {
    return `--cat-color:${category.color};--cat-soft:${category.soft}`;
  }

  function goalColorStyle(goal) {
    return `--goal-color:${goal.color};--goal-soft:${goal.soft}`;
  }

  function monthTransactions(month) {
    return state.transactions.filter((transaction) => transaction.date.startsWith(month));
  }

  function sortTransactions(transactions) {
    return [...transactions].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  function monthlyTotals(month) {
    let income = 0;
    let expense = 0;
    let count = 0;

    for (const transaction of state.transactions) {
      if (!transaction.date.startsWith(month)) continue;
      count += 1;
      if (transaction.type === 'income') {
        income += transaction.amount;
      } else {
        expense += transaction.amount;
      }
    }

    income = roundMoney(income);
    expense = roundMoney(expense);
    return {
      income,
      expense,
      balance: roundMoney(income - expense),
      count
    };
  }

  function expenseByCategory(month) {
    const totals = {};
    for (const transaction of state.transactions) {
      if (!transaction.date.startsWith(month) || transaction.type !== 'expense') continue;
      totals[transaction.category] = roundMoney((totals[transaction.category] || 0) + transaction.amount);
    }
    return totals;
  }

  function expenseBreakdown(month) {
    const totals = expenseByCategory(month);
    const allRows = EXPENSE_CATEGORIES
      .map((category) => ({
        label: category.name,
        color: category.color,
        amount: roundMoney(totals[category.id] || 0),
        categoryId: category.id
      }))
      .filter((row) => row.amount > 0)
      .sort((a, b) => b.amount - a.amount);

    const total = roundMoney(allRows.reduce((sum, row) => sum + row.amount, 0));
    let rows = allRows;

    if (allRows.length > 5) {
      const visible = allRows.slice(0, 5);
      const rest = allRows.slice(5);
      visible.push({
        label: '其余分类',
        color: '#C9C1B4',
        amount: roundMoney(rest.reduce((sum, row) => sum + row.amount, 0)),
        categoryId: ''
      });
      rows = visible;
    }

    rows = rows.map((row) => ({
      ...row,
      percent: total > 0 ? (row.amount / total) * 100 : 0
    }));

    return { total, rows };
  }

  function budgetSummary(month) {
    const total = roundMoney(state.budgets.total || 0);
    const spent = monthlyTotals(month).expense;
    const over = total > 0 && spent > total;
    return {
      total,
      spent,
      remaining: roundMoney(total - spent),
      over,
      overBy: over ? roundMoney(spent - total) : 0,
      percent: total > 0 ? (spent / total) * 100 : 0
    };
  }

  function savingsTotals() {
    let saved = 0;
    let target = 0;
    let monthlyPlan = 0;
    let historyCount = 0;

    for (const goal of state.goals) {
      saved += goal.saved;
      target += goal.target;
      monthlyPlan += goal.monthlyPlan || 0;
      historyCount += goal.history.length;
    }

    return {
      saved: roundMoney(saved),
      target: roundMoney(target),
      monthlyPlan: roundMoney(monthlyPlan),
      historyCount,
      count: state.goals.length
    };
  }

  function goalProgress(goal) {
    const percentRaw = goal.target > 0 ? (goal.saved / goal.target) * 100 : 0;
    return {
      percentRaw,
      percent: Math.max(0, Math.min(100, percentRaw)),
      remaining: Math.max(0, roundMoney(goal.target - goal.saved)),
      complete: goal.saved >= goal.target
    };
  }

  function hasAnyData() {
    return Boolean(
      state.transactions.length ||
      state.goals.length ||
      state.budgets.total ||
      Object.keys(state.budgets.categories).length
    );
  }

  function filteredTransactions() {
    const query = ui.detail.search.trim().toLowerCase();
    return sortTransactions(monthTransactions(ui.month).filter((transaction) => {
      if (ui.detail.type !== 'all' && transaction.type !== ui.detail.type) return false;
      if (ui.detail.category !== 'all' && transaction.category !== ui.detail.category) return false;
      if (query) {
        const category = getTransactionCategory(transaction);
        const haystack = `${category.name} ${transaction.note || ''}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    }));
  }

  function isDetailFiltered() {
    return ui.detail.type !== 'all' || ui.detail.category !== 'all' || ui.detail.search.trim() !== '';
  }

  function resetDetailFilters() {
    ui.detail.type = 'all';
    ui.detail.category = 'all';
    ui.detail.search = '';
  }

  function defaultTransactionDate() {
    if (ui.month === currentMonth()) return todayISO();
    return dateISOForMonth(ui.month, 31);
  }

  function budgetDaysNote(month, remaining) {
    const current = currentMonth();
    if (month === current) {
      if (remaining < 0) return '预算已经超了，接下来的日子稍微收一收。';
      const remainingDays = Math.max(0, daysInMonth(month) - new Date().getDate() + 1);
      if (remainingDays <= 0) return '这个月只剩最后一点时间了，把预算留给真正需要的地方。';
      return `本月还剩 ${remainingDays} 天，日均可用 ${formatYuan(remaining / remainingDays)}。`;
    }
    if (month < current) return '这个月已经结束，可以留作下个月的参考。';
    return '给未来的自己，提前留一点余地。';
  }

  function groupTransactionsByDate(transactions) {
    const groups = new Map();
    for (const transaction of transactions) {
      if (!groups.has(transaction.date)) groups.set(transaction.date, []);
      groups.get(transaction.date).push(transaction);
    }
    return Array.from(groups.entries());
  }

  function goalActivityEntries() {
    const entries = [];
    for (const goal of state.goals) {
      for (const entry of goal.history) {
        entries.push({ ...entry, goal });
      }
    }
    return entries.sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  /* ========================================================================
     HTML 片段
     ======================================================================== */

  function renderIcon(name, extraClass = '') {
    return `<svg class="icon ${extraClass}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  }

  function renderCategoryIcon(category) {
    return `<span class="category-icon" style="${categoryColorStyle(category)}">${renderIcon(category.icon)}</span>`;
  }

  function renderMonthSwitcher() {
    const current = currentMonth();
    const isCurrent = ui.month === current;
    const nextDisabled = ui.month >= current;
    return `
      <div class="month-switcher" role="group" aria-label="选择月份">
        <button class="icon-btn" type="button" data-action="prev-month" aria-label="上个月">${renderIcon('chevron-left')}</button>
        <span class="month-label">${renderIcon('calendar')}<span>${formatMonth(ui.month)}</span></span>
        <button class="icon-btn" type="button" data-action="next-month" aria-label="下个月" ${nextDisabled ? 'disabled' : ''}>${renderIcon('chevron-right')}</button>
        ${isCurrent ? '' : '<button class="return-current" type="button" data-action="go-current">回到本月</button>'}
      </div>
    `;
  }

  function renderDemoBanner() {
    if (!state.settings.demo) return '';
    return `
      <div class="demo-banner" role="status">
        <div class="demo-banner-copy">
          <span class="demo-pill">示例账本</span>
          <span>这里是一份演示数据，帮你看清分类记账与存钱计划的样子。</span>
        </div>
        <button class="btn btn-sm btn-soft" type="button" data-action="clear-demo">开始我的账本 ${renderIcon('arrow-right')}</button>
      </div>
    `;
  }

  function renderWelcomeBanner() {
    return `
      <div class="welcome-banner">
        <div class="welcome-copy">
          <span class="welcome-mark">${renderIcon('leaf')}</span>
          <div>
            <strong>账本还是空白的</strong>
            <p>先记一笔日常收支，或者为想做的事设一个存钱目标。</p>
          </div>
        </div>
        <div class="welcome-actions">
          <button class="btn btn-sm btn-primary" type="button" data-action="add-transaction">${renderIcon('plus')}记一笔</button>
          <button class="btn btn-sm btn-soft" type="button" data-action="add-goal">新建目标</button>
        </div>
      </div>
    `;
  }

  function renderTransactionRow(transaction, context = 'recent') {
    const category = getTransactionCategory(transaction);
    const note = transaction.note || '';
    let title;
    let detail;

    if (context === 'detail') {
      title = category.name;
      detail = note;
    } else {
      title = note || category.name;
      detail = note
        ? `${category.name} · ${formatDateShort(transaction.date)}`
        : formatDateShort(transaction.date);
    }

    const amountText = `${transaction.type === 'income' ? '+' : '-'}${formatYuanAuto(transaction.amount)}`;
    const aria = `编辑${transaction.type === 'income' ? '收入' : '支出'}：${category.name}${note ? `，${note}` : ''}，${formatYuan(transaction.amount)}，${formatDateShort(transaction.date)}`;

    return `
      <button class="tx-row" type="button" data-action="edit-transaction" data-id="${escapeHTML(transaction.id)}" aria-label="${escapeHTML(aria)}" title="点击编辑">
        ${renderCategoryIcon(category)}
        <span class="tx-main">
          <strong>${escapeHTML(title)}</strong>
          ${detail ? `<small>${escapeHTML(detail)}</small>` : ''}
        </span>
        <span class="tx-amount ${transaction.type}">${amountText}</span>
      </button>
    `;
  }

  function renderEmptyState(icon, title, description, actionLabel, action, actionClass = 'btn-primary') {
    return `
      <div class="empty-panel card">
        <div class="empty-art">${renderIcon(icon)}</div>
        <h2>${escapeHTML(title)}</h2>
        <p>${escapeHTML(description)}</p>
        ${actionLabel ? `<button class="btn ${actionClass}" type="button" data-action="${action}">${escapeHTML(actionLabel)}</button>` : ''}
      </div>
    `;
  }

  /* ========================================================================
     页面 · 总览
     ======================================================================== */

  function renderOverview() {
    const totals = monthlyTotals(ui.month);
    const previous = monthlyTotals(shiftMonth(ui.month, -1));
    const savings = savingsTotals();
    const budget = budgetSummary(ui.month);

    let comparison = '';
    if (previous.expense > 0 && totals.expense > 0) {
      const difference = ((totals.expense - previous.expense) / previous.expense) * 100;
      if (Math.abs(difference) < 0.5) {
        comparison = '<span class="trend-chip">支出与上月持平</span>';
      } else {
        comparison = `<span class="trend-chip ${difference < 0 ? 'good' : 'warn'}">支出较上月${difference < 0 ? '减少' : '增加'} ${Math.abs(difference).toFixed(0)}%</span>`;
      }
    }

    const subtitle = totals.count > 0
      ? `这个月已经记下 ${totals.count} 笔，${totals.balance >= 0 ? '结余正在慢慢变多。' : '支出暂时高于收入，慢一点也没关系。'}`
      : '从第一笔开始，慢慢看清钱都去了哪里。';

    return `
      <div class="view-inner">
        ${renderDemoBanner()}
        ${!state.settings.demo && !hasAnyData() ? renderWelcomeBanner() : ''}

        <div class="page-head">
          <div class="page-heading">
            <p class="eyebrow">${formatMonth(ui.month)} · 月度总览</p>
            <h1>日子有数，心里有底</h1>
            <p class="page-sub">${subtitle}</p>
          </div>
          <div class="page-actions">${renderMonthSwitcher()}</div>
        </div>

        <section class="summary-grid" aria-label="本月摘要">
          <article class="summary-card balance-card">
            <div class="card-kicker">
              <span>本月结余</span>
              ${comparison}
            </div>
            <div class="balance-amount">
              <span class="currency">${totals.balance < 0 ? '-' : ''}¥</span>
              <span>${formatMoney(Math.abs(totals.balance))}</span>
            </div>
            <div class="balance-foot">
              <div class="balance-stat"><span class="stat-dot"></span><span>收入</span><strong>${formatYuan(totals.income)}</strong></div>
              <div class="balance-stat"><span class="stat-dot expense"></span><span>支出</span><strong>${formatYuan(totals.expense)}</strong></div>
            </div>
          </article>

          ${renderSavingsSummaryCard(savings)}
          ${renderBudgetSummaryCard(budget)}
        </section>

        <section class="dash-grid charts-grid" aria-label="收支分析">
          ${renderTrendCard()}
          ${renderCategoryCard()}
        </section>

        <section class="dash-grid lists-grid" aria-label="最近记录">
          ${renderRecentTransactionsCard()}
          ${renderGoalsPreviewCard()}
        </section>
      </div>
    `;
  }

  function renderSavingsSummaryCard(savings) {
    const hasGoals = state.goals.length > 0;
    const percentRaw = savings.target > 0 ? (savings.saved / savings.target) * 100 : 0;
    const percent = Math.min(100, percentRaw);
    return `
      <article class="summary-card mini-stat saving">
        <div class="card-kicker">
          <span class="kicker-label"><span class="mini-icon gold">${renderIcon('piggy')}</span>存钱进度</span>
          <a class="circle-link" href="#/savings" aria-label="查看存钱计划">${renderIcon('arrow-right')}</a>
        </div>
        <div class="mini-value">${formatYuanAuto(savings.saved)}</div>
        <p class="mini-caption">${hasGoals ? `${savings.count} 个目标 · 总目标 ${formatYuanAuto(savings.target)}` : '还没有存钱目标，为想做的事开个头。'}</p>
        <div class="progress" style="--bar-color:#C7953A"><span style="width:${hasGoals ? Math.max(percent, 1).toFixed(1) : 0}%"></span></div>
        <div class="mini-foot">
          <span>${hasGoals ? `总进度 ${percentRaw.toFixed(0)}%` : '从第一个目标开始'}</span>
          <a class="text-link" href="#/savings">${hasGoals ? '去存钱' : '新建目标'}${renderIcon('arrow-right')}</a>
        </div>
      </article>
    `;
  }

  function renderBudgetSummaryCard(budget) {
    if (!budget.total) {
      return `
        <article class="summary-card mini-stat budget">
          <div class="card-kicker">
            <span class="kicker-label"><span class="mini-icon green">${renderIcon('wallet')}</span>本月预算</span>
            <a class="circle-link" href="#/budgets" aria-label="设置预算">${renderIcon('arrow-right')}</a>
          </div>
          <div class="mini-value is-text">未设置</div>
          <p class="mini-caption">给本月支出定个上限，花钱更有数。</p>
          <div class="progress"><span style="width:0%"></span></div>
          <div class="mini-foot">
            <span>从第一笔预算开始</span>
            <a class="text-link" href="#/budgets">去设置${renderIcon('arrow-right')}</a>
          </div>
        </article>
      `;
    }

    const percent = Math.min(100, budget.percent);
    const mainValue = budget.over ? budget.overBy : Math.max(0, budget.remaining);
    return `
      <article class="summary-card mini-stat budget">
        <div class="card-kicker">
          <span class="kicker-label"><span class="mini-icon green">${renderIcon('wallet')}</span>本月预算</span>
          <a class="circle-link" href="#/budgets" aria-label="查看预算管理">${renderIcon('arrow-right')}</a>
        </div>
        <div class="mini-value">${formatYuanAuto(mainValue)}</div>
        <p class="mini-caption">${budget.over ? `已超支 · 总预算 ${formatYuanAuto(budget.total)}` : `已用 ${budget.percent.toFixed(0)}% · 总预算 ${formatYuanAuto(budget.total)}`}</p>
        <div class="progress ${budget.over ? 'is-over' : ''}" style="--bar-color:#C7953A"><span style="width:${Math.max(percent, 1).toFixed(1)}%"></span></div>
        <div class="mini-foot">
          <span>${budget.over ? '这个月稍微收一收' : `还剩 ${Math.max(0, 100 - budget.percent).toFixed(0)}% 预算`}</span>
          <a class="text-link" href="#/budgets">调整预算${renderIcon('arrow-right')}</a>
        </div>
      </article>
    `;
  }

  function renderTrendCard() {
    const months = [];
    for (let index = -5; index <= 0; index += 1) {
      months.push(shiftMonth(ui.month, index));
    }
    const data = months.map((month) => ({ month, ...monthlyTotals(month) }));
    const maximum = Math.max(...data.flatMap((item) => [item.income, item.expense]), 0);
    const total = data.reduce((sum, item) => sum + item.income + item.expense, 0);

    let content;
    if (total === 0) {
      content = `
        <div class="chart-empty">
          ${renderIcon('trend')}
          <p>记下收支后，这里会出现趋势</p>
          <a class="text-link" href="#/transactions">从第一笔开始${renderIcon('arrow-right')}</a>
        </div>
      `;
    } else {
      const columns = data.map((item, index) => {
        const incomeHeight = item.income > 0 ? Math.max(2.5, (item.income / maximum) * 100) : 0;
        const expenseHeight = item.expense > 0 ? Math.max(2.5, (item.expense / maximum) * 100) : 0;
        return `
          <div class="trend-col ${item.month === ui.month ? 'is-active' : ''}">
            <div class="trend-bars">
              <div class="trend-bar income" style="height:${incomeHeight.toFixed(2)}%;--delay:${(index * 0.06).toFixed(2)}s" title="${formatMonth(item.month)} 收入 ${formatYuan(item.income)}"></div>
              <div class="trend-bar expense" style="height:${expenseHeight.toFixed(2)}%;--delay:${(index * 0.06 + 0.03).toFixed(2)}s" title="${formatMonth(item.month)} 支出 ${formatYuan(item.expense)}"></div>
            </div>
          </div>
        `;
      }).join('');

      content = `
        <div class="trend-chart" role="img" aria-label="近六个月收入与支出趋势">
          <div class="trend-y"><span>${formatAxis(maximum)}</span><span>¥0</span></div>
          <div class="trend-main">
            <div class="trend-plot">
              <div class="trend-grid-lines"></div>
              <div class="trend-columns">${columns}</div>
            </div>
            <div class="trend-months">
              ${data.map((item) => `<span class="${item.month === ui.month ? 'is-active' : ''}">${formatMonthShort(item.month)}</span>`).join('')}
            </div>
          </div>
        </div>
      `;
    }

    return `
      <article class="card chart-card">
        <div class="card-heading">
          <div>
            <h2>近 6 个月收支</h2>
            <p>收入与支出的起伏，一眼看清</p>
          </div>
          <div class="legend" aria-hidden="true">
            <span class="legend-item"><span class="legend-dot income"></span>收入</span>
            <span class="legend-item"><span class="legend-dot expense"></span>支出</span>
          </div>
        </div>
        ${content}
      </article>
    `;
  }

  function renderCategoryCard() {
    const { total, rows } = expenseBreakdown(ui.month);

    let content;
    if (total === 0) {
      content = `
        <div class="chart-empty">
          ${renderIcon('receipt')}
          <p>这个月还没有支出记录</p>
          <a class="text-link" href="#/transactions">去记一笔${renderIcon('arrow-right')}</a>
        </div>
      `;
    } else {
      let accumulated = 0;
      const gradient = rows.map((row) => {
        const start = accumulated;
        accumulated = Math.min(100, accumulated + row.percent);
        return `${row.color} ${start.toFixed(2)}% ${accumulated.toFixed(2)}%`;
      }).join(', ');

      content = `
        <div class="category-body">
          <div class="donut" style="background:conic-gradient(${gradient})" role="img" aria-label="本月支出分类占比">
            <span class="donut-center">
              <small>本月支出</small>
              <strong title="${formatYuan(total)}">${formatYuan(total, 0)}</strong>
            </span>
          </div>
          <div class="donut-legend">
            ${rows.map((row) => `
              <button class="legend-row" type="button" data-action="view-category" data-category="${escapeHTML(row.categoryId)}" title="${row.categoryId ? `查看${escapeHTML(row.label)}支出明细` : '查看本月支出明细'}">
                <span class="legend-dot" style="background:${row.color}"></span>
                <span class="legend-name">${escapeHTML(row.label)}</span>
                <span class="legend-pct">${row.percent.toFixed(0)}%</span>
                <span class="legend-amount">${formatYuanAuto(row.amount)}</span>
              </button>
            `).join('')}
          </div>
        </div>
      `;
    }

    return `
      <article class="card chart-card">
        <div class="card-heading">
          <div>
            <h2>支出分类</h2>
            <p>看看钱主要花在了哪里</p>
          </div>
          <a class="card-more" href="#/transactions">全部明细${renderIcon('arrow-right')}</a>
        </div>
        ${content}
      </article>
    `;
  }

  function renderRecentTransactionsCard() {
    const transactions = sortTransactions(monthTransactions(ui.month)).slice(0, 5);
    return `
      <article class="card list-card">
        <div class="card-heading">
          <div>
            <h2>最近明细</h2>
            <p>这个月的钱都去了哪里</p>
          </div>
          <a class="card-more" href="#/transactions">查看全部${renderIcon('arrow-right')}</a>
        </div>
        ${transactions.length
          ? `<div class="recent-list">${transactions.map((transaction) => renderTransactionRow(transaction, 'recent')).join('')}</div>`
          : `<div class="card-empty">
              <span class="empty-icon">${renderIcon('receipt')}</span>
              <strong>还没有收支记录</strong>
              <p>从第一笔开始，慢慢看清钱都去了哪里。</p>
              <button class="btn btn-xs btn-primary" type="button" data-action="add-transaction">记一笔</button>
            </div>`}
      </article>
    `;
  }

  function renderGoalsPreviewCard() {
    const goals = state.goals.slice(0, 2);
    return `
      <article class="card goals-preview">
        <div class="card-heading">
          <div>
            <h2>存钱目标</h2>
            <p>为想做的事，留一笔钱</p>
          </div>
          <a class="card-more" href="#/savings">全部目标${renderIcon('arrow-right')}</a>
        </div>
        ${goals.length
          ? `<div class="goal-preview-list">
              ${goals.map((goal) => {
                const progress = goalProgress(goal);
                return `
                  <a class="goal-preview" href="#/savings" style="${goalColorStyle(goal)}">
                    <span class="goal-preview-icon">${renderIcon(goal.icon)}</span>
                    <span class="goal-preview-main">
                      <span class="goal-preview-top">
                        <strong>${escapeHTML(goal.name)}</strong>
                        <span>${progress.percent.toFixed(0)}%</span>
                      </span>
                      <span class="progress"><span style="width:${Math.max(progress.percent, 1).toFixed(1)}%"></span></span>
                      <small>${formatYuanAuto(goal.saved)} / ${formatYuanAuto(goal.target)}</small>
                    </span>
                  </a>
                `;
              }).join('')}
            </div>`
          : `<div class="card-empty">
              <span class="empty-icon">${renderIcon('piggy')}</span>
              <strong>还没有存钱目标</strong>
              <p>把想做的事写下来，再一点一点存进去。</p>
              <button class="btn btn-xs btn-primary" type="button" data-action="add-goal">新建目标</button>
            </div>`}
      </article>
    `;
  }

  /* ========================================================================
     页面 · 收支明细
     ======================================================================== */

  function renderTransactions() {
    const totals = monthlyTotals(ui.month);
    const categoryOptions = renderCategoryFilterOptions();
    const incomePrefix = totals.income > 0 ? '+' : '';
    const expensePrefix = totals.expense > 0 ? '-' : '';
    return `
      <div class="view-inner">
        ${renderDemoBanner()}
        <div class="page-head">
          <div class="page-heading">
            <p class="eyebrow">${formatMonth(ui.month)} · 收支明细</p>
            <h1>收支明细</h1>
            <p class="page-sub">点击任意一笔可编辑或删除，把日常摊开来看看。</p>
          </div>
          <div class="page-actions">${renderMonthSwitcher()}</div>
        </div>

        <section class="card filter-card" aria-label="筛选条件">
          <div class="detail-stats">
            <div class="detail-stat income"><span>本月收入</span><strong>${incomePrefix}${formatYuan(totals.income)}</strong></div>
            <div class="detail-stat expense"><span>本月支出</span><strong>${expensePrefix}${formatYuan(totals.expense)}</strong></div>
            <div class="detail-stat balance"><span>本月结余</span><strong>${formatYuan(totals.balance)}</strong></div>
            <div class="detail-count">${renderIcon('receipt')}共 ${totals.count} 笔记录</div>
          </div>

          <div class="filter-row">
            <label class="search-box">
              <span class="sr-only">搜索收支</span>
              ${renderIcon('search')}
              <input id="tx-search" type="search" value="${escapeHTML(ui.detail.search)}" placeholder="搜索分类或备注" autocomplete="off">
            </label>

            <div class="segmented" role="group" aria-label="收支类型">
              <button class="seg-btn ${ui.detail.type === 'all' ? 'is-active' : ''}" type="button" data-action="filter-type" data-type="all">全部</button>
              <button class="seg-btn ${ui.detail.type === 'expense' ? 'is-active' : ''}" type="button" data-action="filter-type" data-type="expense">支出</button>
              <button class="seg-btn ${ui.detail.type === 'income' ? 'is-active' : ''}" type="button" data-action="filter-type" data-type="income">收入</button>
            </div>

            <label class="select-box">
              <span class="sr-only">按分类筛选</span>
              <select id="tx-category-filter">${categoryOptions}</select>
            </label>
          </div>
        </section>

        <div id="tx-list-region">${renderTransactionListRegion()}</div>
      </div>
    `;
  }

  function renderCategoryFilterOptions() {
    const makeOptions = (categories) => categories.map((category) => (
      `<option value="${category.id}" ${ui.detail.category === category.id ? 'selected' : ''}>${escapeHTML(category.name)}</option>`
    )).join('');

    return `
      <option value="all" ${ui.detail.category === 'all' ? 'selected' : ''}>全部分类</option>
      <optgroup label="支出">${makeOptions(EXPENSE_CATEGORIES)}</optgroup>
      <optgroup label="收入">${makeOptions(INCOME_CATEGORIES)}</optgroup>
    `;
  }

  function renderTransactionListRegion() {
    const transactions = filteredTransactions();
    const monthHasData = monthTransactions(ui.month).length > 0;
    const filtered = isDetailFiltered();

    if (!transactions.length) {
      if (!monthHasData) {
        return `
          <div class="detail-empty card">
            <span class="empty-icon">${renderIcon('receipt')}</span>
            <strong>这个月还没有收支记录</strong>
            <p>记下第一笔，慢慢把日子过明白。</p>
            <button class="btn btn-sm btn-primary" type="button" data-action="add-transaction">记下第一笔</button>
          </div>
        `;
      }
      return `
        <div class="detail-empty card">
          <span class="empty-icon">${renderIcon('search')}</span>
          <strong>没有找到符合条件的记录</strong>
          <p>换个关键词试试，或者清空筛选条件重新看看。</p>
          <button class="btn btn-sm btn-soft" type="button" data-action="clear-filters">清空筛选</button>
        </div>
      `;
    }

    const groups = groupTransactionsByDate(transactions);
    return `
      <div class="result-label">
        <span>${filtered ? `筛选出 ${transactions.length} 笔` : `${formatMonth(ui.month)}共 ${transactions.length} 笔`}</span>
        <span>${filtered ? '已应用筛选' : '按日期倒序'}</span>
      </div>
      ${groups.map(([date, items]) => {
        const dayTotal = renderDayTotal(items);
        const today = date === todayISO() ? '<em>今天</em>' : '';
        return `
          <section class="day-group">
            <div class="day-head">
              <div class="day-head-left">
                <strong>${formatDateShort(date)}</strong>
                <span>${weekdayLabel(date)}</span>
                ${today}
              </div>
              <span class="day-total">${dayTotal}</span>
            </div>
            <div class="tx-sheet">
              ${items.map((transaction) => renderTransactionRow(transaction, 'detail')).join('')}
            </div>
          </section>
        `;
      }).join('')}
    `;
  }

  function renderDayTotal(transactions) {
    let income = 0;
    let expense = 0;
    for (const transaction of transactions) {
      if (transaction.type === 'income') income += transaction.amount;
      else expense += transaction.amount;
    }
    const parts = [];
    if (income > 0) parts.push(`收入 +${formatYuanAuto(income)}`);
    if (expense > 0) parts.push(`支出 -${formatYuanAuto(expense)}`);
    return parts.join(' · ');
  }

  /* ========================================================================
     页面 · 存钱计划
     ======================================================================== */

  function renderSavings() {
    const savings = savingsTotals();
    const hasGoals = state.goals.length > 0;

    const goalsSection = hasGoals
      ? `
        <section class="section-block">
          <div class="section-heading">
            <h2>我的目标</h2>
            <span>${savings.count} 个目标 · 每月计划存 ${formatYuanAuto(savings.monthlyPlan)}</span>
          </div>
          <div class="goal-grid">
            ${state.goals.map(renderGoalCard).join('')}
          </div>
        </section>
        ${renderSavingsActivity()}
      `
      : renderEmptyState(
          'piggy',
          '给未来，开一个存钱目标',
          '无论是旅行、换一台相机，还是一笔安心备用金，先把它写下来，再一点一点存进去。',
          '新建目标',
          'add-goal'
        );

    return `
      <div class="view-inner">
        ${renderDemoBanner()}
        <div class="page-head">
          <div class="page-heading">
            <p class="eyebrow">存钱计划 · 给未来留一点</p>
            <h1>存钱计划</h1>
            <p class="page-sub">一点一点，把想做的事存进未来。</p>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" type="button" data-action="add-goal">${renderIcon('plus')}新建目标</button>
          </div>
        </div>

        ${hasGoals ? `
          <section class="saving-hero">
            <div class="saving-hero-copy">
              <p class="hero-eyebrow">已经存下的钱</p>
              <p class="hero-amount"><span class="currency">¥</span><span>${formatMoney(savings.saved)}</span></p>
              <p class="hero-caption">总目标 ${formatYuanAuto(savings.target)}，每个小目标都在慢慢长大。</p>
              <div class="hero-meta">
                <span>${renderIcon('target')}${savings.count} 个目标</span>
                <span>${renderIcon('calendar')}每月计划存 ${formatYuanAuto(savings.monthlyPlan)}</span>
                <span>${renderIcon('info')}存钱不计入日常支出</span>
              </div>
            </div>
            <div class="saving-ring" style="--p:${savings.target > 0 ? Math.min(100, (savings.saved / savings.target) * 100).toFixed(1) : 0}">
              <div class="saving-ring-inner">
                <strong>${savings.target > 0 ? Math.min(100, (savings.saved / savings.target) * 100).toFixed(0) : 0}%</strong>
                <span>总进度</span>
              </div>
            </div>
          </section>
        ` : ''}

        ${goalsSection}
      </div>
    `;
  }

  function renderGoalCard(goal) {
    const progress = goalProgress(goal);
    const metaParts = [];
    if (goal.targetDate) metaParts.push(`目标 ${formatMonth(goal.targetDate)}`);
    if (goal.monthlyPlan > 0) metaParts.push(`每月存 ${formatYuanAuto(goal.monthlyPlan)}`);
    if (!metaParts.length) metaParts.push('未设期限与计划');

    return `
      <article class="goal-card card" style="${goalColorStyle(goal)}">
        <div class="goal-top">
          <span class="goal-icon">${renderIcon(goal.icon)}</span>
          <div class="goal-title">
            <h3 title="${escapeHTML(goal.name)}">${escapeHTML(goal.name)}</h3>
            <p>${escapeHTML(metaParts.join(' · '))}</p>
          </div>
          <button class="icon-btn small goal-edit" type="button" data-action="edit-goal" data-id="${escapeHTML(goal.id)}" aria-label="编辑${escapeHTML(goal.name)}">${renderIcon('pencil')}</button>
        </div>

        <div class="goal-amount-row">
          <div>
            <strong>${formatYuanAuto(goal.saved)}</strong>
            <span> / ${formatYuanAuto(goal.target)}</span>
          </div>
          <em>${progress.percent.toFixed(0)}%</em>
        </div>

        <div class="progress"><span style="width:${Math.max(progress.percent, 1).toFixed(1)}%"></span></div>

        <div class="goal-foot">
          <span class="${progress.complete ? 'goal-complete-note' : ''}">${progress.complete ? '已经达成目标，真棒' : `还差 ${formatYuanAuto(progress.remaining)}`}</span>
          <div class="goal-actions">
            <button class="btn btn-xs btn-ghost" type="button" data-action="goal-history" data-id="${escapeHTML(goal.id)}">记录</button>
            <button class="btn btn-xs btn-primary" type="button" data-action="goal-transfer" data-id="${escapeHTML(goal.id)}">存取一笔</button>
          </div>
        </div>
      </article>
    `;
  }

  function renderSavingsActivity() {
    const entries = goalActivityEntries();
    if (!entries.length) return '';

    return `
      <section class="section-block">
        <div class="section-heading">
          <h2>最近的存钱记录</h2>
          <span>共 ${entries.length} 笔</span>
        </div>
        <div class="card activity-list">
          ${entries.slice(0, 6).map((entry) => `
            <div class="activity-row">
              <span class="category-icon" style="${goalColorStyle(entry.goal)}">${renderIcon(entry.goal.icon)}</span>
              <div class="activity-main">
                <strong>${entry.type === 'deposit' ? '存入' : '取出'} · ${escapeHTML(entry.goal.name)}</strong>
                <small>${formatDateFull(entry.date)}${entry.note ? ` · ${escapeHTML(entry.note)}` : ''}</small>
              </div>
              <span class="activity-amount ${entry.type}">${entry.type === 'deposit' ? '+' : '-'}${formatYuanAuto(entry.amount)}</span>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  }

  /* ========================================================================
     页面 · 预算管理
     ======================================================================== */

  function renderBudgets() {
    const budget = budgetSummary(ui.month);
    const totals = monthlyTotals(ui.month);
    const hasBudget = budget.total > 0;
    const subtitle = hasBudget
      ? '给每一类支出留一点分寸，花钱也可以很从容。'
      : '还没有设置预算，先给这个月定个花钱范围。';

    return `
      <div class="view-inner">
        ${renderDemoBanner()}
        <div class="page-head">
          <div class="page-heading">
            <p class="eyebrow">${formatMonth(ui.month)} · 预算管理</p>
            <h1>预算管理</h1>
            <p class="page-sub">${subtitle}</p>
          </div>
          <div class="page-actions">
            ${renderMonthSwitcher()}
            <button class="btn btn-soft" type="button" data-action="edit-budgets">${renderIcon('sliders')}调整预算</button>
          </div>
        </div>

        ${hasBudget ? renderBudgetHero(budget) : `
          <div class="empty-panel card">
            <div class="empty-art">${renderIcon('wallet')}</div>
            <h2>给这个月定个花钱范围</h2>
            <p>本月已经支出 ${formatYuan(totals.expense)}。设置总预算和分类预算，超支前就能心里有数。预算额度会沿用到每个月，支出统计每月重新开始。</p>
            <button class="btn btn-primary" type="button" data-action="edit-budgets">${renderIcon('plus')}设置本月预算</button>
          </div>
        `}

        ${hasBudget ? renderBudgetCategories(budget) : ''}
      </div>
    `;
  }

  function renderBudgetHero(budget) {
    const percentRaw = budget.percent;
    const percent = Math.min(100, percentRaw);
    const statusLabel = budget.over ? '已超支' : percentRaw >= 70 ? '接近上限' : '余量充足';

    return `
      <section class="budget-hero">
        <div class="budget-hero-main">
          <div class="budget-hero-title">
            <span>本月预算</span>
            <span class="budget-state ${budget.over ? 'over' : ''}">${statusLabel}</span>
          </div>
          <div class="budget-big ${budget.over ? 'over' : ''}">
            <em>${budget.over ? '已超支' : '还可用'}</em>
            <strong>${formatYuan(budget.over ? budget.overBy : Math.max(0, budget.remaining))}</strong>
          </div>
          <div class="progress ${budget.over ? 'is-over' : ''}" style="--bar-color:#44715F"><span style="width:${Math.max(percent, 1).toFixed(1)}%"></span></div>
          <div class="budget-meta">
            <span>已支出 <strong>${formatYuan(budget.spent)}</strong></span>
            <span>总预算 <strong>${formatYuanAuto(budget.total)}</strong></span>
          </div>
        </div>
        <div class="budget-ring-wrap">
          <div class="budget-ring" style="--p:${percent.toFixed(1)};--ring-color:${budget.over ? '#C96547' : '#44715F'}">
            <div class="budget-ring-inner">
              <strong>${percentRaw.toFixed(0)}%</strong>
              <span>已使用</span>
            </div>
          </div>
          <p class="budget-hero-note">${budgetDaysNote(ui.month, budget.remaining)}</p>
        </div>
      </section>
    `;
  }

  function renderBudgetCategories() {
    const spent = expenseByCategory(ui.month);
    return `
      <section class="section-block">
        <div class="section-heading">
          <h2>分类预算</h2>
          <span>额度可随时调整</span>
        </div>
        <div class="card budget-list">
          ${EXPENSE_CATEGORIES.map((category) => {
            const limit = roundMoney(state.budgets.categories[category.id] || 0);
            const used = roundMoney(spent[category.id] || 0);
            const percent = limit > 0 ? (used / limit) * 100 : 0;
            const over = limit > 0 && used > limit;
            const near = limit > 0 && !over && percent >= 80;

            let statusText = '未设置';
            let statusClass = '';
            if (limit > 0) {
              if (over) {
                statusText = `超支 ${formatYuanAuto(used - limit)}`;
                statusClass = 'over';
              } else if (near) {
                statusText = `已用 ${percent.toFixed(0)}%`;
                statusClass = 'near';
              } else {
                statusText = `剩余 ${formatYuanAuto(limit - used)}`;
              }
            }

            return `
              <div class="budget-row">
                ${renderCategoryIcon(category)}
                <div class="budget-info">
                  <div class="budget-row-head">
                    <strong>${category.name}</strong>
                    <span class="budget-status ${statusClass}">${statusText}</span>
                  </div>
                  <div class="progress ${over ? 'is-over' : ''}" style="--bar-color:${category.color}">
                    <span style="width:${limit > 0 ? Math.max(Math.min(percent, 100), 1).toFixed(1) : 0}%"></span>
                  </div>
                  <div class="budget-row-foot">
                    <span>已支出 ${formatYuanAuto(used)}</span>
                    <span>${limit > 0 ? `预算 ${formatYuanAuto(limit)}` : '预算未设置'}</span>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }

  /* ========================================================================
     弹窗基础与表单
     ======================================================================== */

  function modalShell({ title, subtitle = '', body = '', wide = false, narrow = false }) {
    return `
      <div class="modal-layer" data-modal-layer>
        <div class="modal-backdrop" data-action="close-modal"></div>
        <section class="modal-panel ${wide ? 'modal-wide' : ''} ${narrow ? 'modal-narrow' : ''}" role="dialog" aria-modal="true" aria-label="${escapeHTML(title)}" tabindex="-1">
          <div class="modal-head">
            <div>
              <h2>${escapeHTML(title)}</h2>
              ${subtitle ? `<p>${escapeHTML(subtitle)}</p>` : ''}
            </div>
            <button class="icon-btn modal-close" type="button" data-action="close-modal" aria-label="关闭">${renderIcon('close')}</button>
          </div>
          ${body}
        </section>
      </div>
    `;
  }

  function openModal(html) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    lastFocusedElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    confirmCallback = null;
    root.innerHTML = html;
    document.body.classList.add('modal-open');

    window.setTimeout(() => {
      if (!root.firstElementChild) return;
      const target = root.querySelector('[autofocus]')
        || root.querySelector('.modal-panel input:not([type="hidden"]):not([disabled])')
        || root.querySelector('.modal-panel');
      if (target) target.focus({ preventScroll: true });
    }, 30);
  }

  function closeModal({ restoreFocus = true } = {}) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    if (!root.firstElementChild) return;
    root.innerHTML = '';
    document.body.classList.remove('modal-open');
    confirmCallback = null;

    if (restoreFocus && lastFocusedElement && document.contains(lastFocusedElement)) {
      try {
        lastFocusedElement.focus({ preventScroll: true });
      } catch (error) {
        // 忽略焦点恢复失败
      }
    }
    lastFocusedElement = null;
  }

  function openConfirm({
    title,
    message,
    confirmLabel = '确认',
    cancelLabel = '取消',
    danger = true,
    onConfirm
  }) {
    const html = `
      <div class="modal-layer" data-modal-layer>
        <div class="modal-backdrop" data-action="close-modal"></div>
        <section class="modal-panel modal-narrow confirm-panel" role="alertdialog" aria-modal="true" aria-label="${escapeHTML(title)}" tabindex="-1">
          <div class="confirm-icon ${danger ? '' : 'neutral'}">${renderIcon(danger ? 'alert' : 'info')}</div>
          <h2>${escapeHTML(title)}</h2>
          <p>${escapeHTML(message)}</p>
          <div class="modal-actions">
            <button class="btn btn-ghost" type="button" data-action="close-modal">${escapeHTML(cancelLabel)}</button>
            <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-action="confirm">${escapeHTML(confirmLabel)}</button>
          </div>
        </section>
      </div>
    `;
    openModal(html);
    confirmCallback = typeof onConfirm === 'function' ? onConfirm : null;
  }

  function runConfirm() {
    const callback = confirmCallback;
    confirmCallback = null;
    closeModal({ restoreFocus: false });
    if (callback) callback();
  }

  function setFormError(form, message) {
    const error = form.querySelector('.form-error');
    if (!error) {
      showToast(message, 'danger');
      return;
    }
    error.textContent = message;
    error.hidden = false;
  }

  function clearFormError(form) {
    const error = form.querySelector('.form-error');
    if (error) {
      error.hidden = true;
      error.textContent = '';
    }
  }

  /* ------------------------------------------------------------------------
     记一笔 / 编辑收支
     ------------------------------------------------------------------------ */

  function renderCategoryOptions(type, selectedId) {
    return getCategoriesByType(type).map((category) => `
      <button class="category-option ${category.id === selectedId ? 'is-selected' : ''}" type="button" data-action="select-category" data-category="${category.id}" style="${categoryColorStyle(category)}" aria-pressed="${category.id === selectedId}">
        <span class="category-option-icon">${renderIcon(category.icon)}</span>
        <span>${category.name}</span>
      </button>
    `).join('');
  }

  function openTransactionForm(transactionId = null) {
    const existing = transactionId ? state.transactions.find((transaction) => transaction.id === transactionId) : null;
    if (transactionId && !existing) {
      showToast('这笔记录不存在，可能已被删除。', 'danger');
      return;
    }

    let type = existing ? existing.type : 'expense';
    if (!existing && ui.view === 'transactions' && (ui.detail.type === 'income' || ui.detail.type === 'expense')) {
      type = ui.detail.type;
    }

    const categories = getCategoriesByType(type);
    const categoryId = existing && categories.some((category) => category.id === existing.category)
      ? existing.category
      : categories[0].id;

    const title = existing ? '编辑这笔' : '记一笔';
    const subtitle = existing ? '修改后会同步更新本月统计与预算。' : '日常的小钱，也值得被认真记下。';
    const date = existing ? existing.date : defaultTransactionDate();
    const amount = existing ? existing.amount.toFixed(2) : '';
    const note = existing ? existing.note : '';

    const body = `
      <form class="form" data-form="transaction" novalidate>
        <input type="hidden" name="id" value="${existing ? escapeHTML(existing.id) : ''}">
        <input type="hidden" name="type" value="${type}">
        <input type="hidden" name="category" value="${categoryId}">

        <div class="type-switch" role="group" aria-label="收支类型">
          <button class="type-option ${type === 'expense' ? 'is-active' : ''}" type="button" data-action="set-tx-type" data-type="expense">支出</button>
          <button class="type-option ${type === 'income' ? 'is-active' : ''}" type="button" data-action="set-tx-type" data-type="income">收入</button>
        </div>

        <div class="amount-field">
          <span class="currency">¥</span>
          <input type="text" name="amount" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${escapeHTML(amount)}" aria-label="金额" autofocus>
        </div>

        <p class="form-section-label">选择分类 <span>选一个最贴近的</span></p>
        <div class="category-grid">${renderCategoryOptions(type, categoryId)}</div>

        <div class="form-grid two">
          <label class="field">
            <span>日期</span>
            <input type="date" name="date" value="${date}" max="${todayISO()}" required>
          </label>
          <label class="field">
            <span>备注 <em>选填</em></span>
            <input type="text" name="note" value="${escapeHTML(note)}" maxlength="30" placeholder="写点什么呢" autocomplete="off">
          </label>
        </div>

        <p class="form-error" role="alert" hidden></p>

        <div class="modal-actions">
          ${existing ? `<button class="btn btn-ghost btn-delete" type="button" data-action="delete-transaction" data-id="${escapeHTML(existing.id)}">${renderIcon('trash')}删除</button>` : ''}
          <button class="btn btn-ghost" type="button" data-action="close-modal">取消</button>
          <button class="btn btn-primary" type="submit">${existing ? '保存修改' : '保存'}</button>
        </div>
      </form>
    `;

    openModal(modalShell({ title, subtitle, body }));
  }

  function setTransactionType(type) {
    const form = document.querySelector('form[data-form="transaction"]');
    if (!form) return;
    if (type !== 'expense' && type !== 'income') return;

    form.querySelector('input[name="type"]').value = type;
    form.querySelectorAll('.type-option').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.type === type);
    });

    const categories = getCategoriesByType(type);
    const current = form.querySelector('input[name="category"]').value;
    const next = categories.some((category) => category.id === current) ? current : categories[0].id;
    form.querySelector('input[name="category"]').value = next;
    const grid = form.querySelector('.category-grid');
    if (grid) grid.innerHTML = renderCategoryOptions(type, next);
  }

  function selectCategory(button) {
    const form = button.closest('form');
    if (!form) return;
    const categoryId = button.dataset.category;
    form.querySelectorAll('.category-option').forEach((option) => {
      const selected = option === button;
      option.classList.toggle('is-selected', selected);
      option.setAttribute('aria-pressed', String(selected));
    });
    const hidden = form.querySelector('input[name="category"]');
    if (hidden) hidden.value = categoryId;
  }

  function handleTransactionSubmit(form) {
    clearFormError(form);
    const formData = new FormData(form);
    const id = String(formData.get('id') || '');
    const type = String(formData.get('type') || '');
    const amount = parseAmount(formData.get('amount'));
    const categoryId = String(formData.get('category') || '');
    const date = String(formData.get('date') || '');
    const note = String(formData.get('note') || '').trim().slice(0, 30);

    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError(form, '请输入正确的金额，最多保留两位小数。');
      return;
    }
    if (amount > 999999999) {
      setFormError(form, '金额太大了，请检查后再保存。');
      return;
    }
    if (!getCategoriesByType(type).some((category) => category.id === categoryId)) {
      setFormError(form, '请选择一个分类。');
      return;
    }
    if (!isValidISODate(date)) {
      setFormError(form, '请选择一个有效的日期。');
      return;
    }
    if (date > todayISO()) {
      setFormError(form, '日期不能晚于今天。');
      return;
    }

    const existingIndex = id ? state.transactions.findIndex((transaction) => transaction.id === id) : -1;
    if (id && existingIndex === -1) {
      setFormError(form, '这笔记录已经不存在，请关闭后重试。');
      return;
    }

    const transaction = {
      id: id || makeId('tx'),
      type,
      amount: roundMoney(amount),
      category: categoryId,
      date,
      note,
      createdAt: existingIndex >= 0 ? state.transactions[existingIndex].createdAt : Date.now()
    };

    if (existingIndex >= 0) {
      state.transactions.splice(existingIndex, 1, transaction);
    } else {
      state.transactions.push(transaction);
    }

    ui.month = date.slice(0, 7);
    resetDetailFilters();
    const category = getTransactionCategory(transaction);
    const monthExpense = expenseByCategory(ui.month);
    const monthCategorySpent = roundMoney(monthExpense[categoryId] || 0);
    const categoryLimit = roundMoney(state.budgets.categories[categoryId] || 0);
    const overspent = type === 'expense' && categoryLimit > 0 && monthCategorySpent > categoryLimit;

    persist();
    closeModal();
    render();

    if (overspent) {
      showToast(`${existingIndex >= 0 ? '记录已更新' : '已记下'}。${category.name}本月已超预算 ${formatYuanAuto(monthCategorySpent - categoryLimit)}。`, 'danger');
    } else {
      showToast(existingIndex >= 0 ? '收支记录已更新' : '已记下这笔收支', 'success');
    }
  }

  function openDeleteTransactionConfirm(id) {
    const transaction = state.transactions.find((item) => item.id === id);
    if (!transaction) {
      showToast('这笔记录不存在，可能已被删除。', 'danger');
      return;
    }
    const category = getTransactionCategory(transaction);
    openConfirm({
      title: '删除这笔记录？',
      message: `${formatDateFull(transaction.date)} · ${category.name} ${formatYuan(transaction.amount)}${transaction.note ? `（${transaction.note}）` : ''}\n删除后，本月统计与预算也会随之更新。`,
      confirmLabel: '删除记录',
      onConfirm: () => {
        state.transactions = state.transactions.filter((item) => item.id !== id);
        persist();
        render();
        showToast('这笔记录已删除', 'success');
      }
    });
  }

  /* ------------------------------------------------------------------------
     存钱目标表单
     ------------------------------------------------------------------------ */

  function renderGoalIconOptions(selected) {
    return GOAL_ICONS.map((icon) => `
      <button class="icon-option ${icon === selected ? 'is-selected' : ''}" type="button" data-action="pick-goal-icon" data-icon="${icon}" aria-label="选择图标" aria-pressed="${icon === selected}">
        ${renderIcon(icon)}
      </button>
    `).join('');
  }

  function renderGoalColorOptions(selected) {
    return GOAL_PALETTE.map((item) => `
      <button class="color-option ${item.color === selected ? 'is-selected' : ''}" type="button" data-action="pick-goal-color" data-color="${item.color}" style="--swatch:${item.color}" aria-label="选择颜色 ${item.color}" aria-pressed="${item.color === selected}"></button>
    `).join('');
  }

  function openGoalForm(goalId = null) {
    const existing = goalId ? state.goals.find((goal) => goal.id === goalId) : null;
    if (goalId && !existing) {
      showToast('这个存钱目标不存在，可能已被删除。', 'danger');
      return;
    }

    const goal = existing || {
      name: '',
      target: null,
      monthlyPlan: null,
      targetDate: '',
      icon: 'target',
      color: GOAL_PALETTE[0].color,
      soft: GOAL_PALETTE[0].soft
    };

    const title = existing ? '编辑存钱目标' : '新建存钱目标';
    const subtitle = existing ? '调整目标金额、计划或外观。' : '给想做的事，留一笔专门的钱。';

    const body = `
      <form class="form" data-form="goal" novalidate>
        <input type="hidden" name="id" value="${existing ? escapeHTML(existing.id) : ''}">
        <input type="hidden" name="icon" value="${goal.icon}">
        <input type="hidden" name="color" value="${goal.color}">

        <label class="field">
          <span>目标名称</span>
          <input type="text" name="name" value="${escapeHTML(goal.name)}" maxlength="20" placeholder="比如：旅行基金" autocomplete="off" autofocus>
        </label>

        <p class="form-section-label" style="margin-top:20px">目标金额 <span>慢慢存，没关系</span></p>
        <div class="amount-field">
          <span class="currency">¥</span>
          <input type="text" name="target" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${goal.target == null ? '' : inputAmount(goal.target)}" aria-label="目标金额">
        </div>

        <div class="form-grid goal-two">
          <label class="field">
            <span>每月计划存 <em>选填</em></span>
            <input type="text" name="monthlyPlan" inputmode="decimal" autocomplete="off" placeholder="比如 500" value="${goal.monthlyPlan ? inputAmount(goal.monthlyPlan) : ''}">
          </label>
          <label class="field">
            <span>目标日期 <em>选填</em></span>
            <input type="month" name="targetDate" value="${goal.targetDate || ''}">
          </label>
        </div>

        <div class="picker-block">
          <span class="picker-label">目标图标</span>
          <div class="icon-picker">${renderGoalIconOptions(goal.icon)}</div>
        </div>

        <div class="picker-block">
          <span class="picker-label">主题颜色</span>
          <div class="color-picker">${renderGoalColorOptions(goal.color)}</div>
        </div>

        <p class="form-error" role="alert" hidden></p>

        <div class="modal-actions">
          ${existing ? `<button class="btn btn-ghost btn-delete" type="button" data-action="delete-goal" data-id="${escapeHTML(existing.id)}">${renderIcon('trash')}删除目标</button>` : ''}
          <button class="btn btn-ghost" type="button" data-action="close-modal">取消</button>
          <button class="btn btn-primary" type="submit">${existing ? '保存修改' : '创建目标'}</button>
        </div>
      </form>
    `;

    openModal(modalShell({ title, subtitle, body }));
  }

  function pickGoalIcon(button) {
    const form = button.closest('form');
    if (!form) return;
    const icon = button.dataset.icon;
    if (!GOAL_ICON_SET.has(icon)) return;
    form.querySelectorAll('.icon-option').forEach((option) => {
      const selected = option === button;
      option.classList.toggle('is-selected', selected);
      option.setAttribute('aria-pressed', String(selected));
    });
    const hidden = form.querySelector('input[name="icon"]');
    if (hidden) hidden.value = icon;
  }

  function pickGoalColor(button) {
    const form = button.closest('form');
    if (!form) return;
    const color = button.dataset.color;
    if (!GOAL_PALETTE.some((item) => item.color === color)) return;
    form.querySelectorAll('.color-option').forEach((option) => {
      const selected = option === button;
      option.classList.toggle('is-selected', selected);
      option.setAttribute('aria-pressed', String(selected));
    });
    const hidden = form.querySelector('input[name="color"]');
    if (hidden) hidden.value = color;
  }

  function handleGoalSubmit(form) {
    clearFormError(form);
    const formData = new FormData(form);
    const id = String(formData.get('id') || '');
    const name = String(formData.get('name') || '').trim().slice(0, 20);
    const target = parseAmount(formData.get('target'));
    const monthlyPlan = parseAmount(formData.get('monthlyPlan'), true);
    const targetDate = String(formData.get('targetDate') || '').trim();
    const icon = String(formData.get('icon') || '');
    const color = String(formData.get('color') || '').toUpperCase();

    if (!name) {
      setFormError(form, '给目标起个名字吧。');
      return;
    }
    if (!Number.isFinite(target) || target <= 0) {
      setFormError(form, '请输入正确的目标金额，最多保留两位小数。');
      return;
    }
    if (!Number.isFinite(monthlyPlan) || monthlyPlan < 0) {
      setFormError(form, '每月计划存的钱需要是有效金额。');
      return;
    }
    if (targetDate && !isValidMonthString(targetDate)) {
      setFormError(form, '目标日期格式不正确，请重新选择。');
      return;
    }
    if (!GOAL_ICON_SET.has(icon)) {
      setFormError(form, '请选择一个目标图标。');
      return;
    }
    const palette = GOAL_PALETTE.find((item) => item.color.toUpperCase() === color);
    if (!palette) {
      setFormError(form, '请选择一个主题颜色。');
      return;
    }

    const existingIndex = id ? state.goals.findIndex((goal) => goal.id === id) : -1;
    if (id && existingIndex === -1) {
      setFormError(form, '这个目标已经不存在，请关闭后重试。');
      return;
    }

    if (existingIndex >= 0) {
      const current = state.goals[existingIndex];
      state.goals.splice(existingIndex, 1, {
        ...current,
        name,
        target: roundMoney(target),
        monthlyPlan: monthlyPlan > 0 ? roundMoney(monthlyPlan) : 0,
        targetDate,
        icon,
        color: palette.color,
        soft: palette.soft
      });
    } else {
      state.goals.push({
        id: makeId('goal'),
        name,
        target: roundMoney(target),
        saved: 0,
        icon,
        color: palette.color,
        soft: palette.soft,
        targetDate,
        monthlyPlan: monthlyPlan > 0 ? roundMoney(monthlyPlan) : 0,
        history: [],
        createdAt: Date.now()
      });
    }

    persist();
    closeModal();
    render();
    showToast(existingIndex >= 0 ? '存钱目标已更新' : '存钱目标已创建', 'success');
  }

  function openDeleteGoalConfirm(id) {
    const goal = state.goals.find((item) => item.id === id);
    if (!goal) {
      showToast('这个存钱目标不存在，可能已被删除。', 'danger');
      return;
    }
    openConfirm({
      title: '删除这个存钱目标？',
      message: `“${goal.name}”以及它的 ${goal.history.length} 条存取记录都会被移除。已经存下的 ${formatYuanAuto(goal.saved)} 也会从存钱进度中消失。`,
      confirmLabel: '删除目标',
      onConfirm: () => {
        state.goals = state.goals.filter((item) => item.id !== id);
        persist();
        render();
        showToast('存钱目标已删除', 'success');
      }
    });
  }

  /* ------------------------------------------------------------------------
     存取一笔
     ------------------------------------------------------------------------ */

  function openGoalTransfer(goalId, type = 'deposit') {
    const goal = state.goals.find((item) => item.id === goalId);
    if (!goal) {
      showToast('这个存钱目标不存在，可能已被删除。', 'danger');
      return;
    }

    const transferType = type === 'withdraw' && goal.saved > 0 ? 'withdraw' : 'deposit';
    const body = `
      <div class="modal-summary">
        <span>当前已存</span>
        <strong>${formatYuanAuto(goal.saved)}</strong>
        <span>/ 目标 ${formatYuanAuto(goal.target)}</span>
      </div>

      <form class="form" data-form="goal-transfer" novalidate>
        <input type="hidden" name="id" value="${escapeHTML(goal.id)}">
        <input type="hidden" name="transferType" value="${transferType}">

        <div class="type-switch" role="group" aria-label="存取类型">
          <button class="type-option ${transferType === 'deposit' ? 'is-active' : ''}" type="button" data-action="set-transfer-type" data-type="deposit">存入</button>
          <button class="type-option ${transferType === 'withdraw' ? 'is-active' : ''}" type="button" data-action="set-transfer-type" data-type="withdraw" ${goal.saved <= 0 ? 'disabled' : ''}>取出</button>
        </div>

        <div class="amount-field">
          <span class="currency">¥</span>
          <input type="text" name="amount" inputmode="decimal" autocomplete="off" placeholder="0.00" aria-label="存取金额" autofocus>
        </div>

        <div class="form-grid two">
          <label class="field">
            <span>日期</span>
            <input type="date" name="date" value="${todayISO()}" max="${todayISO()}" required>
          </label>
          <label class="field">
            <span>备注 <em>选填</em></span>
            <input type="text" name="note" maxlength="30" placeholder="比如：本月计划" autocomplete="off">
          </label>
        </div>

        <p class="form-error" role="alert" hidden></p>

        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-action="close-modal">取消</button>
          <button class="btn btn-primary" type="submit" data-transfer-submit>${transferType === 'withdraw' ? '确认取出' : '确认存入'}</button>
        </div>
      </form>
    `;

    openModal(modalShell({
      title: '存取一笔',
      subtitle: `${goal.name} · 存进目标里的钱不会计入日常支出。`,
      body
    }));
  }

  function setTransferType(type) {
    const form = document.querySelector('form[data-form="goal-transfer"]');
    if (!form) return;
    if (type !== 'deposit' && type !== 'withdraw') return;
    form.querySelector('input[name="transferType"]').value = type;
    form.querySelectorAll('.type-option').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.type === type);
    });
    const submit = form.querySelector('[data-transfer-submit]');
    if (submit) submit.textContent = type === 'withdraw' ? '确认取出' : '确认存入';
  }

  function handleTransferSubmit(form) {
    clearFormError(form);
    const formData = new FormData(form);
    const id = String(formData.get('id') || '');
    const type = String(formData.get('transferType') || 'deposit');
    const amount = parseAmount(formData.get('amount'));
    const date = String(formData.get('date') || '');
    const note = String(formData.get('note') || '').trim().slice(0, 30);
    const goal = state.goals.find((item) => item.id === id);

    if (!goal) {
      setFormError(form, '这个存钱目标已经不存在，请关闭后重试。');
      return;
    }
    if (type !== 'deposit' && type !== 'withdraw') {
      setFormError(form, '请选择存入或取出。');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError(form, '请输入正确的金额，最多保留两位小数。');
      return;
    }
    if (amount > 999999999) {
      setFormError(form, '金额太大了，请检查后再保存。');
      return;
    }
    if (!isValidISODate(date)) {
      setFormError(form, '请选择一个有效的日期。');
      return;
    }
    if (date > todayISO()) {
      setFormError(form, '日期不能晚于今天。');
      return;
    }
    if (type === 'withdraw' && amount > goal.saved + 0.005) {
      setFormError(form, `最多只能取出 ${formatYuanAuto(goal.saved)}，请调整金额。`);
      return;
    }

    const wasBelowTarget = goal.saved < goal.target;
    const nextSaved = type === 'deposit'
      ? roundMoney(goal.saved + amount)
      : Math.max(0, roundMoney(goal.saved - amount));

    goal.saved = nextSaved;
    goal.history.push({
      id: makeId('hist'),
      type,
      amount: roundMoney(amount),
      date,
      note,
      createdAt: Date.now()
    });

    persist();
    closeModal();
    render();

    if (type === 'deposit') {
      const reached = wasBelowTarget && nextSaved >= goal.target;
      showToast(reached ? `已存入 ${formatYuanAuto(amount)}，目标达成！` : `已存入 ${formatYuanAuto(amount)} 到${goal.name}`, 'success');
    } else {
      showToast(`已从${goal.name}取出 ${formatYuanAuto(amount)}`, 'success');
    }
  }

  function openGoalHistory(goalId) {
    const goal = state.goals.find((item) => item.id === goalId);
    if (!goal) {
      showToast('这个存钱目标不存在，可能已被删除。', 'danger');
      return;
    }
    const history = [...goal.history].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    const list = history.length
      ? `<div class="history-list">
          ${history.map((entry) => `
            <div class="history-row">
              <span class="history-icon ${entry.type === 'withdraw' ? 'withdraw' : ''}">${renderIcon(entry.type === 'withdraw' ? 'arrow-up' : 'arrow-down')}</span>
              <div class="history-main">
                <strong>${entry.type === 'deposit' ? '存入' : '取出'}</strong>
                <small>${formatDateFull(entry.date)}${entry.note ? ` · ${escapeHTML(entry.note)}` : ''}</small>
              </div>
              <span class="history-amount ${entry.type}">${entry.type === 'deposit' ? '+' : '-'}${formatYuanAuto(entry.amount)}</span>
            </div>
          `).join('')}
        </div>`
      : `<div class="card-empty">
          <span class="empty-icon">${renderIcon('piggy')}</span>
          <strong>还没有存钱记录</strong>
          <p>存下第一笔，让这个目标开始发芽。</p>
        </div>`;

    const body = `
      <div class="modal-summary">
        <span>当前已存</span>
        <strong>${formatYuanAuto(goal.saved)}</strong>
        <span>/ 目标 ${formatYuanAuto(goal.target)}</span>
      </div>
      ${list}
      <div class="modal-actions">
        <button class="btn btn-ghost" type="button" data-action="close-modal">关闭</button>
        <button class="btn btn-primary" type="button" data-action="goal-transfer" data-id="${escapeHTML(goal.id)}">${renderIcon('plus')}存取一笔</button>
      </div>
    `;

    openModal(modalShell({
      title: `${goal.name}的存钱记录`,
      subtitle: '每一笔存入，都是给未来的一点底气。',
      body
    }));
  }

  /* ------------------------------------------------------------------------
     预算表单
     ------------------------------------------------------------------------ */

  function openBudgetForm() {
    const total = state.budgets.total || 0;
    const body = `
      <form class="form" data-form="budgets" novalidate>
        <p class="form-section-label">每月总预算 <span>预算额度会沿用到每个月</span></p>
        <div class="amount-field">
          <span class="currency">¥</span>
          <input type="text" name="total" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${total > 0 ? inputAmount(total) : ''}" aria-label="每月总预算" autofocus>
        </div>

        <p class="form-section-label">分类预算 <span>留空代表暂不设置</span></p>
        <div class="budget-form-grid">
          ${EXPENSE_CATEGORIES.map((category) => `
            <label class="budget-field">
              <span><i class="budget-dot" style="background:${category.color}"></i>${category.name}</span>
              <span class="budget-input-wrap">
                <span>¥</span>
                <input type="text" name="cat_${category.id}" inputmode="decimal" autocomplete="off" placeholder="0" value="${state.budgets.categories[category.id] ? inputAmount(state.budgets.categories[category.id]) : ''}" aria-label="${category.name}预算">
              </span>
            </label>
          `).join('')}
        </div>

        <p class="form-error" role="alert" hidden></p>

        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-action="close-modal">取消</button>
          <button class="btn btn-primary" type="submit">保存预算</button>
        </div>
      </form>
    `;

    openModal(modalShell({
      title: '调整月度预算',
      subtitle: '支出统计每月重新开始，预算额度会一直沿用。',
      body,
      wide: true
    }));
  }

  function handleBudgetsSubmit(form) {
    clearFormError(form);
    const formData = new FormData(form);
    const total = parseAmount(formData.get('total'), true);
    if (!Number.isFinite(total) || total < 0) {
      setFormError(form, '请输入正确的总预算，最多保留两位小数。');
      return;
    }

    const categories = {};
    let categoryTotal = 0;
    for (const category of EXPENSE_CATEGORIES) {
      const value = parseAmount(formData.get(`cat_${category.id}`), true);
      if (!Number.isFinite(value) || value < 0) {
        setFormError(form, `请输入正确的${category.name}预算，最多保留两位小数。`);
        return;
      }
      if (value > 0) {
        categories[category.id] = roundMoney(value);
        categoryTotal += value;
      }
    }
    categoryTotal = roundMoney(categoryTotal);

    if (total < categoryTotal) {
      setFormError(form, `总预算不能低于分类预算合计 ${formatYuanAuto(categoryTotal)}，请调整后再保存。`);
      return;
    }

    state.budgets = {
      total: roundMoney(total),
      categories
    };

    persist();
    closeModal();
    render();
    showToast(total > 0 || categoryTotal > 0 ? '预算已更新' : '预算已清空', 'success');
  }

  /* ------------------------------------------------------------------------
     数据与设置
     ------------------------------------------------------------------------ */

  function openSettings() {
    const savings = savingsTotals();
    const hasData = hasAnyData();
    const body = `
      <div class="data-overview">
        <div class="data-overview-item"><span>账单记录</span><strong>${state.transactions.length} 笔</strong></div>
        <div class="data-overview-item"><span>存钱目标</span><strong>${state.goals.length} 个</strong></div>
        <div class="data-overview-item"><span>累计存下</span><strong>${formatYuanAuto(savings.saved)}</strong></div>
      </div>

      <div class="setting-list">
        <button class="setting-action" type="button" data-action="export-json">
          <span class="setting-icon">${renderIcon('download')}</span>
          <span class="setting-text"><strong>备份全部数据</strong><small>导出 JSON 文件，可随时恢复</small></span>
          <span class="chev">${renderIcon('arrow-right')}</span>
        </button>
        <button class="setting-action" type="button" data-action="export-csv">
          <span class="setting-icon">${renderIcon('receipt')}</span>
          <span class="setting-text"><strong>导出收支明细</strong><small>生成 CSV 表格，方便用 Excel 查看</small></span>
          <span class="chev">${renderIcon('arrow-right')}</span>
        </button>
        <button class="setting-action" type="button" data-action="import-json">
          <span class="setting-icon">${renderIcon('upload')}</span>
          <span class="setting-text"><strong>导入备份</strong><small>从之前导出的 JSON 文件恢复账本</small></span>
          <span class="chev">${renderIcon('arrow-right')}</span>
        </button>
        <button class="setting-action" type="button" data-action="load-demo">
          <span class="setting-icon">${renderIcon('sparkles')}</span>
          <span class="setting-text"><strong>${state.settings.demo ? '重置示例账本' : '载入示例账本'}</strong><small>用一份完整示例，快速看看它能做什么</small></span>
          <span class="chev">${renderIcon('arrow-right')}</span>
        </button>
      </div>

      <div class="settings-note">
        ${renderIcon('lock')}
        <span>所有数据只保存在当前浏览器的本地存储中，不会上传到网络。换浏览器、清除站点数据或重装系统可能导致丢失，建议定期导出 JSON 备份。</span>
      </div>

      <div class="settings-danger">
        <p>清空后无法恢复，请确认已经备份重要数据。</p>
        <button class="btn btn-sm btn-danger-soft" type="button" data-action="clear-data" ${hasData ? '' : 'disabled'}>${renderIcon('trash')}清空所有数据</button>
      </div>

      <input id="import-file" type="file" accept=".json,application/json" hidden>
    `;

    openModal(modalShell({
      title: '数据与设置',
      subtitle: '把账本握在自己手里。',
      body
    }));
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportJSON() {
    const payload = {
      app: APP_NAME,
      version: VERSION,
      exportedAt: new Date().toISOString(),
      data: state
    };
    downloadFile(
      `小满账本-备份-${todayISO().replace(/-/g, '')}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
    showToast('备份文件已导出', 'success');
  }

  function csvEscape(value) {
    return `"${String(value == null ? '' : value).replace(/"/g, '""')}"`;
  }

  function exportCSV() {
    const transactions = [...state.transactions].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
    const rows = [['日期', '类型', '分类', '金额', '备注']];
    for (const transaction of transactions) {
      rows.push([
        transaction.date,
        transaction.type === 'income' ? '收入' : '支出',
        getTransactionCategory(transaction).name,
        transaction.amount.toFixed(2),
        transaction.note || ''
      ]);
    }
    const csv = `\uFEFF${rows.map((row) => row.map(csvEscape).join(',')).join('\r\n')}`;
    downloadFile(
      `小满账本-明细-${todayISO().replace(/-/g, '')}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
    showToast('收支明细已导出为 CSV', 'success');
  }

  function handleImportFile(file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('文件太大了，请选择 5MB 以内的备份文件。', 'danger');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const data = extractStateData(parsed);
        if (!data || typeof data !== 'object' || !Array.isArray(data.transactions) || !Array.isArray(data.goals)) {
          throw new Error('invalid backup');
        }
        const imported = normalizeState(data);
        openConfirm({
          title: '导入这份备份？',
          message: `将用备份中的 ${imported.transactions.length} 笔收支和 ${imported.goals.length} 个存钱目标，替换当前账本的全部内容。`,
          confirmLabel: '导入备份',
          danger: false,
          onConfirm: () => {
            state = imported;
            ui.month = currentMonth();
            resetDetailFilters();
            persist();
            render();
            showToast(`已导入 ${imported.transactions.length} 笔收支和 ${imported.goals.length} 个存钱目标`, 'success');
          }
        });
      } catch (error) {
        showToast('导入失败：文件格式不正确，请选择小满账本导出的 JSON 备份。', 'danger');
      }
    };
    reader.onerror = () => showToast('读取文件失败，请重试。', 'danger');
    reader.readAsText(file, 'utf-8');
  }

  function startFresh(message) {
    state = createEmptyState();
    ui.month = currentMonth();
    resetDetailFilters();
    persist();
    if (ui.view !== 'overview') {
      window.location.hash = '#/overview';
    } else {
      render();
    }
    showToast(message, 'success');
  }

  function applyDemoState() {
    state = createDemoState();
    ui.month = currentMonth();
    resetDetailFilters();
    persist();
    if (ui.view !== 'overview') {
      window.location.hash = '#/overview';
    } else {
      render();
    }
    showToast('示例账本已载入', 'success');
  }

  function handleLoadDemo() {
    closeModal({ restoreFocus: false });
    if (hasAnyData()) {
      openConfirm({
        title: '载入示例账本？',
        message: '当前的收支、预算和存钱目标会被一份示例数据替换，原来的内容不会保留。',
        confirmLabel: '载入示例',
        danger: false,
        onConfirm: applyDemoState
      });
    } else {
      applyDemoState();
    }
  }

  /* ========================================================================
     事件处理
     ======================================================================== */

  function handleClick(event) {
    const actionElement = event.target.closest('[data-action]');
    if (!actionElement) return;
    const action = actionElement.dataset.action;

    switch (action) {
      case 'close-modal':
        closeModal();
        break;

      case 'confirm':
        runConfirm();
        break;

      case 'add-transaction':
        openTransactionForm();
        break;

      case 'edit-transaction':
        openTransactionForm(actionElement.dataset.id);
        break;

      case 'delete-transaction':
        openDeleteTransactionConfirm(actionElement.dataset.id);
        break;

      case 'prev-month':
        changeMonth(-1);
        break;

      case 'next-month':
        changeMonth(1);
        break;

      case 'go-current':
        changeMonth(0, true);
        break;

      case 'filter-type':
        setDetailType(actionElement.dataset.type || 'all');
        break;

      case 'clear-filters':
        resetDetailFilters();
        render();
        break;

      case 'view-category': {
        ui.detail.type = 'expense';
        ui.detail.category = actionElement.dataset.category || 'all';
        ui.detail.search = '';
        if (ui.view === 'transactions') {
          render();
        } else {
          window.location.hash = '#/transactions';
        }
        break;
      }

      case 'set-tx-type':
        setTransactionType(actionElement.dataset.type);
        break;

      case 'select-category':
        selectCategory(actionElement);
        break;

      case 'add-goal':
        openGoalForm();
        break;

      case 'edit-goal':
        openGoalForm(actionElement.dataset.id);
        break;

      case 'delete-goal':
        openDeleteGoalConfirm(actionElement.dataset.id);
        break;

      case 'goal-transfer':
        openGoalTransfer(actionElement.dataset.id);
        break;

      case 'goal-history':
        openGoalHistory(actionElement.dataset.id);
        break;

      case 'set-transfer-type':
        setTransferType(actionElement.dataset.type);
        break;

      case 'pick-goal-icon':
        pickGoalIcon(actionElement);
        break;

      case 'pick-goal-color':
        pickGoalColor(actionElement);
        break;

      case 'edit-budgets':
        openBudgetForm();
        break;

      case 'open-settings':
        openSettings();
        break;

      case 'export-json':
        exportJSON();
        break;

      case 'export-csv':
        exportCSV();
        break;

      case 'import-json': {
        const input = document.getElementById('import-file');
        if (input) input.click();
        break;
      }

      case 'load-demo':
        handleLoadDemo();
        break;

      case 'clear-data':
        openConfirm({
          title: '清空所有数据？',
          message: '所有的收支记录、存钱目标和预算额度都会被删除，且无法恢复。',
          confirmLabel: '清空数据',
          onConfirm: () => startFresh('已清空全部数据，账本重新开始')
        });
        break;

      case 'clear-demo':
        openConfirm({
          title: '开始你的账本？',
          message: '示例收支、预算和存钱目标都会被清空，你可以从空白账本开始。之后也可以在「数据与设置」里重新载入示例。',
          confirmLabel: '开始我的账本',
          danger: false,
          onConfirm: () => startFresh('示例已清空，开始记下你的第一笔吧')
        });
        break;

      default:
        break;
    }
  }

  function handleSubmit(event) {
    const form = event.target.closest('form[data-form]');
    if (!form) return;
    event.preventDefault();

    switch (form.dataset.form) {
      case 'transaction':
        handleTransactionSubmit(form);
        break;
      case 'goal':
        handleGoalSubmit(form);
        break;
      case 'goal-transfer':
        handleTransferSubmit(form);
        break;
      case 'budgets':
        handleBudgetsSubmit(form);
        break;
      default:
        break;
    }
  }

  function handleInput(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    if (target.id === 'tx-search') {
      ui.detail.search = target.value;
      const region = document.getElementById('tx-list-region');
      if (region) region.innerHTML = renderTransactionListRegion();
      return;
    }

    const form = target.closest('form');
    if (form) clearFormError(form);
  }

  function handleChange(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    if (target.id === 'tx-category-filter') {
      ui.detail.category = target.value;
      render();
      return;
    }

    if (target.id === 'import-file') {
      const file = target.files && target.files[0];
      target.value = '';
      if (file) handleImportFile(file);
    }
  }

  function handleKeydown(event) {
    const layer = document.querySelector('.modal-layer');
    if (!layer) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal();
      return;
    }

    if (event.key === 'Tab') {
      const focusable = Array.from(layer.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )).filter((element) => element.offsetParent !== null);

      if (!focusable.length) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !layer.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !layer.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  function handleHashChange() {
    const hashView = parseViewFromHash();
    if (!hashView) {
      window.history.replaceState(null, '', '#/overview');
    }
    const next = hashView || 'overview';
    if (next === ui.view) return;
    closeModal({ restoreFocus: false });
    ui.view = next;
    window.scrollTo({ top: 0, behavior: 'auto' });
    render();
  }

  function changeMonth(amount, goCurrent = false) {
    if (goCurrent) {
      ui.month = currentMonth();
    } else {
      const next = shiftMonth(ui.month, amount);
      if (amount > 0 && next > currentMonth()) return;
      ui.month = next;
    }
    resetDetailFilters();
    render();
  }

  function setDetailType(type) {
    if (!['all', 'expense', 'income'].includes(type)) return;
    ui.detail.type = type;
    if (ui.detail.category !== 'all' && type !== 'all') {
      const category = CATEGORY_MAP[ui.detail.category];
      if (!category || category.type !== type) ui.detail.category = 'all';
    }
    render();
  }

  /* ========================================================================
     全局渲染与启动
     ======================================================================== */

  function updateNavigation() {
    document.querySelectorAll('[data-nav]').forEach((element) => {
      const active = element.dataset.nav === ui.view;
      element.classList.toggle('is-active', active);
      if (active) element.setAttribute('aria-current', 'page');
      else element.removeAttribute('aria-current');
    });
  }

  function updateSidebar() {
    const savedElement = document.getElementById('side-saved');
    if (savedElement) {
      const savings = savingsTotals();
      savedElement.textContent = formatYuanAuto(savings.saved);
    }
  }

  function render() {
    const view = document.getElementById('view');
    if (!view) return;

    let html = '';
    switch (ui.view) {
      case 'transactions':
        html = renderTransactions();
        break;
      case 'savings':
        html = renderSavings();
        break;
      case 'budgets':
        html = renderBudgets();
        break;
      case 'overview':
      default:
        html = renderOverview();
        break;
    }

    view.innerHTML = html;
    updateNavigation();
    updateSidebar();
    document.title = `${VIEW_TITLES[ui.view] || '总览'} · 小满账本`;
  }

  function init() {
    const initialView = parseViewFromHash();
    if (!initialView) {
      window.history.replaceState(null, '', '#/overview');
    }
    ui.view = initialView || 'overview';

    document.addEventListener('click', handleClick);
    document.addEventListener('submit', handleSubmit);
    document.addEventListener('input', handleInput);
    document.addEventListener('change', handleChange);
    document.addEventListener('keydown', handleKeydown);
    window.addEventListener('hashchange', handleHashChange);

    render();

    if (bootSeeded) persist();
    if (bootNotice) {
      window.setTimeout(() => showToast(bootNotice, 'danger'), 300);
    }
  }

  function showToast(message, tone = 'success') {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${tone}`;
    toast.setAttribute('role', 'status');
    toast.innerHTML = `<span class="toast-icon">${renderIcon(tone === 'danger' ? 'alert' : 'check')}</span><span>${escapeHTML(message)}</span>`;
    root.appendChild(toast);
    while (root.children.length > 2) {
      root.firstElementChild.remove();
    }
    window.setTimeout(() => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => toast.remove(), 250);
    }, tone === 'danger' ? 4200 : 2800);
  }

  /* ========================================================================
     启动
     ======================================================================== */

  const boot = readInitialState();
  state = boot.state;
  bootNotice = boot.notice;
  bootSeeded = boot.seeded;
  init();
})();
