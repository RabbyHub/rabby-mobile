import Aes from 'react-native-aes-crypto';
import { Platform } from 'react-native';
import RNEncryptor, { DERIVATION_OPTIONS_OWASP2023 } from './encryptor';

jest.mock('react-native-quick-crypto', () => {
  throw new Error('QuickCrypto native module unavailable');
});

it('loads QuickCrypto on demand and falls back when module evaluation fails', async () => {
  const platform = Platform.OS;
  Platform.OS = 'android';
  const salt = 'test-vector-salt';
  const password = 'test-only password 🔐';
  const ciphertext = JSON.stringify({
    cipher: 'AAAAAAAAAAAAAAAAAAAAAA==',
    iv: '00'.repeat(16),
    salt,
    kdf: DERIVATION_OPTIONS_OWASP2023,
  });
  jest.mocked(Aes.decrypt).mockResolvedValueOnce('true');

  try {
    await expect(new RNEncryptor().decrypt(password, ciphertext)).resolves.toBe(
      true,
    );
    expect(Aes.pbkdf2).toHaveBeenCalledWith(
      password,
      salt,
      600000,
      256,
      'sha256',
    );
  } finally {
    Platform.OS = platform;
  }
});
