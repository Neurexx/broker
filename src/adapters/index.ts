import { KiteConnect, Trade as ZerodhaRawTrade } from "kiteconnect";

/*
For now, keeping things simple and assuming NormalizedTrade has these fields. Can change as needed
*/
export interface NormalizedTrade {
  exchange: string;
  broker: string;
  tradingSymbol: string;
  price: number;
  quantity: number;
  transactionType: string;
  exchangeOrderId: null | string;
  exchangeTimestamp: Date;
}

export interface BrokerToken {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  tokenType: string;
  userId: string;
  brokerName: string;
}

// Credentials for authentication. This can be different for different brokers, hence the optional fields.
export interface BrokerCredentials {
  apiKey?: string;
  apiSecret?: string;
  userId?: string;
  password?: string;
  requestToken?: string;
}

export interface BrokerAdapterConfig {
  apiKey?: string;
  apiSecret?: string;
  [k: string]: any;
}

// Trade fetch filters
export interface TradeFilters {
  fromDate?: Date;
  toDate?: Date;
  symbol?: string;
  segment?: string;
}

// API Response wrapper
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  statusCode?: number;
}

// Interface for Broker Adapter

export interface IBrokerAdapter {
  authenticateUser(
    credentials: BrokerCredentials
  ): Promise<ApiResponse<BrokerToken>>;
  fetchTrades(
    token: string,
    filters?: TradeFilters
  ): Promise<ApiResponse<any[]>>;
  refreshToken(refreshToken: string): Promise<ApiResponse<BrokerToken>>;
  validateToken(token: string): Promise<boolean>;
  normalizeTrades(rawTrades: any[]): NormalizedTrade[];
  getBrokerName(): string;
}

// Zerodha Adapter

export class ZerodhaBrokerAdapter implements IBrokerAdapter {
  private config: BrokerAdapterConfig;

  constructor(config: BrokerAdapterConfig) {
    this.config = config;
  }

  getBrokerName(): string {
    return "zerodha";
  }

  async authenticateUser(credentials: {
    requestToken: string;
  }): Promise<ApiResponse<BrokerToken>> {
    try {
      const requestToken = credentials.requestToken;
      if (!requestToken) {
        return { success: false, error: "requestToken is required" };
      }

      const apiKey = this.config.apiKey;
      const apiSecret = this.config.apiSecret;
      if (!apiKey || !apiSecret) {
        return {
          success: false,
          error: "Adapter not configured with apiKey/apiSecret",
        };
      }

      const kc = new KiteConnect({ api_key: apiKey });

      const session = await kc.generateSession(requestToken, apiSecret);

      if (!session || !session.access_token) {
        return {
          success: false,
          error: "Kite Connect: failed to generate session",
        };
      }

      kc.setAccessToken(session.access_token);

      const token = {
        accessToken: session.access_token,
        refreshToken: session.refresh_token,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
        tokenType: "Bearer",
        userId: session.user_id,
        brokerName: this.getBrokerName(),
      };

      return { success: true, data: token };
    } catch (error) {
      const message =
        error && (error as any).message
          ? (error as any).message
          : String(error);
      return { success: false, error: `Authentication error: ${message}` };
    }
  }

  async fetchTrades(token: string): Promise<ApiResponse<ZerodhaRawTrade[]>> {
    try {
      const kc = new KiteConnect({ api_key: this.config.apiKey! });
      kc.setAccessToken(token);

      console.log(await kc.getProfile());

      const trades: ZerodhaRawTrade[] = await kc.getTrades();

      return { success: true, data: trades };
    } catch (error) {
      const message =
        error && (error as any).message
          ? (error as any).message
          : String(error);
      return { success: false, error: `Failed to fetch trades: ${message}` };
    }
  }

  async refreshToken(refreshToken: string): Promise<ApiResponse<BrokerToken>> {
    try {
      if (!refreshToken) {
        return { success: false, error: "No refresh token provided" };
      }

      const kc = new KiteConnect({ api_key: this.config.apiKey! });

      const resp = await kc.renewAccessToken(
        refreshToken,
        this.config.apiSecret!
      );
      if (resp && resp.access_token) {
        const token: BrokerToken = {
          accessToken: resp.access_token,
          refreshToken: resp.refresh_token || refreshToken,
          expiresAt: Date.now() + 24 * 60 * 60 * 1000,
          tokenType: "Bearer",
          userId: resp.user_id || "UNKNOWN",
          brokerName: this.getBrokerName(),
        };
        return { success: true, data: token };
      }
      return {
        success: false,
        error: "Token renew did not return access token",
      };
    } catch (error) {
      const message =
        error && (error as any).message
          ? (error as any).message
          : String(error);
      return { success: false, error: `Token refresh error: ${message}` };
    }
  }

  async validateToken(token: string): Promise<boolean> {
    try {
      const kc = new KiteConnect({ api_key: this.config.apiKey! });
      kc.setAccessToken(token);

      const profile = await kc.getProfile();
      return !!profile;
    } catch (error) {
      return false;
    }
  }

  normalizeTrades(rawTrades: ZerodhaRawTrade[]): NormalizedTrade[] {
    return rawTrades.map((trade) => {
      return {
        exchange: trade.exchange,
        broker: this.getBrokerName(),
        tradingSymbol: trade.tradingsymbol,
        price: trade.average_price,
        quantity: trade.quantity,
        transactionType: trade.transaction_type,
        exchangeOrderId: trade.exchange_order_id,
        exchangeTimestamp: trade.exchange_timestamp,
      };
    });
  }
}
