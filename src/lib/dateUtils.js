export function getLocalDateString(date = new Date()) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().split('T')[0];
}

export function getAccountingCycleStartDate(month, year, startMonth = 8) {
  if (month < startMonth) {
    return `${year}-${String(month).padStart(2, '0')}-01`;
  }

  const cycleYear = year;
  return `${cycleYear}-${String(startMonth).padStart(2, '0')}-01`;
}
