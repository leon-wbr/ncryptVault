import { randomBytes } from "crypto";
import { bech32m } from "@scure/base";
import { CryptoError, CryptoErrorCode, DEKPayload, KeyEncryptionKey } from "./types";
import { ScryptProvider } from "./kdf/scrypt";
import { XChaCha20Poly1305Provider } from "./aead/xchacha20-poly1305";

export class PayloadSerializer {
  private static readonly HRP = "ncryptsec";
  private static readonly VERSION = 0x02;
  private static readonly LOG_N = 16; // 2^16 = 65536
  private static readonly SALT_LENGTH = 16;
  private static readonly NONCE_LENGTH = 24;
  private static readonly KEY_SECURITY_BYTE = 0x02;

  private readonly scryptProvider = new ScryptProvider();
  private readonly aeadProvider = new XChaCha20Poly1305Provider();

  /**
   * Serialize a 32-byte private key to NIP-49 Bech32-encoded string
   */
  async serialize(password: string, privateKey: Uint8Array): Promise<`${string}1${string}`> {
    // if (privateKey.length !== 32) {
    //   throw new CryptoError(
    //     "Private key must be 32 bytes",
    //     CryptoErrorCode.INVALID_PARAMS,
    //     privateKey.byteLength
    //   );
    // }

    try {
      // NFKC normalize password
      const normalizedPassword = password.normalize('NFKC');

      // Generate random salt (16 bytes)
      const salt = randomBytes(PayloadSerializer.SALT_LENGTH);

      // Derive symmetric key using scrypt
      const key = await this.scryptProvider.deriveKey(
        new TextEncoder().encode(normalizedPassword),
        salt,
        { N: 2 ** PayloadSerializer.LOG_N, r: 8, p: 1, dkLen: 32 }
      );

      // Generate random nonce (24 bytes)
      const nonce = randomBytes(PayloadSerializer.NONCE_LENGTH);

      // Associated data: key security byte
      const associatedData = new Uint8Array([
        PayloadSerializer.KEY_SECURITY_BYTE,
      ]);

      // Encrypt private key
      const ciphertext = await this.aeadProvider.encrypt(
        privateKey,
        key,
        nonce,
        associatedData
      );

      // Build payload components
      const version = Uint8Array.of(PayloadSerializer.VERSION);
      const logN = Uint8Array.of(PayloadSerializer.LOG_N);

      const payload = new Uint8Array(
        version.length +
          logN.length +
          salt.length +
          nonce.length +
          associatedData.length +
          ciphertext.length
      );

      let offset = 0;
      payload.set(version, offset);
      offset += version.length;
      payload.set(logN, offset);
      offset += logN.length;
      payload.set(salt, offset);
      offset += salt.length;
      payload.set(nonce, offset);
      offset += nonce.length;
      payload.set(associatedData, offset);
      offset += associatedData.length;
      payload.set(ciphertext, offset);
      offset += ciphertext.length;

      // Bech32m encode
      return bech32m.encode(PayloadSerializer.HRP, bech32m.toWords(payload), false);
    } catch (error) {
      if (error instanceof CryptoError) {
        throw error;
      }
      throw new CryptoError(
        "Failed to serialize private key",
        CryptoErrorCode.ENCODING_ERROR,
        error
      );
    }
  }

