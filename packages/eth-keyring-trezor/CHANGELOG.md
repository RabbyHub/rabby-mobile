# Changelog
All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]
### Changed
- **BREAKING:** Target Trezor Connect 10. `signTypedData` sends `data` only and no longer depends on `@trezor/connect-plugin-ethereum`; Connect computes the Model One hashes itself.
- Read failed Connect responses from the Connect 10 `error` field as well as the Connect 9 `payload`, and show the Trezor error code.

