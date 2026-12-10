#!/usr/bin/env bash
# Rebuild Little CMS WASM from pinned upstream sources (recipe accepted in runs 48524192680 / 48525090963).
# Usage: scripts/psg-packages/rebuild-lcms.sh WORKDIR
set -eo pipefail
WORK="${1:?WORKDIR}"; mkdir -p "$WORK"; cd "$WORK"
git clone -q https://github.com/mattdesl/lcms-wasm upstream-lcms
git -C upstream-lcms checkout -q 762214c66e907674c8a5538223c624291f5039dd
git -C upstream-lcms submodule update --init --recursive -q
git clone -q https://github.com/emscripten-core/emsdk emsdk-trial
git -C emsdk-trial checkout -q 6abe5123c34a7751a2d5b679e856b2591ba04145
test "$(git -C upstream-lcms rev-parse HEAD^{tree})" = 2ff13cc16caf623284663db6af8a5d68c93c19c3
test "$(git -C upstream-lcms/Little-CMS rev-parse HEAD)" = c2a54017d73080f97c5cd34a78ff2fb51564aade
test "$(git -C upstream-lcms/Little-CMS rev-parse HEAD^{tree})" = f671822529e90cdb9cd19f4744d2d70f153eb43b
test "$(git -C upstream-lcms hash-object package-lock.json)" = badb7abfdf58ac2c2db71616c3033a364491b352
echo '4be8f94c2de6dd5d670827bee5db96555210d38211677abf0084ea8f664ca18e  upstream-lcms/build.sh' | sha256sum -c
(cd emsdk-trial && ./emsdk install 3.1.73 && ./emsdk activate 3.1.73)
source emsdk-trial/emsdk_env.sh
emcc --version | tee "$WORK/compiler.txt"
cd upstream-lcms
npm ci --no-audit --no-fund
test "$(node_modules/.bin/esbuild --version)" = 0.20.0
rm -- dist/lcms.js dist/lcms.wasm dist/lcms.min.js dist/lcms.min.js.map
bash build.sh
npm run minify
sha256sum dist/lcms.js dist/lcms.wasm dist/lcms.min.js dist/lcms.min.js.map
echo "Built: $WORK/upstream-lcms/dist"
