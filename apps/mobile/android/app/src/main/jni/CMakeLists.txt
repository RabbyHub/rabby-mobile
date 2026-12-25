cmake_minimum_required(VERSION 3.13)

project(appmodules)

include(${REACT_ANDROID_DIR}/cmake-utils/ReactNative-application.cmake)

# Rabby: read the same MMKV file that react-native-mmkv writes on JS, without
# duplicating the MMKV core. `react-native-mmkv` is linked through
# autolinking and exposes MMKV/Core as a PUBLIC include directory.
target_sources(appmodules PRIVATE RabbyMmkvReader.cc)
target_include_directories(
  appmodules
  PRIVATE ${PROJECT_ROOT_DIR}/../node_modules/react-native-mmkv/MMKV/Core
)
if(TARGET react-native-mmkv)
  target_link_libraries(appmodules react-native-mmkv)
endif()
