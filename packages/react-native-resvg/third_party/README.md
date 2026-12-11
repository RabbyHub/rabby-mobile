# Third-party sources

`scripts/fetch-third-party.sh` pins:

- `resvgcpp` `882ee89a1f4aca0b5a1dd1f152a66db62614372a` (v0.5.0)
  - MIT/Apache-2.0
  - Tracks upstream `resvg` v0.51.0.
  - `patches/resvgcpp-portability.patch` adds Clang/mobile portability fixes.
  - Text shaping uses the in-tree `PORTED` harfrust backend, so no HarfBuzz
    source or system package is required.

The extracted `resvgcpp/` directory is ignored by Git.
