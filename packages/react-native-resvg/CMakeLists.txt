cmake_minimum_required(VERSION 3.20)
project(rabby_resvg_core LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
set(RESVGCPP_INSTALL OFF CACHE BOOL "" FORCE)
set(RESVGCPP_BUILD_TOOLS OFF CACHE BOOL "" FORCE)
set(RESVGCPP_LIBRARY_TYPE STATIC CACHE STRING "" FORCE)
# v0.4.0+ ships a self-contained text-shaping backend, so the mobile builds no
# longer need to vendor HarfBuzz (the default backend expects system 15.2.0).
set(RESVGCPP_HARFRUST PORTED CACHE STRING "" FORCE)

# Gradle builds this as RelWithDebInfo (-O2 -g). The parse/rasterize paths are
# CPU-bound, so bump optimization to -O3 (last -O wins in GCC/Clang). CMake
# config suffixes are upper-case: RELWITHDEBINFO / RELEASE.
foreach(_rabby_resvg_cfg RELWITHDEBINFO RELEASE)
  set(CMAKE_CXX_FLAGS_${_rabby_resvg_cfg} "${CMAKE_CXX_FLAGS_${_rabby_resvg_cfg}} -O3")
endforeach()

add_subdirectory(
  "${CMAKE_CURRENT_LIST_DIR}/third_party/resvgcpp"
  "${CMAKE_CURRENT_BINARY_DIR}/resvgcpp"
)

add_library(
  rabby_resvg_core
  STATIC
  cpp/ResvgConverter.cpp
  cpp/PngEncoder.cpp
  cpp/SafeSvg.cpp
  cpp/Sha256.cpp
  cpp/BasicFontData.cpp
)

target_include_directories(rabby_resvg_core PUBLIC cpp)
target_link_libraries(rabby_resvg_core PUBLIC resvgcpp)

add_library(rabby_resvg_cabi STATIC cpp/SafeSvgCAbi.cpp)
target_link_libraries(rabby_resvg_cabi PUBLIC rabby_resvg_core)

if(MSVC)
  target_compile_options(rabby_resvg_core PRIVATE /W4)
else()
  target_compile_options(rabby_resvg_core PRIVATE -Wall -Wextra -Wpedantic)
endif()
