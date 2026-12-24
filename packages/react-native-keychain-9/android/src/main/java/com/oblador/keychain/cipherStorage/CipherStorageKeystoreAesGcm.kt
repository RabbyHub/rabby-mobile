package com.rabbywallet.keychain9.cipherStorage

import android.annotation.TargetApi
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyInfo
import android.security.keystore.KeyProperties
import android.security.keystore.UserNotAuthenticatedException
import android.util.Log
import com.facebook.react.bridge.ReactApplicationContext
import com.rabbywallet.keychain9.KeychainModule.KnownCiphers
import com.rabbywallet.keychain9.AES_AUTH_WINDOW_SECONDS
import com.rabbywallet.keychain9.SecurityLevel
import com.rabbywallet.keychain9.KeyTarget
import com.rabbywallet.keychain9.ReadKey
import com.rabbywallet.keychain9.StrongBoxVerificationFailure
import com.rabbywallet.keychain9.WriteAuthentication
import com.rabbywallet.keychain9.authenticationAgeMs
import com.rabbywallet.keychain9.isVerificationFailure
import com.rabbywallet.keychain9.provisionCandidate
import com.rabbywallet.keychain9.accepts
import com.rabbywallet.keychain9.resultHandler.CryptoContext
import com.rabbywallet.keychain9.resultHandler.CryptoOperation
import com.rabbywallet.keychain9.resultHandler.ResultHandler
import com.rabbywallet.keychain9.resultHandler.ResultHandlerNonInteractive
import com.rabbywallet.keychain9.exceptions.CryptoFailedException
import com.rabbywallet.keychain9.exceptions.KeyStoreAccessException
import java.io.IOException
import java.security.GeneralSecurityException
import java.security.KeyStore
import java.security.Key
import java.security.spec.KeySpec
import java.util.concurrent.atomic.AtomicInteger
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec

