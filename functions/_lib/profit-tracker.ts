import { CONSERVATION_PERCENTAGE, conservationQuarter } from '../../src/lib/conservation.ts';

const OPERATING_RESERVE_PERCENTAGE = 50;

export type ProfitMonth = {
  month: string;
  sales: string;
  supplier_costs: string;
  shipping_costs: string;
  payment_fees: string;
  sales_tax: string;
  import_fees: string;
  actual_marketing_spend: string | null;
  other_costs: string | null;
};

export interface ProfitDb {
  prepare(sql: string): {
    bind(...values: string[]): { all<T>(): Promise<{ results: T[] }> };
  };
}

export function profitAmountPence(value: string) {
  if (!/^\d{1,12}\.\d{2}$/.test(value)) throw new Error('Invalid reconciled shop amount');
  return Number(value.replace('.', ''));
}

export function calculateMonthProfit(row: ProfitMonth) {
  const margin = profitAmountPence(row.sales) - profitAmountPence(row.sales_tax) - profitAmountPence(row.import_fees) -
    profitAmountPence(row.supplier_costs) - profitAmountPence(row.shipping_costs) - profitAmountPence(row.payment_fees);
  const actualCosts = profitAmountPence(row.actual_marketing_spend ?? '0.00') + profitAmountPence(row.other_costs ?? '0.00');
  const estimated = row.actual_marketing_spend === null || row.other_costs === null;
  const reserve = Math.round(Math.max(0, margin) * OPERATING_RESERVE_PERCENTAGE / 100);
  return { margin, reserve, estimated, profit: margin - (estimated ? Math.max(reserve, actualCosts) : actualCosts) };
}

export function profitPledgePence(profit: number) {
  return Math.round(Math.max(0, profit) * CONSERVATION_PERCENTAGE / 100);
}

export async function profitTotals(db: ProfitDb, now = new Date()) {
  const quarter = conservationQuarter(now);
  const quarterStart = new Date(quarter.start * 1000).toISOString().slice(0, 7);
  const currentMonth = now.toISOString().slice(0, 7);
  const { results } = await db.prepare(`SELECT month, sales, supplier_costs, shipping_costs, payment_fees,
    sales_tax, import_fees, actual_marketing_spend, other_costs
    FROM conservation_profit_months WHERE month < ? ORDER BY month`)
    .bind(currentMonth).all<ProfitMonth>();
  const profits = new Map<string, number>();
  let usesBudgetEstimate = false;
  for (const row of results) {
    const month = Number(row.month.slice(5));
    const startMonth = String(Math.floor((month - 1) / 3) * 3 + 1).padStart(2, '0');
    const key = row.month.slice(0, 5) + startMonth;
    const { estimated, profit } = calculateMonthProfit(row);
    if (estimated && row.month >= quarterStart) usesBudgetEstimate = true;
    profits.set(key, (profits.get(key) ?? 0) + profit);
  }
  return {
    committedPence: profitPledgePence(profits.get(quarterStart) ?? 0),
    allTimePence: [...profits.values()].reduce((sum, amount) => sum + profitPledgePence(amount), 0),
    period: quarter.label,
    reconciledThrough: results.filter(row => row.month >= quarterStart).at(-1)?.month ?? null,
    usesBudgetEstimate,
    currency: 'GBP' as const,
  };
}
