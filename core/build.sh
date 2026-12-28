#!/bin/sh
# Builds the core. Usage: ./build.sh native | wasm
# No fused multiply-add and no fast maths: every machine must round the same way.
set -e
cd "$(dirname "$0")"
mkdir -p build
FLAGS="-std=c++20 -O3 -flto -Wall -Wextra -ffp-contract=off"
# Compiles as many files at a time as there are processors, into build/<folder>
compile() {
  with="$1"; folder="build/$2"; shift 2
  rm -rf "$folder"; mkdir -p "$folder"
  printf '%s\n' "$@" | xargs -P "$(getconf _NPROCESSORS_ONLN)" -I{} sh -c "$with $FLAGS -c {} -o $folder/\$(basename {} .cpp).o"
}
case "$1" in
  native)
    compile "${CXX:-c++}" native src/*.cpp tests/native.cpp
    ${CXX:-c++} build/native/*.o -o build/commcap-native ;;
  # One thread only, so that any plain web host can serve it without special headers.
  # Errors stay inside WebAssembly. With -fexceptions nearly every call takes a detour through JavaScript, which made a week a third slower.
  wasm)
    compile "em++ -fwasm-exceptions" wasm src/*.cpp
    em++ $FLAGS -fwasm-exceptions build/wasm/*.o -o build/commcap.mjs \
      -sMODULARIZE -sEXPORT_ES6 -sENVIRONMENT=web,node -sALLOW_MEMORY_GROWTH -sSTACK_SIZE=1MB \
      -sEXPORTED_FUNCTIONS=_commcap_run -sEXPORTED_RUNTIME_METHODS=ccall
    # The game loads its own copy, so that it runs from any plain web host. source.txt lets tools/test.mjs notice an old one.
    mkdir -p ../commcap-town/core
    cp build/commcap.mjs build/commcap.wasm ../commcap-town/core/
    LC_ALL=C sh -c 'cat src/*.cpp src/*.hpp' | { sha256sum 2>/dev/null || shasum -a 256; } | cut -d' ' -f1 > ../commcap-town/core/source.txt ;;
  *) echo "Usage: $0 native | wasm"; exit 1 ;;
esac
