import { ApiResponse, BrokerAdapterConfig, BrokerCredentials, BrokerToken, IBrokerAdapter, NormalizedTrade, TradeFilters } from "../adapters";
import { BrokerAdapterFactory, TokenManager } from "../utils";

export class TradeSyncService {
  private tokenManager: TokenManager;
  private brokerCredentials: Map<string, BrokerCredentials>; // per-user credentials keyed by brokerName
  private adapterConfigs: Record<string, BrokerAdapterConfig>; // app-level configs for adapters

  /**
   * @param adapterConfigs - mapping of brokerName -> adapter-level config (app keys/secrets, baseUrls)
   */
  constructor(adapterConfigs: Record<string, BrokerAdapterConfig> = {}) {
    this.tokenManager = new TokenManager();
    this.brokerCredentials = new Map();
    this.adapterConfigs = adapterConfigs;
  }

  
  /* Store per-user broker credentials for a given broker.
    Example: for Zerodha this might include { requestToken: '...' } (or per-user apiKey/apiSecret if broker issues them)
   */
  setBrokerCredentials(brokerName: string, credentials: BrokerCredentials): void {
    this.brokerCredentials.set(brokerName.toLowerCase(), credentials);
  }

  
   // Remove per-user credentials
   
  removeBrokerCredentials(brokerName: string): void {
    this.brokerCredentials.delete(brokerName.toLowerCase());
  }

  /*
   Main sync entry: creates adapter using adapterConfigs, resolves a valid token, fetches raw trades and normalizes.
   */
  async syncTrades(
    userId: string,
    brokerName: string,
    filters?: TradeFilters
  ): Promise<ApiResponse<NormalizedTrade[]>> {
    try {
      const lowerBroker = brokerName.toLowerCase();

      // 1) Get adapter-level config for this broker (may be empty)
      const appConfig: BrokerAdapterConfig = this.adapterConfigs[lowerBroker] || {};

      // 2) Instantiate adapter (adapter constructor expects adapter-level config)
      let adapter: IBrokerAdapter;
      try {
        adapter = BrokerAdapterFactory.createAdapter(lowerBroker, appConfig);
      } catch (err) {
        return { success: false, error: `Unsupported broker or adapter construction failed: ${String(err)}` };
      }

      // 3) Ensure we have per-user credentials if needed later (we will pass them to authenticateUser)
      const userCredentials = this.brokerCredentials.get(lowerBroker) || {};

      // 4) Get or refresh a valid token (this method handles authenticate/refresh/validate)
      const tokenResult = await this.getValidToken(userId, lowerBroker, adapter, userCredentials);
      if (!tokenResult.success || !tokenResult.data) {
        return { success: false, error: tokenResult.error || 'Failed to obtain valid token' };
      }
      const token = tokenResult.data;
      

      // 5) Fetch trades from adapter
      const tradesResult = await adapter.fetchTrades(token.accessToken, filters);
      if (!tradesResult.success || !tradesResult.data) {
        return { success: false, error: tradesResult.error || 'Failed to fetch trades' };
      }

      // 6) Normalize trades
      const normalizedTrades = adapter.normalizeTrades(tradesResult.data);

      return { success: true, data: normalizedTrades };
    } catch (error) {
      return {
        success: false,
        error: `Sync error: ${error instanceof Error ? error.message : String(error)}`
      };
    }
  }

  
   /* Internal helper that ensures a valid token is available.
      - If no token exists -> attempts authenticateUser(credentials)
      - If token expired -> attempts refreshToken(refreshToken) then store; if refresh fails -> authenticateUser
      - Validates token via adapter.validateToken; if invalid -> authenticateUser
   */
  private async getValidToken(
    userId: string,
    brokerName: string,
    adapter: IBrokerAdapter,
    credentials: BrokerCredentials
  ): Promise<ApiResponse<BrokerToken>> {
    // normalize brokerName
    const lowerBroker = brokerName.toLowerCase();

    // 1) check token store
    let token = this.tokenManager.getToken(userId, lowerBroker);

    // 2) if no token at all -> authenticate
    if (!token) {
      // if credentials are empty it's possible the broker is entirely app-level (rare) - still call adapter.authenticateUser
      const authResult = await adapter.authenticateUser(credentials || {});
      if (!authResult.success || !authResult.data) {
        return { success: false, error: authResult.error || 'Authentication failed (no token returned)' };
      }
      token = authResult.data;
      this.tokenManager.storeToken(userId, lowerBroker, token);
      return { success: true, data: token };
    }

    // 3) if token expired -> try refresh
    if (this.tokenManager.isTokenExpired(token)) {
      if (token.refreshToken) {
        const refreshResult = await adapter.refreshToken(token.refreshToken);
        if (refreshResult.success && refreshResult.data) {
          token = refreshResult.data;
          this.tokenManager.storeToken(userId, lowerBroker, token);
        } else {
          // refresh failed: remove token and fallthrough to fresh auth
          this.tokenManager.removeToken(userId, lowerBroker);
          const authResult = await adapter.authenticateUser(credentials || {});
          if (!authResult.success || !authResult.data) {
            return { success: false, error: authResult.error || 'Authentication failed after refresh failure' };
          }
          token = authResult.data;
          this.tokenManager.storeToken(userId, lowerBroker, token);
          return { success: true, data: token };
        }
      } else {
        // no refresh token available: remove and authenticate
        this.tokenManager.removeToken(userId, lowerBroker);
        const authResult = await adapter.authenticateUser(credentials || {});
        if (!authResult.success || !authResult.data) {
          return { success: false, error: authResult.error || 'No refresh token and auth failed' };
        }
        token = authResult.data;
        this.tokenManager.storeToken(userId, lowerBroker, token);
        return { success: true, data: token };
      }
    }

    // 4) validate token is still valid (e.g. broker might have revoked it)
    const isValid = await adapter.validateToken(token.accessToken);
    if (!isValid) {
      // remove and re-authenticate
      this.tokenManager.removeToken(userId, lowerBroker);
      const authResult = await adapter.authenticateUser(credentials || {});
      if (!authResult.success || !authResult.data) {
        return { success: false, error: authResult.error || 'Validation failed and re-authentication failed' };
      }
      token = authResult.data;
      this.tokenManager.storeToken(userId, lowerBroker, token);
      return { success: true, data: token };
    }

    // 5) token exists, is not expired and validated
    return { success: true, data: token };
  }

  
  async getUserTokens(userId: string): Promise<Map<string, BrokerToken>> {
    return this.tokenManager.getAllUserTokens(userId);
  }

  async revokeToken(userId: string, brokerName: string): Promise<void> {
    this.tokenManager.removeToken(userId, brokerName.toLowerCase());
  }
}


