# Rust-llm-pet-gtp

Independent GTP edition based on [Rust-llm-pet-gemini](https://github.com/HSH88888/Rust-llm-pet-gemini/tree/main) (v4.2.1). Upstream MIT license retained. Original Rust engine, weights, Android source, Three.js assets and build tools imported. Existing GTP procedural terrain prototype retained at `rust-pet/src/infinite_map.rs`.

## Status

- Stage 1: source import and separate Android package (`com.hsh88888.rustpet.gtp`).
- Stage 2 implemented: Rust procedural terrain JNI + bounded asynchronous streaming + camera-relative rendering (Floating Origin). Device verification pending.
- Stage 3 pending: native Rust graphics (wgpu), PBR and optimization.
- Build/runtime verification pending. Original signing key deliberately excluded. Alpha builds use a debug signer; use a separately managed stable key for distribution. The shared update registry needs a GTP entry before in-app updates work.
- Historical screenshots and documentation remain in the [upstream repository](https://github.com/HSH88888/Rust-llm-pet-gemini/tree/main/docs).

## Local verification

`cd rust-pet && cargo test --release`

`cd terrain-preview && cargo test`

For Android, install JDK/SDK/NDK, run `./android/build-native.sh`, then `cd android && ./gradlew testDebugUnitTest assembleDebug`.

## Stage 2 — streaming terrain

128 m chunks, a 13 × 13 active window (at most 169), Rust seed-based height/normal/color/tree data, protected 1.28 km square central town, capped single-worker requests, GPU geometry disposal, vegetation distance culling, local ground placeholder and camera-relative rendering beyond 2 km. The camera can explore the procedural landscape up to the explicit signed chunk safety bound (±8,000,000 chunks), not mathematical infinity. Original robot AI/economy/navigation remains in the authored town. Procedural settlements and robot travel outside the town are future work. Three.js remains the temporary GPU renderer. `node tools/gtp-terrain-test.js` checks the streaming planner, local coordinates and interpolation; `cargo test --manifest-path terrain-preview/Cargo.toml` checks the Rust generator. No APK/device validation is claimed.
