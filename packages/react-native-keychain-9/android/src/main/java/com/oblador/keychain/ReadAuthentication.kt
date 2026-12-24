package com.rabbywallet.keychain9

import android.os.Build
import android.os.SystemClock
import android.security.KeyStoreException
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.UserNotAuthenticatedException
import java.security.Key
import javax.crypto.AEADBadTagException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive

/** Only these fixed labels are exposed to JS. A generic InvalidKeyException is ambiguous. */
internal enum class KeychainFailure(val label: String) {
  AUTH_REQUIRED("auth_required"),
  PERMANENTLY_INVALIDATED("permanently_invalidated"),
  VERIFICATION_FAILED("verification_failed"),
  UNSUPPORTED("unsupported"),
  TRANSIENT("transient"),
  OTHER("other")
}

/** On older systems use KeyMint details only from a real Keystore exception. */
internal fun keystoreFailure(code: Int?, message: String?, transient: Boolean): KeychainFailure? =
  when {
    code == KeyStoreException.ERROR_USER_AUTHENTICATION_REQUIRED -> KeychainFailure.AUTH_REQUIRED
    code == KeyStoreException.ERROR_UNIMPLEMENTED -> KeychainFailure.UNSUPPORTED
    // Explicit expiry or key loss outranks wrapper text and transient flags.
    // Sending 'other' also prevents JS from guessing an auth error from the message.
    code == KeyStoreException.ERROR_KEY_OPERATION_EXPIRED ||
      code == KeyStoreException.ERROR_KEY_NOT_TEMPORALLY_VALID ||
      code == KeyStoreException.ERROR_KEY_DOES_NOT_EXIST ||
      code == KeyStoreException.ERROR_KEY_CORRUPTED -> KeychainFailure.OTHER
    transient -> KeychainFailure.TRANSIENT
    matchesRejectedAuthTokenError(message) -> KeychainFailure.AUTH_REQUIRED
    matchesKeystoreVerificationError(message) -> KeychainFailure.VERIFICATION_FAILED
    message?.contains("internal Keystore code: -100 ") == true -> KeychainFailure.UNSUPPORTED
    else -> null
  }

internal fun keychainFailure(error: Throwable): KeychainFailure? {
  val causes = generateSequence(error) { it.cause }.take(8).toList()
  if (causes.any { it is CancellationException }) return KeychainFailure.OTHER
  if (causes.any { it is KeyPermanentlyInvalidatedException }) {
    return KeychainFailure.PERMANENTLY_INVALIDATED
  }
  val keystore = causes.filterIsInstance<KeyStoreException>().firstOrNull()
  if (keystore != null) {
    val code = if (Build.VERSION.SDK_INT >= 33) keystore.numericErrorCode else null
    keystoreFailure(code, keystore.message, isTransientKeystoreError(keystore))?.let { return it }
  }
  return when {
    causes.any { it is UserNotAuthenticatedException } -> KeychainFailure.AUTH_REQUIRED
    causes.any { it is AEADBadTagException } -> KeychainFailure.VERIFICATION_FAILED
    else -> null
  }
}

/** Live Keystore handle only. Never generate, switch slots or remove a key on a read. */
internal class ReadKey(val key: Key, val location: String, val validitySeconds: Int?)

internal data class ReadRetryReport(
  val reason: KeychainFailure,
  val stage: String,
  val authenticator: String,
  val callbackToFailureMs: Int?,
  val keyLocation: String,
  val skippedExpired: Boolean = false,
  val retryFailure: String? = null
)

/** Scoped to one AES-GCM read. Handler completion publishes the callback fields. */
internal class ReadAuthentication {
  var storageName: String? = null
  private var succeededAt: Long? = null
  private var authenticator = "unknown"
  var stage: String? = null
  var failedAt: Long? = null
  var report: ReadRetryReport? = null
    private set

  fun succeeded(type: Int, now: Long) {
    succeededAt = now
    authenticator = authenticatorLabel(type)
    stage = "decrypt_first"
  }

  fun startedWithoutAuth() {
    authenticator = "none"
    stage = "decrypt_first"
  }

  /** The module's coroutine holds the same mutex as the first read throughout this call. */
  suspend fun <T> retry(
    original: Exception,
    reload: () -> ReadKey?,
    now: () -> Long = SystemClock::elapsedRealtime,
    wait: suspend (Long) -> Unit = { delay(it) },
    decrypt: (Key) -> T
  ): T {
    val field = stage ?: throw original
    val start = succeededAt
    val noAuth = authenticator == "none"
    if (report != null || noAuth != (start == null)) throw original
    val elapsed = start?.let { ((failedAt ?: throw original) - it).coerceIn(0, 60_000).toInt() }
    val reason = keychainFailure(original) ?: throw original
    when (reason) {
      KeychainFailure.AUTH_REQUIRED -> if (noAuth) throw original
      KeychainFailure.VERIFICATION_FAILED, KeychainFailure.UNSUPPORTED -> Unit
      else -> throw original
    }
    currentCoroutineContext().ensureActive()
    val live = try {
      reload()
    } catch (cancelled: CancellationException) {
      throw cancelled
    } catch (_: Exception) {
      null
    } ?: throw original
    if (noAuth != (live.validitySeconds == null) ||
      (reason != KeychainFailure.AUTH_REQUIRED && live.location != "strongbox")) throw original

    val details = ReadRetryReport(reason, field, authenticator, elapsed, live.location)
    if (start != null) {
      val seconds = live.validitySeconds ?: throw original
      if (seconds <= 0) throw original
      val window = minOf(AUTH_WINDOW_MS, seconds * 1000L)
      // Only the auth-token propagation race warrants waiting.
      val pause = if (reason == KeychainFailure.AUTH_REQUIRED) AUTH_RETRY_DELAY_MS else 0L
      val canStart = now() - start in 0L until (window - pause)
      if (canStart && pause > 0) wait(pause)
      if (!canStart || now() - start !in 0L until window) {
        report = details.copy(skippedExpired = true)
        throw original
      }
    }

    currentCoroutineContext().ensureActive()
    val result = try {
      decrypt(live.key)
    } catch (cancelled: CancellationException) {
      throw cancelled
    } catch (second: Exception) {
      // Keep the original error/fingerprint; describe the last failure separately.
      report = details.copy(retryFailure = keychainFailure(second)?.label ?: "other")
      throw original
    }
    currentCoroutineContext().ensureActive()
    report = details
    return result
  }
}
