import { hasActiveTransactionFilters } from '../lib/transactionFilters';

export default function TransactionFilters({
  filters,
  onChange,
  idPrefix,
  searchLabel = 'Search records',
  searchPlaceholder = 'Search by name, description or amount',
  selects = [],
  filteredCount,
  totalCount,
}) {
  const updateFilter = (name, value) => onChange({ ...filters, [name]: value });
  const hasFilters = hasActiveTransactionFilters(filters);

  return (
    <section className="transaction-filters" aria-label="Search and filter records">
      <div className="form-group">
        <label htmlFor={`${idPrefix}-search`}>{searchLabel}</label>
        <input
          id={`${idPrefix}-search`}
          type="search"
          value={filters.search}
          onChange={(event) => updateFilter('search', event.target.value)}
          placeholder={searchPlaceholder}
        />
      </div>
      <div className="form-group">
        <label htmlFor={`${idPrefix}-start-date`}>From date</label>
        <input
          id={`${idPrefix}-start-date`}
          type="date"
          value={filters.startDate}
          onChange={(event) => updateFilter('startDate', event.target.value)}
        />
      </div>
      <div className="form-group">
        <label htmlFor={`${idPrefix}-end-date`}>To date</label>
        <input
          id={`${idPrefix}-end-date`}
          type="date"
          value={filters.endDate}
          onChange={(event) => updateFilter('endDate', event.target.value)}
        />
      </div>
      {selects.map((select) => (
        <div className="form-group" key={select.name}>
          <label htmlFor={`${idPrefix}-${select.name}`}>{select.label}</label>
          <select
            id={`${idPrefix}-${select.name}`}
            value={filters[select.name]}
            onChange={(event) => updateFilter(select.name, event.target.value)}
          >
            <option value="">All {select.label.toLowerCase()}</option>
            {select.options.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
      ))}
      {(filteredCount !== undefined || hasFilters) && (
        <div className="transaction-filters__footer">
          {filteredCount !== undefined && (
            <span className="transaction-filters__count">
              Showing {filteredCount}{totalCount !== undefined ? ` of ${totalCount}` : ''} records
            </span>
          )}
          {hasFilters && (
            <button
              className="btn btn-secondary"
              type="button"
              onClick={() => onChange({
                search: '',
                startDate: '',
                endDate: '',
                method: '',
                category: '',
                status: '',
                recordType: '',
              })}
            >
              Clear filters
            </button>
          )}
        </div>
      )}
    </section>
  );
}
