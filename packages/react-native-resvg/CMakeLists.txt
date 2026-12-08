cmake_minimum_required(VERSION 3.20)
project(rabby_resvg_core LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
set(RESVGCPP_INSTALL OFF CACHE BOOL "" FORCE)
set(RESVGCPP_BUILD_TOOLS OFF CACHE BOOL "" FORCE)
set(RESVGCPP_LIBRARY_TYPE STATIC CACHE STRING "" FORCE)
set(
  HARFBUZZ_SOURCE_DIR
  "${CMAKE_CURRENT_LIST_DIR}/third_party/harfbuzz"
  CACHE PATH "" FORCE
)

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
