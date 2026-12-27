#!/bin/sh
# Builds the core. Usage: ./build.sh native | wasm
# No fused multiply-add and no fast maths: every machine must round the same way.
set -e
cd "$(dirname "$0")"
mkdir -p build
FLAGS="-std=c++20 -O2 -Wall -Wextra -ffp-contract=off"
case "$1" in
  native) ${CXX:-c++} $FLAGS src/*.cpp tests/native.cpp -o build/commcap-native ;;
  # One thread only, so that any plain web host can serve it without special headers
  wasm) em++ $FLAGS -fexceptions src/*.cpp -o build/commcap.mjs \
    -sMODULARIZE -sEXPORT_ES6 -sENVIRONMENT=web,node -sALLOW_MEMORY_GROWTH -sSTACK_SIZE=1MB \
    -sEXPORTED_FUNCTIONS=_commcap_run -sEXPORTED_RUNTIME_METHODS=ccall ;;
  *) echo "Usage: $0 native | wasm"; exit 1 ;;
esac
