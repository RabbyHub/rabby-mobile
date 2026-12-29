package com.rabbywallet.keychain9

import android.security.KeyStoreException
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.UserNotAuthenticatedException
import androidx.biometric.BiometricPrompt
import com.rabbywallet.keychain9.exceptions.CryptoFailedException
import java.security.InvalidKeyException
import java.security.ProviderException
import javax.crypto.AEADBadTagException
import javax.crypto.IllegalBlockSizeException
import javax.crypto.spec.SecretKeySpec
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class ReadAuthenticationTest {
  private val auth = ReadAuthentication()
  private val key = SecretKeySpec(ByteArray(32), "AES")
  private val strongBox = ReadKey(key, "strongbox", 5)
  private val tee = ReadKey(key, "tee", 5)
  private val noAuth = ReadKey(key, "strongbox", null)
  private val denied = CryptoFailedException("wrapped", ProviderException(UserNotAuthenticatedException()))
  private val badTag = CryptoFailedException("wrapped", AEADBadTagException())

  private fun prompt() {
    auth.succeeded(BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC, 1000L)
    auth.failedAt = 1013L
  }

  private fun assertNoRetry(error: Exception, live: ReadKey? = strongBox) {
    assertSame(error, assertThrows(Exception::class.java) {
      runBlocking {
        auth.retry(error, reload = { live }, now = { 1014L }, wait = { fail("unexpected delay") }) {
          fail("unexpected decryption")
        }
      }
    })
    assertNull(auth.report)
  }

  @Test fun classifiesPublicAndroidCodesAndExactKeyMintCodes() {
    assertEquals(KeychainFailure.AUTH_REQUIRED,
      keystoreFailure(KeyStoreException.ERROR_USER_AUTHENTICATION_REQUIRED, null, false))
    assertEquals(KeychainFailure.UNSUPPORTED,
      keystoreFailure(KeyStoreException.ERROR_UNIMPLEMENTED, null, false))
    assertEquals(KeychainFailure.UNSUPPORTED,
      keystoreFailure(null, "internal Keystore code: -100 message: unsupported", false))
    assertNull(keystoreFailure(null, "internal Keystore code: -1000 message: other", false))
    assertEquals(KeychainFailure.VERIFICATION_FAILED,
      keystoreFailure(null, "internal Keystore code: -30 message: failed", false))
    assertEquals(KeychainFailure.AUTH_REQUIRED,
      keystoreFailure(null, "internal Keystore code: -26 message: failed", false))
    assertEquals(KeychainFailure.TRANSIENT, keystoreFailure(null, null, true))
  }

  @Test fun neverInfersAuthorizationFromTextOrGenericInvalidKeys() {
    prompt()
    assertNoRetry(InvalidKeyException("User not authenticated"))
    assertNoRetry(IllegalBlockSizeException("internal Keystore code: -100 message: unsupported"))
    assertNoRetry(CryptoFailedException("code: 13, msg: Cancel"))
    assertNoRetry(CancellationException())
    val invalid = CryptoFailedException("wrapped", KeyPermanentlyInvalidatedException())
    assertEquals(KeychainFailure.PERMANENTLY_INVALIDATED, keychainFailure(invalid))
    assertNoRetry(invalid)
  }

  @Test fun explicitExpiryOrKeyLossCannotBeMisclassifiedByWrapperText() {
    for (code in listOf(
      KeyStoreException.ERROR_KEY_OPERATION_EXPIRED,
      KeyStoreException.ERROR_KEY_NOT_TEMPORALLY_VALID,
      KeyStoreException.ERROR_KEY_DOES_NOT_EXIST,
      KeyStoreException.ERROR_KEY_CORRUPTED
    )) {
      assertEquals(KeychainFailure.OTHER,
        keystoreFailure(code, "internal Keystore code: -26 message: rejected", true))
    }
    val cancelled = CancellationException().apply { initCause(denied) }
    assertEquals(KeychainFailure.OTHER, keychainFailure(cancelled))
    prompt()
    assertNoRetry(cancelled)
  }

  @Test fun missingPromptOrFailureCannotReloadAnyKey() {
    for (error in listOf(denied, badTag)) {
      assertSame(error, assertThrows(Exception::class.java) {
        runBlocking {
          auth.retry(error, reload = { error("unexpected key lookup") }) { fail("unexpected retry") }
        }
      })
    }
    auth.succeeded(BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC, 1000L)
    assertNoRetry(denied)
  }

  @Test fun aWrappedAuthDenialAfterThePromptRetriesOnlyOnce() {
    prompt()
    auth.stage = "decrypt_second"
    val waits = mutableListOf<Long>()
    val value = runBlocking {
      auth.retry(denied, reload = { tee }, now = { 1015L }, wait = { waits.add(it) }) {
        assertSame(key, it)
        "both fields verified"
      }
    }
    assertEquals("both fields verified", value)
    assertEquals(listOf(200L), waits)
    assertEquals(ReadRetryReport(KeychainFailure.AUTH_REQUIRED,
      "decrypt_second", "biometric", 13, "tee"), auth.report)
    assertSame(denied, assertThrows(Exception::class.java) {
      runBlocking { auth.retry(denied, reload = { tee }) { fail("second retry") } }
    })
  }

  @Test fun existingStrongBoxReadRequiresTheSamePolicyAndKnownLocation() {
    prompt()
    assertNoRetry(denied, null)
    assertNoRetry(denied, noAuth)
    assertNoRetry(denied, ReadKey(key, "strongbox", 0))
    assertNoRetry(badTag, tee)
    assertNoRetry(badTag, ReadKey(key, "hardware", 5))
    val value = runBlocking {
      auth.retry(badTag, reload = { strongBox }, now = { 1014L }, wait = { fail() }) { true }
    }
    assertTrue(value)
    assertEquals(ReadRetryReport(KeychainFailure.VERIFICATION_FAILED,
      "decrypt_first", "biometric", 13, "strongbox"), auth.report)
  }

  @Test fun noAuthStrongBoxHasNoTimingOrPromptAndNeverRetriesAuthorization() {
    auth.startedWithoutAuth()
    assertNoRetry(denied, noAuth)
    assertNoRetry(badTag, strongBox)
    assertNoRetry(badTag, ReadKey(key, "tee", null))
    val value = runBlocking {
      auth.retry(badTag, reload = { noAuth }, now = { error("no callback") }, wait = { fail() }) { true }
    }
    assertTrue(value)
    assertEquals(ReadRetryReport(KeychainFailure.VERIFICATION_FAILED,
      "decrypt_first", "none", null, "strongbox"), auth.report)
  }

  @Test fun bothTheShorterKeyValidityAndTheFiveSecondLimitAreEnforced() {
    for ((seconds, clock) in listOf(1 to 1800L, 30 to 5800L)) {
      val read = ReadAuthentication()
      read.succeeded(BiometricPrompt.AUTHENTICATION_RESULT_TYPE_DEVICE_CREDENTIAL, 1000L)
      read.failedAt = clock
      assertSame(denied, assertThrows(Exception::class.java) {
        runBlocking {
          read.retry(denied, reload = { ReadKey(key, "tee", seconds) },
            now = { clock }, wait = { fail("window too short") }) { fail("expired") }
        }
      })
      assertTrue(read.report!!.skippedExpired)
      assertEquals("credential", read.report!!.authenticator)
    }
  }

  @Test fun suspensionCannotResumeAnExpiredOrCancelledRead() {
    prompt()
    var clock = 1015L
    assertThrows(CancellationException::class.java) {
      runBlocking {
        auth.retry(denied, reload = { tee }, now = { clock },
          wait = { throw CancellationException() }) { fail("cancelled") }
      }
    }
    assertNull(auth.report)
    assertSame(denied, assertThrows(Exception::class.java) {
      runBlocking {
        auth.retry(denied, reload = { tee }, now = { clock },
          wait = { clock += 6000L }) { fail("expired") }
      }
    })
    assertTrue(auth.report!!.skippedExpired)
  }

  @Test fun keepsOriginalFingerprintButReportsTheSecondFailureAccurately() {
    prompt()
    assertSame(denied, assertThrows(Exception::class.java) {
      runBlocking {
        auth.retry(denied, reload = { strongBox }, now = { 1015L }, wait = {}) {
          throw badTag
        }
      }
    })
    assertEquals(ReadRetryReport(KeychainFailure.AUTH_REQUIRED, "decrypt_first",
      "biometric", 13, "strongbox", retryFailure = "verification_failed"), auth.report)
  }
}
