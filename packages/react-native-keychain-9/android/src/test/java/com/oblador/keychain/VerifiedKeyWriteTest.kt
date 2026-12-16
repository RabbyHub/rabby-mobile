package com.rabbywallet.keychain9

import com.rabbywallet.keychain9.KeyTarget.DEFAULT
import com.rabbywallet.keychain9.KeyTarget.STRONGBOX
import com.rabbywallet.keychain9.KeyTarget.TEE
import java.io.IOException
import java.security.ProviderException
import javax.crypto.AEADBadTagException
import org.junit.Assert.*
import org.junit.Test

class VerifiedKeyWriteTest {
  private val attempts = mutableListOf<KeyTarget>()
  private val commits = mutableListOf<Pair<KeyTarget, String?>>()
  private val primary = KeySlot("com.debank")
  private val secondary = primary.other()
  private val verification = StrongBoxVerificationFailure(AEADBadTagException())

  private fun write(
    vararg failures: Exception,
    available: Boolean = true,
    cachedBuild: String? = null,
  ) {
    verifiedAuthBoundWrite(available, cachedBuild, "current", attempt = { target ->
      attempts.add(target)
      failures.getOrNull(attempts.lastIndex)?.let { throw it }
      target
    }, commit = { target, build -> commits.add(target to build) })
  }

  @Test fun prefersStrongBox() {
    write()
    assertEquals(listOf(STRONGBOX), attempts)
    assertEquals(listOf(STRONGBOX to null), commits)
  }

  @Test fun fallbackRequiresHardwareAndChecksItsTypeWhereAvailable() {
    assertTrue(TEE.accepts("tee"))
    assertTrue(TEE.accepts("hardware"))
    assertFalse(TEE.accepts("strongbox"))
    assertFalse(TEE.accepts("software"))
    assertFalse(TEE.accepts("unknown"))
    assertTrue(STRONGBOX.accepts("strongbox"))
    assertTrue(STRONGBOX.accepts("hardware"))
    assertFalse(STRONGBOX.accepts("tee"))
  }

  @Test fun noFeatureUsesDefaultKeystore() {
    write(available = false)
    assertEquals(listOf(DEFAULT), attempts)
    assertEquals(listOf(DEFAULT to null), commits)
  }

  @Test fun oneFailureDoesNotDowngrade() {
    write(verification)
    assertEquals(listOf(STRONGBOX, STRONGBOX), attempts)
    assertEquals(listOf(STRONGBOX to null), commits)
  }

  @Test fun generationUnsupportedIsNotCached() {
    write(StrongBoxUnavailable(ProviderException()))
    assertEquals(listOf(STRONGBOX, TEE), attempts)
    assertEquals(listOf(TEE to null), commits)
  }

  @Test fun remembersOnlyReproducedFailureAndVerifiedReplacement() {
    write(verification, verification)
    assertEquals(listOf(STRONGBOX, STRONGBOX, TEE), attempts)
    assertEquals(listOf(TEE to "current"), commits)
  }

  @Test fun skipsKnownBadBuildButRetriesAfterUpdate() {
    write(cachedBuild = "current")
    write(cachedBuild = "older")
    assertEquals(listOf(TEE, STRONGBOX), attempts)
    assertEquals(listOf(TEE to "current", STRONGBOX to null), commits)
  }

  @Test fun teeFailureNeverCommitsOrCaches() {
    assertThrows(IOException::class.java) { write(verification, verification, IOException()) }
    assertEquals(listOf(STRONGBOX, STRONGBOX, TEE), attempts)
    assertTrue(commits.isEmpty())
  }

  @Test fun cancellationOrBusyProviderCannotConfirmFailure() {
    val cancel = IOException("code: 13, msg: Cancel")
    assertSame(cancel, assertThrows(IOException::class.java) { write(verification, cancel) })
    assertEquals(listOf(STRONGBOX, STRONGBOX), attempts)
    assertTrue(commits.isEmpty())
    attempts.clear()
    assertThrows(ProviderException::class.java) { write(ProviderException("busy")) }
    assertEquals(listOf(STRONGBOX), attempts)
    assertTrue(commits.isEmpty())
  }

  @Test fun verificationMustComeFromTheCipherNotApplicationText() {
    assertFalse(isVerificationFailure(IOException("VERIFICATION_FAILED")))
    assertFalse(isVerificationFailure(IOException("code: 13, msg: Cancel")))
    assertTrue(isVerificationFailure(IOException(AEADBadTagException())))
    assertTrue(matchesKeystoreVerificationError("internal Keystore code: -30 message: update"))
    assertTrue(matchesKeystoreVerificationError("Error::Km(r#VERIFICATION_FAILED)"))
    assertFalse(matchesKeystoreVerificationError("internal Keystore code: -300 message: update"))
    assertFalse(matchesKeystoreVerificationError("User not authenticated"))
  }

