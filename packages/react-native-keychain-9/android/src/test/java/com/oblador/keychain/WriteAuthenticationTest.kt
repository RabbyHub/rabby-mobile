package com.rabbywallet.keychain9

import android.security.keystore.UserNotAuthenticatedException
import androidx.biometric.BiometricPrompt
import com.rabbywallet.keychain9.exceptions.CryptoFailedException
import com.rabbywallet.keychain9.resultHandler.CryptoContext
import com.rabbywallet.keychain9.resultHandler.CryptoOperation
import com.rabbywallet.keychain9.resultHandler.ResultHandlerNonInteractive
import java.security.ProviderException
import javax.crypto.AEADBadTagException
import javax.crypto.IllegalBlockSizeException
import javax.crypto.spec.SecretKeySpec
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class WriteAuthenticationTest {
  private val auth = WriteAuthentication()
  private val waits = mutableListOf<Long>()
  private val probes = mutableListOf<String>()
  private val expired = UserNotAuthenticatedException()
  private val wrapped = CryptoFailedException("Wrapped error", expired)

  private suspend fun <T> retry(error: Exception, operation: () -> T): T =
    auth.retry(error, age = {
      probes.add(it)
      if (probes.size == 1) -1 else 120
    }, now = { 1017L }, wait = { waits.add(it) }, operation = operation)

  private fun assertNoRetry(error: Exception) {
    assertSame(error, assertThrows(Exception::class.java) {
      runBlocking { retry(error) { fail("unexpected retry") } }
    })
    assertTrue(waits.isEmpty())
    assertTrue(probes.isEmpty())
    assertNull(auth.report)
  }

  @Test fun onlyFreshAuthBoundEnrollmentCanRetry() {
    assertNotNull(newEnrollmentAuthentication(true, null))
    assertNull(newEnrollmentAuthentication(false, null))
    val primary = KeySlot("service")
    for (previous in listOf(primary, primary.other())) {
      assertNull(newEnrollmentAuthentication(true, previous))
      assertNull(newEnrollmentAuthentication(false, previous))
    }
  }

  @Test fun neverRetriesWithoutASuccessfulPrompt() {
    assertNoRetry(expired)
    assertNoRetry(wrapped)
    assertNoRetry(CryptoFailedException("code: 13, msg: Cancel"))
    assertNoRetry(CryptoFailedException("msg: BIOMETRIC_PROMPT_TIMED_OUT"))
  }

  @Test fun ignoresLookalikesAndPreservesExistingHardwareFailurePolicy() {
    auth.succeeded(BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC, 1000)
    assertNoRetry(CryptoFailedException("UserNotAuthenticatedException: User not authenticated"))
    assertNoRetry(AEADBadTagException())
    assertNoRetry(IllegalBlockSizeException("internal Keystore code: -26"))
    assertNoRetry(ProviderException(expired))
    assertNoRetry(CancellationException())
  }

  @Test fun wrappedEncryptionFailureGetsOneAttemptAndKeepsTheFirstStage() {
    auth.succeeded(BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC, 1000)
    auth.stage = "encrypt_second"
    val result = runBlocking {
      retry(wrapped) {
        auth.stage = "verify_second"
        "verified"
      }
    }
    assertEquals("verified", result)
    assertEquals(AuthRetryReport("encrypt_second", "biometric", 17, -1, 120), auth.report)
    assertSame(expired, assertThrows(Exception::class.java) {
      runBlocking { retry(expired) { fail("second retry") } }
    })
    assertEquals(listOf(200L), waits)
    assertEquals(listOf("biometric", "biometric"), probes)
  }

  @Test fun directVerificationFailureRecoversEvenWhenBothProbesThrow() {
    auth.succeeded(BiometricPrompt.AUTHENTICATION_RESULT_TYPE_DEVICE_CREDENTIAL, 1000)
    auth.stage = "verify_first"
    val result = runBlocking {
      auth.retry(expired, age = { throw SecurityException() },
        now = { 1040L }, wait = { waits.add(it) }) { "verified" }
    }
    assertEquals("verified", result)
    assertEquals(listOf(200L), waits)
    assertEquals(AuthRetryReport("verify_first", "credential", 40, -2, -2), auth.report)
  }

  @Test fun aFailedRetryDiscardsOnlyTheCandidateAndCannotProvisionOrPromptAgain() {
    val candidate = KeySlot("service")
    val removed = mutableListOf<KeySlot>()
    val attempts = mutableListOf<KeyTarget>()
    val thrown = assertThrows(CryptoFailedException::class.java) {
      runBlocking {
        replaceCredential(candidate.service, null, { removed.add(it) }) {
          verifiedAuthBoundWrite(true, attempt = { target ->
            attempts.add(target)
            auth.succeeded(BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC, 1000)
            retry<Unit>(wrapped) { throw StrongBoxVerificationFailure(AEADBadTagException()) }
          }, commit = { fail("must not commit an unverified pair") })
        }
      }
    }
    assertSame(wrapped, thrown)
    assertEquals(listOf(200L), waits)
    assertEquals(listOf(KeyTarget.STRONGBOX), attempts)
    assertEquals(listOf(candidate), removed)
    assertEquals(AuthRetryReport("encrypt_first", "biometric", 17, -1, 120), auth.report)
  }

  @Test fun cancellationDuringTheWaitDoesNotWrite() {
    auth.succeeded(BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC, 1000)
    assertThrows(CancellationException::class.java) {
      runBlocking {
        auth.retry(expired, age = { -1 }, now = { 1020L }, wait = { throw CancellationException() }) {
          fail("must not continue a cancelled write")
        }
      }
    }
  }

  @Test fun skipsTheWaitWhenTheWindowIsAlreadyTooShort() {
    auth.succeeded(BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC, 1000)
    assertSame(expired, assertThrows(Exception::class.java) {
      runBlocking {
        auth.retry(expired, age = { 4850 }, now = { 5850L }, wait = { fail("no time left") }) {
          fail("must not retry")
        }
      }
    })
    assertEquals(AuthRetryReport("encrypt_first", "biometric", 4850, 4850, -2, true), auth.report)
  }

  @Test fun aLaterDeviceUnlockCannotResumeAnExpiredRetry() {
    var clock = 1020L
    auth.succeeded(BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC, 1000)
    assertSame(wrapped, assertThrows(Exception::class.java) {
      runBlocking {
        auth.retry(wrapped, age = { 10 }, now = { clock }, wait = { clock += 10_000L }) {
          fail("must not resume outside the original window")
        }
      }
    })
    assertTrue(auth.report!!.skippedExpired)
  }

  @Test fun onlyTheRecoveredSetupCheckFailsClosedWhenItWouldNeedAnotherPrompt() {
    val aes = KeychainModule.KnownCiphers.AES_GCM
    val normal = ResultHandlerNonInteractive()
    for (reuse in listOf(true, false)) {
      assertSame(normal, readHandler(false, reuse, aes) { normal })
    }
    assertThrows(CryptoFailedException::class.java) { readHandler(true, false, aes) { normal } }
    assertThrows(CryptoFailedException::class.java) {
      readHandler(true, true, KeychainModule.KnownCiphers.AES_GCM_NO_AUTH) { normal }
    }
    val handler = readHandler(true, true, aes) { error("no interactive handler") }
    handler.askAccessPermissions(CryptoContext(
      "test", SecretKeySpec(ByteArray(32), "AES"), byteArrayOf(), byteArrayOf(), CryptoOperation.DECRYPT
    ))
    assertNull(handler.decryptionResult)
    assertTrue(handler.error is CryptoFailedException)
  }
}
