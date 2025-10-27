<h1 align="center">🔐 NcryptVault CLI</h1>

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](../../LICENSE)

**NcryptVault CLI** is a proof-of-concept command-line interface that demonstrates secure authentication and encryption flows for secret management. 

This standalone CLI tool proves that client-side encryption and OPAQUE authentication work effectively for protecting sensitive data like Nostr keys.

- **Proof-of-concept** — Demonstrates working authentication and encryption flows
- **Client-side encryption only** — Your secrets never leave your device unencrypted
- **OPAQUE authentication** — Password-authenticated key exchange for secure login
- **Nostr examples** — The CLI deals with a Nostr private key by default.
- **Multi-factor support** — Add multiple unlock factors to your secrets
- **Cross-platform** — Runs in Node and as such will work in all environments that support it.

## 🔑 Core Capabilities Demonstrated

The CLI demonstrates core authentication and encryption capabilities that work together for secure secret management:

- **Secure Authentication**
  - OPAQUE password-authenticated key exchange
  - Session-based authentication
  - Zero-knowledge password protection

- **Client-Side Encryption**
  - AES encryption/decryption
  - Local key derivation and encryption
  - Secure ciphertext storage

- **Nostr Integration**
  - Decentralized key management
  - Nostr keypair generation and handling
  - Privacy-preserving identity foundation

- **Multi-Factor Support**
  - Flexible factor management
  - Enhanced security for critical secrets
  - Multiple unlock mechanisms

- **Developer Integration**
  - Programmatic API access
  - File-based and interactive input modes
  - Structured JSON storage
  - Comprehensive error handling

## 🛠 Installation

### Prerequisites

- Node.js >= 18.0.0
- npm or yarn package manager

### Install from npm

```bash
npm install -g ncryptvault-cli
```

### Build from source

```bash
git clone https://github.com/your-org/ncryptvault.git
cd ncryptvault/apps/ncv-cli
npm install
npm run build
npm link
```

### Verify Installation

```bash
ncv --version
# ncryptvault/0.1.0 darwin-arm64 node-v18.17.0
```

## 🚀 Quick Start

This quick start demonstrates how authentication and encryption flows work together in the CLI:

### 1. Initialize Vault

```bash
ncv init
```

Creates vault structure and generates Nostr keys.

### 2. Register User

```bash
ncv register --username alice --password mySecurePass123
```

Registers a user with OPAQUE authentication.

### 3. Authenticate

```bash
ncv login --username alice --password mySecurePass123
```

Creates an authenticated session.

### 4. Store Secrets

```bash
echo "my-api-key-12345" | ncv put --interactive
```

Stores secrets with client-side encryption.

### 5. Retrieve Secrets

```bash
ncv get abc123def456
```

Retrieves and decrypts secrets securely.

### 6. List Secrets

```bash
ncv list
```

Lists all stored secrets.

## 📖 Command Reference

The CLI provides commands for secure secret management:

### Authentication Commands

| Command | Description |
|---------|-------------|
| `ncv init` | Initialize vault and generate Nostr keys |
| `ncv register` | Create user account with OPAQUE |
| `ncv login` | Authenticate and create session |
| `ncv logout` | Clear current session |

### Secret Management Commands

| Command | Description |
|---------|-------------|
| `ncv put` | Store encrypted secret |
| `ncv get` | Retrieve and decrypt secret |
| `ncv list` | List stored secrets |
| `ncv delete` | Remove secret |

### Multi-Factor Commands

| Command | Description |
|---------|-------------|
| `ncv wrap` | Add unlock factor |
| `ncv drop` | Remove unlock factor |

## 🔒 Security Features

The CLI demonstrates enterprise-grade security features:

### OPAQUE Authentication

**Password-Authenticated Key Exchange (PAKE)** - Zero-knowledge authentication where:
- Passwords are never stored or transmitted in plaintext
- Server learns nothing about user passwords
- Forward secrecy protects against data breaches
- Phishing-resistant design prevents credential theft

### Client-Side Encryption

- **AES Encryption**: Military-grade symmetric encryption
- **PBKDF2 Key Derivation**: Unique salts per secret with configurable rounds
- **Local Processing**: All encryption/decryption happens client-side
- **Secure Storage**: Only ciphertext and metadata stored remotely

### Nostr-Based Identity

- **Decentralized Keys**: secp256k1 elliptic curve keypairs
- **Privacy-Preserving**: No centralized identity provider required
- **Standard Formats**: Support for hex and bech32 (nsec/npub) encoding
- **Local Storage**: Private keys remain on user's device

## 📜 License

[MIT](../../LICENSE) — free to use, fork, and extend.

## 🔗 Related Projects

- [NcryptVault](../../README.md) - Main project repository
- [Nostr Protocol](https://github.com/nostr-protocol/nips) - Decentralized identity foundation
- [OPAQUE](https://github.com/cfrg/draft-irtf-cfrg-opaque) - Password Authenticated Key Exchange