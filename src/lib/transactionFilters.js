export const EMPTY_TRANSACTION_FILTERS = {
  search: '',
  startDate: '',
  endDate: '',
  method: '',
  category: '',
  status: '',
  recordType: '',
};

const getFieldValue = (item, path) => path.split('.').reduce((value, key) => value?.[key], item);

export function filterTransactions(items = [], filters = EMPTY_TRANSACTION_FILTERS, searchableFields = []) {
  const query = filters.search.trim().toLowerCase();

  return items.filter((item) => {
    const searchableValues = [...searchableFields, 'amount']
      .map((field) => getFieldValue(item, field))
      .filter((value) => value !== null && value !== undefined)
      .map((value) => String(value).toLowerCase());
    const date = item.date || item.date_received || '';
    const recordType = item.recordType || item.transType || item.type;

    return (!query || searchableValues.some((value) => value.includes(query)))
      && (!filters.startDate || date >= filters.startDate)
      && (!filters.endDate || date <= filters.endDate)
      && (!filters.method || item.payment_method === filters.method)
      && (!filters.category || item.category_id === filters.category)
      && (!filters.status || item.status === filters.status)
      && (!filters.recordType || recordType === filters.recordType);
  });
}

export function hasActiveTransactionFilters(filters = EMPTY_TRANSACTION_FILTERS) {
  return Object.entries(filters).some(([key, value]) => (
    key === 'search' ? Boolean(value.trim()) : Boolean(value)
  ));
}
