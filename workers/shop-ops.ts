export default {
  async scheduled(_event: unknown, env: { SHOP_OPS_CRON_TOKEN: string }) {
    const results = await Promise.allSettled(['scan', 'profit-email'].map(async action => {
      const response = await fetch('https://wildatlas.org/api/shop-ops', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + env.SHOP_OPS_CRON_TOKEN, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      await response.body?.cancel();
      if (!response.ok) throw new Error(`Wild Atlas ${action} failed (HTTP ${response.status})`);
    }));
    for (const result of results) {
      if (result.status === 'rejected') throw result.reason;
    }
  },
};
