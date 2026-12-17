import { useMemo } from 'react';

export default function Charts({ expenses, incomes, savingsProfits = [], yearlyData, selectedMonth, selectedYear }) {
  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-PK', {
      style: 'currency',
      currency: 'PKR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatCompactCurrency = (amount) => new Intl.NumberFormat('en-PK', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amount);

  const categoryBreakdown = useMemo(() => {
    if (!expenses || expenses.length === 0) return [];
    const map = {};
    expenses
      .filter((expense) => !['Savings', 'Investment'].includes(expense.categories?.name))
      .forEach((exp) => {
        const catName = exp.categories?.name || 'Other';
        const catIcon = exp.categories?.icon || '📁';
        const catColor = exp.categories?.color || '#64748b';
        if (!map[catName]) {
          map[catName] = { name: catName, icon: catIcon, color: catColor, total: 0 };
        }
        map[catName].total += Number(exp.amount);
      });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [expenses]);

  const totalExpenses = categoryBreakdown.reduce((sum, cat) => sum + cat.total, 0);
  const donutCircumference = 2 * Math.PI * 42;
  let donutOffset = 0;
  const donutSegments = categoryBreakdown.map((category) => {
    const length = totalExpenses > 0 ? (category.total / totalExpenses) * donutCircumference : 0;
    const segment = { ...category, length, offset: donutOffset };
    donutOffset += length;
    return segment;
  });

  const dailyData = useMemo(() => {
    const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
    const dailyTotals = new Map();
    const addToDay = (entries, key) => {
      (entries || []).forEach((entry) => {
        const totals = dailyTotals.get(entry.date) || { incomes: 0, expenses: 0 };
        totals[key] += Number(entry.amount) || 0;
        dailyTotals.set(entry.date, totals);
      });
    };
    const regularExpenses = (expenses || []).filter(
      (expense) => !['Savings', 'Investment'].includes(expense.categories?.name),
    );
    addToDay(regularExpenses, 'expenses');
    addToDay(incomes, 'incomes');
    addToDay(savingsProfits, 'incomes');

    return Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1;
      const date = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const totals = dailyTotals.get(date) || { incomes: 0, expenses: 0 };
      return { day, ...totals };
    });
  }, [expenses, incomes, savingsProfits, selectedMonth, selectedYear]);

  const yearlyDataByMonth = useMemo(() => {
    if (!yearlyData) return [];
    const totals = Array.from({ length: 12 }, () => ({ income: 0, expenses: 0 }));
    const addToMonth = (entries, key) => {
      (entries || []).forEach((entry) => {
        const monthIndex = Number(String(entry.date).slice(5, 7)) - 1;
        if (monthIndex >= 0 && monthIndex < totals.length) {
          totals[monthIndex][key] += Number(entry.amount) || 0;
        }
      });
    };
    addToMonth(yearlyData.expenses.filter(
      (expense) => !['Savings', 'Investment'].includes(expense.categories?.name),
    ), 'expenses');
    addToMonth(yearlyData.incomes, 'income');
    addToMonth(yearlyData.savingsProfits, 'income');
    return totals;
  }, [yearlyData]);

  const hasDailyActivity = dailyData.some((day) => day.incomes > 0 || day.expenses > 0);
  const hasYearlyActivity = yearlyDataByMonth.some((month) => month.income > 0 || month.expenses > 0);
  const maxDailyValue = Math.max(
    ...dailyData.map((d) => Math.max(d.expenses, d.incomes)),
    1
  );
  const valueMagnitude = 10 ** Math.floor(Math.log10(maxDailyValue));
  const dailyScaleMax = Math.max(
    valueMagnitude * 4,
    Math.ceil(maxDailyValue / (valueMagnitude * 4)) * valueMagnitude * 4,
  );
  const maxMonthlyValue = Math.max(
    ...yearlyDataByMonth.map((month) => Math.max(month.income, month.expenses)),
    1,
  );
  const monthlyValueMagnitude = 10 ** Math.floor(Math.log10(maxMonthlyValue));
  const monthlyScaleMax = Math.max(
    monthlyValueMagnitude * 4,
    Math.ceil(maxMonthlyValue / (monthlyValueMagnitude * 4)) * monthlyValueMagnitude * 4,
  );
  const chartWidth = 680;
  const chartHeight = 250;
  const chartPadding = { top: 14, right: 12, bottom: 30, left: 58 };
  const plotWidth = chartWidth - chartPadding.left - chartPadding.right;
  const plotHeight = chartHeight - chartPadding.top - chartPadding.bottom;
  const plotBottom = chartPadding.top + plotHeight;
  const xForDay = (index) => chartPadding.left + (index / Math.max(dailyData.length - 1, 1)) * plotWidth;
  const yForValue = (value) => chartPadding.top + (1 - value / dailyScaleMax) * plotHeight;
  const linePoints = (key) => dailyData
    .map((day, index) => `${xForDay(index)},${yForValue(day[key])}`)
    .join(' ');
  const incomeArea = `M ${xForDay(0)} ${plotBottom} L ${dailyData
    .map((day, index) => `${xForDay(index)} ${yForValue(day.incomes)}`)
    .join(' L ')} L ${xForDay(dailyData.length - 1)} ${plotBottom} Z`;
  const dayLabels = [1, 5, 10, 15, 20, 25, dailyData.length];
  const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  return (
    <div className="charts-container">
      <section className="chart-card" aria-labelledby="spending-category-title">
        <h3 id="spending-category-title" className="chart-title">Spending by category</h3>
        <p className="chart-description">Regular expenses only; savings and investments are shown separately.</p>
        {categoryBreakdown.length === 0 ? (
          <div className="chart-empty">No expense data for this period</div>
        ) : (
          <div className="category-breakdown">
            <svg className="category-donut" viewBox="0 0 120 120" role="img" aria-label={`Expense category breakdown totaling ${formatCurrency(totalExpenses)}`}>
              <circle cx="60" cy="60" r="42" className="category-donut__track" />
              {donutSegments.map((segment) => (
                <circle
                  key={segment.name}
                  cx="60"
                  cy="60"
                  r="42"
                  fill="none"
                  stroke={segment.color}
                  strokeWidth="14"
                  strokeDasharray={`${segment.length} ${donutCircumference - segment.length}`}
                  strokeDashoffset={-segment.offset}
                  transform="rotate(-90 60 60)"
                >
                  <title>{`${segment.name}: ${formatCurrency(segment.total)}`}</title>
                </circle>
              ))}
              <text x="60" y="57" className="category-donut__value">{formatCompactCurrency(totalExpenses)}</text>
              <text x="60" y="73" className="category-donut__label">spent</text>
            </svg>
            <div className="category-legend">
              {categoryBreakdown.map((category) => {
                const percentage = totalExpenses > 0 ? (category.total / totalExpenses) * 100 : 0;
                return (
                  <div className="category-legend__item" key={category.name}>
                    <span className="category-legend__name">
                      <span className="category-legend__dot" style={{ backgroundColor: category.color }} />
                      <span>{category.icon} {category.name}</span>
                    </span>
                    <span className="category-legend__value">
                      {formatCurrency(category.total)} <small>{percentage.toFixed(0)}%</small>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <section className="chart-card" aria-labelledby={yearlyData ? 'yearly-cashflow-title' : 'daily-cashflow-title'}>
        <h3 id={yearlyData ? 'yearly-cashflow-title' : 'daily-cashflow-title'} className="chart-title">
          {yearlyData ? 'Yearly income vs expenses' : 'Daily cash flow'}
        </h3>
        <p className="chart-description">
          {yearlyData
            ? `Monthly totals for ${selectedYear}. Income includes recorded savings profit.`
            : 'Income includes regular income and recorded savings profit.'}
        </p>
        {yearlyData ? (
          hasYearlyActivity ? (
            <div className="cashflow-chart">
              <div className="cashflow-chart__legend">
                <span className="legend-item">
                  <span className="legend-dot legend-dot--income"></span> Income
                </span>
                <span className="legend-item">
                  <span className="legend-dot legend-dot--expense"></span> Expenses
                </span>
              </div>
              <div className="cashflow-chart__scroll">
                <svg
                  className="cashflow-chart__svg"
                  viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                  role="img"
                  aria-label={`Monthly income and expenses for ${selectedYear}`}
                >
                  {[0, 1, 2, 3, 4].map((step) => {
                    const y = chartPadding.top + (step / 4) * plotHeight;
                    const value = monthlyScaleMax * (1 - step / 4);
                    return (
                      <g key={step}>
                        <line x1={chartPadding.left} x2={chartWidth - chartPadding.right} y1={y} y2={y} className="cashflow-chart__gridline" />
                        <text x={chartPadding.left - 10} y={y + 4} textAnchor="end" className="cashflow-chart__axis-label">
                          {formatCompactCurrency(value)}
                        </text>
                      </g>
                    );
                  })}
                  {yearlyDataByMonth.map((month, index) => {
                    const slotWidth = plotWidth / yearlyDataByMonth.length;
                    const barWidth = Math.min(15, (slotWidth - 8) / 2);
                    const center = chartPadding.left + slotWidth * (index + 0.5);
                    const incomeHeight = (month.income / monthlyScaleMax) * plotHeight;
                    const expenseHeight = (month.expenses / monthlyScaleMax) * plotHeight;
                    return (
                      <g key={monthLabels[index]}>
                        <rect
                          x={center - barWidth - 2}
                          y={plotBottom - incomeHeight}
                          width={barWidth}
                          height={incomeHeight}
                          rx="3"
                          className="cashflow-chart__bar cashflow-chart__bar--income"
                        >
                          <title>{`${monthLabels[index]} income: ${formatCurrency(month.income)}`}</title>
                        </rect>
                        <rect
                          x={center + 2}
                          y={plotBottom - expenseHeight}
                          width={barWidth}
                          height={expenseHeight}
                          rx="3"
                          className="cashflow-chart__bar cashflow-chart__bar--expense"
                        >
                          <title>{`${monthLabels[index]} expenses: ${formatCurrency(month.expenses)}`}</title>
                        </rect>
                        <text x={center} y={chartHeight - 8} textAnchor="middle" className="cashflow-chart__axis-label">
                          {monthLabels[index]}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          ) : (
            <div className="chart-empty">No activity data for this year</div>
          )
        ) : hasDailyActivity ? (
          <div className="cashflow-chart">
            <div className="cashflow-chart__legend">
              <span className="legend-item">
                <span className="legend-dot legend-dot--income"></span> Income
              </span>
              <span className="legend-item">
                <span className="legend-dot legend-dot--expense"></span> Expenses
              </span>
            </div>
            <div className="cashflow-chart__scroll">
              <svg
                className="cashflow-chart__svg"
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                role="img"
                aria-label={`Daily income and expenses for ${selectedMonth}/${selectedYear}`}
              >
                <defs>
                  <linearGradient id="cashflow-income-gradient" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
                  </linearGradient>
                </defs>
                {[0, 1, 2, 3, 4].map((step) => {
                  const y = chartPadding.top + (step / 4) * plotHeight;
                  const value = dailyScaleMax * (1 - step / 4);
                  return (
                    <g key={step}>
                      <line x1={chartPadding.left} x2={chartWidth - chartPadding.right} y1={y} y2={y} className="cashflow-chart__gridline" />
                      <text x={chartPadding.left - 10} y={y + 4} textAnchor="end" className="cashflow-chart__axis-label">
                        {formatCompactCurrency(value)}
                      </text>
                    </g>
                  );
                })}
                <path d={incomeArea} fill="url(#cashflow-income-gradient)" />
                <polyline points={linePoints('incomes')} className="cashflow-chart__line cashflow-chart__line--income" />
                <polyline points={linePoints('expenses')} className="cashflow-chart__line cashflow-chart__line--expense" />
                {dailyData.map((day, index) => {
                  const active = day.incomes > 0 || day.expenses > 0;
                  const labelDay = dayLabels.includes(day.day);
                  return (
                    <g key={day.day}>
                      {day.incomes > 0 && (
                        <circle cx={xForDay(index)} cy={yForValue(day.incomes)} r="3" className="cashflow-chart__point cashflow-chart__point--income">
                          <title>{`${day.day}: income ${formatCurrency(day.incomes)}`}</title>
                        </circle>
                      )}
                      {day.expenses > 0 && (
                        <circle cx={xForDay(index)} cy={yForValue(day.expenses)} r="3" className="cashflow-chart__point cashflow-chart__point--expense">
                          <title>{`${day.day}: expenses ${formatCurrency(day.expenses)}`}</title>
                        </circle>
                      )}
                      {labelDay && (
                        <text x={xForDay(index)} y={chartHeight - 8} textAnchor="middle" className="cashflow-chart__axis-label">
                          {day.day}
                        </text>
                      )}
                      {active && <title>{`Day ${day.day}`}</title>}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        ) : (
          <div className="chart-empty">No activity data for this period</div>
        )}
      </section>
    </div>
  );
}