  @Test fun strongBoxRejectingAFreshAuthTokenCountsAsIncompatible() {
    // Galaxy Z Flip7 / S26, Pixel and Seeker report this right after the prompt.
    assertTrue(
      matchesRejectedAuthTokenError(
        "Key user not authenticated (internal Keystore code: -26 message: " +
          "system/security/keystore2/src/operation.rs:892: KeystoreOperation::update\n\n" +
          "Caused by:\n    0: system/security/keystore2/src/operation.rs:415: Update failed\n" +
          "    1: Error::Km(r#KEY_USER_NOT_AUTHENTICATED))"
      )
    )
    assertTrue(matchesRejectedAuthTokenError("Error::Km(r#KEY_USER_NOT_AUTHENTICATED)"))
    // An expired token fails when the operation begins, as UserNotAuthenticatedException.
    assertFalse(matchesRejectedAuthTokenError("User not authenticated"))
    assertFalse(matchesRejectedAuthTokenError("internal Keystore code: -260 message: update"))
    assertFalse(matchesRejectedAuthTokenError("internal Keystore code: -30 message: update"))
  }

  @Test fun anyStrongBoxGenerationFailureUsesTheTeeOnceWithoutCaching() {
    val generationFailure = ProviderException("Keystore key generation failed")
    val unavailable = mutableListOf<Exception>()
    verifiedAuthBoundWrite(true, null, "current", attempt = { target ->
      attempts.add(target)
      provisionCandidate(target, onUnavailable = { unavailable.add(it) }) {
        if (target == STRONGBOX) throw generationFailure
        target
      }
    }, commit = { target, build -> commits.add(target to build) })
    assertEquals(listOf(STRONGBOX, TEE), attempts)
    assertEquals(listOf(TEE to null), commits)
    assertEquals(listOf<Exception>(generationFailure), unavailable)
  }

  @Test fun failedCandidateChecksAlsoLeaveStrongBox() {
    val wrongLocation = IOException("Unexpected key location for STRONGBOX: tee")
    val error = assertThrows(StrongBoxUnavailable::class.java) {
      provisionCandidate(STRONGBOX) { throw wrongLocation }
    }
    assertSame(wrongLocation, error.cause)
    assertEquals(STRONGBOX, provisionCandidate(STRONGBOX) { STRONGBOX })
  }

  @Test fun teeAndDefaultGenerationFailuresAreNotRetried() {
    for (target in listOf(TEE, DEFAULT)) {
      val locked = ProviderException("Device is locked")
      val unavailable = mutableListOf<Exception>()
      val thrown = assertThrows(ProviderException::class.java) {
        provisionCandidate(target, onUnavailable = { unavailable.add(it) }) { throw locked }
      }
      assertSame(locked, thrown)
      assertTrue(unavailable.isEmpty())
    }
  }

  @Test fun legacyEntryUsesOriginalAliasAndFirstInstallPreservesIt() {
    assertEquals("com.debank", primary.alias)
    assertNotEquals(primary.alias, secondary.alias)
    replaceCredential(primary.service, null, { fail("No previous key") }) {
      assertEquals(primary, it)
    }
  }

  @Test fun commitBeforeRetirementAndAlternateBothWays() {
    for (active in listOf(primary, secondary)) {
      val events = mutableListOf<String>()
      replaceCredential(active.service, active, { events.add("remove " + it.alias) }) {
        assertEquals(active.other(), it)
        events.add("commit " + it.alias)
      }
      assertEquals(listOf("commit " + active.other().alias, "remove " + active.alias), events)
    }
  }

  @Test fun failedPersistNeverRetiresLiveKeyOrCausesDowngrade() {
    for (active in listOf(primary, secondary)) {
      val removed = mutableListOf<KeySlot>()
      attempts.clear()
      assertThrows(IOException::class.java) {
        replaceCredential(active.service, active, { removed.add(it) }) {
          verifiedAuthBoundWrite(true, null, "current",
            attempt = { attempts.add(it) },
            commit = { _, _ -> throw IOException("disk full") }
          )
        }
      }
      assertEquals(listOf(STRONGBOX), attempts)
      assertEquals(listOf(active.other()), removed)
    }
  }

  @Test fun aFailedMigrationCannotTouchTheTrustedVaultKey() {
    val removed = mutableListOf<KeySlot>()
    assertThrows(IOException::class.java) {
      replaceCredential(primary.service, primary, { removed.add(it) }) {
        throw IOException("prompt cancelled")
      }
    }
    assertEquals(listOf(secondary), removed)
    assertNotEquals("com.debank.trusted-vault-key", secondary.alias)
    assertThrows(IllegalArgumentException::class.java) { KeySlot(secondary.alias) }
  }
}
