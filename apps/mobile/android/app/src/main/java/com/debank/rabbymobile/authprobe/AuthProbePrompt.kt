package com.debank.rabbymobile.authprobe

import android.os.Build
import android.os.SystemClock
import androidx.biometric.BiometricManager.Authenticators
import androidx.biometric.BiometricPrompt
import androidx.fragment.app.FragmentActivity
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher

internal enum class PromptKind(val authenticators: Int) {
  /** The prompt the app shows to unlock: fingerprint, with the screen lock as a fallback. */
  APP(
    // As in the keychain fork, the two cannot be combined this way before API 30.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      Authenticators.BIOMETRIC_STRONG or Authenticators.DEVICE_CREDENTIAL
    } else Authenticators.BIOMETRIC_STRONG
  ),
  BIOMETRIC(Authenticators.BIOMETRIC_STRONG),
  PASSCODE(Authenticators.DEVICE_CREDENTIAL);

  /** The system adds its own button when the screen lock is accepted. */
  val needsCancelButton: Boolean
    get() = authenticators and Authenticators.DEVICE_CREDENTIAL == 0
}

internal class PromptText(val title: String, val subtitle: String, val cancel: String)

internal class PromptResult(
  val succeededAt: Long?,
  /** `biometric`, `credential` or `unknown`. */
  val method: String?,
  val cipher: Cipher?,
  val errorCode: Int?,
  val rejectedTouches: Int
)

/** Shows one prompt and blocks the calling background thread until it is answered. */
internal class AuthProbePrompt(private val activity: FragmentActivity) {
  fun ask(text: PromptText, kind: PromptKind, cipher: Cipher? = null): PromptResult {
    val latch = CountDownLatch(1)
    var succeededAt: Long? = null
    var method: String? = null
    var unlocked: Cipher? = null
    var errorCode: Int? = null
    var rejected = 0
    var prompt: BiometricPrompt? = null

    val callback = object : BiometricPrompt.AuthenticationCallback() {
      override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
        succeededAt = SystemClock.elapsedRealtime()
        method = when (result.authenticationType) {
          BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC -> "biometric"
          BiometricPrompt.AUTHENTICATION_RESULT_TYPE_DEVICE_CREDENTIAL -> "credential"
          else -> "unknown"
        }
        unlocked = result.cryptoObject?.cipher
        latch.countDown()
      }

      override fun onAuthenticationFailed() {
        rejected += 1
      }

      override fun onAuthenticationError(code: Int, message: CharSequence) {
        errorCode = code
        latch.countDown()
      }
    }

    activity.runOnUiThread {
      // authenticate() reports nothing once the activity has saved its state.
      if (activity.isFinishing || activity.supportFragmentManager.isStateSaved) {
        errorCode = NOT_SHOWN
        latch.countDown()
        return@runOnUiThread
      }
      try {
        val info = BiometricPrompt.PromptInfo.Builder()
          .setTitle(text.title)
          .setSubtitle(text.subtitle)
          .setAllowedAuthenticators(kind.authenticators)
          .setConfirmationRequired(false)
          .apply { if (kind.needsCancelButton) setNegativeButtonText(text.cancel) }
          .build()
        // Runs on the main thread, so the callback state needs no extra locking.
        prompt = BiometricPrompt(activity, { it.run() }, callback).also {
          if (cipher != null) it.authenticate(info, BiometricPrompt.CryptoObject(cipher))
          else it.authenticate(info)
        }
      } catch (_: Exception) {
        errorCode = NOT_SHOWN
        latch.countDown()
      }
    }

    if (!latch.await(TIMEOUT_SECONDS, TimeUnit.SECONDS)) {
      activity.runOnUiThread { runCatching { prompt?.cancelAuthentication() } }
      return PromptResult(null, null, null, TIMED_OUT, rejected)
    }
    return PromptResult(succeededAt, method, unlocked, errorCode, rejected)
  }

  companion object {
    const val NOT_SHOWN = -101
    const val TIMED_OUT = -102
    private const val TIMEOUT_SECONDS = 90L
  }
}
