package com.rabbywallet.keychain9.resultHandler

import android.os.Looper
import android.os.SystemClock
import android.util.Log
import androidx.biometric.BiometricPrompt
import androidx.fragment.app.FragmentActivity
import com.facebook.react.bridge.AssertionException
import com.facebook.react.bridge.ReactApplicationContext
import com.rabbywallet.keychain9.DeviceAvailability
import com.rabbywallet.keychain9.cipherStorage.CipherStorage
import com.rabbywallet.keychain9.cipherStorage.CipherStorage.DecryptionResult
import com.rabbywallet.keychain9.cipherStorage.CipherStorage.EncryptionResult
import com.rabbywallet.keychain9.cipherStorage.CipherStorageBase
import com.rabbywallet.keychain9.exceptions.CryptoFailedException
import java.util.concurrent.Executor
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.locks.ReentrantLock
import kotlin.concurrent.withLock

open class ResultHandlerInteractiveBiometric(
  protected val reactContext: ReactApplicationContext,
  storage: CipherStorage,
  protected var promptInfo: BiometricPrompt.PromptInfo
) : BiometricPrompt.AuthenticationCallback(), ResultHandler {

  companion object {
    /**
     * The keychain module holds its lock while this handler waits, so a prompt
     * that never reports back must not block every later keychain call.
     */
    const val PROMPT_RESULT_TIMEOUT_MS = 60_000L

    /** Error messages the JS layer recognizes; keep them in sync with keychainCommon.ts. */
    const val PROMPT_NOT_SHOWN_MESSAGE = "msg: BIOMETRIC_PROMPT_NOT_SHOWN"
    const val PROMPT_TIMED_OUT_MESSAGE = "msg: BIOMETRIC_PROMPT_TIMED_OUT"
  }

  // Explicitly declare the visibility and use 'override' to match the interface
  override var decryptionResult: DecryptionResult? = null
  override var encryptionResult: EncryptionResult? = null
  override var error: Throwable? = null
  protected val storage: CipherStorageBase = storage as CipherStorageBase
  protected val executor: Executor = Executors.newSingleThreadExecutor()
  protected var context: CryptoContext? = null

  // Synchronization primitives
  private val lock = ReentrantLock()
  private val condition = lock.newCondition()

  /**
   * Set with the first result or error, under [lock]. Waiting checks it instead
   * of relying on a signal alone, so a result that arrives before the waiting
   * thread starts to wait is not lost, and later results are ignored.
   */
  private var completed = false

  /** The prompt this handler presented, so a timeout can dismiss it. */
  @Volatile
  private var activePrompt: BiometricPrompt? = null

  /**
   * [SystemClock.elapsedRealtime] marks of this operation, 0 until reached, so
   * the caller can tell how long the prompt took to appear, how long the user
   * took, and how long the keystore work after it took.
   */
  @Volatile
  var promptRequestedAtMs = 0L
    private set
  @Volatile
  var promptShownAtMs = 0L
    private set
  @Volatile
  var authSucceededAtMs = 0L
    private set
  @Volatile
  var completedAtMs = 0L
    private set

  /** Logging tag. */
  protected val LOG_TAG = ResultHandlerInteractiveBiometric::class.java.simpleName

  override fun askAccessPermissions(context: CryptoContext) {
    this.context = context
    promptRequestedAtMs = SystemClock.elapsedRealtime()

    if (!DeviceAvailability.isPermissionsGranted(reactContext)) {
      failOperation(
        CryptoFailedException("Could not start biometric Authentication. No permissions granted.")
      )
    } else {
      startAuthentication()
    }
  }

  override fun onEncrypt(encryptionResult: EncryptionResult?, error: Throwable?) {
    complete {
      this.encryptionResult = encryptionResult
      this.error = error
    }
  }

  override fun onDecrypt(
    decryptionResult: DecryptionResult?, error: Throwable?
  ) {
    complete {
      this.decryptionResult = decryptionResult
      this.error = error
    }
  }

  private inline fun complete(record: () -> Unit) {
    lock.withLock {
      if (completed) {
        Log.w(LOG_TAG, "Ignoring a result that arrived after the operation completed.")
        return
      }
      record()
      completed = true
      completedAtMs = SystemClock.elapsedRealtime()
      condition.signalAll() // Notify waiting thread
    }
  }

  protected fun isCompleted(): Boolean = lock.withLock { completed }

  /** Reports [error] for the current operation. */
  protected fun failOperation(error: Throwable) {
    when (context?.operation) {
      CryptoOperation.ENCRYPT -> onEncrypt(null, error)
      CryptoOperation.DECRYPT -> onDecrypt(null, error)
      null -> complete { this.error = error }
    }
  }

  /** Called when an unrecoverable error has been encountered and the operation is complete. */
  override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
    activePrompt = null
    failOperation(CryptoFailedException("code: $errorCode, msg: $errString"))
  }


  /** Called when a biometric is recognized. */
  override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
    activePrompt = null
    authSucceededAtMs = SystemClock.elapsedRealtime()
    try {
      context ?: throw NullPointerException("Crypto context is not assigned yet.")

      when (context?.operation) {
        CryptoOperation.ENCRYPT -> {
          val encrypted = EncryptionResult(
            storage.encryptString(context!!.key, String(context!!.username)),
            storage.encryptString(context!!.key, String(context!!.password)),
            storage
          )
          onEncrypt(encrypted, null)
        }

        CryptoOperation.DECRYPT -> {
          val decrypted = DecryptionResult(
            storage.decryptBytes(context!!.key, context!!.username),
            storage.decryptBytes(context!!.key, context!!.password)
          )
          onDecrypt(decrypted, null)
        }

        null -> Log.e(LOG_TAG, "No operation context available")
      }
    } catch (fail: Throwable) {
      failOperation(fail)
    }
  }


  /** Trigger interactive authentication. */
  open fun startAuthentication() {
    val activity = getCurrentActivity()

    // Code can be executed only from MAIN thread
    if (Thread.currentThread() != Looper.getMainLooper().thread) {
      activity.runOnUiThread { startAuthentication() }
      waitResult()
      return
    }

    authenticateWithPrompt(activity)
  }

  protected fun getCurrentActivity(): FragmentActivity {
    val activity = reactContext.currentActivity as? FragmentActivity
    return activity ?: throw NullPointerException("Not assigned current activity")
  }

  /**
   * Presents the prompt, or fails the operation when it cannot be shown.
   * BiometricPrompt.authenticate() returns without any callback once the
   * activity has saved its state (the app is going to or still in the
   * background), which would otherwise leave [waitResult] waiting forever.
   */
  protected fun authenticateWithPrompt(activity: FragmentActivity): BiometricPrompt? {
    if (isCompleted()) {
      return null
    }

    val blockedReason = when {
      activity.isFinishing -> "activity is finishing"
      activity.isDestroyed -> "activity is destroyed"
      activity.supportFragmentManager.isStateSaved -> "activity state is saved"
      else -> null
    }
    if (blockedReason != null) {
      Log.w(LOG_TAG, "Biometric prompt not shown: $blockedReason")
      failOperation(CryptoFailedException("$PROMPT_NOT_SHOWN_MESSAGE ($blockedReason)"))
      return null
    }

    return try {
      val prompt = BiometricPrompt(activity, executor, this)
      activePrompt = prompt
      prompt.authenticate(this.promptInfo)
      if (promptShownAtMs == 0L) {
        promptShownAtMs = SystemClock.elapsedRealtime()
      }
      prompt
    } catch (fail: Throwable) {
      activePrompt = null
      Log.w(LOG_TAG, "Biometric prompt failed to start", fail)
      failOperation(CryptoFailedException("$PROMPT_NOT_SHOWN_MESSAGE (${fail.message})", fail))
      null
    }
  }

  /** Block current NON-main thread and wait for user authentication results. */
  override fun waitResult() {
    if (Thread.currentThread() == Looper.getMainLooper().thread) {
      throw AssertionException("method should not be executed from MAIN thread")
    }

    Log.i(LOG_TAG, "blocking thread. waiting for done UI operation.")

    var interrupted = false
    val timedOut = lock.withLock {
      var remainingNanos = TimeUnit.MILLISECONDS.toNanos(PROMPT_RESULT_TIMEOUT_MS)
      while (!completed && remainingNanos > 0L) {
        try {
          remainingNanos = condition.awaitNanos(remainingNanos)
        } catch (ignored: InterruptedException) {
          // Shutdown sequence
          interrupted = true
          break
        }
      }
      !completed
    }

    if (timedOut) {
      val reason = if (interrupted) "interrupted" else "${PROMPT_RESULT_TIMEOUT_MS}ms"
      Log.w(LOG_TAG, "Biometric prompt reported no result: $reason")
      failOperation(CryptoFailedException("$PROMPT_TIMED_OUT_MESSAGE ($reason)"))
      dismissActivePrompt()
    }

    Log.i(LOG_TAG, "unblocking thread.")
  }

  /** Dismisses a prompt that may still be on screen after a timeout. */
  private fun dismissActivePrompt() {
    val prompt = activePrompt ?: return
    activePrompt = null
    val activity = reactContext.currentActivity ?: return
    activity.runOnUiThread {
      try {
        prompt.cancelAuthentication()
      } catch (fail: Throwable) {
        Log.w(LOG_TAG, "Failed to dismiss the biometric prompt", fail)
      }
    }
  }
}
