package com.rabbywallet.keychain9

import android.content.Context
import android.content.SharedPreferences
import android.util.Base64
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.MutablePreferences
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.facebook.react.bridge.ReactApplicationContext
import com.rabbywallet.keychain9.KeychainModule.KnownCiphers
import com.rabbywallet.keychain9.PrefsStorageBase.Companion.KEYCHAIN_DATA
import com.rabbywallet.keychain9.PrefsStorageBase.Companion.getKeyForCipherStorage
import com.rabbywallet.keychain9.PrefsStorageBase.Companion.getKeyForPassword
import com.rabbywallet.keychain9.PrefsStorageBase.Companion.getKeyForUsername
import com.rabbywallet.keychain9.PrefsStorageBase.Companion.isKeyForCipherStorage
import com.rabbywallet.keychain9.PrefsStorageBase.DebugEntry
import com.rabbywallet.keychain9.PrefsStorageBase.ResultSet
import com.rabbywallet.keychain9.cipherStorage.CipherStorage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking

/** Slot, ciphertext and firmware policy always come from a single DataStore snapshot. */
internal class CredentialPreferences(service: String) {
  val username = stringPreferencesKey(getKeyForUsername(service))
  val password = stringPreferencesKey(getKeyForPassword(service))
  val cipher = stringPreferencesKey(getKeyForCipherStorage(service))
  private val slot = stringPreferencesKey("$service:verified-slot")
  private val build = stringPreferencesKey("$service:strongbox-failed-build")

  fun state(snapshot: Preferences, legacy: (String) -> String?): PrefsStorageBase.WriteState {
    val storedCipher = snapshot[cipher] ?: legacy(cipher.name)
    // Even a partial or malformed old entry owns the original alias. A missing
    // cipher marker is the legacy Rabby RSA format, never Facebook Conceal.
    val hasEntry = storedCipher != null || snapshot.contains(slot) ||
      snapshot.contains(username) || snapshot.contains(password) ||
      legacy(username.name) != null || legacy(password.name) != null
    return PrefsStorageBase.WriteState(
      if (hasEntry) storedCipher ?: KnownCiphers.RSA else null,
      snapshot[slot] == "1",
      snapshot[build],
    )
  }

  fun store(
    prefs: MutablePreferences,
    usernameBase64: String,
    passwordBase64: String,
    cipherName: String,
    alternate: Boolean,
    incompatibleBuild: String?
  ) {
    prefs[username] = usernameBase64
    prefs[password] = passwordBase64
    prefs[cipher] = cipherName
    if (alternate) prefs[slot] = "1" else prefs.remove(slot)
    if (cipherName == KnownCiphers.AES_GCM) {
      if (incompatibleBuild == null) prefs.remove(build) else prefs[build] = incompatibleBuild
    }
  }

  fun clear(prefs: MutablePreferences) {
    prefs.remove(username)
    prefs.remove(password)
    prefs.remove(cipher)
    prefs.remove(slot)
    // A firmware-specific compatibility result survives disable/re-enable.
  }
}

