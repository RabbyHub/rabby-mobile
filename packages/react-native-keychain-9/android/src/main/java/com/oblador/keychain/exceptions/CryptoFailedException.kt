package com.rabbywallet.keychain9.exceptions

import java.security.GeneralSecurityException

class CryptoFailedException : GeneralSecurityException {
  constructor(message: String?) : super(message)

  constructor(message: String?, t: Throwable?) : super(message, t)

  companion object {
    /** Prefix of an error that wraps a non-crypto failure; keep in sync with keychainCommon.ts. */
    const val WRAPPED_ERROR_PREFIX = "Wrapped error: "

    /** Separator between an error and its causes; keep in sync with keychainCommon.ts. */
    const val CAUSE_SEPARATOR = " <- "

    /** Deep enough for keystore chains (cipher -> KeyStoreException -> binder error). */
    private const val MAX_DESCRIBED_CAUSES = 5

    @JvmStatic
    @Throws(CryptoFailedException::class)
    fun reThrowOnError(error: Throwable?) {
      if (null == error) return
      if (error is CryptoFailedException) throw (error as CryptoFailedException?)!!
      // Keystore cipher failures often carry no message of their own (for example
      // IllegalBlockSizeException wrapping a KeyStoreException), so name every
      // exception in the chain instead of printing "null".
      throw CryptoFailedException(WRAPPED_ERROR_PREFIX + describe(error), error)
    }

    /**
     * "ClassName: message" for [error] and each of its causes, joined by
     * [CAUSE_SEPARATOR]. An exception without a message is named by its class.
     */
    @JvmStatic
    fun describe(error: Throwable): String {
      val parts = mutableListOf<String>()
      val seen = mutableListOf<Throwable>()
      var current: Throwable? = error
      while (current != null && parts.size < MAX_DESCRIBED_CAUSES && seen.none { it === current }) {
        seen.add(current)
        val name = current.javaClass.simpleName.ifEmpty { current.javaClass.name }
        val message = current.message
        parts.add(if (message.isNullOrBlank()) name else "$name: $message")
        current = current.cause
      }
      return parts.joinToString(CAUSE_SEPARATOR)
    }

    /**
     * Message to send to JS for [error]: its own message as before, followed by
     * the causes it hides. Never empty, so JS never shows "null".
     */
    @JvmStatic
    fun messageForJs(error: Throwable): String {
      val own = error.message
      if (error is CryptoFailedException && own?.startsWith(WRAPPED_ERROR_PREFIX) == true) {
        return own
      }
      val cause = error.cause
      if (own.isNullOrBlank()) {
        return describe(error)
      }
      if (cause == null || cause === error) {
        return own
      }
      return own + CAUSE_SEPARATOR + describe(cause)
    }
  }
}
