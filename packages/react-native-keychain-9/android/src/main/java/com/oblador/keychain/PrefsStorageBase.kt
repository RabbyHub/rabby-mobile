package com.rabbywallet.keychain9

import com.rabbywallet.keychain9.KeychainModule.KnownCiphers
import com.rabbywallet.keychain9.cipherStorage.CipherStorage.CipherResult
import com.rabbywallet.keychain9.cipherStorage.CipherStorage.EncryptionResult

interface PrefsStorageBase {
  class ResultSet(
    @JvmField @field:KnownCiphers @param:KnownCiphers val cipherStorageName: String,
    usernameBytes: ByteArray?,
    passwordBytes: ByteArray?,
    val alternate: Boolean = false,
  ) : CipherResult<ByteArray?>(usernameBytes, passwordBytes)

  class DebugEntry(
    val service: String,
    val hasEntry: Boolean,
    val hasUsername: Boolean,
    val hasPassword: Boolean,
    val hasCipherStorageMarker: Boolean,
    val storedUsernameBase64: String?,
    val storedPasswordBase64: String?,
    val storedCipherStorageMarkerValue: String?,
    val storedCipherStorageName: String?,
    val resolvedCipherStorageName: String?,
    val candidateCipherStorageNames: List<String>,
    val cipherStorageResolutionStrategy: String?,
    val usernameByteSize: Int?,
    val passwordByteSize: Int?,
    val alternate: Boolean = false,
  )

  fun getEncryptedEntry(service: String): ResultSet?

  fun removeEntry(service: String)

  fun storeEncryptedEntry(
    service: String,
    encryptionResult: EncryptionResult,
    alternate: Boolean = false,
    incompatibleBuild: String? = null,
  )

  class WriteState(
    val cipher: String?,
    val alternate: Boolean,
    val incompatibleBuild: String?,
  )

  fun getWriteState(service: String): WriteState

  fun getDebugEntry(service: String): DebugEntry

  fun removeCipherStorageMarker(service: String): Boolean

  /**
   * List all types of cipher which are involved in en/decryption of the data stored herein.
   *
   * A cipher type is stored together with the datum upon encryption so the datum can later be
   * decrypted using correct cipher. This way, a [PrefsStorageBase] can involve different ciphers
   * for different data. This method returns all ciphers involved with this storage.
   *
   * @return set of cipher names
   */
  val usedCipherNames: Set<String?>

  companion object {
    const val KEYCHAIN_DATA = "RN_KEYCHAIN"

    fun getKeyForUsername(service: String): String {
      return "$service:u"
    }

    fun getKeyForPassword(service: String): String {
      return "$service:p"
    }

    fun getKeyForCipherStorage(service: String): String {
      return "$service:c"
    }

    fun isKeyForCipherStorage(key: String): Boolean {
      return key.endsWith(":c")
    }
  }
}
