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
import com.rabbywallet.keychain9.SecurityLevel
import com.rabbywallet.keychain9.resultHandler.CryptoContext
import com.rabbywallet.keychain9.resultHandler.CryptoOperation
import com.rabbywallet.keychain9.resultHandler.ResultHandler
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

        /**
         * Whether a new key may be generated in StrongBox. Auth-bound keys
         * stay in the TEE: on several StrongBox devices (Galaxy Z Flip7 and
         * S26, Xiaomi 15, Motorola edge 50, Solana Seeker) the auth-bound key
         * fails with VERIFICATION_FAILED after a successful prompt, on the
         * write on some devices and on every read on others, so biometric
         * unlock can never work there. The TEE still enforces the user auth.
         */
        internal fun allowsStrongBox(requiresBiometricAuth: Boolean): Boolean =
            !requiresBiometricAuth

        /**
         * Whether an existing auth-bound key lives in StrongBox, where
         * [allowsStrongBox] no longer puts one. [keySecurityLevel] is
         * [KeyInfo.getSecurityLevel], which API levels before 31 do not
         * report, so such keys are kept there.
         */
        internal fun isAuthBoundStrongBoxKey(
            requiresBiometricAuth: Boolean,
            apiLevel: Int,
            keySecurityLevel: Int?
        ): Boolean =
            requiresBiometricAuth &&
                apiLevel >= Build.VERSION_CODES.S &&
                keySecurityLevel == KeyProperties.SECURITY_LEVEL_STRONGBOX

        /**
         * Whether a write must replace the existing key instead of reusing
         * it: one created with other authenticators, or one in StrongBox.
         */
        internal fun shouldReplaceKeyBeforeWrite(
            requiresBiometricAuth: Boolean,
            apiLevel: Int,
            keyAuthenticators: Int?,
            keySecurityLevel: Int?
        ): Boolean =
            hasOutdatedAuthenticators(requiresBiometricAuth, apiLevel, keyAuthenticators) ||
                isAuthBoundStrongBoxKey(requiresBiometricAuth, apiLevel, keySecurityLevel)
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

    override fun allowsStrongBoxKeys(): Boolean = allowsStrongBox(requiresBiometricAuth)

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
        val retries = AtomicInteger(1)
        var key: Key? = null

        try {
            dropKeyThatWriteMustReplace(safeAlias)
            key = extractGeneratedKey(safeAlias, level, retries)

            val result = CipherStorage.EncryptionResult(
                encryptString(key, username), encryptString(key, password), this
            )
            handler.onEncrypt(result, null)
        } catch (ex: UserNotAuthenticatedException) {
            Log.d(LOG_TAG, "Unlock of keystore is needed. Error: ${ex.message}", ex)
            val context = CryptoContext(
                safeAlias,
                key!!,
                password.toByteArray(),
                username.toByteArray(),
                CryptoOperation.ENCRYPT
            )

            handler.askAccessPermissions(context)
        } catch (fail: Throwable) {
            handler.onEncrypt(null, fail)
        }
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
            val extractedKey = extractGeneratedKey(safeAlias, level, retries, allowKeyStoreRecovery)
            key = extractedKey

            if (allowAuthenticatedSessionReuse || !requiresBiometricAuth) {
                val results =
                    CipherStorage.DecryptionResult(
                        decryptBytes(extractedKey, username),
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
            Log.d(LOG_TAG, "Unlock of keystore is needed. Error: ${ex.message}", ex)
            // expected that KEY instance is extracted and we caught exception on decryptBytes operation
            val context =
                CryptoContext(safeAlias, key!!, password, username, CryptoOperation.DECRYPT)

            handler.askAccessPermissions(context)
        } catch (fail: Throwable) {
            // any other exception treated as a failure
            handler.onDecrypt(null, fail)
        }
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

        val validityDuration = 5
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
     * A write replaces the whole entry, so a key the current spec would not
     * create (other authenticators, or StrongBox) is dropped and the write
     * generates the current one. Reads never do this: the stored entry is
     * still encrypted with that key.
     */
    @Throws(GeneralSecurityException::class)
    private fun dropKeyThatWriteMustReplace(safeAlias: String) {
        if (!requiresBiometricAuth || Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            return
        }

        val keyStore = getKeyStoreAndLoad()
        val keyInfo = readKeyInfo(keyStore, safeAlias) ?: return
        val keyAuthenticators = keyInfo.userAuthenticationType
        val keySecurityLevel =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) keyInfo.securityLevel else null

        if (
            shouldReplaceKeyBeforeWrite(
                requiresBiometricAuth,
                Build.VERSION.SDK_INT,
                keyAuthenticators,
                keySecurityLevel
            )
        ) {
            Log.i(
                LOG_TAG,
                "Replacing key $safeAlias created with authenticators $keyAuthenticators " +
                    "at security level $keySecurityLevel"
            )
            keyStore.deleteEntry(safeAlias)
        }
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
