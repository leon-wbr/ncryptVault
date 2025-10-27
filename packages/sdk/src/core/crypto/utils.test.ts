import { normalizePassword, validatePassword } from './utils';

describe('normalizePassword', () => {
  it('should normalize password to NFKC form', () => {
    // Test with characters that have different representations
    const password = 'café'; // e with acute accent
    const normalized = normalizePassword(password);

    expect(normalized).toBeInstanceOf(Uint8Array);
    expect(normalized.length).toBeGreaterThan(0);

    // Convert back to string to verify normalization
    const normalizedString = new TextDecoder().decode(normalized);
    expect(normalizedString).toBe('café'); // Should be the same in NFKC
  });

  it('should handle empty string', () => {
    const normalized = normalizePassword('');
    expect(normalized).toBeInstanceOf(Uint8Array);
    expect(normalized.length).toBe(0);
  });

  it('should handle ASCII passwords', () => {
    const password = 'simplepassword123';
    const normalized = normalizePassword(password);

    expect(normalized).toBeInstanceOf(Uint8Array);
    const normalizedString = new TextDecoder().decode(normalized);
    expect(normalizedString).toBe(password);
  });

  it('should handle Unicode characters', () => {
    const password = 'пароль123'; // Cyrillic characters
    const normalized = normalizePassword(password);

    expect(normalized).toBeInstanceOf(Uint8Array);
    const normalizedString = new TextDecoder().decode(normalized);
    expect(normalizedString).toBe(password);
  });

  it('should handle special characters', () => {
    const password = 'p@ssw0rd!#$%^&*()';
    const normalized = normalizePassword(password);

    expect(normalized).toBeInstanceOf(Uint8Array);
    const normalizedString = new TextDecoder().decode(normalized);
    expect(normalizedString).toBe(password);
  });

  it('should handle long passwords', () => {
    const longPassword = 'a'.repeat(1000);
    const normalized = normalizePassword(longPassword);

    expect(normalized).toBeInstanceOf(Uint8Array);
    expect(normalized.length).toBe(1000);
    const normalizedString = new TextDecoder().decode(normalized);
    expect(normalizedString).toBe(longPassword);
  });

  it('should handle passwords with combining characters', () => {
    // Test with combining characters that should be normalized
    const password = 'e\u0301'; // e + combining acute accent
    const normalized = normalizePassword(password);

    expect(normalized).toBeInstanceOf(Uint8Array);
    const normalizedString = new TextDecoder().decode(normalized);
    expect(normalizedString).toBe('é'); // Should be normalized to single character
  });

  it('should return consistent results for equivalent strings', () => {
    const password1 = 'café';
    const password2 = 'caf\u00e9'; // Same character but different encoding

    const normalized1 = normalizePassword(password1);
    const normalized2 = normalizePassword(password2);

    expect(normalized1).toEqual(normalized2);
  });
});

describe('validatePassword', () => {
  it('should return true for non-empty passwords', () => {
    expect(validatePassword('password')).toBe(true);
    expect(validatePassword('a')).toBe(true);
    expect(validatePassword('123')).toBe(true);
    expect(validatePassword('p@ssw0rd!')).toBe(true);
  });

  it('should return false for empty passwords', () => {
    expect(validatePassword('')).toBe(false);
  });

  it('should return false for passwords that become empty after normalization', () => {
    // This is unlikely in practice, but testing the edge case
    const originalNormalize = String.prototype.normalize;
    String.prototype.normalize = jest.fn().mockReturnValue('');

    expect(validatePassword('test')).toBe(false);

    // Restore original method
    String.prototype.normalize = originalNormalize;
  });

  it('should handle Unicode passwords', () => {
    expect(validatePassword('пароль')).toBe(true);
    expect(validatePassword('café')).toBe(true);
    expect(validatePassword('🔐')).toBe(true);
  });

  it('should handle passwords with only whitespace after normalization', () => {
    // Mock normalize to return only whitespace
    const originalNormalize = String.prototype.normalize;
    String.prototype.normalize = jest.fn().mockReturnValue('   ');

    expect(validatePassword('test')).toBe(true); // Whitespace is not empty

    // Restore original method
    String.prototype.normalize = originalNormalize;
  });

  it('should handle passwords with control characters', () => {
    expect(validatePassword('password\n')).toBe(true);
    expect(validatePassword('\tpassword')).toBe(true);
    expect(validatePassword('password\r\n')).toBe(true);
  });

  it('should handle very long passwords', () => {
    const longPassword = 'a'.repeat(10000);
    expect(validatePassword(longPassword)).toBe(true);
  });

  it('should handle passwords with null bytes', () => {
    const passwordWithNull = 'pass\u0000word';
    expect(validatePassword(passwordWithNull)).toBe(true);
  });
});

describe('integration between normalizePassword and validatePassword', () => {
  it('should validate normalized passwords correctly', () => {
    const testCases = [
      { input: 'password', expected: true },
      { input: '', expected: false },
      { input: 'café', expected: true },
      { input: 'a', expected: true },
      { input: '123456', expected: true },
      { input: 'p@ssw0rd!', expected: true },
    ];

    for (const { input, expected } of testCases) {
      const normalized = normalizePassword(input);
      const isValid = validatePassword(input);
      expect(isValid).toBe(expected);

      // Ensure normalized length matches validation
      expect(normalized.length > 0).toBe(expected);
    }
  });

  it('should handle edge cases consistently', () => {
    // Test with a password that might have issues
    const edgeCases = [
      'normal',
      'with spaces',
      'with\ttabs',
      'with\nnewlines',
      'café',
      'русский',
      'emoji🔐',
      'combining\u0301e\u0301', // Multiple combining characters
    ];

    for (const password of edgeCases) {
      const normalized = normalizePassword(password);
      const isValid = validatePassword(password);

      // All these should be valid as they contain characters
      expect(isValid).toBe(true);
      expect(normalized.length).toBeGreaterThan(0);
    }
  });
});