  /**
   * Deserialize a NIP-49 Bech32-encoded string to 32-byte private key
   */
  async deserialize(encoded: `${string}1${string}`, password: string): Promise<Uint8Array> {
    try {
      // Bech32m decode
      const decoded = bech32m.decode(encoded, false);
      if (!decoded) {
        throw new CryptoError(
          "Invalid bech32m encoding",
          CryptoErrorCode.ENCODING_ERROR
        );
      }
      const { prefix, words } = decoded;
      if (prefix !== PayloadSerializer.HRP) {
        throw new CryptoError("Invalid prefix", CryptoErrorCode.ENCODING_ERROR);
      }

      const payload = new Uint8Array(bech32m.fromWords(words));

      // Extract components
      let offset = 0;

      const version = payload[offset++];
      if (version !== PayloadSerializer.VERSION) {
        throw new CryptoError(
          `Unsupported version: ${version}`,
          CryptoErrorCode.ENCODING_ERROR
        );
      }

      const log_n = payload[offset++];
      if (log_n === undefined) {
        throw new CryptoError(
          "Invalid payload: missing log_n",
          CryptoErrorCode.ENCODING_ERROR
        );
      }
      const salt = payload.subarray(
        offset,
        offset + PayloadSerializer.SALT_LENGTH
      );
      offset += PayloadSerializer.SALT_LENGTH;
      const nonce = payload.subarray(
        offset,
        offset + PayloadSerializer.NONCE_LENGTH
      );
      offset += PayloadSerializer.NONCE_LENGTH;
      const associatedData = payload.subarray(offset, offset + 1);
      offset += 1;
      const ciphertext = payload.subarray(offset);

      // NFKC normalize password
      const normalizedPassword = password.normalize('NFKC');

      // Derive symmetric key using scrypt
      const key = await this.scryptProvider.deriveKey(
        new TextEncoder().encode(normalizedPassword),
        salt,
        { N: 2 ** log_n, r: 8, p: 1, dkLen: 32 }
      );

      // Decrypt private key
      const privateKey = await this.aeadProvider.decrypt(
        ciphertext,
        key,
        nonce,
        associatedData
      );

      // if (privateKey.length !== 32) {
      //   throw new CryptoError(
      //     "Decrypted private key must be 32 bytes",
      //     CryptoErrorCode.DECRYPTION_FAILED
      //   );
      // }

      return privateKey;
    } catch (error) {
      if (error instanceof CryptoError) {
        throw error;
      }
      throw new CryptoError(
        "Failed to deserialize private key",
        CryptoErrorCode.ENCODING_ERROR,
        error
      );
    }
  }

  /**
   * Serialize a DEK payload for storage
   */
  async serializeDEKPayload(payload: DEKPayload, password: string): Promise<`${string}1${string}`> {
    try {
      // Create a JSON representation of the payload
      const payloadObj = {
        version: payload.version,
        encryptedData: Array.from(payload.encryptedData),
        nonce: Array.from(payload.nonce),
        keks: payload.keks.map(kek => ({
          id: kek.id,
          factorType: kek.factorType,
          factorId: kek.factorId,
          encryptedDEK: Array.from(kek.encryptedDEK),
          kdfAlgorithm: kek.kdfAlgorithm,
          kdfParams: kek.kdfParams,
          salt: Array.from(kek.salt),
          createdAt: kek.createdAt,
        })),
        createdAt: payload.createdAt,
      };

      // Serialize to JSON and then encrypt for storage
      const jsonString = JSON.stringify(payloadObj);
      return await this.serialize(password, Buffer.from(jsonString, 'utf8'));
    } catch (error) {
      if (error instanceof CryptoError) {
        throw error;
      }
      throw new CryptoError(
        "Failed to serialize DEK payload",
        CryptoErrorCode.ENCODING_ERROR,
        error
      );
    }
  }

  /**
   * Deserialize a DEK payload from storage
   */
  async deserializeDEKPayload(serializedPayload: `${string}1${string}`, password: string): Promise<DEKPayload> {
    try {
      // Decrypt the payload
      const jsonBytes = await this.deserialize(serializedPayload, password);
      const payloadObj = JSON.parse(new TextDecoder().decode(jsonBytes));

      // Reconstruct the DEK payload
      const payload: DEKPayload = {
        version: payloadObj.version,
        encryptedData: new Uint8Array(payloadObj.encryptedData),
        nonce: new Uint8Array(payloadObj.nonce),
        keks: payloadObj.keks.map((kekObj: any) => ({
          id: kekObj.id,
          factorType: kekObj.factorType,
          factorId: kekObj.factorId,
          encryptedDEK: new Uint8Array(kekObj.encryptedDEK),
          kdfAlgorithm: kekObj.kdfAlgorithm,
          kdfParams: kekObj.kdfParams,
          salt: new Uint8Array(kekObj.salt),
          createdAt: kekObj.createdAt,
        })),
        createdAt: payloadObj.createdAt,
      };

      return payload;
    } catch (error) {
      if (error instanceof CryptoError) {
        throw error;
      }
      throw new CryptoError(
        "Failed to deserialize DEK payload",
        CryptoErrorCode.ENCODING_ERROR,
        error
      );
    }
  }
}
