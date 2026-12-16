package com.rabbywallet.keychain9

import android.os.Build
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.UserNotAuthenticatedException
import javax.crypto.AEADBadTagException

/**
 * The existing entry always owns its alias until the new ciphertext and slot
 * have committed together. Two bounded slots also cover interrupted writes.
 * Entries predating slots always use the original service as their alias.
 */
internal data class KeySlot(val service: String, val alternate: Boolean = false) {
  init {
    require(!service.startsWith(PREFIX)) { "Reserved keychain service" }
  }

  val alias: String get() = if (alternate) PREFIX + service else service
  fun other() = copy(alternate = !alternate)

  companion object {
    const val PREFIX = "__rabby_verified_key__:"
  }
}

/** Callback returns only after the slot marker and credentials have committed. */
internal inline fun replaceCredential(
  service: String,
  previous: KeySlot?,
  discard: (KeySlot) -> Unit,
  writeAndCommit: (KeySlot) -> Unit,
) {
  val candidate = previous?.other() ?: KeySlot(service)
  try {
    writeAndCommit(candidate)
  } catch (error: Throwable) {
    discard(candidate)
    throw error
  }
  if (previous != null) discard(previous)
}

internal enum class KeyTarget { STRONGBOX, TEE, DEFAULT }

/** API 28–30 only report hardware backing, not which secure component. */
internal fun KeyTarget.accepts(location: String): Boolean = when (this) {
  KeyTarget.STRONGBOX -> location == "strongbox" || location == "hardware"
  KeyTarget.TEE -> location == "tee" || location == "hardware"
  KeyTarget.DEFAULT -> true
}

/** Only fresh encrypt/decrypt pairs may produce this signal. Never infer it from stored data. */
internal class StrongBoxVerificationFailure(cause: Exception) : Exception(cause)
internal class StrongBoxUnavailable(cause: Exception) : Exception(cause)

internal fun isTransientKeystoreError(error: Throwable): Boolean =
  Build.VERSION.SDK_INT >= 33 && error is android.security.KeyStoreException && error.isTransientFailure

internal fun matchesKeystoreVerificationError(message: String?): Boolean =
  message?.contains("VERIFICATION_FAILED") == true ||
    message?.contains("internal Keystore code: -30 ") == true ||
    message?.contains("Signature/MAC verification failed") == true

/**
 * Keystore accepted the auth token when the operation began, then the secure
 * component rejected it on the data step. StrongBox keys on Galaxy Z Flip7,
 * Galaxy S26, Pixel and Solana Seeker fail this way (code -26) right after a
 * successful prompt, where Xiaomi and Motorola report -30. An expired token
 * fails when the operation begins, as [UserNotAuthenticatedException] instead.
 */
internal fun matchesRejectedAuthTokenError(message: String?): Boolean =
  message?.contains("KEY_USER_NOT_AUTHENTICATED") == true ||
    message?.contains("internal Keystore code: -26 ") == true

internal fun isVerificationFailure(error: Exception): Boolean {
  val causes = generateSequence<Throwable>(error) { it.cause }.take(8).toList()
  val excluded = causes.any {
    it is UserNotAuthenticatedException || it is KeyPermanentlyInvalidatedException ||
      isTransientKeystoreError(it)
  }
  return !excluded && causes.any {
    it is AEADBadTagException ||
      (it is android.security.KeyStoreException &&
        (matchesKeystoreVerificationError(it.message) || matchesRejectedAuthTokenError(it.message)))
  }
}

/**
 * Generating a key takes no user authentication, so a failure while creating
 * or checking a StrongBox candidate says nothing about auth tokens. It only
 * means this write cannot use StrongBox: the caller retries once in the TEE,
 * whose key must pass the same checks, and never caches the build.
 */
internal inline fun <T> provisionCandidate(
  target: KeyTarget,
  onUnavailable: (Exception) -> Unit = {},
  provision: () -> T,
): T {
  if (target != KeyTarget.STRONGBOX) return provision()
  return try {
    provision()
  } catch (error: Exception) {
    onUnavailable(error)
    throw StrongBoxUnavailable(error)
  }
}

/**
 * Retry an independent StrongBox key before blaming this build. Only a
 * reproducible failure followed by a verified TEE write can change policy.
 * A failed key generation is per-operation, not evidence of bad firmware.
 */
internal inline fun <T> verifiedAuthBoundWrite(
  strongBoxAvailable: Boolean,
  incompatibleBuild: String?,
  build: String,
  attempt: (KeyTarget) -> T,
  commit: (T, String?) -> Unit,
) {
  if (!strongBoxAvailable) {
    commit(attempt(KeyTarget.DEFAULT), null)
    return
  }
  if (incompatibleBuild == build) {
    commit(attempt(KeyTarget.TEE), build)
    return
  }
  repeat(2) {
    val verified = try {
      attempt(KeyTarget.STRONGBOX)
    } catch (failure: StrongBoxVerificationFailure) {
      return@repeat
    } catch (unavailable: StrongBoxUnavailable) {
      commit(attempt(KeyTarget.TEE), null)
      return
    }
    // A storage error must never be interpreted as a StrongBox failure.
    commit(verified, null)
    return
  }
  commit(attempt(KeyTarget.TEE), build)
}
