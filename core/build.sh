#!/bin/sh
# Builds the core. Usage: ./build.sh native | wasm
# No fused multiply-add and no fast maths: every machine must round the same way.
set -e
cd "$(dirname "$0")"
mkdir -p build
FLAGS="-std=c++20 -O2 -Wall -Wextra -ffp-contract=off"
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
  # One thread only, so that any plain web host can serve it without special headers
  wasm)
    compile "em++ -fexceptions" wasm src/*.cpp
    em++ $FLAGS -fexceptions build/wasm/*.o -o build/commcap.mjs \
      -sMODULARIZE -sEXPORT_ES6 -sENVIRONMENT=web,node -sALLOW_MEMORY_GROWTH -sSTACK_SIZE=1MB \
      -sEXPORTED_FUNCTIONS=_commcap_run -sEXPORTED_RUNTIME_METHODS=ccall ;;
  *) echo "Usage: $0 native | wasm"; exit 1 ;;
esac
