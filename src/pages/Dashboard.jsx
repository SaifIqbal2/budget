import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import Header from '../components/Header';
import StatCard from '../components/StatCard';
import Charts from '../components/Charts';
import MonthSelector from '../components/MonthSelector';
import { calculateMonthlyBalances } from '../lib/balanceUtils';
import { getAccountingCycleStartDate } from '../lib/dateUtils';

export default function Dashboard({ onMenuToggle }) {
  const [expenses, setExpenses] = useState([]);
  const [incomes, setIncomes] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [savingsWithdrawals, setSavingsWithdrawals] = useState([]);
  const [savingsProfits, setSavingsProfits] = useState([]);
  const [deposits, setDeposits] = useState([]);
  const [cashDeposits, setCashDeposits] = useState([]);
  const [cashToBank, setCashToBank] = useState([]);
  const [openingBalances, setOpeningBalances] = useState({
    cashBalance: 0,
    bankBalance: 0,
    totalSavings: 0,
  });
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  useEffect(() => {
    fetchData();
  }, [selectedMonth, selectedYear]);

  const fetchData = async () => {
    setLoading(true);
    const startDate = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
    const lastDay = new Date(selectedYear, selectedMonth, 0).getDate();
    const endDate = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    const cycleStartDate = getAccountingCycleStartDate(selectedMonth, selectedYear);

    const splitByMonth = (rows) => ({
      current: rows.filter((row) => row.date >= startDate),
      previous: rows.filter((row) => row.date >= cycleStartDate && row.date < startDate),
      allPrevious: rows.filter((row) => row.date < startDate),
    });

    const [expRes, incRes, wdRes, depRes, cashDepRes, ctbRes, swRes, spRes] = await Promise.all([
      supabase
        .from('expenses')
        .select('*, categories!category_id(name, icon, color)')
        .lte('date', endDate)
        .order('date', { ascending: false }),
      supabase
        .from('incomes')
        .select('*')
        .lte('date', endDate)
        .order('date', { ascending: false }),
      supabase
        .from('cash_withdrawals')
        .select('*')
        .lte('date', endDate)
        .order('date', { ascending: false }),
      supabase
        .from('bank_deposits')
        .select('*')
        .lte('date', endDate)
        .order('date', { ascending: false }),
      supabase
        .from('cash_deposits')
        .select('*')
        .lte('date', endDate)
        .order('date', { ascending: false }),
      supabase
        .from('cash_to_bank')
        .select('*')
        .lte('date', endDate)
        .order('date', { ascending: false }),
      supabase
        .from('savings_withdrawals')
        .select('*')
        .lte('date', endDate)
        .order('date', { ascending: false }),
      supabase
        .from('savings_profits')
        .select('*')
        .lte('date', endDate)
        .order('date', { ascending: false }),
    ]);

    if (expRes.error) console.error('Dashboard expenses error:', expRes.error);
    if (incRes.error) console.error('Dashboard incomes error:', incRes.error);

    // If join fails, fallback without join
    let expenseRows;
    if (expRes.error) {
      const { data } = await supabase
        .from('expenses')
        .select('*')
        .lte('date', endDate)
        .order('date', { ascending: false });
      expenseRows = splitByMonth(data || []);
    } else {
      expenseRows = splitByMonth(expRes.data || []);
    }
    const incomeRows = splitByMonth(incRes.data || []);
    const withdrawalRows = splitByMonth(wdRes.data || []);
    const depositRows = splitByMonth(depRes.data || []);
    const cashDepositRows = splitByMonth(cashDepRes.data || []);
    const cashToBankRows = splitByMonth(ctbRes.data || []);
    const savingsWithdrawalRows = splitByMonth(swRes.data || []);
    const savingsProfitRows = splitByMonth(spRes.data || []);

    setExpenses(expenseRows.current);
    setIncomes(incomeRows.current);
    if (wdRes.error) console.error('Withdrawals error:', wdRes.error);
    setWithdrawals(withdrawalRows.current);
    if (depRes.error) console.error('Bank deposits error:', depRes.error);
    setDeposits(depositRows.current);
    if (cashDepRes.error) console.error('Cash deposits error:', cashDepRes.error);
    setCashDeposits(cashDepositRows.current);
    if (ctbRes.error) console.error('Cash to Bank error:', ctbRes.error);
    setCashToBank(cashToBankRows.current);
    if (swRes.error) console.error('Savings withdrawals error:', swRes.error);
    setSavingsWithdrawals(savingsWithdrawalRows.current);
    if (spRes.error) console.error('Savings profits error:', spRes.error);
    setSavingsProfits(savingsProfitRows.current);

    const previousBalances = calculateMonthlyBalances({
      expenses: expenseRows.previous,
      incomes: incomeRows.previous,
      withdrawals: withdrawalRows.previous,
      deposits: depositRows.previous,
      cashDeposits: cashDepositRows.previous,
      cashToBank: cashToBankRows.previous,
      savingsWithdrawals: savingsWithdrawalRows.previous,
      savingsProfits: savingsProfitRows.previous,
    });
    const savingsHistory = calculateMonthlyBalances({
      expenses: expenseRows.allPrevious.filter((row) => row.categories?.name === 'Savings'),
      savingsWithdrawals: savingsWithdrawalRows.allPrevious,
      savingsProfits: savingsProfitRows.allPrevious,
    });
    setOpeningBalances({
      ...previousBalances,
      totalSavings: savingsHistory.totalSavings,
    });
    setLoading(false);
  };

  const stats = useMemo(() => {
    return calculateMonthlyBalances({
      expenses,
      incomes,
      withdrawals,
      deposits,
      cashDeposits,
      cashToBank,
      savingsWithdrawals,
      savingsProfits,
      openingCashBalance: openingBalances.cashBalance,
      openingBankBalance: openingBalances.bankBalance,
      openingSavings: openingBalances.totalSavings,
    });
  }, [expenses, incomes, withdrawals, deposits, cashDeposits, cashToBank, savingsWithdrawals, savingsProfits, openingBalances]);

  const recentTransactions = useMemo(() => {
    const all = [
      ...expenses.map((e) => ({ ...e, type: 'expense' })),
      ...incomes.map((i) => ({ ...i, type: 'income' })),
    ];
    return all.sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 8);
  }, [expenses, incomes]);

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-PK', {
      style: 'currency',
      currency: 'PKR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatDate = (dateStr) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  };

  const MONTHS = ['', 'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

  return (
    <div className="page">
      <Header
        title="Dashboard"
        subtitle={`${MONTHS[selectedMonth]} ${selectedYear} Overview`}
        onMenuToggle={onMenuToggle}
      />

      <MonthSelector
        selectedMonth={selectedMonth}
        selectedYear={selectedYear}
        onChange={(m, y) => { setSelectedMonth(m); setSelectedYear(y); }}
      />

      <div className="carry-forward-banner">
        <span className="carry-forward-banner__icon">↗</span>
        <div>
          <strong>Previous month balances carried forward</strong>
          <span>
            Bank {formatCurrency(openingBalances.bankBalance)} · Cash {formatCurrency(openingBalances.cashBalance)} · Savings {formatCurrency(openingBalances.totalSavings)}
          </span>
        </div>
      </div>

      {loading ? (
        <div className="loading-container">
          <div className="loading-spinner"></div>
        </div>
      ) : (
        <>
          <div className="stats-grid">
            <StatCard
              title="Total Balance"
              value={stats.cashBalance + stats.bankBalance}
              icon="⚖️"
              type={(stats.cashBalance + stats.bankBalance) >= 0 ? 'success' : 'danger'}
            />
            <StatCard
              title="Earnings"
              value={stats.totalIncome}
              icon="💰"
              type="income"
            />
            <StatCard
              title="Expenses"
              value={stats.totalExpenses}
              icon="💸"
              type="expense"
            />
            <StatCard
              title="Bank Balance"
              value={stats.bankBalance}
              icon="🏦"
              type="info"
            />
            <StatCard
              title="Cash"
              value={stats.cashBalance}
              icon="💵"
              type="cash"
            />
            <StatCard
              title="Month Balance"
              value={stats.balance}
              icon="📅"
              type={stats.balance >= 0 ? 'success' : 'danger'}
            />
            <StatCard
              title="Cash Withdrawn"
              value={stats.totalWithdrawals}
              icon="🏧"
              type="withdrawal"
            />
            <StatCard
              title="Bank Deposited"
              value={stats.totalDeposited}
              icon="🏦"
              type="deposit"
            />
            <StatCard
              title="Cash Deposited"
              value={stats.totalCashDeposited}
              icon="💵"
              type="deposit"
            />
            <StatCard
              title="Savings"
              value={stats.totalSavings}
              icon="🏦"
              type="income"
            />
            <StatCard
              title="Investments"
              value={stats.totalInvestments}
              icon="📈"
              type="expense"
            />
            <StatCard
              title="Employee Payments"
              value={stats.totalEmployeePayments}
              icon="👷"
              type="expense"
            />
          </div>

          <Charts
            expenses={expenses}
            incomes={incomes}
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
          />

          {/* Recent Transactions */}
          <div className="recent-transactions">
            <h3 className="section-title">🕐 Recent Transactions</h3>
            {recentTransactions.length === 0 ? (
              <div className="empty-state">
                <span className="empty-icon">📋</span>
                <p>No transactions this month</p>
              </div>
            ) : (
              <div className="recent-list">
                {recentTransactions.map((t) => (
                  <div key={t.id} className={`recent-item recent-item--${t.type}`}>
                    <div className="recent-item__icon">
                      {t.type === 'expense'
                        ? (t.categories?.icon || '💸')
                        : '💰'}
                    </div>
                    <div className="recent-item__info">
                      <span className="recent-item__title">
                        {t.type === 'expense'
                          ? (t.categories?.name || 'Expense')
                          : t.source}
                      </span>
                      <span className="recent-item__date">{formatDate(t.date)}</span>
                    </div>
                    <div className={`recent-item__amount ${t.type === 'expense' ? 'amount-expense' : 'amount-income'}`}>
                      {t.type === 'expense' ? '-' : '+'}{formatCurrency(t.amount)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
