import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import Header from '../components/Header';
import TransactionForm from '../components/TransactionForm';
import TransactionTable from '../components/TransactionTable';
import MonthSelector from '../components/MonthSelector';
import TransactionFilters from '../components/TransactionFilters';
import { EMPTY_TRANSACTION_FILTERS, filterTransactions } from '../lib/transactionFilters';

export default function Income({ onMenuToggle }) {
  const { user } = useAuth();
  const [incomes, setIncomes] = useState([]);
  const [savingsProfits, setSavingsProfits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [profitFilters, setProfitFilters] = useState({ ...EMPTY_TRANSACTION_FILTERS });

  useEffect(() => {
    fetchIncomes();
  }, [selectedMonth, selectedYear]);

  const fetchIncomes = async () => {
    setLoading(true);
    const startDate = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
    const lastDay = new Date(selectedYear, selectedMonth, 0).getDate();
    const endDate = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    const [{ data, error }, { data: profitData, error: profitError }] = await Promise.all([
      supabase
      .from('incomes')
      .select('*')
      .gte('date', startDate)
      .lte('date', endDate)
      .order('date', { ascending: false }),
      supabase
        .from('savings_profits')
        .select('*')
        .gte('date', startDate)
        .lte('date', endDate)
        .order('date', { ascending: false }),
    ]);

    if (error) console.error('Incomes error:', error);
    setIncomes(data || []);
    if (profitError) console.error('Savings profits error:', profitError);
    setSavingsProfits(profitData || []);
    setLoading(false);
  };

  const handleAddIncome = async (formData) => {
    setSubmitting(true);
    try {
      if (formData.entry_type === 'savings_profit') {
        const { error } = await supabase.from('savings_profits').insert({
          amount: Number(formData.amount),
          description: formData.description,
          date: formData.date,
          user_id: user.id,
        });
        if (error) throw error;
        await fetchIncomes();
        return;
      }
      const { error } = await supabase.from('incomes').insert({
        amount: Number(formData.amount),
        source: formData.source,
        description: formData.description,
        date: formData.date,
        payment_method: formData.payment_method,
        user_id: user.id,
      });

      if (error) throw error;
      await fetchIncomes();
    } catch (err) {
      alert('Error adding income: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteIncome = async (id) => {
    try {
      const { error } = await supabase.from('incomes').delete().eq('id', id);
      if (error) throw error;
      setIncomes(incomes.filter((i) => i.id !== id));
    } catch (err) {
      alert('Error deleting income: ' + err.message);
    }
  };

  const handleDeleteSavingsProfit = async (id) => {
    try {
      const { error } = await supabase.from('savings_profits').delete().eq('id', id);
      if (error) throw error;
      setSavingsProfits(savingsProfits.filter((profit) => profit.id !== id));
    } catch (err) {
      alert('Error deleting savings profit: ' + err.message);
    }
  };

  const regularIncome = incomes.reduce((sum, i) => sum + Number(i.amount), 0);
  const totalSavingsProfit = savingsProfits.reduce((sum, profit) => sum + Number(profit.amount), 0);
  const totalIncome = regularIncome + totalSavingsProfit;
  const filteredSavingsProfits = filterTransactions(savingsProfits, profitFilters, ['description']);
  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-PK', {
      style: 'currency',
      currency: 'PKR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const MONTHS = ['', 'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

  return (
    <div className="page">
      <Header
        title="Income"
        subtitle={`Track your earnings for ${MONTHS[selectedMonth]} ${selectedYear}`}
        onMenuToggle={onMenuToggle}
      />

      <MonthSelector
        selectedMonth={selectedMonth}
        selectedYear={selectedYear}
        onChange={(m, y) => { setSelectedMonth(m); setSelectedYear(y); }}
      />

      <div className="page-summary">
        <div className="summary-card summary-card--income">
          <span className="summary-label">Total Income</span>
          <span className="summary-value">{formatCurrency(totalIncome)}</span>
          <span className="summary-count">{incomes.length} transactions</span>
        </div>
        <div className="summary-card summary-card--income">
          <span className="summary-label">Savings Profit</span>
          <span className="summary-value">{formatCurrency(totalSavingsProfit)}</span>
          <span className="summary-count">{savingsProfits.length} daily entries</span>
        </div>
      </div>

      <TransactionForm
        type="income"
        onSubmit={handleAddIncome}
        loading={submitting}
      />

      {loading ? (
        <div className="loading-container">
          <div className="loading-spinner"></div>
        </div>
      ) : (
        <TransactionTable
          data={incomes}
          type="income"
          onDelete={handleDeleteIncome}
        />
      )}
      {!loading && savingsProfits.length > 0 && (
        <>
          <TransactionFilters
            idPrefix="savings-profits"
            filters={profitFilters}
            onChange={setProfitFilters}
            searchLabel="Search savings profits"
            searchPlaceholder="Search descriptions or amount"
            filteredCount={filteredSavingsProfits.length}
            totalCount={savingsProfits.length}
          />
          {filteredSavingsProfits.length === 0 ? (
            <div className="empty-state"><h3>No matching savings profits</h3><p>Try adjusting or clearing your filters.</p></div>
          ) : (
          <div className="table-container">
            <h3 className="form-title">📈 Daily Savings Profit</h3>
            <table className="transaction-table">
            <thead><tr><th>Date</th><th>Source</th><th>Description</th><th>Amount</th><th>Action</th></tr></thead>
            <tbody>{filteredSavingsProfits.map((profit) => (
              <tr key={profit.id}>
                <td className="td-date">{new Date(profit.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                <td className="td-source">Savings Account</td>
                <td className="td-desc">{profit.description || 'Daily savings profit'}</td>
                <td className="td-amount amount-income">+{formatCurrency(profit.amount)}</td>
                <td><button className="btn-delete" onClick={() => handleDeleteSavingsProfit(profit.id)} title="Delete">🗑️</button></td>
              </tr>
            ))}</tbody>
            </table>
          </div>
          )}
        </>
      )}
    </div>
  );
}
