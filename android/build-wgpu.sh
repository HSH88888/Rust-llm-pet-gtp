#!/usr/bin/env bash
# Build the separate native graphics preview, not the legacy AI library.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
NDK="${ANDROID_NDK_HOME:-${ANDROID_NDK_LATEST_HOME:-}}"
: "${NDK:?Set ANDROID_NDK_HOME to a full Android NDK}"
HOST=""
for h in linux-x86_64 darwin-x86_64 darwin-arm64; do
  if [ -d "$NDK/toolchains/llvm/prebuilt/$h" ]; then HOST="$NDK/toolchains/llvm/prebuilt/$h"; break; fi
done
: "${HOST:?NDK host toolchain missing}"
API="${ANDROID_API:-26}"
CLANG="$HOST/bin/aarch64-linux-android${API}-clang"
test -x "$CLANG"
export CARGO_TARGET_AARCH64_LINUX_ANDROID_LINKER="$CLANG"
export CC_aarch64_linux_android="$CLANG"
export AR_aarch64_linux_android="$HOST/bin/llvm-ar"
export CARGO_TARGET_DIR="$ROOT/native-renderer/target"
export CARGO_TARGET_AARCH64_LINUX_ANDROID_RUSTFLAGS="-C link-arg=-Wl,-z,max-page-size=16384"
cargo build --manifest-path "$ROOT/native-renderer/Cargo.toml" --release --lib --target aarch64-linux-android
OUT="$HERE/app/src/main/jniLibs/arm64-v8a"
mkdir -p "$OUT"
cp "$CARGO_TARGET_DIR/aarch64-linux-android/release/libgtp_native.so" "$OUT/"
"$HOST/bin/llvm-strip" --strip-unneeded "$OUT/libgtp_native.so"
"$HOST/bin/llvm-nm" -D "$OUT/libgtp_native.so" | grep 'ANativeActivity_onCreate' >/dev/null
echo "Native preview library: $OUT/libgtp_native.so"