class DataStorePrefsStorage(
  reactContext: ReactApplicationContext,
  private val coroutineScope: CoroutineScope,
) : PrefsStorageBase {

  private val Context.prefs: DataStore<Preferences> by preferencesDataStore(
    name = KEYCHAIN_DATA,
    scope = coroutineScope,
  )
  private val prefs: DataStore<Preferences> = reactContext.prefs
  private val legacyPrefs: SharedPreferences =
    reactContext.getSharedPreferences(KEYCHAIN_DATA, Context.MODE_PRIVATE)
  private val prefsData: Preferences get() = callSuspendable { prefs.data.first() }

  private fun legacy(name: String) = legacyPrefs.getString(name, null)

  override fun getWriteState(service: String) =
    CredentialPreferences(service).state(prefsData, ::legacy)

  override fun getEncryptedEntry(service: String): ResultSet? {
    val keys = CredentialPreferences(service)
    val snapshot = prefsData
    val username = snapshot[keys.username] ?: legacy(keys.username.name) ?: return null
    val password = snapshot[keys.password] ?: legacy(keys.password.name) ?: return null
    val state = keys.state(snapshot, ::legacy)
    return ResultSet(
      state.cipher ?: return null,
      Base64.decode(username, Base64.DEFAULT),
      Base64.decode(password, Base64.DEFAULT),
      state.alternate,
    )
  }

  override fun removeEntry(service: String) {
    val keys = CredentialPreferences(service)
    callSuspendable { prefs.edit { keys.clear(it) } }
    legacyPrefs.edit()
      .remove(keys.username.name)
      .remove(keys.password.name)
      .remove(keys.cipher.name)
      .apply()
  }

  override fun storeEncryptedEntry(
    service: String,
    encryptionResult: CipherStorage.EncryptionResult,
    alternate: Boolean,
    incompatibleBuild: String?,
  ) {
    val keys = CredentialPreferences(service)
    callSuspendable {
      prefs.edit {
        keys.store(
          it,
          Base64.encodeToString(encryptionResult.username, Base64.DEFAULT),
          Base64.encodeToString(encryptionResult.password, Base64.DEFAULT),
          encryptionResult.cipherName,
          alternate,
          incompatibleBuild
        )
      }
    }
  }

  override fun getDebugEntry(service: String): DebugEntry {
    val keys = CredentialPreferences(service)
    val snapshot = prefsData
    val storedUsernameBase64 = snapshot[keys.username] ?: legacy(keys.username.name)
    val storedPasswordBase64 = snapshot[keys.password] ?: legacy(keys.password.name)
    val usernameBytes = storedUsernameBase64?.let { Base64.decode(it, Base64.DEFAULT) }
    val passwordBytes = storedPasswordBase64?.let { Base64.decode(it, Base64.DEFAULT) }
    val storedCipherStorageName = snapshot[keys.cipher] ?: legacy(keys.cipher.name)
    val hasUsername = usernameBytes != null
    val hasPassword = passwordBytes != null
    val hasCipherStorageMarker = storedCipherStorageName != null
    val hasEntry = hasUsername || hasPassword || hasCipherStorageMarker
    val candidateCipherStorageNames =
      if (hasUsername && hasPassword) {
        getCandidateCipherStorageNamesForDebug(storedCipherStorageName)
      } else {
        emptyList()
      }
    val resolvedCipherStorageName = candidateCipherStorageNames.firstOrNull()
    val cipherStorageResolutionStrategy =
      if (hasUsername && hasPassword) {
        getCipherStorageResolutionStrategyForDebug(storedCipherStorageName)
      } else {
        null
      }

    return DebugEntry(
      service = service,
      hasEntry = hasEntry,
      hasUsername = hasUsername,
      hasPassword = hasPassword,
      hasCipherStorageMarker = hasCipherStorageMarker,
      storedUsernameBase64 = storedUsernameBase64,
      storedPasswordBase64 = storedPasswordBase64,
      storedCipherStorageMarkerValue = storedCipherStorageName,
      storedCipherStorageName = storedCipherStorageName,
      resolvedCipherStorageName = resolvedCipherStorageName,
      candidateCipherStorageNames = candidateCipherStorageNames,
      cipherStorageResolutionStrategy = cipherStorageResolutionStrategy,
      usernameByteSize = usernameBytes?.size,
      passwordByteSize = passwordBytes?.size,
      alternate = keys.state(snapshot, ::legacy).alternate,
    )
  }

  override fun removeCipherStorageMarker(service: String): Boolean {
    val legacyKeyForCipherStorage = getKeyForCipherStorage(service)
    val keyForCipherStorage = stringPreferencesKey(legacyKeyForCipherStorage)
    val hasDataStoreMarker = prefsData.contains(keyForCipherStorage)
    val hasLegacyMarker = legacyPrefs.contains(legacyKeyForCipherStorage)
    if (!hasDataStoreMarker && !hasLegacyMarker) {
      return false
    }

    callSuspendable {
      prefs.edit {
        it.remove(keyForCipherStorage)
      }
    }
    legacyPrefs.edit().remove(legacyKeyForCipherStorage).apply()
    return true
  }

  override val usedCipherNames: Set<String?>
    get() {
      val result: MutableSet<String?> = HashSet()
      val keys = prefsData.asMap().keys.map { it.name }
      for (key in keys) {
        if (isKeyForCipherStorage(key)) {
          val cipher = prefsData[stringPreferencesKey(key)]
          result.add(cipher)
        }
      }
      for (key in legacyPrefs.all.keys) {
        if (isKeyForCipherStorage(key)) {
          result.add(legacyPrefs.getString(key, null))
        }
      }
      return result
    }

  private fun <T> callSuspendable(block: suspend () -> T): T {
    return runBlocking(coroutineScope.coroutineContext) {
      block()
    }
  }

  private fun getCandidateCipherStorageNamesForDebug(storedCipherStorageName: String?): List<String> {
    if (storedCipherStorageName != null) {
      return listOf(storedCipherStorageName)
    }

    return listOf(
      KnownCiphers.RSA,
      KnownCiphers.AES_CBC,
      KnownCiphers.AES_GCM,
      KnownCiphers.AES_GCM_NO_AUTH,
    )
  }

  private fun getCipherStorageResolutionStrategyForDebug(
    storedCipherStorageName: String?,
  ): String {
    return if (storedCipherStorageName != null) {
      "stored-marker"
    } else {
      "missing-marker/default-rsa"
    }
  }
}
