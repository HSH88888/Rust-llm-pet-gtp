# Rust-llm-pet-gtp

Independent GTP edition based on [Rust-llm-pet-gemini](https://github.com/HSH88888/Rust-llm-pet-gemini/tree/main) (v4.2.1). Upstream MIT license retained. Original Rust engine, weights, Android source, Three.js assets and build tools imported. Existing GTP procedural terrain prototype retained at `rust-pet/src/infinite_map.rs`.

## Status

- Stage 1: source import and separate Android package (`com.hsh88888.rustpet.gtp`).
- Stage 2 pending: integrate Rust terrain with renderer and navigation.
- Stage 3 pending: native Rust graphics (wgpu), PBR and optimization.
- Build/runtime verification pending. Original signing key deliberately excluded. Alpha builds use a debug signer; use a separately managed stable key for distribution. The shared update registry needs a GTP entry before in-app updates work.
- Historical screenshots and documentation remain in the [upstream repository](https://github.com/HSH88888/Rust-llm-pet-gemini/tree/main/docs).

## Local verification

`cd rust-pet && cargo test --release`

`cd terrain-preview && cargo test`

For Android, install JDK/SDK/NDK, run `./android/build-native.sh`, then `cd android && ./gradlew testDebugUnitTest assembleDebug`.
