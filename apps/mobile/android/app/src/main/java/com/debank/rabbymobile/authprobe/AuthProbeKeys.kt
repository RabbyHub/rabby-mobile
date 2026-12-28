package com.debank.rabbymobile.authprobe

import android.content.pm.PackageManager
import android.content.Context
import android.os.Build
import android.security.KeyStoreException
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyInfo
import android.security.keystore.KeyProperties
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec

/** One key configuration under test. [id] is the label used in the report. */
internal enum class ProbeKey(
  val id: String,
  /** Seconds a successful unlock keeps the key usable. 0 asks for every single use. */
  val windowSeconds: Int,
  val acceptsPasscode: Boolean,
  val strongBox: Boolean
) {
  /** What the app uses today: strong biometrics or screen lock, five seconds. */
  WINDOW_ANY_TEE("w5_any_tee", 5, true, false),
  WINDOW_ANY_STRONGBOX("w5_any_sb", 5, true, true),
  /** What the app used before 0.7.4. */
  WINDOW_BIOMETRIC_TEE("w5_bio_tee", 5, false, false),
  LONG_WINDOW_TEE("w60_any_tee", 60, true, false),
  EACH_USE_TEE("each_tee", 0, false, false),
  EACH_USE_STRONGBOX("each_sb", 0, false, true);

  val alias: String get() = "$ALIAS_PREFIX$id"

  /** Before API 30 the accepted unlock methods cannot be chosen for a time window. */
  fun isSupported(context: Context): Boolean =
    (!strongBox || hasStrongBox(context)) &&
      (this != WINDOW_BIOMETRIC_TEE || Build.VERSION.SDK_INT >= Build.VERSION_CODES.R)

  companion object {
    /** Never overlaps the wallet's own keychain aliases. */
    const val ALIAS_PREFIX = "rabby_auth_probe_"
  }
}

internal fun hasStrongBox(context: Context): Boolean =
  Build.VERSION.SDK_INT >= Build.VERSION_CODES.P &&
    context.packageManager.hasSystemFeature(PackageManager.FEATURE_STRONGBOX_KEYSTORE)

/** Fails with the operation that was running, so begin and finish can be told apart. */
internal class ProbeFailure(val stage: String, cause: Throwable) : Exception(stage, cause)

internal inline fun <T> stage(name: String, block: () -> T): T =
  try {
    block()
  } catch (error: Exception) {
    throw ProbeFailure(name, error)
  }

internal object ProbeKeyStore {
  private const val PROVIDER = "AndroidKeyStore"
  private const val TRANSFORMATION = "AES/GCM/NoPadding"
  private const val TAG_BITS = 128

  /** The only thing ever encrypted here. No wallet data reaches this file. */
  private val DUMMY_TEXT = "rabby fingerprint test".toByteArray()

  fun generate(key: ProbeKey): SecretKey {
    val builder = KeyGenParameterSpec.Builder(
      key.alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
    )
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
      .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
      .setRandomizedEncryptionRequired(true)
      .setKeySize(256)
      .setUserAuthenticationRequired(true)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      val passcode = if (key.acceptsPasscode) KeyProperties.AUTH_DEVICE_CREDENTIAL else 0
      builder.setUserAuthenticationParameters(
        key.windowSeconds, KeyProperties.AUTH_BIOMETRIC_STRONG or passcode
      )
    } else {
      @Suppress("DEPRECATION")
      builder.setUserAuthenticationValidityDurationSeconds(
        if (key.windowSeconds == 0) -1 else key.windowSeconds
      )
    }
    if (key.strongBox && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      builder.setIsStrongBoxBacked(true)
    }
    return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, PROVIDER).run {
      init(builder.build())
      generateKey()
    }
  }

  fun location(key: SecretKey): String {
    val info = SecretKeyFactory.getInstance(key.algorithm, PROVIDER)
      .getKeySpec(key, KeyInfo::class.java) as KeyInfo
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      return when (info.securityLevel) {
        KeyProperties.SECURITY_LEVEL_STRONGBOX -> "strongbox"
        KeyProperties.SECURITY_LEVEL_TRUSTED_ENVIRONMENT -> "tee"
        KeyProperties.SECURITY_LEVEL_SOFTWARE -> "software"
        else -> "unknown"
      }
    }
    @Suppress("DEPRECATION")
    return if (info.isInsideSecureHardware) "hardware" else "software"
  }

  fun deleteAll() {
    val store = KeyStore.getInstance(PROVIDER).apply { load(null) }
    store.aliases().toList()
      .filter { it.startsWith(ProbeKey.ALIAS_PREFIX) }
      .forEach { alias -> runCatching { store.deleteEntry(alias) } }
  }

  fun beginEncrypt(key: SecretKey): Cipher =
    Cipher.getInstance(TRANSFORMATION).apply { init(Cipher.ENCRYPT_MODE, key) }

  fun beginDecrypt(key: SecretKey, iv: ByteArray): Cipher =
    Cipher.getInstance(TRANSFORMATION).apply {
      init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(TAG_BITS, iv))
    }

  fun finishEncrypt(cipher: Cipher): ByteArray = cipher.doFinal(DUMMY_TEXT)

  fun finishDecrypt(cipher: Cipher, encrypted: ByteArray) {
    check(cipher.doFinal(encrypted).contentEquals(DUMMY_TEXT)) { "round trip mismatch" }
  }

  /** Encrypts and decrypts within one unlock window, like the app does. */
  fun roundTrip(key: SecretKey) {
    val encrypt = stage("encrypt_begin") { beginEncrypt(key) }
    val encrypted = stage("encrypt_finish") { finishEncrypt(encrypt) }
    val decrypt = stage("decrypt_begin") { beginDecrypt(key, encrypt.iv) }
    stage("decrypt_finish") { finishDecrypt(decrypt, encrypted) }
  }
}

/** Class names, numeric Keystore codes and the system's own short message. */
internal fun describeError(error: Throwable): String =
  generateSequence(if (error is ProbeFailure) error.cause else error) { it.cause }
    .take(5)
    .joinToString(" <- ") { cause ->
      val code = if (Build.VERSION.SDK_INT >= 33 && cause is KeyStoreException) {
        "[${cause.numericErrorCode}]"
      } else ""
      // No ':' or '=': the Sentry scrubber drops text that looks like "token: value".
      val message = cause.message?.replace(Regex("[:=\\s]+"), " ")?.take(160).orEmpty()
      "${cause.javaClass.simpleName}$code $message".trim()
    }
