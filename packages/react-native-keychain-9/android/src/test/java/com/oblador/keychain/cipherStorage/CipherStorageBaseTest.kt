package com.rabbywallet.keychain9.cipherStorage

import android.security.keystore.KeyProperties
import org.junit.Assert.assertEquals
import org.junit.Test

class CipherStorageBaseTest {
  @Test
  fun describesTheExactKeyLocationOnApi31AndLater() {
    assertEquals(
      "strongbox",
      CipherStorageBase.describeKeyLocation(31, KeyProperties.SECURITY_LEVEL_STRONGBOX, true)
    )
    assertEquals(
      "tee",
      CipherStorageBase.describeKeyLocation(
        31,
        KeyProperties.SECURITY_LEVEL_TRUSTED_ENVIRONMENT,
        true
      )
    )
    assertEquals(
      "software",
      CipherStorageBase.describeKeyLocation(31, KeyProperties.SECURITY_LEVEL_SOFTWARE, false)
    )
    assertEquals(
      "secure-unknown",
      CipherStorageBase.describeKeyLocation(31, KeyProperties.SECURITY_LEVEL_UNKNOWN_SECURE, true)
    )
    assertEquals(
      "unknown",
      CipherStorageBase.describeKeyLocation(31, KeyProperties.SECURITY_LEVEL_UNKNOWN, null)
    )
  }

  @Test
  fun onlyTellsHardwareFromSoftwareBeforeApi31() {
    assertEquals(
      "hardware",
      CipherStorageBase.describeKeyLocation(30, KeyProperties.SECURITY_LEVEL_STRONGBOX, true)
    )
    assertEquals("software", CipherStorageBase.describeKeyLocation(29, null, false))
    assertEquals("unknown", CipherStorageBase.describeKeyLocation(29, null, null))
  }
}
