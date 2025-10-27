# NcryptVault Express.js Example

A complete Express.js application demonstrating how to integrate the ncryptVault SDK for secure key storage with OPAQUE password authentication.

## Features

- **Client-side encryption only** - Server never sees raw keys or passwords
- **OPAQUE password authentication** - Modern, secure authentication flow
- **RESTful API** - Clean HTTP endpoints for authentication and vault operations
- **TypeScript** - Full type safety throughout the application
- **Security middleware** - CORS, Helmet, rate limiting, input validation
- **Comprehensive logging** - Winston-based request and error logging

## Quick Start

### Prerequisites

- Node.js 18+
- npm or yarn

### Installation

1. **Clone the repository and navigate to the example:**
   ```bash
   cd examples/express-app
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Set up environment variables:**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Build and run:**
   ```bash
   npm run build
   npm start
   ```

The server will start on `http://localhost:3000` (configurable via `PORT` environment variable).

## API Endpoints

### Authentication

#### Registration
```http
POST /api/auth/register/start
Content-Type: application/json

{
  "userIdentifier": "username",
  "registrationRequest": "opaque_registration_request"
}
```

```http
POST /api/auth/register/finish
Content-Type: application/json

{
  "userIdentifier": "username",
  "registrationRecord": "opaque_registration_record"
}
```

#### Login
```http
POST /api/auth/login/start
Content-Type: application/json

{
  "userIdentifier": "username",
  "startLoginRequest": "opaque_login_request"
}
```

```http
POST /api/auth/login/finish
Content-Type: application/json

{
  "sessionId": "uuid",
  "finishLoginRequest": "opaque_finish_request"
}
```

### Vault Operations (Authenticated)

All vault endpoints require a `Bearer` token in the `Authorization` header.

#### Store Data
```http
POST /api/vault/store
Authorization: Bearer <session_token>
Content-Type: application/json

{
  "key": "my-secret-key",
  "serializedPayload": "ncryptsec1..."
}
```

#### Get Data
```http
POST /api/vault/get
Authorization: Bearer <session_token>
Content-Type: application/json

{
  "key": "my-secret-key"
}
```

#### List Data
```http
GET /api/vault/list
Authorization: Bearer <session_token>
```

#### Delete Data
```http
DELETE /api/vault/delete
Authorization: Bearer <session_token>
Content-Type: application/json

{
  "key": "my-secret-key"
}
```

## Configuration

The application uses environment variables for configuration. Copy `.env.example` to `.env` and adjust as needed:

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `3000` |
| `NODE_ENV` | Environment | `development` |
| `VAULT_STORAGE_PATH` | Path to vault data file | `./data/vault.json` |
| `LOG_LEVEL` | Logging level | `info` |
| `CORS_ORIGIN` | Allowed origins (comma-separated) | `http://localhost:3000` |
| `RATE_LIMIT_WINDOW_MS` | Rate limit window | `900000` (15min) |
| `RATE_LIMIT_MAX` | Max requests per window | `100` |
| `SESSION_TIMEOUT` | Session timeout in ms | `86400000` (24h) |

## Development

### Scripts

- `npm run build` - Compile TypeScript
- `npm run dev` - Run in development mode with ts-node
- `npm start` - Run compiled JavaScript
- `npm run clean` - Remove build artifacts

### Project Structure

```
src/
├── app.ts              # Express application setup
├── server.ts           # Server entry point
├── config/             # Configuration management
├── routes/             # API route handlers
│   ├── auth.ts        # Authentication endpoints
│   └── vault.ts       # Vault operation endpoints
├── middleware/         # Express middleware
│   ├── auth.ts        # Authentication middleware
│   ├── validation.ts  # Input validation
│   └── index.ts       # Common middleware
├── services/           # Business logic services
├── types/              # TypeScript type definitions
└── utils/              # Utility functions
```

## Security Features

- **Input validation** using express-validator
- **Rate limiting** to prevent abuse
- **CORS protection** with configurable origins
- **Security headers** via Helmet
- **Request logging** for monitoring
- **Session-based authentication** with configurable timeouts
- **User isolation** - users can only access their own data

## Error Handling

The API returns consistent error responses:

```json
{
  "success": false,
  "error": "Error message",
  "code": "ERROR_CODE"
}
```

Common error codes:
- `VALIDATION_ERROR` - Invalid input data
- `MISSING_AUTH` - Missing authentication
- `INVALID_SESSION` - Invalid or expired session
- `RATE_LIMIT_EXCEEDED` - Too many requests
- `NOT_FOUND` - Endpoint not found

## Integration with ncryptVault SDK

This example demonstrates proper integration with the ncryptVault SDK:

1. **Server Mode**: The SDK is initialized in server mode with file-based storage
2. **OPAQUE Protocol**: Registration and login use the OPAQUE protocol for secure authentication
3. **Client-side Encryption**: All encryption/decryption happens client-side
4. **Session Management**: Server manages sessions but never sees encryption keys

## Health Check

```http
GET /health
```

Returns server status and basic information.

## License

MIT