package com.debank.rabbymobile.authprobe

import android.app.KeyguardManager
import android.content.Context
import android.hardware.biometrics.BiometricManager as SystemBiometricManager
import android.os.Build
import android.os.SystemClock
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricManager.Authenticators
import androidx.fragment.app.FragmentActivity
import com.debank.rabbymobile.BuildConfig
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import javax.crypto.SecretKey

/** See [AuthProbePackage] for where this may ship. */
class AuthProbeModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private val worker = Executors.newSingleThreadExecutor()
  private val busy = AtomicBoolean(false)

  override fun getName() = "RabbyAuthProbe"

  override fun invalidate() {
    worker.shutdown()
    super.invalidate()
  }

  @ReactMethod
  fun getInfo(promise: Promise) = run(promise) {
    val biometrics = BiometricManager.from(reactContext)
    val keyguard = reactContext.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    fun featureVersion(name: String): Int =
      reactContext.packageManager.systemAvailableFeatures
        .firstOrNull { it.name == name }?.version ?: -1
    Arguments.createMap().apply {
      putInt("sdk", Build.VERSION.SDK_INT)
      putString("patch", Build.VERSION.SECURITY_PATCH)
      putString("maker", Build.MANUFACTURER)
      putString("model", Build.MODEL)
      putString("build", Build.DISPLAY)
      putInt("appBuild", BuildConfig.VERSION_CODE)
      // KeyMint / Keymaster versions, for example 41, 200 or 400.
      putInt("teeVersion", featureVersion("android.hardware.hardware_keystore"))
      putInt("strongboxVersion", featureVersion("android.hardware.strongbox_keystore"))
      putBoolean("hasStrongbox", hasStrongBox(reactContext))
      putBoolean("screenLock", keyguard.isDeviceSecure)
      putInt("strongBiometric", biometrics.canAuthenticate(Authenticators.BIOMETRIC_STRONG))
      putBoolean("passcodePrompt", Build.VERSION.SDK_INT >= Build.VERSION_CODES.R)
      putInt("minutesSinceBoot", (SystemClock.elapsedRealtime() / 60_000).toInt())
    }
  }

  /** One unlock, then every time-window key is tried while its window is open. */
  @ReactMethod
  fun runWindowStep(prompt: String, text: ReadableMap, promise: Promise) = run(promise) {
    val kind = PromptKind.valueOf(prompt)
    val probes = listOfNotNull(
      ProbeKey.WINDOW_ANY_TEE,
      ProbeKey.WINDOW_ANY_STRONGBOX,
      ProbeKey.WINDOW_BIOMETRIC_TEE.takeIf { kind != PromptKind.PASSCODE },
      // Only in the first step: afterwards its window is still open from that one.
      ProbeKey.LONG_WINDOW_TEE.takeIf { kind == PromptKind.APP }
    ).filter { it.isSupported(reactContext) }

    val reports = linkedMapOf<ProbeKey, WritableMap>()
    val keys = linkedMapOf<ProbeKey, SecretKey>()
    for (probe in probes) {
      reports[probe] = Arguments.createMap()
      create(probe, reports.getValue(probe))?.let { keys[probe] = it }
    }

    // An unlock from a moment ago would make every key pass. Let it expire first.
    if (keys.any { (probe, key) -> probe.windowSeconds == SHORT_WINDOW_SECONDS && isOpen(key) }) {
      Thread.sleep(SHORT_WINDOW_SECONDS * 1000L + 1000L)
    }
    keys.forEach { (probe, key) -> reports.getValue(probe).putBoolean("openBefore", isOpen(key)) }

    val step = Arguments.createMap()
    val answer = AuthProbePrompt(activity()).ask(promptText(text), kind)
    putPrompt(step, answer)
    val start = answer.succeededAt
    if (start != null) {
      val passcode = answer.method == "credential"
      putLastUnlock(step, "lastUnlockAgeMs", passcode)
      val pending = keys.keys.toMutableSet()
      val attempts = mutableMapOf<ProbeKey, Int>()
      for (delay in ATTEMPT_DELAYS_MS) {
        val wait = start + delay - SystemClock.elapsedRealtime()
        if (wait > 0) Thread.sleep(wait)
        for (probe in pending.toList()) {
          val elapsed = (SystemClock.elapsedRealtime() - start).toInt()
          if (elapsed >= probe.windowSeconds * 1000) {
            pending -= probe
            continue
          }
          attempts[probe] = (attempts[probe] ?: 0) + 1
          val report = reports.getValue(probe)
          try {
            ProbeKeyStore.roundTrip(keys.getValue(probe))
            report.putInt("okAtMs", elapsed)
            pending -= probe
          } catch (error: Exception) {
            putFailure(report, error)
          }
          report.putInt("attempts", attempts.getValue(probe))
        }
        if (pending.isEmpty()) break
      }
      putLastUnlock(step, "lastUnlockAgeAtEndMs", passcode)
    }
    step.apply {
      putMap("keys", Arguments.createMap().also { all ->
        reports.forEach { (probe, report) -> all.putMap(probe.id, report) }
      })
    }
  }

  /** The unlock is tied to one operation, so encrypting and decrypting ask separately. */
  @ReactMethod
  fun runEachUseStep(strongBox: Boolean, text: ReadableMap, promise: Promise) = run(promise) {
    val probe = if (strongBox) ProbeKey.EACH_USE_STRONGBOX else ProbeKey.EACH_USE_TEE
    val step = Arguments.createMap()
    val report = Arguments.createMap()
    if (probe.isSupported(reactContext)) {
      create(probe, report)?.let { key ->
        try {
          useWithPrompts(key, promptText(text), step, report)
        } catch (error: Exception) {
          putFailure(report, error)
        }
      }
    }
    step.apply {
      putMap("keys", Arguments.createMap().also { it.putMap(probe.id, report) })
    }
  }

  private fun useWithPrompts(
    key: SecretKey, text: PromptText, step: WritableMap, report: WritableMap
  ) {
    val prompts = AuthProbePrompt(activity())
    val encrypt = stage("encrypt_begin") { ProbeKeyStore.beginEncrypt(key) }
    val first = prompts.ask(text, PromptKind.BIOMETRIC, encrypt)
    putPrompt(step, first)
    val encryptUnlocked = first.cipher ?: return
    val encrypted = stage("encrypt_finish") { ProbeKeyStore.finishEncrypt(encryptUnlocked) }
    report.putBoolean("encryptOk", true)

    val decrypt = stage("decrypt_begin") { ProbeKeyStore.beginDecrypt(key, encryptUnlocked.iv) }
    val second = prompts.ask(text, PromptKind.BIOMETRIC, decrypt)
    putPrompt(step, second)
    val decryptUnlocked = second.cipher ?: return
    stage("decrypt_finish") { ProbeKeyStore.finishDecrypt(decryptUnlocked, encrypted) }
    report.putInt("okAtMs", 0)
  }

  private fun create(probe: ProbeKey, report: WritableMap): SecretKey? = try {
    ProbeKeyStore.generate(probe).also { report.putString("location", ProbeKeyStore.location(it)) }
  } catch (error: Exception) {
    report.putString("createError", describeError(error))
    null
  }

  private fun isOpen(key: SecretKey): Boolean =
    runCatching { ProbeKeyStore.roundTrip(key) }.isSuccess

  /** Keeps the first failure. A later success is still visible through `okAtMs`. */
  private fun putFailure(report: WritableMap, error: Exception) {
    if (report.hasKey("error")) return
    report.putString("stage", (error as? ProbeFailure)?.stage ?: "other")
    report.putString("error", describeError(error))
  }

  private fun putPrompt(step: WritableMap, prompt: PromptResult) {
    prompt.method?.let { step.putString("method", it) }
    prompt.errorCode?.let { step.putInt("promptError", it) }
    step.putInt("rejectedTouches", prompt.rejectedTouches)
  }

  /** -1: the system has no such unlock on record. Only Android 15 and later can tell. */
  private fun putLastUnlock(step: WritableMap, name: String, passcode: Boolean) {
    if (Build.VERSION.SDK_INT < 35) return
    val age = runCatching {
      val last = reactContext.getSystemService(SystemBiometricManager::class.java)
        .getLastAuthenticationTime(
          if (passcode) SystemBiometricManager.Authenticators.DEVICE_CREDENTIAL
          else SystemBiometricManager.Authenticators.BIOMETRIC_STRONG
        )
      if (last == SystemBiometricManager.BIOMETRIC_NO_AUTHENTICATION) -1
      else (SystemClock.elapsedRealtime() - last).coerceIn(0, 3_600_000).toInt()
    }.getOrNull() ?: return
    step.putInt(name, age)
  }

  private fun promptText(text: ReadableMap) = PromptText(
    title = text.getString("title").orEmpty(),
    subtitle = text.getString("subtitle").orEmpty(),
    cancel = text.getString("cancel") ?: "Cancel"
  )

  private fun activity(): FragmentActivity =
    reactContext.currentActivity as? FragmentActivity ?: error("No activity to show the prompt")

  /** One call at a time, off the main thread, and no test key survives it. */
  private fun run(promise: Promise, block: () -> WritableMap) {
    if (!busy.compareAndSet(false, true)) {
      promise.reject("E_BUSY", "A test step is already running")
      return
    }
    worker.execute {
      val result = runCatching(block)
      runCatching { ProbeKeyStore.deleteAll() }
      // Released before answering: JS starts the next step as soon as it hears back.
      busy.set(false)
      result.fold(promise::resolve) { promise.reject("E_PROBE", describeError(it)) }
    }
  }

  private companion object {
    const val SHORT_WINDOW_SECONDS = 5
    val ATTEMPT_DELAYS_MS = longArrayOf(0, 250, 500, 1000, 2000, 3500, 6000, 9000)
  }
}
