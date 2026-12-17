import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const [action, order, requestId = randomUUID()] = process.argv.slice(2);
if (!['list', 'scan', 'resend', 'cj-check', 'ink-check', 'profit-email', 'profit-preview', 'profit-publish'].includes(action) ||
  (['resend', 'profit-preview', 'profit-publish'].includes(action) && !order)) {
  throw new Error('Usage: shop-ops.mjs list | scan | resend ORDER_NUMBER [REQUEST_ID] | cj-check | ink-check | profit-email | profit-preview MONTH | profit-publish FILE');
}
const token = process.env.SHOP_OPS_ADMIN_TOKEN;
if (!token) throw new Error('Load your local SHOP_OPS_ADMIN_TOKEN before running shop operations');
if (action === 'resend') console.log('Resend request ID:', requestId);
const review = action === 'profit-publish' ? JSON.parse(await readFile(order, 'utf8')) : undefined;
const response = await fetch('https://wildatlas.org/api/shop-ops', {
  method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
  body: JSON.stringify({ action, order, requestId, month: review?.month ?? order, review }),
});
console.log(JSON.stringify(await response.json(), null, 2));
if (!response.ok) process.exitCode = 1;
