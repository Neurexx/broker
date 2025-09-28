# Broker Adapter Library

A TypeScript library for integrating with multiple trading brokers through a unified interface. Currently supports Zerodha with an extensible architecture for adding new brokers.

## Architecture Overview

The library follows an adapter pattern with three main components:

- **Broker Adapters**: Implement broker-specific APIs
- **Token Manager**: Handles authentication token lifecycle
- **Trade Sync Service**: Orchestrates the entire flow

## Design Decisions

### 1. Adapter Pattern
- **Why**: Each broker has different APIs, authentication flows, and data formats
- **Benefit**: Easy to add new brokers without changing existing code
- **Implementation**: All adapters implement `IBrokerAdapter` interface

### 2. Normalized Trade Format
- **Why**: Different brokers return different field names and structures
- **Benefit**: Consistent data format for consuming applications
- **Trade-off**: Some broker-specific fields may be lost in normalization

### 3. Token Management
- **Why**: Brokers have different token expiration and refresh mechanisms
- **Benefit**: Automatic token refresh, validation, and re-authentication
- **Storage**: In-memory Map (simple but not persistent across restarts)

### 4. Factory Pattern for Adapters
- **Why**: Dynamic adapter creation based on broker name
- **Benefit**: Easy registration of new adapters
- **Usage**: `BrokerAdapterFactory.createAdapter('zerodha', config)`

### 5. Two-Level Configuration
- **App-level config**: API keys, secrets (passed to adapter constructor)
- **User-level credentials**: Request tokens, user-specific auth data
- **Why**: Separates application credentials from user authentication

## Adding a New Broker

### 1. Create Broker Adapter

```typescript
export class NewBrokerAdapter implements IBrokerAdapter {
  private config: BrokerAdapterConfig;

  constructor(config: BrokerAdapterConfig) {
    this.config = config;
  }

  getBrokerName(): string {
    return "newbroker";
  }

  async authenticateUser(credentials: BrokerCredentials): Promise<ApiResponse<BrokerToken>> {
    // Implement broker-specific authentication
    // Return normalized BrokerToken
  }

  async fetchTrades(token: string, filters?: TradeFilters): Promise<ApiResponse<any[]>> {
    // Implement broker-specific trade fetching
    // Return raw trade data
  }

  async refreshToken(refreshToken: string): Promise<ApiResponse<BrokerToken>> {
    // Implement token refresh logic
    // Some brokers may not support refresh tokens
  }

  async validateToken(token: string): Promise<boolean> {
    // Check if token is still valid with broker
    // Usually involves making a light API call
  }

  normalizeTrades(rawTrades: any[]): NormalizedTrade[] {
    // Convert broker-specific trade format to NormalizedTrade[]
    return rawTrades.map(trade => ({
      exchange: trade.broker_exchange_field,
      broker: this.getBrokerName(),
      tradingSymbol: trade.broker_symbol_field,
      price: trade.broker_price_field,
      quantity: trade.broker_qty_field,
      transactionType: trade.broker_side_field,
      exchangeOrderId: trade.broker_order_id,
      exchangeTimestamp: new Date(trade.broker_timestamp)
    }));
  }
}
```

### 2. Register the Adapter

```typescript
// Register the new adapter
BrokerAdapterFactory.registerAdapter('newbroker', NewBrokerAdapter);
```

### 3. Usage Example

```typescript
const tradeSync = new TradeSyncService({
  newbroker: {
    apiKey: 'your-api-key',
    apiSecret: 'your-api-secret',
    baseUrl: 'https://api.newbroker.com'
  }
});

// Set user credentials
tradeSync.setBrokerCredentials('newbroker', {
  userId: 'user123',
  password: 'userpass'
});

// Sync trades
const result = await tradeSync.syncTrades('user123', 'newbroker');
```

## Usage Example (Zerodha)

```typescript
import { TradeSyncService } from './services/TradeSyncService';

// Initialize with app-level config
const tradeSync = new TradeSyncService({
  zerodha: {
    apiKey: 'your_zerodha_api_key',
    apiSecret: 'your_zerodha_api_secret'
  }
});

// Set user-specific credentials
tradeSync.setBrokerCredentials('zerodha', {
  requestToken: 'user_request_token_from_zerodha_login'
});

// Sync trades
const result = await tradeSync.syncTrades('user123', 'zerodha');

if (result.success) {
  console.log('Normalized trades:', result.data);
} else {
  console.error('Error:', result.error);
}
```

## Assumptions & Simplifications

### 1. Token Storage
- **Assumption**: In-memory storage is acceptable
- **Limitation**: Tokens lost on application restart
- **Production**: Replace with Redis/Database for persistence

### 2. Error Handling
- **Simplification**: Generic error messages
- **Production**: Add error codes, retry logic, circuit breakers

### 3. Rate Limiting
- **Assumption**: Not implemented
- **Production**: Add per-broker rate limiting to avoid API quota issues

### 4. Concurrent Access
- **Assumption**: Single-threaded token operations
- **Production**: Add locking mechanisms for concurrent users

### 5. Trade Normalization
- **Assumption**: All brokers provide similar trade data
- **Limitation**: Some broker-specific fields may be lost
- **Solution**: Add optional `rawData` field to preserve original

### 6. Authentication Flow
- **Assumption**: Simple credential-based auth
- **Reality**: Some brokers require OAuth, 2FA, or complex flows
- **Extension**: Adapt `BrokerCredentials` interface per broker needs

### 7. Data Validation
- **Simplification**: Minimal input validation
- **Production**: Add comprehensive validation using libraries like Zod



## Future Enhancements

1. **Persistent token storage** with encryption
2. **Webhook support** for real-time trade updates
3. **Trade categorization** and P&L calculation
4. **Bulk operations** for multiple brokers
5. **Comprehensive error types** and retry mechanisms
6. **Rate limiting** and request queuing
7. **Trade validation** and duplicate detection