@TargetApi(Build.VERSION_CODES.M)
class CipherStorageKeystoreAesGcm(reactContext: ReactApplicationContext, private val requiresBiometricAuth: Boolean) :
    CipherStorageBase(reactContext) {

    // region Constants
    /** AES */
    companion object {
        const val ALGORITHM_AES = KeyProperties.KEY_ALGORITHM_AES

        /** GCM */
        const val BLOCK_MODE_GCM = KeyProperties.BLOCK_MODE_GCM

        /** PKCS7 */
        const val PADDING_NONE = KeyProperties.ENCRYPTION_PADDING_NONE

        /** Transformation path. */
        const val ENCRYPTION_TRANSFORMATION = "$ALGORITHM_AES/$BLOCK_MODE_GCM/$PADDING_NONE"

        /** Key size. */
        const val ENCRYPTION_KEY_SIZE = 256

        /**
         * Authenticators an auth-bound key accepts on API 30+. Accepting the
         * device credential binds the key to the lock-screen SID, which every
         * biometric auth token also carries, so the key keeps working after
         * fingerprints are added or removed. A key bound to strong biometrics
         * alone is tied to the enrolled set and rejects every later token with
         * "User not authenticated" once that set changes.
         */
        const val AUTH_BOUND_KEY_AUTHENTICATORS =
            KeyProperties.AUTH_BIOMETRIC_STRONG or KeyProperties.AUTH_DEVICE_CREDENTIAL

        /**
         * Whether an auth-bound key must be replaced before a write because it
         * was created with other authenticators. [keyAuthenticators] is null
         * when the key's info could not be read, and API levels before 30 do
         * not report it, so neither case replaces the key.
         */
        internal fun hasOutdatedAuthenticators(
            requiresBiometricAuth: Boolean,
            apiLevel: Int,
            keyAuthenticators: Int?
        ): Boolean =
            requiresBiometricAuth &&
                apiLevel >= Build.VERSION_CODES.R &&
                keyAuthenticators != null &&
                keyAuthenticators != AUTH_BOUND_KEY_AUTHENTICATORS

        /**
         * Whether a read must offer biometrics alone because the key would
         * reject a device-credential auth token. Unknown authenticators and
         * keys from before API 30 (bound to the lock-screen SID) do not.
         */
        internal fun rejectsDeviceCredential(
            requiresBiometricAuth: Boolean,
            apiLevel: Int,
            keyAuthenticators: Int?
        ): Boolean =
            requiresBiometricAuth &&
                apiLevel >= Build.VERSION_CODES.R &&
                keyAuthenticators != null &&
                (keyAuthenticators and KeyProperties.AUTH_DEVICE_CREDENTIAL) == 0
    }

    // endregion

    // region Configuration
    override fun getCipherStorageName(): String = when (requiresBiometricAuth) {
        true -> KnownCiphers.AES_GCM
        false -> KnownCiphers.AES_GCM_NO_AUTH
    }

    /** API23 is a requirement. */
    override fun getMinSupportedApiLevel(): Int = Build.VERSION_CODES.M

    /** It can guarantee security levels up to SECURE_HARDWARE/SE/StrongBox */
    override fun securityLevel(): SecurityLevel = SecurityLevel.SECURE_HARDWARE

    /** Biometry is Not Supported. */
    override fun isBiometrySupported(): Boolean = requiresBiometricAuth

    internal val supportsStrongBox: Boolean get() = isStrongboxAvailable

    /** AES. */
    override fun getEncryptionAlgorithm(): String = ALGORITHM_AES

    /** AES/CBC/PKCS7Padding */
    override fun getEncryptionTransformation(): String = ENCRYPTION_TRANSFORMATION

    // endregion

    // region Overrides

    @Throws(CryptoFailedException::class)
    override fun encrypt(
        handler: ResultHandler,
        alias: String,
        username: String,
        password: String,
        level: SecurityLevel
    ) {

        throwIfInsufficientLevel(level)

        val safeAlias = getDefaultAliasIfEmpty(alias, getDefaultAliasServiceName())
        val key = extractGeneratedKey(safeAlias, level, AtomicInteger(1))
        encryptWithKey(handler, safeAlias, key, username, password)
    }

    private fun encryptWithKey(
        handler: ResultHandler,
        alias: String,
        key: Key,
        username: String,
        password: String,
        auth: WriteAuthentication? = null
    ) {
        try {
            handler.onEncrypt(
                CipherStorage.EncryptionResult(
                    encryptString(key, username), encryptString(key, password), this
                ),
                null
            )
        } catch (ex: UserNotAuthenticatedException) {
            handler.askAccessPermissions(
                CryptoContext(
                    alias, key, password.toByteArray(), username.toByteArray(), CryptoOperation.ENCRYPT
                ).apply { writeAuthentication = auth }
            )
        } catch (fail: Throwable) {
            handler.onEncrypt(null, fail)
        }
    }

    /**
     * Called under the module mutex, only for a non-live alias. Provisioning
     * succeeds on some broken StrongBox implementations. Reload the actual
     * generated key and verify both ciphertexts before publishing either.
     * A StrongBox candidate that cannot be generated or checked becomes
     * [com.rabbywallet.keychain9.StrongBoxUnavailable]; one whose encrypt or
     * round-trip decrypt rejects the fresh auth token (-26) or ciphertext
     * (-30) after the cipher began becomes [StrongBoxVerificationFailure].
     */
    internal suspend fun encryptVerified(
        handler: ResultHandler,
        alias: String,
        username: String,
        password: String,
        level: SecurityLevel,
        target: KeyTarget,
        auth: WriteAuthentication?
    ): CipherStorage.EncryptionResult {
        val safeAlias = getDefaultAliasIfEmpty(alias, getDefaultAliasServiceName())
        val key = provisionCandidate(
            target,
            onUnavailable = { Log.w(LOG_TAG, "StrongBox cannot hold this key, using the TEE", it) }
        ) {
            generateCheckedKey(safeAlias, level, target, auth)
        }

        fun verify(encrypted: CipherStorage.EncryptionResult, fresh: Boolean): CipherStorage.EncryptionResult {
            val reloaded = extractKey(getKeyStoreAndLoad(), safeAlias, AtomicInteger(0), false)!!
            // Preserve post-begin rejections so the original StrongBox policy can distinguish them.
            fun decrypt(bytes: ByteArray): String = decryptBytes(
                reloaded, bytes, IV.decrypt, keepSecureRejection = true,
                cipher = if (fresh) Cipher.getInstance(ENCRYPTION_TRANSFORMATION) else getCachedInstance()
            )
            auth?.stage = "verify_first"
            if (decrypt(encrypted.username) != username) throw CryptoFailedException("Keychain round trip failed")
            auth?.stage = "verify_second"
            if (decrypt(encrypted.password) != password) throw CryptoFailedException("Keychain round trip failed")
            return encrypted
        }

        try {
            encryptWithKey(handler, safeAlias, key, username, password, auth)
            CryptoFailedException.reThrowOnError(handler.error)
            val encrypted = handler.encryptionResult ?: throw CryptoFailedException("No encrypted entry")
            return verify(encrypted, fresh = false)
        } catch (error: Exception) {
            if (target == KeyTarget.STRONGBOX && isVerificationFailure(error)) {
                throw StrongBoxVerificationFailure(error)
            }
            if (auth == null) throw error
            return auth.retry(error, age = { authenticationAgeMs(applicationContext, it) }) {
                // Never re-enter encryptWithKey here: it could launch another prompt.
                fun encrypt(value: String) =
                    encryptString(key, value, IV.encrypt, Cipher.getInstance(ENCRYPTION_TRANSFORMATION))
                val encrypted = handler.encryptionResult ?: CipherStorage.EncryptionResult(
                    encrypt(username), encrypt(password), this
                )
                verify(encrypted, fresh = true)
            }
        }
    }

    /**
     * Generate the candidate for [target] and check that it requires the
     * same user authentication, at the required level and in the requested
     * secure component. The caller never publishes a key that fails this.
     */
    private fun generateCheckedKey(
        alias: String, level: SecurityLevel, target: KeyTarget, auth: WriteAuthentication?
    ): Key {
        val key = when (target) {
            KeyTarget.STRONGBOX -> tryGenerateStrongBoxSecurityKey(alias)
            KeyTarget.TEE -> tryGenerateRegularSecurityKey(alias)
            KeyTarget.DEFAULT -> {
                generateKeyAndStoreUnderAlias(alias, level)
                extractKey(getKeyStoreAndLoad(), alias, AtomicInteger(0), false)!!
            }
        }
        val info = getKeyInfo(key)
        val authenticators = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) info.userAuthenticationType else null
        if (info.isUserAuthenticationRequired != requiresBiometricAuth ||
            hasOutdatedAuthenticators(requiresBiometricAuth, Build.VERSION.SDK_INT, authenticators) ||
            !validateKeySecurityLevel(level, key)) {
            throw CryptoFailedException("Generated key does not meet authentication or security requirements")
        }
        val location = getKeyLocation(info)
        auth?.keyLocation = location
        if (!target.accepts(location)) {
            throw CryptoFailedException("Unexpected key location for $target: $location")
        }
        return key
    }

    /** Redirect call to [decrypt] method. */
    @Throws(CryptoFailedException::class)
    override fun decrypt(
        handler: ResultHandler,
        alias: String,
        username: ByteArray,
        password: ByteArray,
        level: SecurityLevel
    ) {
        decryptWithPromptPolicy(handler, alias, username, password, level, false)
    }

    @Throws(CryptoFailedException::class)
    override fun decryptWithPromptPolicy(
        handler: ResultHandler,
        alias: String,
        username: ByteArray,
        password: ByteArray,
        level: SecurityLevel,
        allowAuthenticatedSessionReuse: Boolean,
        allowKeyStoreRecovery: Boolean
    ) {
        throwIfInsufficientLevel(level)

        val safeAlias = getDefaultAliasIfEmpty(alias, getDefaultAliasServiceName())
        val retries = AtomicInteger(1)
        var key: Key? = null

        try {
            // A read cannot repair a lost key by generating a new one.
            val extractedKey = extractGeneratedKey(
                safeAlias, level, retries, allowKeyStoreRecovery && !requiresBiometricAuth
            )
            key = extractedKey

            if (allowAuthenticatedSessionReuse || !requiresBiometricAuth) {
                val read = (handler as? ResultHandlerNonInteractive)?.readAuthentication
                if (!requiresBiometricAuth) read?.startedWithoutAuth()
                val first = decryptBytes(extractedKey, username)
                read?.stage = "decrypt_second"
                val results =
                    CipherStorage.DecryptionResult(
                        first,
                        decryptBytes(extractedKey, password)
                    )

                handler.onDecrypt(results, null)
                return
            }

            val context =
                CryptoContext(
                    safeAlias,
                    extractedKey,
                    password,
                    username,
                    CryptoOperation.DECRYPT
                )

            handler.askAccessPermissions(context)
        } catch (ex: UserNotAuthenticatedException) {
            // A missing key or a strictly non-interactive verification cannot ask for access.
            // Preserve the actual reason instead of reporting a generic prompt failure.
            if (key == null || handler is ResultHandlerNonInteractive) {
                handler.onDecrypt(null, ex)
                return
            }
            Log.d(LOG_TAG, "Unlock of keystore is needed. Error: ${ex.message}", ex)
            // expected that KEY instance is extracted and we caught exception on decryptBytes operation
            val context =
                CryptoContext(safeAlias, key, password, username, CryptoOperation.DECRYPT)

            handler.askAccessPermissions(context)
        } catch (fail: Throwable) {
            // any other exception treated as a failure
            handler.onDecrypt(null, fail)
        }
    }

    /** The active slot must still contain a key with the expected authentication policy. */
    internal fun reloadForRead(alias: String): ReadKey? {
        val safeAlias = getDefaultAliasIfEmpty(alias, getDefaultAliasServiceName())
        val key = extractKey(getKeyStoreAndLoad(), safeAlias, AtomicInteger(0), false) ?: return null
        val info = getKeyInfo(key)
        if (info.isUserAuthenticationRequired != requiresBiometricAuth) return null
        return ReadKey(key, getKeyLocation(info),
            if (requiresBiometricAuth) info.userAuthenticationValidityDurationSeconds else null)
    }

    /** Re-read both original fields. No prompt handler or key provisioning is reachable here. */
    internal fun decryptFresh(key: Key, username: ByteArray, password: ByteArray): CipherStorage.DecryptionResult {
        fun decrypt(bytes: ByteArray) = decryptBytes(
            key, bytes, IV.decrypt, keepSecureRejection = true,
            cipher = Cipher.getInstance(ENCRYPTION_TRANSFORMATION)
        )
        return CipherStorage.DecryptionResult(decrypt(username), decrypt(password))
    }

    // endregion

    // region Implementation

    /** Get builder for encryption and decryption operations with required user Authentication. */

    @Throws(GeneralSecurityException::class)
    override fun getKeyGenSpecBuilder(alias: String): KeyGenParameterSpec.Builder =
        getKeyGenSpecBuilder(alias, false)

    /** Get encryption algorithm specification builder instance. */

    @Throws(GeneralSecurityException::class)
    override fun getKeyGenSpecBuilder(
        alias: String,
        isForTesting: Boolean
    ): KeyGenParameterSpec.Builder {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            throw KeyStoreAccessException("Unsupported API${Build.VERSION.SDK_INT} version detected.")
        }

        val purposes = KeyProperties.PURPOSE_DECRYPT or KeyProperties.PURPOSE_ENCRYPT

        val validityDuration = AES_AUTH_WINDOW_SECONDS
        val keyGenParameterSpecBuilder =
            KeyGenParameterSpec.Builder(alias, purposes)
                .setBlockModes(BLOCK_MODE_GCM)
                .setEncryptionPaddings(PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .setKeySize(ENCRYPTION_KEY_SIZE)

        if(requiresBiometricAuth) {
            keyGenParameterSpecBuilder.setUserAuthenticationRequired(true)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                keyGenParameterSpecBuilder.setUserAuthenticationParameters(
                    validityDuration, AUTH_BOUND_KEY_AUTHENTICATORS
                )
            } else {
                // Before API 30 a key with a validity duration is bound to the
                // lock-screen SID and accepts any secure lock-screen auth.
                keyGenParameterSpecBuilder.setUserAuthenticationValidityDurationSeconds(
                    validityDuration
                )
            }
        }

        return keyGenParameterSpecBuilder
    }

    /**
     * Whether a read of [alias] must offer biometrics alone: a key created for
     * strong biometrics only rejects a device-credential auth token, so a
     * passcode in the prompt would pass and the decrypt would still fail.
     * Such a key is replaced by the next write.
     */
    fun keyRejectsDeviceCredential(alias: String): Boolean {
        if (!requiresBiometricAuth || Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            return false
        }

        val safeAlias = getDefaultAliasIfEmpty(alias, getDefaultAliasServiceName())
        val keyAuthenticators =
            try {
                readKeyInfo(getKeyStoreAndLoad(), safeAlias)?.userAuthenticationType
            } catch (fail: Exception) {
                Log.w(LOG_TAG, "Could not load the keystore for key $safeAlias", fail)
                null
            }

        return rejectsDeviceCredential(requiresBiometricAuth, Build.VERSION.SDK_INT, keyAuthenticators)
    }

    /** The key's info, or null when it is missing or unreadable. */
    private fun readKeyInfo(keyStore: KeyStore, safeAlias: String): KeyInfo? =
        try {
            if (!keyStore.containsAlias(safeAlias)) {
                null
            } else {
                keyStore.getKey(safeAlias, null)?.let { getKeyInfo(it) }
            }
        } catch (fail: Exception) {
            Log.w(LOG_TAG, "Could not read the info of key $safeAlias", fail)
            null
        }

    /** Get information about provided key. */

    @Throws(GeneralSecurityException::class)
    override fun getKeyInfo(key: Key): KeyInfo {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            throw KeyStoreAccessException("Unsupported API${Build.VERSION.SDK_INT} version detected.")
        }

        val factory = SecretKeyFactory.getInstance(key.algorithm, KEYSTORE_TYPE)
        val keySpec: KeySpec = factory.getKeySpec(key as SecretKey, KeyInfo::class.java)

        return keySpec as KeyInfo
    }

    /** Try to generate key from provided specification. */

    @Throws(GeneralSecurityException::class)
    override fun generateKey(spec: KeyGenParameterSpec): Key {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            throw KeyStoreAccessException("Unsupported API${Build.VERSION.SDK_INT} version detected.")
        }

        val generator = KeyGenerator.getInstance(getEncryptionAlgorithm(), KEYSTORE_TYPE)

        // initialize key generator
        generator.init(spec)

        return generator.generateKey()
    }

    /** Decrypt provided bytes to a string. */

    // endregion

    // region Initialization Vector encrypt/decrypt support

    /** Initialization vector support. */
    object IV {
        /** Encryption/Decryption initialization vector length. */
        const val IV_LENGTH = 12
        const val TAG_LENGTH = 128

        /** Save Initialization vector to output stream. */
        val encrypt = EncryptStringHandler { cipher, key, output ->
            cipher.init(Cipher.ENCRYPT_MODE, key)
            val iv = cipher.iv
            output.write(iv, 0, iv.size)
        }

        /** Read initialization vector from input stream and configure cipher by it. */
        val decrypt = DecryptBytesHandler { cipher, key, input ->
            val iv = ByteArray(IV_LENGTH)
            val result = input.read(iv, 0, IV_LENGTH)
            if (result != IV_LENGTH) throw IOException("Input stream has insufficient data.")
            val spec = GCMParameterSpec(TAG_LENGTH, iv)
            cipher.init(Cipher.DECRYPT_MODE, key, spec)
        }
    }


    @Throws(GeneralSecurityException::class, IOException::class)
    override fun encryptString(key: Key, value: String): ByteArray =
        encryptString(key, value, IV.encrypt)


    @Throws(GeneralSecurityException::class, IOException::class)
    override fun decryptBytes(key: Key, bytes: ByteArray): String =
        decryptBytes(key, bytes, IV.decrypt)

    // endregion
}
