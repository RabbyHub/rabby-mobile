cmake_minimum_required(VERSION 3.9)
project(ReactNativeResvg)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_subdirectory(
  "${CMAKE_CURRENT_LIST_DIR}/.."
  "${CMAKE_CURRENT_BINARY_DIR}/rabby-resvg-core"
)

add_library(
  react-native-resvg
  SHARED
  cpp-adapter.cpp
  ../cpp/ResvgJsi.cpp
  ../cpp/ResvgConverter.cpp
)

target_include_directories(
  react-native-resvg
  PRIVATE
  ../cpp
  ../third_party
)

set_target_properties(
  react-native-resvg
  PROPERTIES
  CXX_STANDARD 20
  CXX_STANDARD_REQUIRED ON
)

set(CMAKE_SHARED_LINKER_FLAGS "${CMAKE_SHARED_LINKER_FLAGS} -Wl,-z,max-page-size=16384")

find_package(ReactAndroid REQUIRED CONFIG)
find_package(fbjni REQUIRED CONFIG)
find_library(LOG_LIB log)

target_link_libraries(
  react-native-resvg
  "-Wl,--gc-sections"
  rabby_resvg_core
  fbjni::fbjni
  ReactAndroid::jsi
  ${LOG_LIB}
)

if(ReactAndroid_VERSION_MINOR GREATER_EQUAL 76)
  target_link_libraries(react-native-resvg ReactAndroid::reactnative)
else()
  target_link_libraries(
    react-native-resvg
    ReactAndroid::turbomodulejsijni
    ReactAndroid::react_nativemodule_core
  )
endif()
