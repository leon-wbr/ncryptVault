import { NDKPrivateKeySigner } from "@nostr-dev-kit/ndk";

// This service is only used for demonstrational purposes.
// In theory, all key management and storage could be handled securely within the vault.

/**
 * Service for handling Nostr key generation and encoding.
 *
 * Provides methods to generate Nostr key pairs and convert between hex and NIP-19 formats (nsec, npub).
 */
export class NostrService {
  /**
   * Generates a new private and public key pair in hex format.
   */
  generateKeys(): { privateKey: string; publicKey: string } {
    const signer = NDKPrivateKeySigner.generate();
    return {
      privateKey: signer.privateKey,
      publicKey: signer.pubkey,
    };
  }

  /**
   * Converts a hex private key to nsec format.
   */
  getNsec(privateKeyHex: string): string {
    const signer = new NDKPrivateKeySigner(privateKeyHex);
    return signer.nsec;
  }

  /**
   * Converts a hex public key to npub format.
   */
  getNpub(publicKeyHex: string): string {
    const signer = new NDKPrivateKeySigner(publicKeyHex);
    return signer.npub;
  }
}
