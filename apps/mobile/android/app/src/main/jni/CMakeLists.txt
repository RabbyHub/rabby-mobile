cmake_minimum_required(VERSION 3.13)

project(appmodules)

include(${REACT_ANDROID_DIR}/cmake-utils/ReactNative-application.cmake)

# Rabby: read the same MMKV file that react-native-mmkv writes on JS, without
# duplicating the MMKV core. react-native-mmkv 4 depends on the MMKV core AAR
# (`io.github.zhongwuzw:mmkv`), which publishes the `mmkv::mmkv` prefab target.
find_package(mmkv REQUIRED CONFIG)
target_sources(appmodules PRIVATE RabbyMmkvReader.cc)
target_link_libraries(appmodules mmkv::mmkv)
