import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import Header from '../components/Header';
import StatCard from '../components/StatCard';
import Charts from '../components/Charts';
import MonthSelector from '../components/MonthSelector';
import { calculateMonthlyBalances } from '../lib/balanceUtils';
import { getAccountingCycleStartDate } from '../lib/dateUtils';
import TransactionFilters from '../components/TransactionFilters';
import { EMPTY_TRANSACTION_FILTERS, filterTransactions, hasActiveTransactionFilters } from '../lib/transactionFilters';

export default function Dashboard({ onMenuToggle }) {
  const [expenses, setExpenses] = useState([]);
  const [incomes, setIncomes] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [savingsWithdrawals, setSavingsWithdrawals] = useState([]);
  const [savingsProfits, setSavingsProfits] = useState([]);
  const [deposits, setDeposits] = useState([]);
  const [cashDeposits, setCashDeposits] = useState([]);
  const [cashToBank, setCashToBank] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [openingBalances, setOpeningBalances] = useState({
    cashBalance: 0,
    bankBalance: 0,
    totalSavings: 0,
  });
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [activityFilters, setActivityFilters] = useState({ ...EMPTY_TRANSACTION_FILTERS });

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

    const [expRes, incRes, wdRes, depRes, cashDepRes, ctbRes, transferRes, swRes, spRes] = await Promise.all([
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
        .from('transfers')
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
    const transferRows = splitByMonth(transferRes.data || []);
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
    if (transferRes.error) console.error('Transfers error:', transferRes.error);
    setTransfers(transferRows.current);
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
      transfers: transferRows.previous,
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
      transfers,
      savingsWithdrawals,
      savingsProfits,
      openingCashBalance: openingBalances.cashBalance,
      openingBankBalance: openingBalances.bankBalance,
      openingSavings: openingBalances.totalSavings,
    });
  }, [expenses, incomes, withdrawals, deposits, cashDeposits, cashToBank, transfers, savingsWithdrawals, savingsProfits, openingBalances]);

  const matchingActivity = useMemo(() => {
    const all = [
      ...expenses.map((e) => ({ ...e, type: 'expense' })),
      ...incomes.map((i) => ({ ...i, type: 'income' })),
      ...transfers.map((transfer) => ({ ...transfer, type: 'transfer' })),
    ];
    return filterTransactions(
      all,
      activityFilters,
      ['source', 'description', 'recipient_name', 'categories.name'],
    ).sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [expenses, incomes, transfers, activityFilters]);
  const recentTransactions = hasActiveTransactionFilters(activityFilters)
    ? matchingActivity
    : matchingActivity.slice(0, 8);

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

      <section className="dashboard-quick-actions" aria-label="Quick actions">
        <div className="dashboard-quick-actions__intro">
          <h2>Quick actions</h2>
          <p>Record and manage your money faster.</p>
        </div>
        <div className="dashboard-quick-actions__links">
          <Link to="/expenses" className="quick-action quick-action--expense">
            <span className="quick-action__icon">↘</span>
            <span><strong>Add expense</strong><small>Log spending</small></span>
            <span className="quick-action__arrow">→</span>
          </Link>
          <Link to="/income" className="quick-action quick-action--income">
            <span className="quick-action__icon">↗</span>
            <span><strong>Add income</strong><small>Record earnings</small></span>
            <span className="quick-action__arrow">→</span>
          </Link>
          <Link to="/tasks" className="quick-action quick-action--task">
            <span className="quick-action__icon">▤</span>
            <span><strong>New task</strong><small>Manage client work</small></span>
            <span className="quick-action__arrow">→</span>
          </Link>
          <Link to="/transfers" className="quick-action quick-action--transfer">
            <span className="quick-action__icon">⇄</span>
            <span><strong>Send money</strong><small>Record a transfer</small></span>
            <span className="quick-action__arrow">→</span>
          </Link>
        </div>
      </section>

      {loading ? (
        <div className="loading-container">
          <div className="loading-spinner"></div>
        </div>
      ) : (
        <>
          <div className="dashboard-metrics">
            <section className="dashboard-metric-section" aria-labelledby="dashboard-overview-title">
              <div className="dashboard-metric-section__heading">
                <div>
                  <h2 id="dashboard-overview-title">Financial overview</h2>
                  <p>Income, spending and balances for the selected month</p>
                </div>
              </div>
              <div className="stats-grid dashboard-metric-grid dashboard-metric-grid--overview">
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
                  title="Month Balance"
                  value={stats.balance}
                  icon="📅"
                  type={stats.balance >= 0 ? 'success' : 'danger'}
                />
              </div>
            </section>

            <section className="dashboard-metric-section" aria-labelledby="dashboard-accounts-title">
              <div className="dashboard-metric-section__heading">
                <div>
                  <h2 id="dashboard-accounts-title">Cash &amp; bank movement</h2>
                  <p>Current account balances, deposits and transfers</p>
                </div>
              </div>
              <div className="stats-grid dashboard-metric-grid dashboard-metric-grid--accounts">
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
                  title="Bank Transfers"
                  value={stats.totalBankTransfers}
                  icon="🏦↗"
                  type="transfer"
                  detail={`${transfers.filter((transfer) => transfer.payment_method === 'bank').length} sent from bank`}
                />
              </div>
            </section>

            <section className="dashboard-metric-section" aria-labelledby="dashboard-operations-title">
              <div className="dashboard-metric-section__heading">
                <div>
                  <h2 id="dashboard-operations-title">Savings &amp; operations</h2>
                  <p>Savings, investments and team payments</p>
                </div>
              </div>
              <div className="stats-grid dashboard-metric-grid dashboard-metric-grid--operations">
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
            </section>
          </div>

          <Charts
            expenses={expenses}
            incomes={incomes}
            savingsProfits={savingsProfits}
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
          />

          {/* Recent Transactions */}
          <div className="recent-transactions">
            <div className="recent-transactions__header">
              <div>
                <h3 className="section-title">Recent activity</h3>
                <p>Latest income, expenses and transfers</p>
              </div>
              <Link to="/transfers" className="recent-transactions__link">View transfers <span aria-hidden="true">→</span></Link>
            </div>
            <TransactionFilters
              idPrefix="dashboard-activity"
              filters={activityFilters}
              onChange={setActivityFilters}
              searchLabel="Search recent activity"
              searchPlaceholder="Search source, recipient, description or amount"
              selects={[
                {
                  name: 'recordType',
                  label: 'Activity type',
                  options: [
                    { value: 'income', label: 'Income' },
                    { value: 'expense', label: 'Expense' },
                    { value: 'transfer', label: 'Money transfer' },
                  ],
                },
                {
                  name: 'method',
                  label: 'Payment method',
                  options: [
                    { value: 'cash', label: 'Cash' },
                    { value: 'bank', label: 'Bank' },
                    { value: 'other', label: 'Other' },
                  ],
                },
              ]}
              filteredCount={matchingActivity.length}
              totalCount={expenses.length + incomes.length + transfers.length}
            />
            {recentTransactions.length === 0 ? (
              <div className="empty-state">
                <span className="empty-icon">📋</span>
                <p>No transactions this month</p>
              </div>
            ) : (
              <div className="recent-list">
                {recentTransactions.map((t) => (
                  <div key={`${t.type}-${t.id}`} className={`recent-item recent-item--${t.type}`}>
                    <div className="recent-item__icon">
                      {t.type === 'expense' ? (t.categories?.icon || '💸') : t.type === 'transfer' ? '🤝' : '💰'}
                    </div>
                    <div className="recent-item__info">
                      <span className="recent-item__title">
                        {t.type === 'expense' ? (t.categories?.name || 'Expense') : t.type === 'transfer' ? `Sent to ${t.recipient_name}` : t.source}
                      </span>
                      <span className="recent-item__date">
                        {formatDate(t.date)}{t.type === 'transfer' ? ` · ${t.payment_method === 'bank' ? 'Bank' : 'Cash'}` : ''}
                      </span>
                    </div>
                    <div className={`recent-item__amount ${t.type === 'income' ? 'amount-income' : 'amount-expense'}`}>
                      {t.type === 'income' ? '+' : '-'}{formatCurrency(t.amount)}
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
