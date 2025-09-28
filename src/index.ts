import { TradeSyncService } from "./services/TradeSyncService";


require("dotenv").config()

async function main() {
    const adapterConfigs = {
  zerodha: { apiKey: process.env.ZERODHA_API_KEY, apiSecret: process.env.ZERODHA_API_SECRET }
  // other brokers...
};

const syncService = new TradeSyncService(adapterConfigs);

// when a user provides their per-user credential (e.g. requestToken)
syncService.setBrokerCredentials('zerodha', { requestToken: 'validRequestToken' });

// then
const result = await syncService.syncTrades('userid', 'zerodha');
const result2 = await syncService.syncTrades('userid', 'zerodha');
const result3 = await syncService.syncTrades('userid', 'zerodha');
const result4 = await syncService.syncTrades('userid', 'zerodha');
const result5 = await syncService.syncTrades('userid', 'zerodha');
if (result.success) {
  console.log('normalized trades:', result.data);
} else {
  console.error('sync failed:', result.error);
}
}

main()
