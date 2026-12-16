package com.rabbywallet.keychain9

import androidx.datastore.preferences.core.mutablePreferencesOf
import androidx.datastore.preferences.core.stringPreferencesKey
import com.rabbywallet.keychain9.KeychainModule.KnownCiphers
import org.junit.Assert.*
import org.junit.Test

class CredentialPreferencesTest {
  private val service = "com.debank"
  private val keys = CredentialPreferences(service)
  private val prefs = mutablePreferencesOf()
  private val legacy = mutableMapOf<String, String>()

  @Test fun markerMissingLegacyRsaKeepsItsOriginalAlias() {
    legacy["com.debank:u"] = "old-u"
    legacy["com.debank:p"] = "old-p"
    val state = keys.state(prefs, legacy::get)
    assertEquals(KnownCiphers.RSA, state.cipher)
    assertFalse(state.alternate)
  }

  @Test fun currentAndPartialEntriesBothReserveTheirKey() {
    prefs[stringPreferencesKey("com.debank:p")] = "old"
    assertNotNull(keys.state(prefs, legacy::get).cipher)
    prefs[stringPreferencesKey("com.debank:c")] = KnownCiphers.AES_GCM
    val state = keys.state(prefs, legacy::get)
    assertEquals(KnownCiphers.AES_GCM, state.cipher)
    assertFalse(state.alternate)
  }

  @Test fun newSnapshotSupersedesLegacyAndBindsSlotToCiphertext() {
    legacy["com.debank:c"] = KnownCiphers.RSA
    keys.store(prefs, "u", "p", KnownCiphers.AES_GCM, true)
    val saved = keys.state(prefs, legacy::get)
    assertEquals(KnownCiphers.AES_GCM, saved.cipher)
    assertEquals("p", prefs[stringPreferencesKey("com.debank:p")])
    assertTrue(saved.alternate)
    assertNull(CredentialPreferences("com.debank.trusted-vault-key").state(prefs, legacy::get).cipher)
    keys.store(prefs, "new-u", "new-p", KnownCiphers.AES_GCM, false)
    val next = keys.state(prefs, legacy::get)
    assertFalse(next.alternate)
    assertEquals("new-p", prefs[keys.password])
  }

  @Test fun disablingBiometricsRemovesCredentialsAndSlot() {
    keys.store(prefs, "u", "p", KnownCiphers.AES_GCM, true)
    keys.clear(prefs)
    val state = keys.state(prefs, legacy::get)
    assertNull(state.cipher)
    assertFalse(state.alternate)
    assertNull(prefs[keys.username])
    assertNull(prefs[keys.password])
  }
}
