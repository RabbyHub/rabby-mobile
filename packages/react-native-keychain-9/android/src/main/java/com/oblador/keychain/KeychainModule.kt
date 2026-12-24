package com.rabbywallet.keychain9

import android.content.Context
import android.os.Build
import android.text.TextUtils
import android.util.Log
import androidx.annotation.StringDef
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt.PromptInfo
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import com.facebook.react.module.annotations.ReactModule
import com.rabbywallet.keychain9.cipherStorage.CipherStorage
import com.rabbywallet.keychain9.cipherStorage.CipherStorage.DecryptionResult
import com.rabbywallet.keychain9.cipherStorage.CipherStorageBase
import com.rabbywallet.keychain9.cipherStorage.CipherStorageKeystoreAesCbc
import com.rabbywallet.keychain9.cipherStorage.CipherStorageKeystoreAesGcm
import com.rabbywallet.keychain9.cipherStorage.CipherStorageKeystoreRsaEcb
import com.rabbywallet.keychain9.resultHandler.ResultHandler
import com.rabbywallet.keychain9.resultHandler.ResultHandlerInteractiveBiometric
import com.rabbywallet.keychain9.resultHandler.ResultHandlerNonInteractive
import com.rabbywallet.keychain9.resultHandler.ResultHandlerProvider
import com.rabbywallet.keychain9.exceptions.CryptoFailedException
import com.rabbywallet.keychain9.exceptions.EmptyParameterException
import com.rabbywallet.keychain9.exceptions.KeyStoreAccessException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.isActive
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

@ReactModule(name = KeychainModule.KEYCHAIN_MODULE)
@Suppress("unused")
class KeychainModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {
  @StringDef(
    AccessControl.NONE,
    AccessControl.USER_PRESENCE,
    AccessControl.BIOMETRY_ANY,
    AccessControl.BIOMETRY_CURRENT_SET,
    AccessControl.DEVICE_PASSCODE,
    AccessControl.APPLICATION_PASSWORD,
    AccessControl.BIOMETRY_ANY_OR_DEVICE_PASSCODE,
    AccessControl.BIOMETRY_CURRENT_SET_OR_DEVICE_PASSCODE
  )
  internal annotation class AccessControl {
    companion object {
      const val NONE = "None"
      const val USER_PRESENCE = "UserPresence"
      const val BIOMETRY_ANY = "BiometryAny"
      const val BIOMETRY_CURRENT_SET = "BiometryCurrentSet"
      const val DEVICE_PASSCODE = "DevicePasscode"
      const val APPLICATION_PASSWORD = "ApplicationPassword"
      const val BIOMETRY_ANY_OR_DEVICE_PASSCODE = "BiometryAnyOrDevicePasscode"
      const val BIOMETRY_CURRENT_SET_OR_DEVICE_PASSCODE = "BiometryCurrentSetOrDevicePasscode"
    }
  }

  internal annotation class AuthPromptOptions {
    companion object {
      const val TITLE = "title"
      const val SUBTITLE = "subtitle"
      const val DESCRIPTION = "description"
      const val CANCEL = "cancel"
    }
  }

  /** Options mapping keys. */
  internal annotation class Maps {
    companion object {
      const val ACCESS_CONTROL = "accessControl"
      const val ACCESS_GROUP = "accessGroup"
      const val ACCESSIBLE = "accessible"
      const val ANDROID_ALLOW_AUTHENTICATED_SESSION_REUSE =
        "androidAllowAuthenticatedSessionReuse"
      const val ANDROID_VERIFY_RECOVERED_WRITE = "androidVerifyRecoveredWrite"
      const val ANDROID_ALLOW_KEY_STORE_RECOVERY = "androidAllowKeyStoreRecovery"
      const val AUTH_PROMPT = "authenticationPrompt"
      const val AUTH_TYPE = "authenticationType"
      const val SERVICE = "service"
      const val SERVER = "server"
      const val SECURITY_LEVEL = "securityLevel"
      const val RULES = "rules"
      const val USERNAME = "username"
      const val PASSWORD = "password"
      const val STORAGE = "storage"

      /** `userInfo` key of a failed read or write: where the entry's key lives. */
      const val KEY_LOCATION = "keyLocation"
    }
  }

  /** Known error codes. */
  internal annotation class Errors {
    companion object {
      const val E_EMPTY_PARAMETERS = "E_EMPTY_PARAMETERS"
      const val E_CRYPTO_FAILED = "E_CRYPTO_FAILED"
      const val E_KEYSTORE_ACCESS_ERROR = "E_KEYSTORE_ACCESS_ERROR"
      const val E_SUPPORTED_BIOMETRY_ERROR = "E_SUPPORTED_BIOMETRY_ERROR"

      /** Raised for unexpected errors. */
      const val E_UNKNOWN_ERROR = "E_UNKNOWN_ERROR"
    }
  }

  /** Supported ciphers. */
  @StringDef(KnownCiphers.FB, KnownCiphers.AES_CBC, KnownCiphers.AES_GCM, KnownCiphers.RSA)
  annotation class KnownCiphers {
    companion object {
      /** Facebook conceal compatibility lib in use. */
      const val FB = "FacebookConceal"

      /** AES CBC encryption. */
      const val AES_CBC = "KeystoreAESCBC"

      /** Biometric Auth + AES GCM encryption. */
      const val AES_GCM = "KeystoreAESGCM"

      /** AES GCM encryption. */
      const val AES_GCM_NO_AUTH = "KeystoreAESGCM_NoAuth"

      /** Biometric Auth + RSA ECB encryption */
      const val RSA = "KeystoreRSAECB"
    }
  }

  /** Secret manipulation rules. */
  @StringDef(Rules.AUTOMATIC_UPGRADE, Rules.NONE)
  internal annotation class Rules {
    companion object {
      const val NONE = "none"
      const val AUTOMATIC_UPGRADE = "automaticUpgradeToMoreSecuredStorage"
    }
  }

  // endregion
  // region Members
  /** Name-to-instance lookup map. */
  private val cipherStorageMap: MutableMap<String, CipherStorage> = HashMap()

  /** Shared preferences storage. */
  private val prefsStorage: PrefsStorageBase

  /** Launches a coroutine to perform non-blocking UI operations */
  private val coroutineScope = CoroutineScope(Dispatchers.Default + SupervisorJob())

  /** Mutex to prevent concurrent calls to Cipher, which doesn't support multi-threading */
  private val mutex = Mutex()

