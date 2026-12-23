package com.rabbywallet.keychain9

import com.rabbywallet.keychain9.exceptions.CryptoFailedException
import java.security.KeyStoreException
import javax.crypto.IllegalBlockSizeException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.fail
import org.junit.Test

class CryptoFailedExceptionTest {
  @Test
  fun wrappingAMessagelessErrorNamesEveryCauseInsteadOfNull() {
    val keystoreFailure = KeyStoreException("Key user not authenticated")
    val cipherFailure = IllegalBlockSizeException().apply { initCause(keystoreFailure) }

    try {
      CryptoFailedException.reThrowOnError(cipherFailure)
      fail("expected a CryptoFailedException")
    } catch (wrapped: CryptoFailedException) {
      assertEquals(
        "Wrapped error: IllegalBlockSizeException <- KeyStoreException: Key user not authenticated",
        wrapped.message
      )
      assertSame(cipherFailure, wrapped.cause)
      assertEquals(wrapped.message, CryptoFailedException.messageForJs(wrapped))
    }
  }

  @Test
  fun cryptoFailuresAreRethrownUnchanged() {
    val promptFailure = CryptoFailedException("code: 13, msg: Cancel")

    try {
      CryptoFailedException.reThrowOnError(promptFailure)
      fail("expected a CryptoFailedException")
    } catch (thrown: CryptoFailedException) {
      assertSame(promptFailure, thrown)
      assertEquals("code: 13, msg: Cancel", CryptoFailedException.messageForJs(thrown))
    }
  }

  @Test
  fun messageForJsKeepsTheOwnMessageAndAppendsHiddenCauses() {
    val error =
      CryptoFailedException(
        "Could not decrypt data with alias: rabby",
        IllegalStateException("bad state")
      )

    assertEquals(
      "Could not decrypt data with alias: rabby <- IllegalStateException: bad state",
      CryptoFailedException.messageForJs(error)
    )
  }

  @Test
  fun messageForJsNamesAMessagelessErrorByItsClass() {
    assertEquals("NullPointerException", CryptoFailedException.messageForJs(NullPointerException()))
  }

  @Test
  fun describeStopsOnACauseCycle() {
    val first = IllegalStateException("first")
    val second = IllegalArgumentException("second", first)
    first.initCause(second)

    assertEquals(
      "IllegalStateException: first <- IllegalArgumentException: second",
      CryptoFailedException.describe(first)
    )
  }
}
