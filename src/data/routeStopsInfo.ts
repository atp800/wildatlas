import { expenseRange, type Expense, type ExpenseRecord } from './routeInfo';

interface StopRecord {
  title: string;
  description: string;
  vibe: string;
  expense: ExpenseRecord;
  activities: string[];
  drugSafety?: string;
}
type StopProfile = readonly [description: string, vibe: string, expense: Expense, activities: readonly string[]];

const records = import.meta.glob<StopRecord>('../content/atlas/stops/*.json', { eager: true, import: 'default' });
export const stopProfiles = new Map<string, { profile: StopProfile; drugSafety?: string }>();
for (const stop of Object.values(records)) {
  if (stopProfiles.has(stop.title)) throw new Error('Duplicate stop profile for ' + stop.title);
  stopProfiles.set(stop.title, {
    profile: [stop.description, stop.vibe, expenseRange(stop.expense, stop.title), stop.activities],
    drugSafety: stop.drugSafety,
  });
}
