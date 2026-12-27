import type { experiences } from './travel';
import international from '../content/atlas/international.json';

export type Expense = readonly [1 | 2 | 3 | 4, 1 | 2 | 3 | 4];
export type ExpenseRecord = { minimum: number; maximum: number };

export function expenseRange({ minimum, maximum }: ExpenseRecord, title: string): Expense {
  const valid = (value: number): value is Expense[number] => [1, 2, 3, 4].includes(value);
  if (!valid(minimum) || !valid(maximum) || minimum > maximum) {
    throw new Error('Invalid travel expense range for ' + title);
  }
  return [minimum, maximum];
}

interface Safety {
  general: string;
  women: string;
  lgbtq: string;
  drugs?: string;
}

interface DestinationInfo {
  title: string;
  route: string;
  timezone: string;
  languages: string;
  currency: string;
  expense: ExpenseRecord;
  safety: Safety;
  phraseLanguage: string;
  phrases: Record<'yes' | 'no' | 'please' | 'thanks' | 'looking' | 'ordering', string>;
  transport: string;
  rides: string;
  water: string;
  notes: string;
  advice: string;
  guide?: { title: string; href: string };
  image?: string;
  imageAlt?: string;
  photo?: { experience: keyof typeof experiences; alt: string; caption: string };
}

type RegionalInfo = Pick<DestinationInfo, 'title' | 'route' | 'expense' | 'safety' | 'transport' | 'rides' | 'notes'> &
  Partial<Pick<DestinationInfo, 'timezone' | 'languages' | 'image' | 'imageAlt' | 'guide'>>;

const nationalRecords = import.meta.glob<DestinationInfo>('../content/atlas/countries/*.json', { eager: true, import: 'default' });
const regionalRecords = import.meta.glob<RegionalInfo>('../content/atlas/regions/*.json', { eager: true, import: 'default' });

function indexGuides<T extends { route: string; title: string; expense: ExpenseRecord }>(records: Record<string, T>) {
  const entries = new Map<string, Omit<T, 'expense'> & { expense: Expense }>();
  for (const record of Object.values(records)) {
    if (entries.has(record.route)) throw new Error('Duplicate travel guide for ' + record.route);
    entries.set(record.route, { ...record, expense: expenseRange(record.expense, record.title) });
  }
  return Object.fromEntries(entries);
}

export const nationalInfo = indexGuides(nationalRecords);
export const regionalInfo = indexGuides(regionalRecords);
export const internationalInfo = { ...international, expense: expenseRange(international.expense, 'Southeast Asia') };
