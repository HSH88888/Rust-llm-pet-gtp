# Rust-llm-pet-gtp

Independent GTP edition based on [Rust-llm-pet-gemini](https://github.com/HSH88888/Rust-llm-pet-gemini/tree/main) (v4.2.1). Upstream MIT license retained. Original Rust engine, weights, Android source, Three.js assets and build tools imported. Existing GTP procedural terrain prototype retained at `rust-pet/src/infinite_map.rs`.

## Status

- Stage 1: source import and separate Android package (`com.hsh88888.rustpet.gtp`).
- Stage 2 implemented: Rust procedural terrain JNI + bounded asynchronous streaming + camera-relative rendering (Floating Origin). Device verification pending.
- Stage 3 implemented as opt-in native terrain preview: Rust/wgpu, GPU meshes, instanced trees, Android NativeActivity entry, desktop window. Full village/robot rendering, PBR, HDR and shadow maps remain pending.
- Build/runtime verification pending. Original signing key deliberately excluded. Alpha builds use a debug signer; use a separately managed stable key for distribution. The shared update registry needs a GTP entry before in-app updates work.
- Historical screenshots and documentation remain in the [upstream repository](https://github.com/HSH88888/Rust-llm-pet-gemini/tree/main/docs).

## Local verification

`cd rust-pet && cargo test --release`

`cd terrain-preview && cargo test`

For Android, install JDK/SDK/NDK, run `./android/build-native.sh`, then `cd android && ./gradlew testDebugUnitTest assembleDebug`.

## Stage 2 — streaming terrain

128 m chunks, a 13 × 13 active window (at most 169), Rust seed-based height/normal/color/tree data, protected 1.28 km square central town, capped single-worker requests, GPU geometry disposal, vegetation distance culling, local ground placeholder and camera-relative rendering beyond 2 km. The camera can explore the procedural landscape up to the explicit signed chunk safety bound (±8,000,000 chunks), not mathematical infinity. Original robot AI/economy/navigation remains in the authored town. Procedural settlements and robot travel outside the town are future work. Three.js remains the temporary GPU renderer. `node tools/gtp-terrain-test.js` checks the streaming planner, local coordinates and interpolation; `cargo test --manifest-path terrain-preview/Cargo.toml` checks the Rust generator. No APK/device validation is claimed.

## Stage 3 — Native graphics alpha

The new `native-renderer/` crate links the original `rust-pet::infinite_map` directly. It does not call JavaScript and does not add dependencies to the original AI crate. Terrain uses shared indices, one GPU vertex buffer per resident chunk, at most three chunk uploads per frame, eviction at the edge of a 169-chunk window, and one shared instanced tree mesh. Camera coordinates remain f64 and are translated relative to a chunk origin before converting to f32. WGSL provides diffuse/hemisphere lighting, depth and distance fog. wgpu selects a supported backend; the Vulkan backend is preferred by the platform implementation but not guaranteed. The native preview displays a flat placeholder in the original town's protected region, not its buildings or pets. It deliberately leaves the existing WebView simulation as the default.

Desktop: `cargo run --release --manifest-path native-renderer/Cargo.toml`. Drag, scroll to zoom, WASD/arrows to pan, Q/E to rotate, R to reset, Esc to exit.

Android arm64: run `./android/build-native.sh`, then `./android/build-wgpu.sh`, then `cd android && ./gradlew assembleDebug -PnativePreview=true`. Tap the **3D** button in the original HUD to open the native preview; drag to explore, pinch to zoom, system Back to return. Builds without the property keep the native activity disabled. Android requires a complete NDK and a supported GPU. No device test or successful compilation is claimed until CI reports it. The CI APK is debug signed and is not a production release.

## Stage 4 — linear HDR and PBR lighting

Native preview uses a 2048² directional depth shadow map with 3×3 PCF, a linear RGBA16Float HDR color target, Cook–Torrance GGX/Smith/Schlick direct illumination, analytic hemisphere ambient, distance fog and an ACES-fitted tone-map pass. Time of day changes the sun direction/color/intensity, sky color and exposure (desktop T/Y; Android advances one simulated hour per real minute while the preview is active). Resize recreates HDR and depth attachments; the shadow projection is texel-stabilized. HDR means internal floating-point rendering to an SDR swapchain, not HDR10 display output. Natural materials currently use dielectric roughness derived from vertex colors; full texture-based PBR, metallic robot materials, image-based lighting, cascaded shadows, physical atmospheric scattering and original village models are future work. Device performance and Android runtime require verification.

## Stage 5 — procedural regions (world generator v2)

The shared Rust geography module defines 2,048 m regions, stable settlement IDs, three settlement sizes, a connected orthogonal trunk road grid, local streets, deterministic lots and four building archetypes. Regional ridges, seeded meandering rivers, lake basins and forest exclusion zones share global coordinates; adjacent chunks calculate the same heights/normals. The native renderer bakes simple roads, raised river crossings, water surfaces and roof/window building meshes into chunk-local GPU buffers, released with the chunk. 169 active chunks and three uploads/frame remain the cap. The original 1.28 km protected core is retained; generated geography starts outside its transition. Terrain generation version 2 changes the unedited outer landscape of previous previews. Legacy WebView receives shared terrain height/forest changes but the new road/building/water mesh rendering is native-only. Water is opaque, schematic and flat (no flow/refraction); road routing is grid-based, not realistic terrain-aware pathfinding. Settlements are visual only, not yet inhabited by AI; no persistent edits or building interiors. CI verifies Rust tests, WGSL and software Vulkan before Android packaging.

## Stage 6 — bounded native rendering performance

Three terrain index levels (16×16, 8×8, 4×4 block meshes) preserve every original boundary vertex; chunks with road/water/building meshes keep full resolution to avoid overlay mismatch. Two tree LOD meshes are GPU-instanced in separate batches. Conservative AABB camera and light frustum culling skips offscreen geometry and shadow casters. A single CPU worker creates meshes asynchronously, with six in-flight jobs total and at most three render-thread uploads per frame. Stale unwanted results are discarded; resident geometry is capped at 169 chunks and 64 MiB of mesh vertex data, prioritized by distance. This budget excludes driver allocation overhead, shared buffers, textures and CPU allocations. Dynamic HDR/depth resolution uses 50–100% scale (Android initial 75%) and bilinear upscale, adjusting based on one-second presentation-cadence windows, not GPU timestamps. Target 60 FPS is a control objective, not a device benchmark. Desktop title and Android logcat (`GTP PERF`) report actual frame cadence, draw counts, triangles across passes, LOD counts, pending chunks and estimated memory. Tests cover LOD boundary topology, frustum rejection, resolution hysteresis and worker output. Physical-device performance remains unverified.

## Stage 7 — native society alpha

12 independent native avatars reuse the original shared PetBrain (374,768 parameters, per-robot personas and emotional inference). The model maps experienced event phrases to its existing 120 mood states; a separate utility policy combines energy, money, inventory, mood, nearby partners and learned action values. Reward EMA and bounded exploration adapt the five actions (rest, work, trade, explore, share); skill exchange and PetBrain::absorb adapt individual personas, not autonomous LLM weight expansion. Robots traverse adjacent procedural settlement centers on trunk roads, produce goods, sell inventory to finite local markets, rest and share skills. New market credit creation, wages, consumption and dividends are explicitly accounted. Each robot retains 128 event memories and persistent skills/values/credits/positions; 128 markets max. Single worker owns the model and simulation, with one pending tick at a time and latest snapshot only; 4 tick/s requested while preview is open. State checksum, validated bounds and atomic replacement; existing brain persistence is reused in a separate directory. The native save is intentionally independent of the legacy WebView town, not a live migration; do not claim continuous offline simulation or existing trained-state transfer. Android uses app-private native-society-v1, desktop uses GTP_SOC_SAVE_DIR or home/.rust-pet-gtp/native-society-v1. Saves every 80 ticks and on normal close/suspend. Corrupt society saves are preserved and run read-only. Simple color-coded 3D avatars are rendered in both PBR and shadow passes, mood intensity changes scale. Desktop F follows robot 0; logs GTP SOCIETY expose metrics. No physical collision/navigation mesh, dialogue generation, new emotion classes, robot-to-robot neural model retraining, or full legacy avatar migration yet.
