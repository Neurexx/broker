import { BrokerAdapterConfig, BrokerToken, IBrokerAdapter, ZerodhaBrokerAdapter } from "../adapters";

// Token Manager

export class TokenManager {
  private tokenStore: Map<string, Map<string, BrokerToken>> = new Map();

  storeToken(userId: string, brokerName: string, token: BrokerToken): void {
    if (!this.tokenStore.has(userId)) {
      this.tokenStore.set(userId, new Map());
    }
    this.tokenStore.get(userId)!.set(brokerName, token);
  }

  getToken(userId: string, brokerName: string): BrokerToken | null {
    const userTokens = this.tokenStore.get(userId);
    if (!userTokens) return null;
    return userTokens.get(brokerName) || null;
  }

  isTokenExpired(token: BrokerToken): boolean {
    return Date.now() >= token.expiresAt;
  }

  removeToken(userId: string, brokerName: string): void {
    const userTokens = this.tokenStore.get(userId);
    if (userTokens) {
      userTokens.delete(brokerName);
    }
  }

  getAllUserTokens(userId: string): Map<string, BrokerToken> {
    return this.tokenStore.get(userId) || new Map();
  }
}

// Adapter Factory

type BrokerAdapterConstructor = new (config: BrokerAdapterConfig) => IBrokerAdapter;

export class BrokerAdapterFactory {
  private static adapters: Map<string, BrokerAdapterConstructor> = new Map([
    ['zerodha', ZerodhaBrokerAdapter]
  ]);

  static createAdapter(brokerName: string, config: BrokerAdapterConfig = {}): IBrokerAdapter {
    const AdapterClass = this.adapters.get(brokerName.toLowerCase());
    if (!AdapterClass) {
      throw new Error(`Unsupported broker: ${brokerName}`);
    }
    return new AdapterClass(config);
  }

  static getSupportedBrokers(): string[] {
    return Array.from(this.adapters.keys());
  }

  static registerAdapter(brokerName: string, adapterClass: BrokerAdapterConstructor): void {
    this.adapters.set(brokerName.toLowerCase(), adapterClass);
  }
}