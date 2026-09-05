const MONTHS = [
  ['Jan', 1], ['Feb', 2], ['Mar', 3], ['Apr', 4], ['May', 5], ['Jun', 6],
  ['Jul', 7], ['Aug', 8], ['Sep', 9], ['Oct', 10], ['Nov', 11], ['Dec', 12],
];

export default function MonthSelector({ selectedMonth, selectedYear, onChange }) {
  const currentYear = new Date().getFullYear();
  const years = [];
  for (let y = currentYear; y >= 2020; y--) {
    years.push(y);
  }

  return (
    <div className="month-selector">
      <div className="year-selector">
        <select
          value={selectedYear}
          onChange={(e) => onChange(selectedMonth, Number(e.target.value))}
          className="year-dropdown"
        >
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </div>
      <div className="month-tabs">
        {MONTHS.map(([month, monthNumber]) => (
          <button
            key={month}
            className={`month-tab ${selectedMonth === monthNumber ? 'active' : ''}`}
            onClick={() => onChange(monthNumber, selectedYear)}
          >
            {month}
          </button>
        ))}
      </div>
    </div>
  );
}
