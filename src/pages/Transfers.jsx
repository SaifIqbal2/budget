import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import Header from '../components/Header';
import MonthSelector from '../components/MonthSelector';
import { getLocalDateString } from '../lib/dateUtils';
import TransactionFilters from '../components/TransactionFilters';
import { EMPTY_TRANSACTION_FILTERS, filterTransactions } from '../lib/transactionFilters';

export default function Transfers({ onMenuToggle }) {
  const { user } = useAuth();
  const [transfers, setTransfers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [filters, setFilters] = useState({ ...EMPTY_TRANSACTION_FILTERS });
  const [formData, setFormData] = useState({
    recipient_name: '',
    amount: '',
    payment_method: 'cash',
    date: getLocalDateString(),
    description: '',
  });

  const fetchTransfers = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const lastDay = new Date(selectedYear, selectedMonth, 0).getDate();
    const startDate = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
    const endDate = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    const { data, error } = await supabase
      .from('transfers')
      .select('*')
      .gte('date', startDate)
      .lte('date', endDate)
      .order('date', { ascending: false });

    if (error) {
      console.error('Transfers error:', error);
      setTransfers([]);
      setLoadError(`Could not load transfers. Check that the transfers table and access policies are set up in Supabase. (${error.message})`);
    } else {
      setTransfers(data || []);
    }
    setLoading(false);
  }, [selectedMonth, selectedYear]);

  useEffect(() => {
    fetchTransfers();
  }, [fetchTransfers]);

  const handleChange = (event) => {
    setFormData({ ...formData, [event.target.name]: event.target.value });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!formData.recipient_name.trim() || !formData.amount || Number(formData.amount) <= 0) return;
    setSubmitting(true);
    try {
      const { error } = await supabase.from('transfers').insert({
        recipient_name: formData.recipient_name.trim(),
        amount: Number(formData.amount),
        payment_method: formData.payment_method,
        date: formData.date,
        description: formData.description.trim() || null,
        user_id: user.id,
      });
      if (error) throw error;
      setFormData({
        recipient_name: '',
        amount: '',
        payment_method: 'cash',
        date: getLocalDateString(),
        description: '',
      });
      await fetchTransfers();
    } catch (error) {
      console.error('Transfer save error:', error);
      alert(`Error saving transfer: ${error.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    setDeleteId(id);
    try {
      const { error } = await supabase.from('transfers').delete().eq('id', id);
      if (error) throw error;
      setTransfers((current) => current.filter((transfer) => transfer.id !== id));
    } catch (error) {
      console.error('Transfer delete error:', error);
      alert(`Error deleting transfer: ${error.message}`);
    } finally {
      setDeleteId(null);
    }
  };

  const formatCurrency = (amount) => new Intl.NumberFormat('en-PK', {
    style: 'currency',
    currency: 'PKR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);

  const formatDate = (date) => new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const totalTransferred = transfers.reduce((sum, transfer) => sum + Number(transfer.amount), 0);
  const filteredTransfers = filterTransactions(transfers, filters, ['recipient_name', 'description']);
  const MONTHS = ['', 'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

  return (
    <div className="page">
      <Header
        title="Money Transfers"
        subtitle={`Money sent to others — ${MONTHS[selectedMonth]} ${selectedYear}`}
        onMenuToggle={onMenuToggle}
      />

      <MonthSelector
        selectedMonth={selectedMonth}
        selectedYear={selectedYear}
        onChange={(month, year) => { setSelectedMonth(month); setSelectedYear(year); }}
      />

      <div className="deposit-info-banner transfer-info-banner">
        <span className="deposit-info-icon">🤝</span>
        <div>
          <strong>Record a money transfer</strong>
          <p>Transfer amount cash ya bank balance se minus hoga. Yeh entry income ya expense report mein include nahi hogi.</p>
        </div>
      </div>

      <div className="page-summary">
        <div className="summary-card summary-card--withdrawal">
          <span className="summary-label">Total Sent</span>
          <span className="summary-value withdrawal-amount">{formatCurrency(totalTransferred)}</span>
          <span className="summary-count">{transfers.length} transfers</span>
        </div>
      </div>

      <div className="transaction-form">
        <h3 className="form-title">🤝 Add a Transfer</h3>
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="transfer-recipient">Sent to</label>
              <input
                id="transfer-recipient"
                name="recipient_name"
                value={formData.recipient_name}
                onChange={handleChange}
                placeholder="Person or account name"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="transfer-amount">Amount (PKR)</label>
              <input
                id="transfer-amount"
                type="number"
                name="amount"
                value={formData.amount}
                onChange={handleChange}
                placeholder="Enter amount"
                min="0.01"
                step="0.01"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="transfer-method">Paid from</label>
              <select id="transfer-method" name="payment_method" value={formData.payment_method} onChange={handleChange}>
                <option value="cash">💵 Cash</option>
                <option value="bank">🏦 Bank</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="transfer-date">Date</label>
              <input
                id="transfer-date"
                type="date"
                name="date"
                value={formData.date}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group form-group--full">
              <label htmlFor="transfer-description">Note (optional)</label>
              <input
                id="transfer-description"
                name="description"
                value={formData.description}
                onChange={handleChange}
                placeholder="Add a note about this transfer"
              />
            </div>
          </div>
          <button type="submit" className="btn btn-withdrawal" disabled={submitting}>
            {submitting ? 'Saving...' : '🤝 Save Transfer'}
          </button>
        </form>
      </div>

      <TransactionFilters
        idPrefix="money-transfers"
        filters={filters}
        onChange={setFilters}
        searchLabel="Search money transfers"
        searchPlaceholder="Search recipient, note or amount"
        selects={[{
          name: 'method',
          label: 'Paid from',
          options: [
            { value: 'cash', label: 'Cash' },
            { value: 'bank', label: 'Bank' },
          ],
        }]}
        filteredCount={filteredTransfers.length}
        totalCount={transfers.length}
      />

      {loadError && <div className="transfer-error" role="alert">{loadError}</div>}

      {loading ? (
        <div className="loading-container"><div className="loading-spinner"></div></div>
      ) : filteredTransfers.length === 0 ? (
        <div className="empty-state">
          <span className="empty-icon">🤝</span>
          <h3>{transfers.length ? 'No matching transfers' : 'No transfers this month'}</h3>
          <p>{transfers.length ? 'Try adjusting or clearing your filters.' : 'Transfers you record will appear here.'}</p>
        </div>
      ) : (
        <div className="table-container">
          <table className="transaction-table">
            <thead>
              <tr><th>Date</th><th>Sent to</th><th>Note</th><th>Paid from</th><th>Amount</th><th>Action</th></tr>
            </thead>
            <tbody>
              {filteredTransfers.map((transfer) => (
                <tr key={transfer.id}>
                  <td className="td-date">{formatDate(transfer.date)}</td>
                  <td>{transfer.recipient_name}</td>
                  <td className="td-desc">{transfer.description || '—'}</td>
                  <td>{transfer.payment_method === 'bank' ? '🏦 Bank' : '💵 Cash'}</td>
                  <td className="td-amount withdrawal-amount">-{formatCurrency(transfer.amount)}</td>
                  <td>
                    <button
                      className="btn-delete"
                      onClick={() => handleDelete(transfer.id)}
                      disabled={deleteId === transfer.id}
                      title="Delete transfer"
                    >
                      {deleteId === transfer.id ? '⏳' : '🗑️'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
