package com.debank.rabbymobile

import android.content.Context

/**
 * Reads the same unencrypted `mmkv.default` file that `react-native-mmkv`
 * writes on JS. The JNI side links against react-native-mmkv's MMKV core, so
 * native networking can read the persisted proxy config before JS starts.
 */
object RabbyMmkvReader {
  private val libraryLoaded by lazy {
    try {
      System.loadLibrary("appmodules")
      true
    } catch (_: Throwable) {
      false
    }
  }

  @JvmStatic
  private external fun nativeReadString(
    basePath: String,
    mmapId: String,
    key: String,
  ): String?

  fun readString(context: Context, mmapId: String, key: String): String? {
    if (!libraryLoaded) return null
    return try {
      val basePath = context.filesDir.absolutePath + "/mmkv"
      nativeReadString(basePath, mmapId, key)
    } catch (_: Throwable) {
      null
    }
  }
}
