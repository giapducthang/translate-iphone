#!/bin/sh
clang --target=wasm32 -O3 -ffast-math -msimd128 -mbulk-memory -mnontrapping-fptoint -ffreestanding -nostdlib -Wall -Wl,--no-entry -Wl,--strip-all -Wl,-z,stack-size=65536 -o lite.wasm lite.c
