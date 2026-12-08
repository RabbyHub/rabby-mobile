cmake_minimum_required(VERSION 3.20)
project(rabby_resvg_host_smoke LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
set(RESVGCPP_INSTALL OFF CACHE BOOL "" FORCE)
set(RESVGCPP_BUILD_TOOLS OFF CACHE BOOL "" FORCE)
set(RESVGCPP_LIBRARY_TYPE STATIC CACHE STRING "" FORCE)
set(
  HARFBUZZ_SOURCE_DIR
  "${CMAKE_CURRENT_LIST_DIR}/../third_party/harfbuzz"
  CACHE PATH "" FORCE
)

add_subdirectory(
  "${CMAKE_CURRENT_LIST_DIR}/../third_party/resvgcpp"
  "${CMAKE_CURRENT_BINARY_DIR}/resvgcpp"
)

add_executable(
  rabby-resvg-host-smoke
  host_smoke.cpp
  ../cpp/ResvgConverter.cpp
  ../cpp/StbImageWrite.cpp
)

target_include_directories(
  rabby-resvg-host-smoke
  PRIVATE
  ../cpp
  ../third_party
)

target_link_libraries(rabby-resvg-host-smoke PRIVATE resvgcpp)

if(CMAKE_CXX_COMPILER_ID MATCHES "Clang|GNU")
  target_compile_options(
    rabby-resvg-host-smoke
    PRIVATE
    -Wno-unused-parameter
  )
endif()
