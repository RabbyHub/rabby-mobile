# `@rabby-wallet/react-native-resvg` (experiment)

This package is an experimental, Rabby-owned fork of the RN-facing API from
[`@lolistream/react-native-resvg`](https://github.com/lolistream/react-native-resvg).
The public `Converter` API is kept close to upstream, but the native backend is
the C++20 [`resvgcpp`](https://github.com/Murlokotom/resvgcpp) port instead of a
Rust static library.

The package is intentionally not a production replacement yet. It is wired into
the app dependency graph only so the Android/iOS native targets are exercised by
normal app builds.

## Layout

- `src/`: the `Converter` API and the TurboModule installer spec.
- `cpp/ResvgConverter.*`: JSI-independent C++ wrapper around `usvg`/`resvg`.
- `cpp/SafeSvg.*`: C++ port of the `rabby-safe-svg` profile validator, renderer
  and file/C ABI used by `react-native-fs`.
- `cpp/ResvgJsi.*`: `globalThis.NativeResvgCpp` JSI host bindings.
- `android/`: CMake/Gradle build for the JSI TurboModule.
- `ios/`: ObjC++ TurboModule installer and a CocoaPods script phase that builds
  the C++ static library for each target architecture.
- `tools/`: desktop host smoke target used to compare the C++ renderer with the
  Rust resvg reference.
- `tests/safe_svg_tests.cpp`: focused port of the Rust safe-SVG tests.

## Third-party pinning

The large third-party trees are not committed. Fetch the pinned sources first:

```sh
bash packages/react-native-resvg/scripts/fetch-third-party.sh
```

This fetches:

- `resvgcpp` commit `882ee89a1f4aca0b5a1dd1f152a66db62614372a` (v0.5.0,
  tracking upstream `resvg` v0.51.0)
- applies `patches/resvgcpp-portability.patch`

Text shaping uses resvgcpp's self-contained `RESVGCPP_HARFRUST=PORTED` backend;
no HarfBuzz source or system package is needed.

The package owns a small zlib-backed PNG encoder because the C++ port does not
ship one.

## Host smoke

```sh
bash packages/react-native-resvg/scripts/build-host-smoke.sh
```

The host smoke renders a gradient SVG. It also accepts a font path as the second
argument to exercise text shaping:

```sh
packages/react-native-resvg/build/host-smoke/rabby-resvg-host-smoke \
  packages/react-native-resvg/build/host-smoke/text.png \
  packages/react-native-resvg/assets/basic/Basic-Regular.ttf
```

On macOS, the checked outputs were pixel-identical to Rust `resvg 0.47.0` for
both the gradient and the bundled-font text sample.

The ported safe-SVG tests are the C++ counterparts of the Rust test module:

```sh
packages/react-native-resvg/build/safe-host/rabby-safe-svg-tests
```

The actual `react-native-fs` sample was also checked cold: its 512 and 2048
outputs were byte-identical between the old Rust backend and the new C++ path.

## Android

```sh
cd apps/mobile/android
./gradlew :rabby-wallet_react-native-resvg:assembleDebug \
  -PreactNativeArchitectures=arm64-v8a
```

The debug `arm64-v8a` shared library is about 12 MiB after stripping. That is a
material size cost and one of the things this experiment is meant to measure.

## iOS

The podspec has a `before_compile` script phase that builds a combined
`libresvgcpp.a` for the current `PLATFORM_NAME`/`ARCHS` and links it through
`OTHER_LDFLAGS`. The static library has been built successfully for
`iphoneos/arm64`; a full Pods/Xcode integration pass is still pending.

## Known limitations

- This is an experiment, not a hardened media path. The current
  `react-native-fs` safe-SVG call path now points at `SafeSvg.cpp`;
  `tests/safe_svg_tests.cpp` covers the Rust safety cases.
- Text shaping currently uses HarfBuzz 14.6.0 from the pinned source tree.
- `resvgcpp` still has a small Clang/mobile portability patch and has only had a
  limited amount of production exposure.
- Runtime JSI execution has been exercised on a Pixel 10 Pro, and the
  `react-native-fs` cold-cache output matched the previous Rust output.
- Cross-OS binary reproducibility is not proven by this package. The desktop
  renderer output is pixel-identical, but the native static libraries still need
  the same hash/size measurement as the Rust backend.
