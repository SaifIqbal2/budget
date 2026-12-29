import { ApiError, reportDatabaseError, runApiHandler } from '../../api-lib/externalApi.js';
import { calculateMonthlyBalances } from '../../src/lib/balanceUtils.js';

function sum(rows, predicate = () => true) {
  return rows.reduce((total, row) => total + (predicate(row) ? Number(row.amount) || 0 : 0), 0);
}

function getDate(daysAgo) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

function dailyMovement(rows, dateKey, amountKey, predicate = () => true) {
  const totals = new Map();
  for (const row of rows) {
    if (!row[dateKey] || !predicate(row)) continue;
    totals.set(row[dateKey], (totals.get(row[dateKey]) || 0) + (Number(row[amountKey]) || 0));
  }
  return totals;
}

function getBalanceTrend(stats, rows) {
  const dates = Array.from({ length: 30 }, (_, index) => getDate(29 - index));
  const cashDelta = new Map();
  const bankDelta = new Map();
  const addDelta = (target, entries, sign, predicate = () => true) => {
    for (const entry of entries) {
      if (!entry.date || !predicate(entry)) continue;
      target.set(entry.date, (target.get(entry.date) || 0) + sign * (Number(entry.amount) || 0));
    }
  };
  const regularExpense = entry => !['Savings', 'Investment'].includes(entry.categories?.name);
  addDelta(cashDelta, rows.incomes, 1, entry => entry.payment_method === 'cash');
  addDelta(cashDelta, rows.savingsProfits, 1, entry => entry.payment_method === 'cash');
  addDelta(cashDelta, rows.expenses, -1, entry => regularExpense(entry) && entry.payment_method === 'cash');
  addDelta(cashDelta, rows.expenses, -1, entry => entry.categories?.name === 'Savings' && entry.payment_method === 'cash');
  addDelta(cashDelta, rows.withdrawals, 1);
  addDelta(cashDelta, rows.cashDeposits, 1);
  addDelta(cashDelta, rows.cashToBank, -1);
  addDelta(cashDelta, rows.transfers, -1, entry => entry.payment_method === 'cash');

  addDelta(bankDelta, rows.incomes, 1, entry => entry.payment_method === 'bank');
  addDelta(bankDelta, rows.savingsProfits, 1, entry => entry.payment_method === 'bank');
  addDelta(bankDelta, rows.expenses, -1, entry => regularExpense(entry) && entry.payment_method === 'bank');
  addDelta(bankDelta, rows.expenses, -1, entry => entry.categories?.name === 'Savings' && entry.payment_method === 'bank');
  addDelta(bankDelta, rows.withdrawals, -1);
  addDelta(bankDelta, rows.deposits, 1);
  addDelta(bankDelta, rows.cashToBank, 1);
  addDelta(bankDelta, rows.transfers, -1, entry => entry.payment_method === 'bank');
  addDelta(bankDelta, rows.savingsWithdrawals, 1);

  const windowCashDelta = sum(dates.map(date => ({ amount: cashDelta.get(date) || 0 })));
  const windowBankDelta = sum(dates.map(date => ({ amount: bankDelta.get(date) || 0 })));
  let cashBalance = stats.cashBalance - windowCashDelta;
  let bankBalance = stats.bankBalance - windowBankDelta;

  return dates.map(date => {
    cashBalance += cashDelta.get(date) || 0;
    bankBalance += bankDelta.get(date) || 0;
    return { date, cash_balance: cashBalance, bank_balance: bankBalance };
  });
}

export default async function handler(req, res) {
  return runApiHandler(req, res, ['GET'], async ({ supabase, userId }) => {
    const today = new Date().toISOString().slice(0, 10);
    const monthStart = `${today.slice(0, 7)}-01`;
    const query = table => supabase.from(table).select('*').eq('user_id', userId).lte('date', today);
    const [
      expenseResult,
      incomeResult,
      withdrawalResult,
      depositResult,
      cashDepositResult,
      cashToBankResult,
      transferResult,
      savingsWithdrawalResult,
      savingsProfitResult,
      taskResult,
    ] = await Promise.all([
      supabase.from('expenses').select('*, categories!category_id(name)').eq('user_id', userId).lte('date', today),
      query('incomes'),
      query('cash_withdrawals'),
      query('bank_deposits'),
      query('cash_deposits'),
      query('cash_to_bank'),
      query('transfers'),
      query('savings_withdrawals'),
      query('savings_profits'),
      supabase.from('tasks').select('status').eq('user_id', userId),
    ]);

    const results = [
      ['expenses', expenseResult],
      ['incomes', incomeResult],
      ['cash withdrawals', withdrawalResult],
      ['bank deposits', depositResult],
      ['cash deposits', cashDepositResult],
      ['cash-to-bank transfers', cashToBankResult],
      ['money transfers', transferResult],
      ['savings withdrawals', savingsWithdrawalResult],
      ['savings profits', savingsProfitResult],
      ['tasks', taskResult],
    ];
    for (const [label, result] of results) {
      if (result.error) {
        reportDatabaseError(`summary ${label}`, result.error);
        throw new ApiError(500, 'Could not load BudgetPro finance data.');
      }
    }

    const rows = {
      expenses: expenseResult.data || [],
      incomes: incomeResult.data || [],
      withdrawals: withdrawalResult.data || [],
      deposits: depositResult.data || [],
      cashDeposits: cashDepositResult.data || [],
      cashToBank: cashToBankResult.data || [],
      transfers: transferResult.data || [],
      savingsWithdrawals: savingsWithdrawalResult.data || [],
      savingsProfits: savingsProfitResult.data || [],
    };
    const stats = calculateMonthlyBalances(rows);
    const regularExpense = entry => !['Savings', 'Investment'].includes(entry.categories?.name);
    const taskStatuses = (taskResult.data || []).reduce((counts, task) => {
      if (task.status === 'received') counts.received += 1;
      else if (task.status === 'in_progress') counts.in_progress += 1;
      else if (task.status === 'paid') counts.paid += 1;
      return counts;
    }, { received: 0, in_progress: 0, paid: 0 });

    return res.status(200).json({
      total_balance: stats.totalBalance,
      cash_balance: stats.cashBalance,
      bank_balance: stats.bankBalance,
      monthly_income: sum(rows.incomes.filter(row => row.date >= monthStart))
        + sum(rows.savingsProfits.filter(row => row.date >= monthStart)),
      monthly_expenses: sum(rows.expenses.filter(row => row.date >= monthStart && regularExpense(row))),
      task_status_counts: taskStatuses,
      balance_trend: getBalanceTrend(stats, rows),
    });
  });
}
