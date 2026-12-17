export function calculateMonthlyBalances({
  expenses = [],
  incomes = [],
  withdrawals = [],
  deposits = [],
  cashDeposits = [],
  cashToBank = [],
  transfers = [],
  savingsWithdrawals = [],
  savingsProfits = [],
  openingCashBalance = 0,
  openingBankBalance = 0,
  openingSavings = 0,
} = {}) {
  const regularExpenses = expenses.filter((entry) => !['Savings', 'Investment'].includes(entry.categories?.name));
  const savingsEntries = expenses.filter((entry) => entry.categories?.name === 'Savings');
  const investmentEntries = expenses.filter((entry) => entry.categories?.name === 'Investment');

  const totalExpenses = regularExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
  const totalSavings = savingsEntries.reduce((sum, e) => sum + Number(e.amount), 0);
  const totalSavingsProfit = savingsProfits.reduce((sum, profit) => sum + Number(profit.amount), 0);
  const totalSavingsWithdrawn = savingsWithdrawals.reduce((sum, withdrawal) => sum + Number(withdrawal.amount), 0);
  const totalInvestments = investmentEntries.reduce((sum, e) => sum + Number(e.amount), 0);
  const totalIncome = incomes.reduce((sum, i) => sum + Number(i.amount), 0) + totalSavingsProfit;
  const totalWithdrawn = withdrawals.reduce((sum, w) => sum + Number(w.amount), 0);
  const totalDeposited = deposits.reduce((sum, d) => sum + Number(d.amount), 0);
  const totalCashDeposited = cashDeposits.reduce((sum, d) => sum + Number(d.amount), 0);
  const totalCashToBank = cashToBank.reduce((sum, d) => sum + Number(d.amount), 0);
  const totalCashTransfers = transfers
    .filter((transfer) => transfer.payment_method === 'cash')
    .reduce((sum, transfer) => sum + Number(transfer.amount), 0);
  const totalBankTransfers = transfers
    .filter((transfer) => transfer.payment_method === 'bank')
    .reduce((sum, transfer) => sum + Number(transfer.amount), 0);

  const balance = totalIncome - totalExpenses;

  const cashExpenses = regularExpenses
    .filter((e) => e.payment_method === 'cash')
    .reduce((sum, e) => sum + Number(e.amount), 0);
  const cashSavings = savingsEntries
    .filter((e) => e.payment_method === 'cash')
    .reduce((sum, e) => sum + Number(e.amount), 0);
  const cashIncome = incomes
    .filter((i) => i.payment_method === 'cash')
    .reduce((sum, i) => sum + Number(i.amount), 0) + savingsProfits
    .filter((profit) => profit.payment_method === 'cash')
    .reduce((sum, profit) => sum + Number(profit.amount), 0);

  const cashBalance = openingCashBalance + cashIncome - cashExpenses + totalWithdrawn + totalCashDeposited - totalCashToBank - cashSavings - totalCashTransfers;

  const bankExpenses = regularExpenses
    .filter((e) => e.payment_method === 'bank')
    .reduce((sum, e) => sum + Number(e.amount), 0);
  const bankSavings = savingsEntries
    .filter((e) => e.payment_method === 'bank')
    .reduce((sum, e) => sum + Number(e.amount), 0);
  const bankIncome = incomes
    .filter((i) => i.payment_method === 'bank')
    .reduce((sum, i) => sum + Number(i.amount), 0) + savingsProfits
    .filter((profit) => profit.payment_method === 'bank')
    .reduce((sum, profit) => sum + Number(profit.amount), 0);

  const bankBalance = openingBankBalance + bankIncome - bankExpenses - totalWithdrawn + totalDeposited + totalCashToBank - bankSavings + totalSavingsWithdrawn - totalBankTransfers;
  const totalBalance = cashBalance + bankBalance;

  return {
    totalExpenses,
    totalIncome,
    balance,
    totalBalance,
    cashBalance,
    bankBalance,
    totalWithdrawals: totalWithdrawn,
    totalDeposited,
    totalCashDeposited,
    totalCashToBank,
    totalCashTransfers,
    totalBankTransfers,
    totalEmployeePayments: regularExpenses
      .filter((e) => e.categories?.name === 'Employee Payment')
      .reduce((sum, e) => sum + Number(e.amount), 0),
    totalSavings: openingSavings + totalSavings + totalSavingsProfit - totalSavingsWithdrawn,
    totalInvestments,
    totalSavingsProfit,
    totalSavingsWithdrawn,
  };
}
