package com.rabbywallet.keychain9

import android.content.Context
import android.hardware.biometrics.BiometricManager
import android.os.Build
import android.os.SystemClock
import android.security.keystore.UserNotAuthenticatedException
import androidx.biometric.BiometricPrompt
import com.rabbywallet.keychain9.exceptions.CryptoFailedException
import com.rabbywallet.keychain9.resultHandler.ResultHandler
import com.rabbywallet.keychain9.resultHandler.ResultHandlerNonInteractive
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay

internal const val AES_AUTH_WINDOW_SECONDS = 5
internal const val AUTH_WINDOW_MS = AES_AUTH_WINDOW_SECONDS * 1000L
internal const val AUTH_RETRY_DELAY_MS = 200L

internal fun authenticatorLabel(type: Int): String = when (type) {
  BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC -> "biometric"
  BiometricPrompt.AUTHENTICATION_RESULT_TYPE_DEVICE_CREDENTIAL -> "credential"
  else -> "unknown"
}

/** Only bounded intervals and fixed labels cross the bridge, never a token or a timestamp. */
internal data class AuthRetryReport(
  val stage: String,
  val authenticator: String,
  val callbackToFailureMs: Int,
  val authAgeMs: Int,
  val retryAuthAgeMs: Int,
  val skippedExpired: Boolean = false
)

// Never turn a failed migration or replacement into the retirement of a working key.
// Use the writer's snapshot under the module mutex, including legacy and partial entries.
internal fun newEnrollmentAuthentication(authBound: Boolean, previous: KeySlot?): WriteAuthentication? =
  if (authBound && previous == null) WriteAuthentication() else null

/** One instance per fresh enrollment candidate. The handler's result lock publishes the callback state. */
internal class WriteAuthentication {
  var keyLocation: String? = null
  var stage = "encrypt_first"
  private var succeededAt: Long? = null
  private var authenticator = "unknown"
  var report: AuthRetryReport? = null
    private set

  fun succeeded(type: Int, now: Long) {
    succeededAt = now
    authenticator = authenticatorLabel(type)
  }

  /**
   * Called on the writer coroutine, after the prompt has completed. The retry must include
   * verification but never provisioning, prompting or committing. On failure preserve the
   * original error so a secondary failure cannot cause a new StrongBox attempt or prompt.
   */
  suspend fun <T> retry(
    original: Exception,
    age: (String) -> Int,
    now: () -> Long = SystemClock::elapsedRealtime,
    wait: suspend (Long) -> Unit = { delay(it) },
    operation: () -> T
  ): T {
    val start = succeededAt ?: throw original
    // The handler wraps an encryption failure once. A verification init failure is direct.
    val cause = if (original is CryptoFailedException) original.cause else original
    if (report != null || cause !is UserNotAuthenticatedException) throw original

    val elapsed = (now() - start).coerceIn(0, 60_000).toInt()
    val firstAge = runCatching { age(authenticator) }.getOrDefault(UNAVAILABLE)
    // A suspended process must not resume this write in a later authentication session.
    // The time bound only restricts retries. Keystore still authorizes every cipher operation.
    val canWait = now() - start in 0L until (AUTH_WINDOW_MS - AUTH_RETRY_DELAY_MS)
    val secondAge = if (canWait) {
      wait(AUTH_RETRY_DELAY_MS)
      runCatching { age(authenticator) }.getOrDefault(UNAVAILABLE)
    } else UNAVAILABLE
    val expired = !canWait || now() - start !in 0L until AUTH_WINDOW_MS
    report = AuthRetryReport(stage, authenticator, elapsed, firstAge, secondAge, expired)
    if (expired) throw original
    try {
      return operation()
    } catch (cancelled: CancellationException) {
      throw cancelled
    } catch (_: Exception) {
      throw original
    }
  }
}

/** A recovered setup still has to read and verify the stored entry. Never prompt again for it. */
internal inline fun readHandler(
  verifyRecoveredWrite: Boolean,
  allowSessionReuse: Boolean,
  storageName: String,
  normal: () -> ResultHandler
): ResultHandler {
  if (!verifyRecoveredWrite) return normal()
  if (!allowSessionReuse || storageName != KeychainModule.KnownCiphers.AES_GCM) {
    throw CryptoFailedException("Unexpected keychain entry for write verification")
  }
  return ResultHandlerNonInteractive()
}

private const val UNAVAILABLE = -2

/** Only called after a failed first attempt. Query just the authenticator used by this prompt. */
internal fun authenticationAgeMs(context: Context, authenticator: String): Int {
  if (Build.VERSION.SDK_INT < 35) return UNAVAILABLE
  val type = when (authenticator) {
    "biometric" -> BiometricManager.Authenticators.BIOMETRIC_STRONG
    "credential" -> BiometricManager.Authenticators.DEVICE_CREDENTIAL
    else -> return UNAVAILABLE
  }
  val manager = context.getSystemService(BiometricManager::class.java) ?: return UNAVAILABLE
  val last = manager.getLastAuthenticationTime(type)
  if (last == BiometricManager.BIOMETRIC_NO_AUTHENTICATION) return -1
  return (SystemClock.elapsedRealtime() - last).coerceIn(0, 60_000).toInt()
}
