# Third-party sources

`scripts/fetch-third-party.sh` pins:

- `resvgcpp` `96d15a8e61997c146d13be2b201f776ed50eb119`
  - MIT/Apache-2.0
  - `patches/resvgcpp-portability.patch` adds Clang/mobile portability fixes and
    lets CMake build a vendored HarfBuzz instead of requiring `pkg-config`.
- HarfBuzz `14.6.0`
  - MIT
  - Built from source by the Android CMake and iOS CocoaPods build paths.

The extracted `resvgcpp/` and `harfbuzz/` directories are ignored by Git.
