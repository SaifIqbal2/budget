import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import Header from '../components/Header';
import MonthSelector from '../components/MonthSelector';
import { getLocalDateString } from '../lib/dateUtils';
import TransactionFilters from '../components/TransactionFilters';
import { EMPTY_TRANSACTION_FILTERS, filterTransactions } from '../lib/transactionFilters';

export default function Withdrawals({ onMenuToggle }) {
  const { user } = useAuth();
  const [withdrawals, setWithdrawals] = useState([]);
  const [savingsWithdrawals, setSavingsWithdrawals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [filters, setFilters] = useState({ ...EMPTY_TRANSACTION_FILTERS });
  const [formData, setFormData] = useState({
    amount: '',
    description: '',
    date: getLocalDateString(),
    withdrawal_type: 'cash',
  });

  useEffect(() => {
    fetchWithdrawals();
  }, [selectedMonth, selectedYear]);

  const fetchWithdrawals = async () => {
    setLoading(true);
    const lastDay = new Date(selectedYear, selectedMonth, 0).getDate();
    const startDate = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
    const endDate = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    const [{ data, error }, { data: savingsData, error: savingsError }] = await Promise.all([
      supabase
      .from('cash_withdrawals')
      .select('*')
      .gte('date', startDate)
      .lte('date', endDate)
      .order('date', { ascending: false }),
      supabase
        .from('savings_withdrawals')
        .select('*')
        .gte('date', startDate)
        .lte('date', endDate)
        .order('date', { ascending: false }),
    ]);

    if (error) console.error('Withdrawals error:', error);
    setWithdrawals(data || []);
    if (savingsError) console.error('Savings withdrawals error:', savingsError);
    setSavingsWithdrawals(savingsData || []);
    setLoading(false);
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.amount || Number(formData.amount) <= 0) return;
    setSubmitting(true);
    try {
      const tableName = formData.withdrawal_type === 'savings' ? 'savings_withdrawals' : 'cash_withdrawals';
      const { error } = await supabase.from(tableName).insert({
        amount: Number(formData.amount),
        description: formData.description,
        date: formData.date,
        user_id: user.id,
      });
      if (error) throw error;
      setFormData({
        amount: '',
        description: '',
        date: getLocalDateString(),
        withdrawal_type: 'cash',
      });
      await fetchWithdrawals();
    } catch (err) {
      alert('Error adding withdrawal: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    setDeleteId(id);
    try {
      const { error } = await supabase.from('cash_withdrawals').delete().eq('id', id);
      if (error) throw error;
      setWithdrawals(withdrawals.filter((w) => w.id !== id));
    } catch (err) {
      alert('Error deleting withdrawal: ' + err.message);
    } finally {
      setDeleteId(null);
    }
  };

  const handleDeleteSavings = async (id) => {
    setDeleteId(id);
    try {
      const { error } = await supabase.from('savings_withdrawals').delete().eq('id', id);
      if (error) throw error;
      setSavingsWithdrawals(savingsWithdrawals.filter((withdrawal) => withdrawal.id !== id));
    } catch (err) {
      alert('Error deleting savings withdrawal: ' + err.message);
    } finally {
      setDeleteId(null);
    }
  };

  const formatCurrency = (amount) =>
    new Intl.NumberFormat('en-PK', {
      style: 'currency',
      currency: 'PKR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);

  const formatDate = (dateStr) =>
    new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

  const totalWithdrawals = withdrawals.reduce((sum, w) => sum + Number(w.amount), 0);
  const totalSavingsWithdrawals = savingsWithdrawals.reduce((sum, w) => sum + Number(w.amount), 0);
  const allEntries = [
    ...withdrawals.map((withdrawal) => ({ ...withdrawal, recordType: 'cash' })),
    ...savingsWithdrawals.map((withdrawal) => ({ ...withdrawal, recordType: 'savings' })),
  ];
  const filteredEntries = filterTransactions(allEntries, filters, ['description']);
  const filteredWithdrawals = filteredEntries.filter((entry) => entry.recordType === 'cash');
  const filteredSavingsWithdrawals = filteredEntries.filter((entry) => entry.recordType === 'savings');

  const MONTHS = ['', 'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

  return (
    <div className="page">
      <Header
        title="Withdrawals"
        subtitle={`${MONTHS[selectedMonth]} ${selectedYear} withdrawal transfers`}
        onMenuToggle={onMenuToggle}
      />

      <MonthSelector
        selectedMonth={selectedMonth}
        selectedYear={selectedYear}
        onChange={(m, y) => { setSelectedMonth(m); setSelectedYear(y); }}
      />

      {/* Info Banner */}
      <div className="withdrawal-info-banner">
        <span className="withdrawal-info-icon">🏦➡️💵</span>
        <div>
          <strong>Withdrawal Type</strong>
          <p>Cash Withdrawal bank se cash mein transfer karta hai. Savings Withdrawal savings se paisa nikal kar bank balance mein add karta hai.</p>
        </div>
      </div>

      {/* Summary */}
      <div className="page-summary">
        <div className="summary-card summary-card--withdrawal">
          <span className="summary-label">Total Withdrawn</span>
          <span className="summary-value withdrawal-amount">{formatCurrency(totalWithdrawals)}</span>
          <span className="summary-count">{withdrawals.length} transactions</span>
        </div>
        <div className="summary-card summary-card--income">
          <span className="summary-label">Savings to Bank</span>
          <span className="summary-value">{formatCurrency(totalSavingsWithdrawals)}</span>
          <span className="summary-count">{savingsWithdrawals.length} transactions</span>
        </div>
      </div>

      {/* Add Form */}
      <div className="transaction-form">
        <h3 className="form-title">🏧 Add Cash Withdrawal</h3>
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="wd-type">Withdrawal Type</label>
              <select id="wd-type" name="withdrawal_type" value={formData.withdrawal_type} onChange={handleChange}>
                <option value="cash">🏦→💵 Cash Withdrawal</option>
                <option value="savings">🏦↩️ Savings Withdrawal → Bank</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="wd-amount">Amount (PKR)</label>
              <input
                type="number"
                id="wd-amount"
                name="amount"
                value={formData.amount}
                onChange={handleChange}
                placeholder="Enter amount"
                min="1"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="wd-date">Date</label>
              <input
                type="date"
                id="wd-date"
                name="date"
                value={formData.date}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group form-group--full">
              <label htmlFor="wd-description">Description (optional)</label>
              <input
                type="text"
                id="wd-description"
                name="description"
                value={formData.description}
                onChange={handleChange}
                placeholder="e.g., ATM withdrawal, ghar ka kharcha"
              />
            </div>
          </div>
          <button type="submit" className="btn btn-withdrawal" disabled={submitting}>
            {submitting ? 'Adding...' : '🏧 Add Withdrawal'}
          </button>
        </form>
      </div>

      <TransactionFilters
        idPrefix="withdrawals"
        filters={filters}
        onChange={setFilters}
        searchLabel="Search withdrawals"
        searchPlaceholder="Search descriptions or amount"
        selects={[{
          name: 'recordType',
          label: 'Withdrawal type',
          options: [
            { value: 'cash', label: 'Cash withdrawal' },
            { value: 'savings', label: 'Savings to bank' },
          ],
        }]}
        filteredCount={filteredEntries.length}
        totalCount={allEntries.length}
      />

      {loading ? (
        <div className="loading-container">
          <div className="loading-spinner"></div>
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="empty-state">
          <span className="empty-icon">🏧</span>
          <h3>{allEntries.length ? 'No matching withdrawals' : 'No withdrawals yet'}</h3>
          <p>{allEntries.length ? 'Try adjusting or clearing your filters.' : 'Is mahine koi cash withdrawal nahi ki'}</p>
        </div>
      ) : (
        <>
        {filteredWithdrawals.length > 0 && <div className="table-container">
          <table className="transaction-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Amount</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredWithdrawals.map((w) => (
                <tr key={w.id}>
                  <td className="td-date">{formatDate(w.date)}</td>
                  <td className="td-desc">{w.description || '—'}</td>
                  <td className="td-amount withdrawal-amount">
                    🏦→💵 {formatCurrency(w.amount)}
                  </td>
                  <td>
                    <button
                      className="btn-delete"
                      onClick={() => handleDelete(w.id)}
                      disabled={deleteId === w.id}
                      title="Delete"
                    >
                      {deleteId === w.id ? '⏳' : '🗑️'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>}
        {filteredSavingsWithdrawals.length > 0 && <div className="table-container withdrawal-savings-table">
          <h3 className="form-title">🏦 Savings Withdrawals → Bank</h3>
          <table className="transaction-table">
            <thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>Action</th></tr></thead>
            <tbody>{filteredSavingsWithdrawals.map((withdrawal) => (
              <tr key={withdrawal.id}>
                <td className="td-date">{formatDate(withdrawal.date)}</td>
                <td className="td-desc">{withdrawal.description || '—'}</td>
                <td className="td-amount amount-income">🏦 +{formatCurrency(withdrawal.amount)}</td>
                <td><button className="btn-delete" onClick={() => handleDeleteSavings(withdrawal.id)} disabled={deleteId === withdrawal.id} title="Delete">🗑️</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>}
        </>
      )}
    </div>
  );
}
