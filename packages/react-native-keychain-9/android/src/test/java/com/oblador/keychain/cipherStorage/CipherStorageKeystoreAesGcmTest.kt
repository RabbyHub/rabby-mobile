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
}
