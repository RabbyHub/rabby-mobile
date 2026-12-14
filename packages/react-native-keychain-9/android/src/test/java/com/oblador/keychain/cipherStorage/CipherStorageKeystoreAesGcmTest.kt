package com.rabbywallet.keychain9.cipherStorage

import android.security.keystore.KeyProperties
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CipherStorageKeystoreAesGcmTest {
  private val strongBiometricOnly = KeyProperties.AUTH_BIOMETRIC_STRONG

  @Test
  fun authBoundKeyAcceptsStrongBiometricsAndDeviceCredential() {
    assertEquals(
      KeyProperties.AUTH_BIOMETRIC_STRONG or KeyProperties.AUTH_DEVICE_CREDENTIAL,
      CipherStorageKeystoreAesGcm.AUTH_BOUND_KEY_AUTHENTICATORS
    )
  }

  @Test
  fun replacesAuthBoundKeyCreatedForStrongBiometricsOnly() {
    assertTrue(
      CipherStorageKeystoreAesGcm.hasOutdatedAuthenticators(
        requiresBiometricAuth = true,
        apiLevel = 31,
        keyAuthenticators = strongBiometricOnly
      )
    )
  }

  @Test
  fun keepsAuthBoundKeyWithCurrentAuthenticators() {
    assertFalse(
      CipherStorageKeystoreAesGcm.hasOutdatedAuthenticators(
        requiresBiometricAuth = true,
        apiLevel = 31,
        keyAuthenticators = CipherStorageKeystoreAesGcm.AUTH_BOUND_KEY_AUTHENTICATORS
      )
    )
  }

  @Test
  fun neverReplacesUnauthenticatedKeys() {
    assertFalse(
      CipherStorageKeystoreAesGcm.hasOutdatedAuthenticators(
        requiresBiometricAuth = false,
        apiLevel = 31,
        keyAuthenticators = strongBiometricOnly
      )
    )
  }

  @Test
  fun keepsKeyWhenAuthenticatorsAreUnknown() {
    assertFalse(
      CipherStorageKeystoreAesGcm.hasOutdatedAuthenticators(
        requiresBiometricAuth = true,
        apiLevel = 31,
        keyAuthenticators = null
      )
    )
    assertFalse(
      CipherStorageKeystoreAesGcm.hasOutdatedAuthenticators(
        requiresBiometricAuth = true,
        apiLevel = 29,
        keyAuthenticators = strongBiometricOnly
      )
    )
  }

  @Test
  fun readsOfStrongBiometricOnlyKeysOfferBiometricsAlone() {
    assertTrue(
      CipherStorageKeystoreAesGcm.rejectsDeviceCredential(
        requiresBiometricAuth = true,
        apiLevel = 31,
        keyAuthenticators = strongBiometricOnly
      )
    )
  }

  @Test
  fun readsOfCurrentKeysOfferTheDeviceCredential() {
    assertFalse(
      CipherStorageKeystoreAesGcm.rejectsDeviceCredential(
        requiresBiometricAuth = true,
        apiLevel = 31,
        keyAuthenticators = CipherStorageKeystoreAesGcm.AUTH_BOUND_KEY_AUTHENTICATORS
      )
    )
    assertFalse(
      CipherStorageKeystoreAesGcm.rejectsDeviceCredential(
        requiresBiometricAuth = true,
        apiLevel = 29,
        keyAuthenticators = strongBiometricOnly
      )
    )
    assertFalse(
      CipherStorageKeystoreAesGcm.rejectsDeviceCredential(
        requiresBiometricAuth = true,
        apiLevel = 31,
        keyAuthenticators = null
      )
    )
  }

  @Test
  fun authBoundKeysAreNeverGeneratedInStrongBox() {
    assertFalse(CipherStorageKeystoreAesGcm.allowsStrongBox(requiresBiometricAuth = true))
    assertTrue(CipherStorageKeystoreAesGcm.allowsStrongBox(requiresBiometricAuth = false))
  }

  @Test
  fun replacesAuthBoundKeyInStrongBox() {
    assertTrue(
      CipherStorageKeystoreAesGcm.shouldReplaceKeyBeforeWrite(
        requiresBiometricAuth = true,
        apiLevel = 31,
        keyAuthenticators = CipherStorageKeystoreAesGcm.AUTH_BOUND_KEY_AUTHENTICATORS,
        keySecurityLevel = KeyProperties.SECURITY_LEVEL_STRONGBOX
      )
    )
  }

  @Test
  fun keepsCurrentAuthBoundKeyInTheTee() {
    assertFalse(
      CipherStorageKeystoreAesGcm.shouldReplaceKeyBeforeWrite(
        requiresBiometricAuth = true,
        apiLevel = 31,
        keyAuthenticators = CipherStorageKeystoreAesGcm.AUTH_BOUND_KEY_AUTHENTICATORS,
        keySecurityLevel = KeyProperties.SECURITY_LEVEL_TRUSTED_ENVIRONMENT
      )
    )
  }

  @Test
  fun replacesTeeKeyWithOutdatedAuthenticators() {
    assertTrue(
      CipherStorageKeystoreAesGcm.shouldReplaceKeyBeforeWrite(
        requiresBiometricAuth = true,
        apiLevel = 31,
        keyAuthenticators = strongBiometricOnly,
        keySecurityLevel = KeyProperties.SECURITY_LEVEL_TRUSTED_ENVIRONMENT
      )
    )
  }

  @Test
  fun neverReplacesUnauthenticatedKeysInStrongBox() {
    assertFalse(
      CipherStorageKeystoreAesGcm.shouldReplaceKeyBeforeWrite(
        requiresBiometricAuth = false,
        apiLevel = 31,
        keyAuthenticators = 0,
        keySecurityLevel = KeyProperties.SECURITY_LEVEL_STRONGBOX
      )
    )
  }

  @Test
  fun keepsStrongBoxKeyWhenTheSecurityLevelIsUnreported() {
    assertFalse(
      CipherStorageKeystoreAesGcm.isAuthBoundStrongBoxKey(
        requiresBiometricAuth = true,
        apiLevel = 30,
        keySecurityLevel = KeyProperties.SECURITY_LEVEL_STRONGBOX
      )
    )
    assertFalse(
      CipherStorageKeystoreAesGcm.isAuthBoundStrongBoxKey(
        requiresBiometricAuth = true,
        apiLevel = 31,
        keySecurityLevel = null
      )
    )
  }
}
