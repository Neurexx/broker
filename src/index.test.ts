import { ZerodhaBrokerAdapter } from "./adapters";
import { KiteConnect } from "kiteconnect";

jest.mock("kiteconnect");

const MockKiteConnect = KiteConnect as jest.MockedClass<typeof KiteConnect>;

describe("ZerodhaBrokerAdapter", () => {
  let adapter: ZerodhaBrokerAdapter;

  beforeEach(() => {
    jest.clearAllMocks();
    adapter = new ZerodhaBrokerAdapter({ apiKey: "dummy", apiSecret: "secret" });
  });

  it("should return broker name as zerodha", () => {
    expect(adapter.getBrokerName()).toBe("zerodha");
  });

  it("should fail authentication if requestToken is missing", async () => {
    const resp = await adapter.authenticateUser({ requestToken: "" as any });
    expect(resp.success).toBe(false);
    expect(resp.error).toMatch(/requestToken is required/);
  });

  it("should normalize trades correctly", () => {
    const rawTrades: any[] = [
      {
        exchange: "NSE",
        tradingsymbol: "INFY",
        average_price: 1500,
        quantity: 10,
        transaction_type: "BUY",
        exchange_order_id: "OID123",
        exchange_timestamp: new Date("2021-05-31T09:16:39Z"),
      },
    ];

    const normalized = adapter.normalizeTrades(rawTrades);
    expect(normalized).toEqual([
      {
        exchange: "NSE",
        broker: "zerodha",
        tradingSymbol: "INFY",
        price: 1500,
        quantity: 10,
        transactionType: "BUY",
        exchangeOrderId: "OID123",
        exchangeTimestamp: new Date("2021-05-31T09:16:39Z"),
      },
    ]);
  });

  it("should handle token refresh failure gracefully", async () => {

    MockKiteConnect.prototype.renewAccessToken.mockRejectedValueOnce(
      new Error("invalid refresh")
    );

    const resp = await adapter.refreshToken("bad_token");
    expect(resp.success).toBe(false);
    expect(resp.error).toMatch(/Token refresh error/);
  });
});