  // endregion
  // region Initialization
  /** Default constructor. */
  init {
    prefsStorage = DataStorePrefsStorage(reactContext, coroutineScope)
    addCipherStorageToMap(CipherStorageKeystoreAesCbc(reactContext))
    addCipherStorageToMap(CipherStorageKeystoreAesGcm(reactContext, false))
    addCipherStorageToMap(CipherStorageKeystoreAesGcm(reactContext, true))

    // we have a references to newer api that will fail load of app classes in old androids OS
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      addCipherStorageToMap(CipherStorageKeystoreRsaEcb(reactContext))
    }
  }

  /**
   * Warm provider classes without mutating the Android KeyStore.
   *
   * Generating or probing a synthetic secure-hardware key here serializes with
   * the first real credential read on some devices. That makes the first
   * biometric prompt wait for an unrelated background key-generation request.
   */
  private fun internalWarmingBestCipher() {
    try {
      val startTime = System.nanoTime()
      Log.v(KEYCHAIN_MODULE, "warming up started at $startTime")
      val best = cipherStorageForCurrentAPILevel as CipherStorageBase
      best.getCachedInstance()
      best.getKeyStoreAndLoad()
      Log.v(
        KEYCHAIN_MODULE,
        "warming up takes: " +
          TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - startTime) +
          " ms"
      )
    } catch (ex: Throwable) {
      Log.e(KEYCHAIN_MODULE, "warming up failed!", ex)
    }
  }

  // endregion
  // region Overrides
  /** {@inheritDoc} */
  override fun getName(): String {
    return KEYCHAIN_MODULE
  }

  override fun invalidate() {
    super.invalidate()
    if (coroutineScope.isActive) {
      coroutineScope.cancel("$KEYCHAIN_MODULE has been destroyed.")
    }
  }

  /** {@inheritDoc} */
  override fun getConstants(): Map<String, Any> {
    val constants: MutableMap<String, Any> = HashMap()
    constants[SecurityLevel.ANY.jsName()] = SecurityLevel.ANY.name
    constants[SecurityLevel.SECURE_SOFTWARE.jsName()] = SecurityLevel.SECURE_SOFTWARE.name
    constants[SecurityLevel.SECURE_HARDWARE.jsName()] = SecurityLevel.SECURE_HARDWARE.name
    return constants
  }
  // endregion

  // region React Methods
  private fun setGenericPassword(
    alias: String,
    username: String,
    password: String,
    options: ReadableMap?,
    promise: Promise
  ) {
    coroutineScope.launch {
      mutex.withLock {
        var selectedStorage: CipherStorage? = null
        val diagnostics = WriteDiagnostics()
        try {
          throwIfEmptyLoginPassword(username, password)
          val level = getSecurityLevelOrDefault(options)
          val storage = getSelectedStorage(options)
          selectedStorage = storage
          throwIfInsufficientLevel(storage, level)
          val promptInfo = getPromptInfo(options, reactApplicationContext)
          writeCredentials(alias, storage, username, password, level, promptInfo, diagnostics)
          val results = Arguments.createMap()
          results.putString(Maps.SERVICE, alias)
          results.putString(Maps.STORAGE, storage.getCipherStorageName())
          if (diagnostics.auth?.report != null) {
            results.putBoolean("androidWriteRecovered", true)
            diagnostics.auth?.let { results.putAuthRetry(it) }
          }
          promise.resolve(results)
        } catch (e: EmptyParameterException) {
          Log.e(KEYCHAIN_MODULE, e.message, e)
          promise.reject(Errors.E_EMPTY_PARAMETERS, CryptoFailedException.messageForJs(e), e)
        } catch (e: CryptoFailedException) {
          rejectWithKeyLocation(promise, Errors.E_CRYPTO_FAILED, e, selectedStorage, alias,
            diagnostics.failedLocation, diagnostics.auth)
        } catch (fail: Throwable) {
          rejectWithKeyLocation(promise, Errors.E_UNKNOWN_ERROR, fail, selectedStorage, alias,
            diagnostics.failedLocation, diagnostics.auth)
        }
      }
    }
  }

  private class WriteDiagnostics {
    var failedLocation: String? = null
    var auth: WriteAuthentication? = null
  }

  /** A diagnostic bridge failure must not change the result of a committed write. */
  private fun WritableMap.putAuthRetry(auth: WriteAuthentication) {
    val report = auth.report ?: return
    runCatching {
      val details = Arguments.createMap().apply {
        putString("stage", report.stage)
        putString("authenticator", report.authenticator)
        putInt("callbackToFailureMs", report.callbackToFailureMs)
        putInt("authAgeMs", report.authAgeMs)
        putInt("retryAuthAgeMs", report.retryAuthAgeMs)
        if (report.skippedExpired) putBoolean("skippedExpired", true)
      }
      auth.keyLocation?.let { putString(Maps.KEY_LOCATION, it) }
      putMap("authRetry", details)
    }
  }

  private fun WritableMap.putReadRetry(read: ReadAuthentication, recovered: Boolean) {
    val report = read.report ?: return
    runCatching {
      val details = Arguments.createMap().apply {
        putString("reason", report.reason.label)
        putString("stage", report.stage)
        putString("authenticator", report.authenticator)
        report.callbackToFailureMs?.let { putInt("callbackToFailureMs", it) }
        if (report.skippedExpired) putBoolean("skippedExpired", true)
        report.retryFailure?.let { putString("retryFailure", it) }
      }
      putString(Maps.KEY_LOCATION, report.keyLocation)
      putMap("readRetry", details)
      if (recovered) putBoolean("androidReadRecovered", true)
    }
  }

  /** Caller holds the module mutex through verification, persistence and retirement. */
  private suspend fun writeCredentials(
    service: String,
    storage: CipherStorage,
    username: String,
    password: String,
    level: SecurityLevel,
    promptInfo: PromptInfo,
    diagnostics: WriteDiagnostics
  ) {
    val existing = prefsStorage.getWriteState(service)
    val primary = KeySlot(service)
    val previous = existing.cipher?.let { primary.copy(alternate = existing.alternate) }
    val authBound = storage.getCipherStorageName() == KnownCiphers.AES_GCM
    if (!authBound && existing.cipher != KnownCiphers.AES_GCM && !existing.alternate) {
      // Unrelated RSA and passcode-only writes keep their original provisioning.
      try {
        val result = encryptToResult(service, storage, username, password, level, promptInfo)
        prefsStorage.storeEncryptedEntry(service, result)
      } catch (error: Exception) {
        diagnostics.failedLocation = (storage as? CipherStorageBase)?.getKeyLocation(service)
        throw error
      }
      return
    }

    fun discard(slot: KeySlot) {
      val owner = if (slot == previous) {
        existing.cipher?.let(::getCipherStorageByName)
      } else {
        // Record the actual failed location before removing the candidate.
        diagnostics.failedLocation = (storage as? CipherStorageBase)?.getKeyLocation(slot.alias)
        storage
      }
      try {
        owner?.removeKey(slot.alias)
      } catch (e: Exception) {
        Log.w(KEYCHAIN_MODULE, "Could not retire an inactive key", e)
      }
    }

    replaceCredential(service, previous, ::discard) { candidate ->
      if (storage is CipherStorageKeystoreAesGcm) {
        // The reverse migration (generated password -> passcode-capable key)
        // verifies the write too, but never uses the auth-bound fallback policy.
        verifiedAuthBoundWrite(
          strongBoxAvailable = authBound && storage.supportsStrongBox,
          attempt = { target ->
            diagnostics.auth = newEnrollmentAuthentication(authBound, previous)
            storage.encryptVerified(
              getInteractiveHandler(storage, promptInfo), candidate.alias,
              username, password, level, target, diagnostics.auth
            )
          },
          commit = { encrypted ->
            prefsStorage.storeEncryptedEntry(service, encrypted, candidate.alternate)
          }
        )
      } else {
        val result = encryptToResult(candidate.alias, storage, username, password, level, promptInfo)
        prefsStorage.storeEncryptedEntry(service, result, candidate.alternate)
      }
    }
  }

  /**
   * Rejects a failed read or write with where the entry's key lives in
   * `userInfo`, so a failure report can tell a StrongBox key from a TEE one.
   */
  private fun rejectWithKeyLocation(
    promise: Promise,
    code: String,
    fail: Throwable,
    storage: CipherStorage?,
    alias: String,
    location: String? = (storage as? CipherStorageBase)?.getKeyLocation(alias),
    auth: WriteAuthentication? = null,
    read: ReadAuthentication? = null
  ) {
    Log.e(KEYCHAIN_MODULE, fail.message, fail)
    val userInfo = runCatching {
      val failure = keychainFailure(fail)
      if (location == null && auth?.report == null && read == null && failure == null) null
      else Arguments.createMap().apply {
        location?.let { putString(Maps.KEY_LOCATION, it) }
        failure?.let { putString("androidKeychainFailure", it.label) }
        auth?.let { putAuthRetry(it) }
        read?.storageName?.let { putString("keychainStorage", it) }
        read?.let { putReadRetry(it, recovered = false) }
      }
    }.getOrNull()
    promise.reject(code, CryptoFailedException.messageForJs(fail), fail, userInfo)
  }

  @ReactMethod
  fun setGenericPasswordForOptions(
    options: ReadableMap?,
    username: String,
    password: String,
    promise: Promise
  ) {
    val service = getServiceOrDefault(options)
    setGenericPassword(service, username, password, options, promise)
  }

  /** Get Cipher storage instance based on user provided options. */
  @Throws(CryptoFailedException::class)
  private fun getSelectedStorage(options: ReadableMap?): CipherStorage {
    val accessControl = getAccessControlOrDefault(options)
    val useBiometry = getUseBiometry(accessControl)
    val cipherName = getSpecificStorageOrDefault(options)
    var result: CipherStorage? = null
    if (null != cipherName) {
      result = getCipherStorageByName(cipherName)
    }

    // attempt to access none existing storage will force fallback logic.
    if (null == result) {
      result = getCipherStorageForCurrentAPILevel(useBiometry)
    }
    return result
  }

  private fun getGenericPassword(alias: String, options: ReadableMap?, promise: Promise) {
    coroutineScope.launch {
      mutex.withLock {
        var cipher: CipherStorage? = null
        var keyAlias = alias
        val read = ReadAuthentication()
        try {
          val resultSet = prefsStorage.getEncryptedEntry(alias)
          if (resultSet == null) {
            Log.e(KEYCHAIN_MODULE, "No entry found for service: $alias")
            promise.resolve(false)
            return@launch
          }
          keyAlias = KeySlot(alias, resultSet.alternate).alias
          val storageName = resultSet.cipherStorageName
          read.storageName = getCipherStorageByName(storageName)?.getCipherStorageName()
          val rules = getSecurityRulesOrDefault(options)

          // Only check for upgradable ciphers for FacebookConseal as that
          // is the only cipher that can be upgraded
          cipher =
            if (rules == Rules.AUTOMATIC_UPGRADE && storageName == KnownCiphers.FB) {
              // get the best storage
              val accessControl = getAccessControlOrDefault(options)
              val useBiometry = getUseBiometry(accessControl)
              getCipherStorageForCurrentAPILevel(useBiometry)
            } else {
              getCipherStorageByName(storageName)
            }
          val promptInfo =
            getPromptInfo(
              options,
              reactApplicationContext,
              biometricOnly =
                (cipher as? CipherStorageKeystoreAesGcm)?.keyRejectsDeviceCredential(keyAlias) == true
            )
          val decryptionResult =
            decryptCredentials(keyAlias, cipher!!, resultSet, rules, promptInfo, options, read)
          val credentials = Arguments.createMap()
          credentials.putString(Maps.SERVICE, alias)
          credentials.putString(Maps.USERNAME, decryptionResult.username)
          credentials.putString(Maps.PASSWORD, decryptionResult.password)
          credentials.putString(Maps.STORAGE, cipher?.getCipherStorageName())
          credentials.putReadRetry(read, recovered = true)
          promise.resolve(credentials)
        } catch (e: KeyStoreAccessException) {
          rejectWithKeyLocation(promise, Errors.E_KEYSTORE_ACCESS_ERROR, e, cipher, keyAlias, read = read)
        } catch (e: CryptoFailedException) {
          rejectWithKeyLocation(promise, Errors.E_CRYPTO_FAILED, e, cipher, keyAlias, read = read)
        } catch (fail: Throwable) {
          rejectWithKeyLocation(promise, Errors.E_UNKNOWN_ERROR, fail, cipher, keyAlias, read = read)
        }
      }
    }
  }

  @ReactMethod
  fun getAllGenericPasswordServices(promise: Promise) {
    try {
      val services = doGetAllGenericPasswordServices()
      promise.resolve(Arguments.makeNativeArray<Any>(services.toTypedArray()))
    } catch (e: KeyStoreAccessException) {
      promise.reject(Errors.E_KEYSTORE_ACCESS_ERROR, CryptoFailedException.messageForJs(e), e)
    }
  }

  @Throws(KeyStoreAccessException::class)
  private fun doGetAllGenericPasswordServices(): Collection<String> {
    val cipherNames = prefsStorage.usedCipherNames
    val ciphers: MutableCollection<CipherStorage?> = ArrayList(cipherNames.size)
    for (storageName in cipherNames) {
      val cipherStorage = getCipherStorageByName(storageName!!)
      ciphers.add(cipherStorage)
    }
    val result: MutableSet<String> = HashSet()
    for (cipher in ciphers) {
      val aliases = cipher!!.getAllKeys()
      for (alias in aliases) {
        if (alias != WARMING_UP_ALIAS) {
          result.add(alias.removePrefix(KeySlot.PREFIX))
        }
      }
    }
    return result
  }

  @ReactMethod
  fun getGenericPasswordForOptions(options: ReadableMap?, promise: Promise) {
    val service = getServiceOrDefault(options)
    getGenericPassword(service, options, promise)
  }

  private fun resetGenericPassword(alias: String, promise: Promise) {
    coroutineScope.launch {
      mutex.withLock {
        try {
          val primary = KeySlot(alias)
          val stored = prefsStorage.getWriteState(alias)
          val storage = getCipherStorageByName(stored.cipher ?: KnownCiphers.AES_GCM_NO_AUTH)
          // An interrupted write may have left an unreferenced key in the other slot.
          storage?.removeKey(primary.alias)
          storage?.removeKey(primary.other().alias)
          prefsStorage.removeEntry(alias)
          promise.resolve(true)
        } catch (e: KeyStoreAccessException) {
          promise.reject(Errors.E_KEYSTORE_ACCESS_ERROR, CryptoFailedException.messageForJs(e), e)
        } catch (fail: Throwable) {
          promise.reject(Errors.E_UNKNOWN_ERROR, CryptoFailedException.messageForJs(fail), fail)
        }
      }
    }
  }

  @ReactMethod
  fun resetGenericPasswordForOptions(options: ReadableMap?, promise: Promise) {
    val service = getServiceOrDefault(options)
    resetGenericPassword(service, promise)
  }

  @ReactMethod
  fun hasInternetCredentialsForOptions(options: ReadableMap, promise: Promise) {
    val server = options.getString(Maps.SERVER)
    val alias = getAliasOrDefault(server)
    val resultSet = prefsStorage.getEncryptedEntry(alias)
    if (resultSet == null) {
      Log.e(KEYCHAIN_MODULE, "No entry found for service: $alias")
      promise.resolve(false)
      return
    }
    promise.resolve(true)
  }

  @ReactMethod
  fun hasGenericPasswordForOptions(options: ReadableMap?, promise: Promise) {
    val service = getServiceOrDefault(options)
    val resultSet = prefsStorage.getEncryptedEntry(service)
    if (resultSet == null) {
      Log.e(KEYCHAIN_MODULE, "No entry found for service: $service")
      promise.resolve(false)
      return
    }
    promise.resolve(true)
  }

  @ReactMethod
  fun setInternetCredentialsForServer(
    server: String,
    username: String,
    password: String,
    options: ReadableMap?,
    promise: Promise
  ) {
    setGenericPassword(server, username, password, options, promise)
  }

  @ReactMethod
  fun getInternetCredentialsForServer(server: String, options: ReadableMap?, promise: Promise) {
    getGenericPassword(server, options, promise)
  }

  @ReactMethod
  fun resetInternetCredentialsForOptions(options: ReadableMap, promise: Promise) {
    val server = options.getString(Maps.SERVER)
    val alias = getAliasOrDefault(server)
    resetGenericPassword(alias, promise)
  }

  @ReactMethod
  fun getSupportedBiometryType(promise: Promise) {
    try {
      var reply: String? = null
      val strongAvailability =
        DeviceAvailability.getStrongBiometricAuthAvailability(reactApplicationContext)
      if (!strongAvailability.promptProbeAvailable) {
        reply = null
      } else {
        if (DeviceAvailability.isFingerprintAuthAvailable(reactApplicationContext)) {
          reply = FINGERPRINT_SUPPORTED_NAME
        } else if (DeviceAvailability.isFaceAuthAvailable(reactApplicationContext)) {
          reply = FACE_SUPPORTED_NAME
        } else if (DeviceAvailability.isIrisAuthAvailable(reactApplicationContext)) {
          reply = IRIS_SUPPORTED_NAME
        }
      }
      if (
        strongAvailability.androidXStatusCode != BiometricManager.BIOMETRIC_SUCCESS ||
          strongAvailability.api29FingerprintFallbackEligible ||
          strongAvailability.api29FingerprintPromptProbeEligible
      ) {
        Log.i(
          KEYCHAIN_MODULE,
          "Strong biometric availability: api=${Build.VERSION.SDK_INT}, " +
            "androidXStatus=${strongAvailability.androidXStatusCode}, " +
            "androidXWeakStatus=${strongAvailability.androidXWeakStatusCode}, " +
            "permissionsGranted=${strongAvailability.permissionsGranted}, " +
            "legacyFingerprintHardwareDetected=" +
            "${strongAvailability.legacyFingerprintHardwareDetected}, " +
            "legacyFingerprintEnrolled=${strongAvailability.legacyFingerprintEnrolled}, " +
            "promptProbeEligible=" +
            "${strongAvailability.api29FingerprintPromptProbeEligible}, " +
            "source=${strongAvailability.source}"
        )
      }
      promise.resolve(reply)
    } catch (e: Exception) {
      Log.e(KEYCHAIN_MODULE, e.message, e)
      promise.reject(Errors.E_SUPPORTED_BIOMETRY_ERROR, CryptoFailedException.messageForJs(e), e)
    } catch (fail: Throwable) {
      Log.e(KEYCHAIN_MODULE, fail.message, fail)
      promise.reject(Errors.E_UNKNOWN_ERROR, CryptoFailedException.messageForJs(fail), fail)
    }
  }

  @ReactMethod
  fun getGenericPasswordEntryStateForOptions(options: ReadableMap?, promise: Promise) {
    try {
      val service = getServiceOrDefault(options)
      val entry = prefsStorage.getDebugEntry(service)
      val result = Arguments.createMap()

      result.putString(Maps.SERVICE, entry.service)
      result.putBoolean("hasEntry", entry.hasEntry)
      result.putBoolean("hasUsername", entry.hasUsername)
      result.putBoolean("hasPassword", entry.hasPassword)
      promise.resolve(result)
    } catch (fail: Throwable) {
      Log.e(KEYCHAIN_MODULE, fail.message, fail)
      promise.reject(Errors.E_UNKNOWN_ERROR, CryptoFailedException.messageForJs(fail), fail)
    }
  }

  @ReactMethod
  fun getAndroidBiometricPromptOptimization(promise: Promise) {
    try {
      val strongAvailability =
        DeviceAvailability.getStrongBiometricAuthAvailability(reactApplicationContext)
      val result = Arguments.createMap()
      result.putBoolean(
        "api29FingerprintFallbackEligible",
        strongAvailability.api29FingerprintFallbackEligible
      )
      result.putBoolean(
        "api29FingerprintPromptProbeEligible",
        strongAvailability.api29FingerprintPromptProbeEligible
      )
      result.putString("effectiveStrongSource", strongAvailability.source)
      promise.resolve(result)
    } catch (fail: Throwable) {
      Log.e(KEYCHAIN_MODULE, fail.message, fail)
      promise.reject(Errors.E_UNKNOWN_ERROR, CryptoFailedException.messageForJs(fail), fail)
    }
  }

  @ReactMethod
  fun debugGetGenericPasswordStateForOptions(options: ReadableMap?, promise: Promise) {
    try {
      val service = getServiceOrDefault(options)
      val debugEntry = prefsStorage.getDebugEntry(service)
      val keyDebugInfo =
        debugEntry.resolvedCipherStorageName
          ?.let { getCipherStorageByName(it) as? CipherStorageBase }
          ?.getKeyDebugInfo(KeySlot(service, debugEntry.alternate).alias)
      val result = Arguments.createMap()

      result.putString(Maps.SERVICE, debugEntry.service)
      result.putMap("androidBiometricHardware", buildAndroidBiometricHardware())
      result.putMap("androidAuthenticatorCapabilities", buildAndroidAuthenticatorCapabilities())
      result.putBoolean("hasEntry", debugEntry.hasEntry)
      result.putBoolean("hasUsername", debugEntry.hasUsername)
      result.putBoolean("hasPassword", debugEntry.hasPassword)
      result.putBoolean("hasCipherStorageMarker", debugEntry.hasCipherStorageMarker)
      result.putBoolean(
        "isCipherStorageMarkerMissing",
        debugEntry.hasEntry && !debugEntry.hasCipherStorageMarker
      )
      result.putString("storedUsernameBase64", debugEntry.storedUsernameBase64)
      result.putString("storedPasswordBase64", debugEntry.storedPasswordBase64)
      result.putString("storedCipherStorageMarkerValue", debugEntry.storedCipherStorageMarkerValue)
      result.putString("storedCipherStorageName", debugEntry.storedCipherStorageName)
      result.putString("resolvedCipherStorageName", debugEntry.resolvedCipherStorageName)

      val candidateCipherStorageNames = Arguments.createArray()
      debugEntry.candidateCipherStorageNames.forEach { candidate ->
        candidateCipherStorageNames.pushString(candidate)
      }
      result.putArray("candidateCipherStorageNames", candidateCipherStorageNames)

      result.putString("cipherStorageResolutionStrategy", debugEntry.cipherStorageResolutionStrategy)
      putNullableInt(result, "usernameByteSize", debugEntry.usernameByteSize)
      putNullableInt(result, "passwordByteSize", debugEntry.passwordByteSize)

      if (keyDebugInfo != null) {
        result.putString("keystoreAlias", keyDebugInfo.alias)
        result.putBoolean("hasKeystoreAlias", keyDebugInfo.hasAlias)
        result.putString("keystoreKeyAlgorithm", keyDebugInfo.keyAlgorithm)
        result.putString("keystoreSecurityLevel", keyDebugInfo.securityLevelName)
        result.putString("keystoreKeyLocation", keyDebugInfo.keyLocation)
        putNullableBoolean(
          result,
          "keystoreInsideSecureHardware",
          keyDebugInfo.isInsideSecureHardware
        )
        putNullableBoolean(
          result,
          "keystoreUserAuthenticationRequired",
          keyDebugInfo.isUserAuthenticationRequired
        )
        putNullableInt(
          result,
          "keystoreUserAuthenticationValidityDurationSeconds",
          keyDebugInfo.userAuthenticationValidityDurationSeconds
        )
        putNullableInt(result, "keystoreUserAuthenticationType", keyDebugInfo.userAuthenticationType)
        if (keyDebugInfo.blockModes != null) {
          result.putString("keystoreBlockModes", TextUtils.join(",", keyDebugInfo.blockModes))
        } else {
          result.putNull("keystoreBlockModes")
        }
        putNullableInt(result, "keystorePurposes", keyDebugInfo.purposes)
        putNullableBoolean(
          result,
          "keystoreIsCompatibleWithCurrentCipher",
          keyDebugInfo.isCompatibleWithCurrentCipher
        )
        result.putString("keystorePublicKeySha256", keyDebugInfo.publicKeySha256)
        result.putString("keystoreDebugErrorMessage", keyDebugInfo.errorMessage)
      } else {
        result.putString("keystoreAlias", service)
        result.putBoolean("hasKeystoreAlias", false)
        result.putNull("keystoreKeyAlgorithm")
        result.putNull("keystoreSecurityLevel")
        result.putNull("keystoreInsideSecureHardware")
        result.putNull("keystoreUserAuthenticationRequired")
        result.putNull("keystoreUserAuthenticationValidityDurationSeconds")
        result.putNull("keystoreUserAuthenticationType")
        result.putNull("keystoreBlockModes")
        result.putNull("keystorePurposes")
        result.putNull("keystoreIsCompatibleWithCurrentCipher")
        result.putNull("keystorePublicKeySha256")
        result.putNull("keystoreDebugErrorMessage")
      }

      promise.resolve(result)
    } catch (fail: Throwable) {
      Log.e(KEYCHAIN_MODULE, fail.message, fail)
      promise.reject(Errors.E_UNKNOWN_ERROR, CryptoFailedException.messageForJs(fail), fail)
    }
  }

  private fun buildAndroidBiometricHardware(): WritableMap {
    val result = Arguments.createMap()
    val strongAvailability =
      DeviceAvailability.getStrongBiometricAuthAvailability(reactApplicationContext)
    result.putBoolean(
      "fingerprint",
      DeviceAvailability.isFingerprintAuthAvailable(reactApplicationContext)
    )
    result.putBoolean(
      "face",
      DeviceAvailability.isFaceAuthAvailable(reactApplicationContext)
    )
    result.putBoolean(
      "iris",
      DeviceAvailability.isIrisAuthAvailable(reactApplicationContext)
    )
    result.putBoolean("permissionsGranted", strongAvailability.permissionsGranted)
    result.putInt("androidXStrongStatusCode", strongAvailability.androidXStatusCode)
    result.putInt("androidXWeakStatusCode", strongAvailability.androidXWeakStatusCode)
    result.putBoolean(
      "legacyFingerprintHardwareDetected",
      strongAvailability.legacyFingerprintHardwareDetected
    )
    result.putBoolean(
      "legacyFingerprintEnrolled",
      strongAvailability.legacyFingerprintEnrolled
    )
    result.putBoolean(
      "api29FingerprintFallbackEligible",
      strongAvailability.api29FingerprintFallbackEligible
    )
    result.putBoolean(
      "api29FingerprintPromptProbeEligible",
      strongAvailability.api29FingerprintPromptProbeEligible
    )
    result.putBoolean("effectiveStrongAvailable", strongAvailability.available)
    result.putString("effectiveStrongSource", strongAvailability.source)
    return result
  }

  private fun buildAndroidAuthenticatorCapabilities(): WritableMap {
    val result = Arguments.createMap()
    result.putInt("apiLevel", Build.VERSION.SDK_INT)
    putAndroidAuthenticatorCapability(
      result,
      "biometricStrong",
      "BIOMETRIC_STRONG",
      BiometricManager.Authenticators.BIOMETRIC_STRONG
    )
    putAndroidAuthenticatorCapability(
      result,
      "deviceCredential",
      "DEVICE_CREDENTIAL",
      BiometricManager.Authenticators.DEVICE_CREDENTIAL
    )
    putAndroidAuthenticatorCapability(
      result,
      "biometricStrongOrDeviceCredential",
      "BIOMETRIC_STRONG | DEVICE_CREDENTIAL",
      BiometricManager.Authenticators.BIOMETRIC_STRONG or
        BiometricManager.Authenticators.DEVICE_CREDENTIAL
    )
    putAndroidAuthenticatorCapability(
      result,
      "biometricWeak",
      "BIOMETRIC_WEAK",
      BiometricManager.Authenticators.BIOMETRIC_WEAK
    )
    return result
  }

  private fun putAndroidAuthenticatorCapability(
    result: WritableMap,
    key: String,
    name: String,
    authenticators: Int
  ) {
    val capability = Arguments.createMap()
    capability.putString("name", name)
    capability.putInt("authenticators", authenticators)

    try {
      val statusCode =
        BiometricManager.from(reactApplicationContext).canAuthenticate(authenticators)
      capability.putInt("statusCode", statusCode)
      capability.putString("statusLabel", getAndroidAuthenticatorStatusLabel(statusCode))
      capability.putBoolean("available", statusCode == BiometricManager.BIOMETRIC_SUCCESS)
      capability.putNull("errorMessage")
    } catch (fail: Throwable) {
      capability.putNull("statusCode")
      capability.putString("statusLabel", "ERROR")
      capability.putBoolean("available", false)
      capability.putString("errorMessage", fail.message ?: fail.javaClass.simpleName)
    }

    result.putMap(key, capability)
  }

  private fun getAndroidAuthenticatorStatusLabel(statusCode: Int): String {
    return when (statusCode) {
      0 -> "BIOMETRIC_SUCCESS"
      1 -> "BIOMETRIC_ERROR_HW_UNAVAILABLE"
      11 -> "BIOMETRIC_ERROR_NONE_ENROLLED"
      12 -> "BIOMETRIC_ERROR_NO_HARDWARE"
      15 -> "BIOMETRIC_ERROR_SECURITY_UPDATE_REQUIRED"
      -1 -> "BIOMETRIC_STATUS_UNKNOWN"
      -2 -> "BIOMETRIC_ERROR_UNSUPPORTED"
      else -> "BIOMETRIC_STATUS_$statusCode"
    }
  }

  @ReactMethod
  fun debugDecryptGenericPasswordForOptions(options: ReadableMap?, promise: Promise) {
    coroutineScope.launch {
      mutex.withLock {
        try {
          val service = getServiceOrDefault(options)
          val resultSet = prefsStorage.getEncryptedEntry(service)
          if (resultSet == null) {
            Log.e(KEYCHAIN_MODULE, "No entry found for service: $service")
            promise.resolve(false)
            return@withLock
          }

          val storageName = resultSet.cipherStorageName
          val storage =
            getCipherStorageByName(storageName)
              ?: throw KeyStoreAccessException(
                "Wrong cipher storage name '$storageName' or cipher not available"
              )
          val decryptionResult =
            decryptToResult(
              KeySlot(service, resultSet.alternate).alias,
              storage,
              resultSet,
              getPromptInfo(options, reactApplicationContext),
              options
            )
          val credentials = Arguments.createMap()

          credentials.putString(Maps.SERVICE, service)
          credentials.putString(Maps.USERNAME, decryptionResult.username)
          credentials.putString(Maps.PASSWORD, decryptionResult.password)
          credentials.putString(Maps.STORAGE, storage.getCipherStorageName())
          promise.resolve(credentials)
        } catch (e: KeyStoreAccessException) {
          Log.e(KEYCHAIN_MODULE, e.message, e)
          promise.reject(Errors.E_KEYSTORE_ACCESS_ERROR, CryptoFailedException.messageForJs(e), e)
        } catch (e: CryptoFailedException) {
          Log.e(KEYCHAIN_MODULE, e.message, e)
          promise.reject(Errors.E_CRYPTO_FAILED, CryptoFailedException.messageForJs(e), e)
        } catch (fail: Throwable) {
          Log.e(KEYCHAIN_MODULE, fail.message, fail)
          promise.reject(Errors.E_UNKNOWN_ERROR, CryptoFailedException.messageForJs(fail), fail)
        }
      }
    }
  }

  @ReactMethod
  fun debugRemoveCipherStorageMarkerForOptions(options: ReadableMap?, promise: Promise) {
    try {
      val service = getServiceOrDefault(options)
      promise.resolve(prefsStorage.removeCipherStorageMarker(service))
    } catch (fail: Throwable) {
      Log.e(KEYCHAIN_MODULE, fail.message, fail)
      promise.reject(Errors.E_UNKNOWN_ERROR, CryptoFailedException.messageForJs(fail), fail)
    }
  }

  @ReactMethod
  fun getSecurityLevel(options: ReadableMap?, promise: Promise) {
    val accessControl = getAccessControlOrDefault(options)
    val useBiometry = getUseBiometry(accessControl)
    promise.resolve(getSecurityLevel(useBiometry).name)
  }

  private fun putNullableBoolean(result: WritableMap, key: String, value: Boolean?) {
    if (value != null) {
      result.putBoolean(key, value)
    } else {
      result.putNull(key)
    }
  }

  private fun putNullableInt(result: WritableMap, key: String, value: Int?) {
    if (value != null) {
      result.putInt(key, value)
    } else {
      result.putNull(key)
    }
  }

  private fun addCipherStorageToMap(cipherStorage: CipherStorage) {
    cipherStorageMap[cipherStorage.getCipherStorageName()] = cipherStorage
  }

  /**
   * Extract credentials from current storage. In case if current storage is not matching results
   * set then executed migration.
   */
  @Throws(CryptoFailedException::class, KeyStoreAccessException::class)
  private suspend fun decryptCredentials(
    alias: String,
    current: CipherStorage,
    resultSet: PrefsStorageBase.ResultSet,
    @Rules rules: String,
    promptInfo: PromptInfo,
    options: ReadableMap?,
    read: ReadAuthentication
  ): DecryptionResult {
    val storageName = resultSet.cipherStorageName

    // The encrypted data is encrypted using the current CipherStorage, so we just decrypt and
    // return
    if (storageName == current.getCipherStorageName()) {
      return decryptToResult(alias, current, resultSet, promptInfo, options, read)
    }

    // The encrypted data is encrypted using an older CipherStorage, so we need to decrypt the data
    // first,
    // then encrypt it using the current CipherStorage, then store it again and return
    val oldStorage =
      getCipherStorageByName(storageName)
        ?: throw KeyStoreAccessException(
          "Wrong cipher storage name '$storageName' or cipher not available"
        )

    // decrypt using the older cipher storage
    val decryptionResult = decryptToResult(alias, oldStorage, resultSet, promptInfo, options)
    if (Rules.AUTOMATIC_UPGRADE == rules) {
      try {
        // encrypt using the current cipher storage
        migrateCipherStorage(alias, current, oldStorage, decryptionResult, promptInfo)
      } catch (e: CryptoFailedException) {
        Log.w(
          KEYCHAIN_MODULE, "Migrating to a less safe storage is not allowed. Keeping the old one"
        )
      }
    }
    return decryptionResult
  }

  /** Try to decrypt with provided storage. */
  @Throws(CryptoFailedException::class)
  private suspend fun decryptToResult(
    alias: String,
    storage: CipherStorage,
    resultSet: PrefsStorageBase.ResultSet,
    promptInfo: PromptInfo,
    options: ReadableMap?,
    read: ReadAuthentication? = null
  ): DecryptionResult {
    val reuse = getAndroidAllowAuthenticatedSessionReuseOrDefault(options)
    val verifyRecoveredWrite = options?.hasKey(Maps.ANDROID_VERIFY_RECOVERED_WRITE) == true &&
      options.getBoolean(Maps.ANDROID_VERIFY_RECOVERED_WRITE)
    val handler = readHandler(verifyRecoveredWrite, reuse, storage.getCipherStorageName()) {
      getInteractiveHandler(storage, promptInfo)
    }
    // Never extend setup verification, session reuse or legacy migration with another attempt.
    if (read != null && !reuse && !verifyRecoveredWrite && storage is CipherStorageKeystoreAesGcm) {
      when (handler) {
        is ResultHandlerInteractiveBiometric -> handler.readAuthentication = read
        is ResultHandlerNonInteractive -> handler.readAuthentication = read
      }
    }
    storage.decryptWithPromptPolicy(
      handler,
      alias,
      resultSet.username!!,
      resultSet.password!!,
      SecurityLevel.ANY,
      reuse,
      getAndroidAllowKeyStoreRecoveryOrDefault(options)
    )
    try {
      CryptoFailedException.reThrowOnError(handler.error)
    } catch (first: CryptoFailedException) {
      if (read == null || storage !is CipherStorageKeystoreAesGcm) throw first
      return read.retry(first, reload = { storage.reloadForRead(alias) }) { key ->
        storage.decryptFresh(key, resultSet.username!!, resultSet.password!!)
      }
    }
    if (null == handler.decryptionResult) {
      throw CryptoFailedException("No decryption results and no error. Something deeply wrong!")
    }
    return handler.decryptionResult!!
  }

  /** Try to encrypt with provided storage. */
  @Throws(CryptoFailedException::class)
  private suspend fun encryptToResult(
    alias: String,
    storage: CipherStorage,
    username: String,
    password: String,
    securityLevel: SecurityLevel,
    promptInfo: PromptInfo
  ): CipherStorage.EncryptionResult {
    val handler = getInteractiveHandler(storage, promptInfo)
    storage.encrypt(handler, alias, username, password, securityLevel)
    CryptoFailedException.reThrowOnError(handler.error)
    if (null == handler.encryptionResult) {
      throw CryptoFailedException("No decryption results and no error. Something deeply wrong!")
    }
    return handler.encryptionResult!!
  }

  /** Get instance of handler that resolves access to the keystore on system request. */
  private fun getInteractiveHandler(
    current: CipherStorage,
    promptInfo: PromptInfo
  ): ResultHandler {
    val reactContext = reactApplicationContext
    return ResultHandlerProvider.getHandler(reactContext, current, promptInfo)
  }

  /** Remove key from old storage and add it to the new storage. */
  /* package */
  @Throws(
    KeyStoreAccessException::class, CryptoFailedException::class, IllegalArgumentException::class
  )
  private suspend fun migrateCipherStorage(
    service: String,
    newCipherStorage: CipherStorage,
    oldCipherStorage: CipherStorage,
    decryptionResult: DecryptionResult,
    promptInfo: PromptInfo
  ) {

    val username =
      decryptionResult.username ?: throw IllegalArgumentException("Username cannot be null")
    val password =
      decryptionResult.password ?: throw IllegalArgumentException("Password cannot be null")
    // don't allow to degrade security level when transferring, the new
    // storage should be as safe as the old one.
    val encryptionResult = encryptToResult(
      service,
      newCipherStorage,
      username,
      password,
      decryptionResult.getSecurityLevel(),
      promptInfo
    )

    // store the encryption result
    prefsStorage.storeEncryptedEntry(service, encryptionResult)

    // clean up the old cipher storage
    oldCipherStorage.removeKey(service)
  }

  @get:Throws(CryptoFailedException::class)
  val cipherStorageForCurrentAPILevel: CipherStorage
    /**
     * The "Current" CipherStorage is the cipherStorage with the highest API level that is lower
     * than or equal to the current API level
     */
    get() = getCipherStorageForCurrentAPILevel(true)

  /**
   * The "Current" CipherStorage is the cipherStorage with the highest API level that is lower than
   * or equal to the current API level. Parameter allow to reduce level.
   */
  @Throws(CryptoFailedException::class)
  fun /* package */ getCipherStorageForCurrentAPILevel(useBiometry: Boolean): CipherStorage {
    val currentApiLevel = Build.VERSION.SDK_INT
    val isBiometry =
      useBiometry && (isFingerprintAuthAvailable || isFaceAuthAvailable || isIrisAuthAvailable)
    var foundCipher: CipherStorage? = null
    for (variant in cipherStorageMap.values) {
      Log.d(KEYCHAIN_MODULE, "Probe cipher storage: " + variant.getCipherStorageName())

      // Is the cipherStorage supported on the current API level?
      val minApiLevel = variant.getMinSupportedApiLevel()
      val capabilityLevel = variant.getCapabilityLevel()
      val isSupportedApi = minApiLevel <= currentApiLevel

      // API not supported
      if (!isSupportedApi) continue

      // Is the API level better than the one we previously selected (if any)?
      if (foundCipher != null && capabilityLevel < foundCipher.getCapabilityLevel()) continue

      // if biometric supported but not configured properly than skip
      if (variant.isBiometrySupported() && !isBiometry) continue

      // remember storage with the best capabilities
      foundCipher = variant
    }
    if (foundCipher == null) {
      throw CryptoFailedException("Unsupported Android SDK " + Build.VERSION.SDK_INT)
    }
    Log.d(KEYCHAIN_MODULE, "Selected storage: " + foundCipher.getCipherStorageName())
    return foundCipher
  }

  /** Extract cipher by it unique name. [CipherStorage.getCipherStorageName]. */
  fun /* package */ getCipherStorageByName(@KnownCiphers knownName: String): CipherStorage? {
    return cipherStorageMap[knownName]
  }

  val isFingerprintAuthAvailable: Boolean
    /** True - if fingerprint hardware available and configured, otherwise false. */
    get() =
      DeviceAvailability.isStrongBiometricAuthAvailable(reactApplicationContext) &&
        DeviceAvailability.isFingerprintAuthAvailable(reactApplicationContext)

  val isFaceAuthAvailable: Boolean
    /** True - if face recognition hardware available and configured, otherwise false. */
    get() =
      DeviceAvailability.isStrongBiometricAuthAvailable(reactApplicationContext) &&
        DeviceAvailability.isFaceAuthAvailable(reactApplicationContext)

  val isIrisAuthAvailable: Boolean
    /** True - if iris recognition hardware available and configured, otherwise false. */
    get() =
      DeviceAvailability.isStrongBiometricAuthAvailable(reactApplicationContext) &&
        DeviceAvailability.isIrisAuthAvailable(reactApplicationContext)

  val isSecureHardwareAvailable: Boolean
    /** Is secured hardware a part of current storage or not. */
    get() =
      try {
        cipherStorageForCurrentAPILevel.supportsSecureHardware()
      } catch (e: CryptoFailedException) {
        false
      }

  /** Resolve storage to security level it provides. */
  private fun getSecurityLevel(useBiometry: Boolean): SecurityLevel {
    return try {
      val storage = getCipherStorageForCurrentAPILevel(useBiometry)
      if (!storage.securityLevel().satisfiesSafetyThreshold(SecurityLevel.SECURE_SOFTWARE)) {
        return SecurityLevel.ANY
      }
      if (storage.supportsSecureHardware()) {
        SecurityLevel.SECURE_HARDWARE
      } else SecurityLevel.SECURE_SOFTWARE
    } catch (e: CryptoFailedException) {
      Log.w(KEYCHAIN_MODULE, "Security Level Exception: " + e.message, e)
      SecurityLevel.ANY
    }
  }
  // endregion

  companion object {
    // region Constants
    const val KEYCHAIN_MODULE = "RNRabbyKeychainV9Manager"
    const val FINGERPRINT_SUPPORTED_NAME = "Fingerprint"
    const val FACE_SUPPORTED_NAME = "Face"
    const val IRIS_SUPPORTED_NAME = "Iris"
    const val EMPTY_STRING = ""
    const val WARMING_UP_ALIAS = "warmingUp"
    private val LOG_TAG = KeychainModule::class.java.simpleName

    /** Allow initialization in chain. */
    fun withWarming(reactContext: ReactApplicationContext): KeychainModule {
      val instance = KeychainModule(reactContext)

      // force initialization of the crypto api in background thread
      val warmingUp = Thread({ instance.internalWarmingBestCipher() }, "keychain-warming-up")
      warmingUp.isDaemon = true
      warmingUp.start()
      return instance
    }

    // endregion
    // region Helpers
    /** Get service value from options. */
    private fun getServiceOrDefault(options: ReadableMap?): String {
      var service: String? = null
      if (null != options && options.hasKey(Maps.SERVICE)) {
        service = options.getString(Maps.SERVICE)
      }
      return getAliasOrDefault(service)
    }

    /** Get automatic secret manipulation rules, default: No upgrade. */
    @Rules
    private fun getSecurityRulesOrDefault(options: ReadableMap?): String {
      return getSecurityRulesOrDefault(options, Rules.NONE)
    }

    /** Get automatic secret manipulation rules. */
    @Rules
    private fun getSecurityRulesOrDefault(options: ReadableMap?, @Rules rule: String): String {
      var rules: String? = null
      if (null != options && options.hasKey(Maps.RULES)) {
        rules = options.getString(Maps.RULES)
      }
      return rules ?: rule
    }

    private fun getAndroidAllowAuthenticatedSessionReuseOrDefault(
      options: ReadableMap?
    ): Boolean {
      if (null != options && options.hasKey(Maps.ANDROID_ALLOW_AUTHENTICATED_SESSION_REUSE)) {
        return options.getBoolean(Maps.ANDROID_ALLOW_AUTHENTICATED_SESSION_REUSE)
      }

      return false
    }

    private fun getAndroidAllowKeyStoreRecoveryOrDefault(options: ReadableMap?): Boolean {
      if (null != options && options.hasKey(Maps.ANDROID_ALLOW_KEY_STORE_RECOVERY)) {
        return options.getBoolean(Maps.ANDROID_ALLOW_KEY_STORE_RECOVERY)
      }

      return true
    }

    /** Extract user specified storage from options. */
    @KnownCiphers
    private fun getSpecificStorageOrDefault(options: ReadableMap?): String? {
      var storageName: String? = null
      if (null != options && options.hasKey(Maps.STORAGE)) {
        storageName = options.getString(Maps.STORAGE)
      }
      return storageName
    }

    /** Get access control value from options or fallback to [AccessControl.NONE]. */
    @AccessControl
    private fun getAccessControlOrDefault(options: ReadableMap?): String {
      return getAccessControlOrDefault(options, AccessControl.NONE)
    }

    /** Get access control value from options or fallback to default. */
    @AccessControl
    private fun getAccessControlOrDefault(
      options: ReadableMap?,
      @AccessControl fallback: String
    ): String {
      var accessControl: String? = null
      if (null != options && options.hasKey(Maps.ACCESS_CONTROL)) {
        accessControl = options.getString(Maps.ACCESS_CONTROL)
      }
      return accessControl ?: fallback
    }

    /** Get security level from options or fallback [SecurityLevel.ANY] value. */
    private fun getSecurityLevelOrDefault(options: ReadableMap?): SecurityLevel {
      return getSecurityLevelOrDefault(options, SecurityLevel.ANY.name)
    }

    /** Get security level from options or fallback to default value. */
    private fun getSecurityLevelOrDefault(options: ReadableMap?, fallback: String): SecurityLevel {
      var minimalSecurityLevel: String? = null
      if (null != options && options.hasKey(Maps.SECURITY_LEVEL)) {
        minimalSecurityLevel = options.getString(Maps.SECURITY_LEVEL)
      }
      if (null == minimalSecurityLevel) minimalSecurityLevel = fallback
      return SecurityLevel.valueOf(minimalSecurityLevel)
    }

    // endregion
    // region Implementation
    /** Is provided access control string matching biometry use request? */
    fun getUseBiometry(@AccessControl accessControl: String?): Boolean {
      return AccessControl.BIOMETRY_ANY == accessControl ||
        AccessControl.BIOMETRY_CURRENT_SET == accessControl ||
        AccessControl.BIOMETRY_ANY_OR_DEVICE_PASSCODE == accessControl ||
        AccessControl.BIOMETRY_CURRENT_SET_OR_DEVICE_PASSCODE == accessControl
    }

    /** Is provided access control string matching passcode use request? */
    fun getUsePasscode(@AccessControl accessControl: String?): Boolean {
      return AccessControl.DEVICE_PASSCODE == accessControl ||
        AccessControl.BIOMETRY_ANY_OR_DEVICE_PASSCODE == accessControl ||
        AccessControl.BIOMETRY_CURRENT_SET_OR_DEVICE_PASSCODE == accessControl
    }

    /**
     * Extract user specified prompt info from options. [biometricOnly] drops
     * the device credential the access control would otherwise allow, for a
     * key that only accepts biometric auth tokens.
     */
    private fun getPromptInfo(
      options: ReadableMap?,
      context: Context,
      biometricOnly: Boolean = false
    ): PromptInfo {
      val accessControl = getAccessControlOrDefault(options)
      val useBiometry = getUseBiometry(accessControl)
      val usePasscode = getUsePasscode(accessControl) && !(biometricOnly && useBiometry)
      val api29FingerprintFallbackEligible =
        if (Build.VERSION.SDK_INT == Build.VERSION_CODES.Q && useBiometry) {
          DeviceAvailability.getStrongBiometricAuthAvailability(context)
            .api29FingerprintFallbackEligible
        } else {
          false
        }
      val promptAuthenticatorPolicy =
        PromptAuthenticatorPolicyResolver.resolve(
          apiLevel = Build.VERSION.SDK_INT,
          useBiometry = useBiometry,
          usePasscode = usePasscode,
          api29FingerprintFallbackEligible = api29FingerprintFallbackEligible
        )
      val promptInfoOptionsMap =
        if (options != null && options.hasKey(Maps.AUTH_PROMPT)) options.getMap(Maps.AUTH_PROMPT)
        else null
      val promptInfoBuilder = PromptInfo.Builder()
      if (null != promptInfoOptionsMap && promptInfoOptionsMap.hasKey(AuthPromptOptions.TITLE)) {
        val promptInfoTitle = promptInfoOptionsMap.getString(AuthPromptOptions.TITLE)
        promptInfoBuilder.setTitle(promptInfoTitle!!)
      }
      if (null != promptInfoOptionsMap && promptInfoOptionsMap.hasKey(AuthPromptOptions.SUBTITLE)) {
        val promptInfoSubtitle = promptInfoOptionsMap.getString(AuthPromptOptions.SUBTITLE)
        promptInfoBuilder.setSubtitle(promptInfoSubtitle)
      }
      if (null != promptInfoOptionsMap &&
        promptInfoOptionsMap.hasKey(AuthPromptOptions.DESCRIPTION)
      ) {
        val promptInfoDescription = promptInfoOptionsMap.getString(AuthPromptOptions.DESCRIPTION)
        promptInfoBuilder.setDescription(promptInfoDescription)
      }
      val allowedAuthenticators = promptAuthenticatorPolicy.allowedAuthenticators

      if (promptAuthenticatorPolicy.usesApi29FingerprintFallback) {
        Log.i(
          KEYCHAIN_MODULE,
          "Using API 29 fingerprint prompt fallback with BIOMETRIC_STRONG"
        )
      }

      if (promptAuthenticatorPolicy.usesApi29LegacyDeviceCredentialApi) {
        Log.i(
          KEYCHAIN_MODULE,
          "Using API 29 legacy device-credential-compatible prompt"
        )
        @Suppress("DEPRECATION")
        promptInfoBuilder.setDeviceCredentialAllowed(true)
      }

      if (null != promptInfoOptionsMap &&
        promptInfoOptionsMap.hasKey(AuthPromptOptions.CANCEL) &&
        !promptAuthenticatorPolicy.usesApi29LegacyDeviceCredentialApi &&
        allowedAuthenticators != null &&
        (allowedAuthenticators and BiometricManager.Authenticators.DEVICE_CREDENTIAL) == 0
      ) {
        val promptInfoNegativeButton = promptInfoOptionsMap.getString(AuthPromptOptions.CANCEL)
        promptInfoBuilder.setNegativeButtonText(promptInfoNegativeButton!!)
      }

      /* PromptInfo is used as Rabby's v9 business auth gate. RSA keys are kept unauthenticated. */
      if (allowedAuthenticators != null) {
        promptInfoBuilder.setAllowedAuthenticators(allowedAuthenticators)
      }

      /* Bypass confirmation to avoid KeyStore unlock timeout being exceeded when using passive biometrics */ promptInfoBuilder
        .setConfirmationRequired(false)
      return promptInfoBuilder.build()
    }

    /** Throw exception in case of empty credentials providing. */
    @Throws(EmptyParameterException::class)
    fun throwIfEmptyLoginPassword(username: String?, password: String?) {
      if (TextUtils.isEmpty(username) || TextUtils.isEmpty(password)) {
        throw EmptyParameterException("you passed empty or null username/password")
      }
    }

    /**
     * Throw exception if required security level does not match storage provided security level.
     */
    @Throws(CryptoFailedException::class)
    fun throwIfInsufficientLevel(storage: CipherStorage, level: SecurityLevel) {
      if (storage.securityLevel().satisfiesSafetyThreshold(level)) {
        return
      }
      throw CryptoFailedException(
        String.format(
          "Cipher Storage is too weak. Required security level is: %s, but only %s is provided",
          level.name,
          storage.securityLevel().name
        )
      )
    }

    private fun getAliasOrDefault(alias: String?): String {
      return alias ?: EMPTY_STRING
    } // endregion
  }
}
