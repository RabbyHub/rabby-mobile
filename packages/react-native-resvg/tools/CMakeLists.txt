cmake_minimum_required(VERSION 3.20)
project(rabby_resvg_host_smoke LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_subdirectory(
  "${CMAKE_CURRENT_LIST_DIR}/.."
  "${CMAKE_CURRENT_BINARY_DIR}/rabby-resvg-core"
)

add_executable(
  rabby-resvg-host-smoke
  host_smoke.cpp
)

target_include_directories(
  rabby-resvg-host-smoke
  PRIVATE
  ../cpp
  ../third_party
)

target_link_libraries(rabby-resvg-host-smoke PRIVATE rabby_resvg_core)

add_executable(
  rabby-safe-svg-tests
  ../tests/safe_svg_tests.cpp
  ../cpp/SafeSvgCAbi.cpp
)

target_link_libraries(rabby-safe-svg-tests PRIVATE rabby_resvg_core)

add_executable(
  rabby-resvg-safe-file
  safe_svg_file.cpp
  ../cpp/SafeSvgCAbi.cpp
)

target_link_libraries(rabby-resvg-safe-file PRIVATE rabby_resvg_core)

if(CMAKE_CXX_COMPILER_ID MATCHES "Clang|GNU")
  target_compile_options(
    rabby-resvg-host-smoke
    PRIVATE
    -Wno-unused-parameter
  )
endif()
