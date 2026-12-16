package com.rabbywallet.keychain9.cipherStorage

import android.security.keystore.KeyProperties
import com.rabbywallet.keychain9.isVerificationFailure
import java.security.KeyStoreException
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.IllegalBlockSizeException
import javax.crypto.KeyGenerator
import javax.crypto.spec.GCMParameterSpec
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class CipherStorageBaseTest {
  @Test
  fun aRealDoFinalFailureKeepsItsCauseForTheCandidateCheck() {
    val key = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()
    val iv = ByteArray(12) { it.toByte() }
    val sealed =
      Cipher.getInstance("AES/GCM/NoPadding").run {
        init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(128, iv))
        doFinal("vault password".toByteArray())
      }
    sealed[sealed.lastIndex] = (sealed.last().toInt() xor 1).toByte()

    val failure =
      try {
        Cipher.getInstance("AES/GCM/NoPadding").run {
          init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, iv))
          doFinal(sealed)
        }
        fail("a tampered tag must not decrypt")
        return
      } catch (e: AEADBadTagException) {
        e
      }

    // Neither path hides a tag failure, and the writer counts it.
    assertFalse(CipherStorageBase.reportsDoFinalAsUserNotAuthenticated(failure, false))
    assertFalse(CipherStorageBase.reportsDoFinalAsUserNotAuthenticated(failure, true))
    assertTrue(isVerificationFailure(failure))
  }

  @Test
  fun onlyAndroidKeystoreRejectionsBecomeAnExpiredTokenAndNeverForTheCandidateCheck() {
    // JVM tests cannot build android.security.KeyStoreException, so the read
    // path's conversion itself needs a device. Text from any other exception
    // must not trigger it, and the candidate check never converts.
    val lookalike =
      IllegalBlockSizeException().apply {
        initCause(KeyStoreException("Key user not authenticated (internal Keystore code: -26 )"))
      }
    assertFalse(CipherStorageBase.reportsDoFinalAsUserNotAuthenticated(lookalike, false))
    assertFalse(CipherStorageBase.reportsDoFinalAsUserNotAuthenticated(lookalike, true))
  }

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
