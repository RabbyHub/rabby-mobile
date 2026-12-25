#include <jni.h>

#include <MMKV.h>
#include <string>

namespace {

std::string ToStdString(JNIEnv* env, jstring value) {
  if (value == nullptr) return {};
  const char* chars = env->GetStringUTFChars(value, nullptr);
  if (chars == nullptr) return {};
  std::string result(chars);
  env->ReleaseStringUTFChars(value, chars);
  return result;
}

}  // namespace

extern "C" JNIEXPORT jstring JNICALL
Java_com_debank_rabbymobile_RabbyMmkvReader_nativeReadString(
    JNIEnv* env,
    jclass,
    jstring basePath,
    jstring mmapId,
    jstring key) {
  if (basePath == nullptr || mmapId == nullptr || key == nullptr) {
    return nullptr;
  }

  const std::string basePathString = ToStdString(env, basePath);
  const std::string mmapIdString = ToStdString(env, mmapId);
  const std::string keyString = ToStdString(env, key);
  if (basePathString.empty() || mmapIdString.empty() || keyString.empty()) {
    return nullptr;
  }

  try {
    MMKV::initializeMMKV(basePathString, MMKVLogWarning);
#ifdef __ANDROID__
    MMKV* kv = MMKV::mmkvWithID(
        mmapIdString,
        mmkv::DEFAULT_MMAP_SIZE,
        MMKV_SINGLE_PROCESS,
        nullptr,
        nullptr);
#else
    MMKV* kv = MMKV::mmkvWithID(
        mmapIdString,
        MMKV_SINGLE_PROCESS,
        nullptr,
        nullptr);
#endif
    if (kv == nullptr) {
      return nullptr;
    }

    std::string result;
    if (!kv->getString(keyString, result)) {
      return nullptr;
    }
    return env->NewStringUTF(result.c_str());
  } catch (...) {
    return nullptr;
  }
}
