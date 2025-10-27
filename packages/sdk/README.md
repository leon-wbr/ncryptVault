# NcryptVault SDK

A TypeScript SDK for NcryptVault - Secure vault management with Nostr integration and OPAQUE protocol authentication.

## Features

- **Unified API**: Single `Vault` class for both client and server usage
- **Client/Server Architecture**: Clean separation between client-side operations and server-side storage
- **OPAQQUE Authentication**: Secure password-based authentication using the OPAQUE protocol
- **Advanced Cryptography**: KEK/DEK encryption with multiple key derivation functions (Argon2id, Scrypt, HKDF)
- **AEAD Encryption**: XChaCha20-Poly1305 authenticated encryption
- **JSON Storage**: Simple JSON-based storage backend (easily extensible)
- **Express Integration**: Ready-to-mount Express handlers for server setup
- **TypeScript**: Full TypeScript support with type definitions

## Installation

```bash
npm install ncryptvault-sdk
# or
yarn add ncryptvault-sdk
```

## Quick Start

### Server Setup

```typescript
import { Vault } from 'ncryptvault-sdk';
import express from 'express';

const app = express();
app.use(express.json());

// Create server vault
const vault = new Vault({
  mode: 'server',
  storagePath: './vault.json' // Optional, defaults to './vault.json'
});

// Initialize the vault
await vault.initializeServer();

// Mount handlers to Express
const handlers = vault.getExpressHandlers();
app.post('/register', handlers.register);
app.post('/login', handlers.login);
app.post('/store', handlers.store);
app.post('/get', handlers.get);
app.get('/list', handlers.list);
app.post('/delete', handlers.delete);

app.listen(3000, () => console.log('Server running on port 3000'));
```

### Client Usage

```typescript
import { Vault } from 'ncryptvault-sdk';

// Create client vault
const vault = new Vault({
  mode: 'client',
  serverUrl: 'http://localhost:3000'
});

// Register a new user
await vault.register({
  username: 'alice',
  password: 'secure-password'
});

// Login
const { sessionKey, user } = await vault.login({
  username: 'alice',
  password: 'secure-password'
});

// Store data
await vault.store({
  key: 'notes',
  data: 'My secret notes',
  password: 'secure-password'
});

// Retrieve data
const { data } = await vault.get({
  key: 'notes',
  password: 'secure-password'
});
console.log(data); // "My secret notes"

// List items
const { items } = await vault.list();
console.log(items);

// Delete item
await vault.delete('notes');
```

## Architecture

### Core Components

- **Vault**: Unified class supporting both client and server modes
- **CryptoEngine**: Handles encryption/decryption operations using KEK/DEK scheme
- **OpaqueService**: Manages OPAQUE protocol authentication
- **StorageService**: Abstracts storage operations (currently JSON-based)
- **KDFManager**: Manages key derivation functions (Argon2id, Scrypt, HKDF)
- **AEADManager**: Manages authenticated encryption algorithms (XChaCha20-Poly1305)

### Security Features

- **KEK/DEK Encryption**: Data is encrypted with a Data Encryption Key (DEK), which is itself encrypted with Key Encryption Keys (KEKs)
- **Multiple Factors**: Support for password, recovery code, passkey, and biometric factors
- **OPAQQUE Protocol**: Password-authenticated key exchange that doesn't reveal passwords to servers
- **AEAD Encryption**: Authenticated encryption ensures data integrity and confidentiality

## API Reference

### Vault

#### Constructor
```typescript
new Vault(config: VaultConfig)
```

#### Configuration
```typescript
interface VaultConfig {
  mode: 'client' | 'server';
  serverUrl?: string; // Required for client mode
  storagePath?: string; // Optional for server mode, defaults to './vault.json'
}
```

#### Client Methods

- `register(request: RegisterRequest)`: Register a new user
- `login(request: LoginRequest)`: Login user and get session key
- `store(request: StoreRequest)`: Store encrypted data
- `get(request: GetRequest)`: Retrieve and decrypt data
- `list()`: List stored items
- `delete(key: string)`: Delete stored item

#### Server Methods

- `initializeServer()`: Initialize the vault storage
- `registerUser(request: RegisterRequest)`: Register a new user (direct)
- `authenticateUser(request: LoginRequest)`: Authenticate user (direct)
- `storeData(request: StoreRequest)`: Store encrypted data (direct)
- `getData(request: GetRequest)`: Retrieve and decrypt data (direct)
- `listData()`: List stored items (direct)
- `deleteData(key: string)`: Delete stored item (direct)
- `getExpressHandlers()`: Get Express-compatible handlers for mounting

#### Request/Response Types

```typescript
interface RegisterRequest {
  username: string;
  password: string;
}

interface LoginRequest {
  username: string;
  password: string;
}

interface LoginResponse {
  sessionKey: Uint8Array;
  user: any;
}

interface StoreRequest {
  key: string;
  data: string;
  password: string;
}

interface GetRequest {
  key: string;
  password: string;
}

interface GetResponse {
  data: string | null;
}

interface ListResponse {
  items: any[];
}
```

## Development

```bash
# Build the package
npm run build

# Run tests
npm test

# Lint code
npm run lint
```

## License

MIT

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.