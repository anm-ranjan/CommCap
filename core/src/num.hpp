// Arithmetic that gives the same result as the JavaScript rules, digit for digit.
#pragma once
#include <cmath>
#include <cstdint>
#include <string>

namespace commcap {
inline double clamp(double v, double a, double b) { return v < a ? a : v > b ? b : v; }
/** Halves go up, also below zero, as Math.round does */
inline double jsRound(double v) { const double f = std::floor(v); return v - f >= 0.5 ? f + 1 : f; }
inline int roundInt(double v) { return static_cast<int>(jsRound(v)); }
/** A whole number as text */
inline std::string whole(double v) { return std::to_string(static_cast<long long>(v)); }
inline int floorInt(double v) { return static_cast<int>(std::floor(v)); }

/** The next random number from 0 to 1. The state is a 32-bit number that belongs to the game. */
inline double next(int32_t &rng) {
  uint32_t a = static_cast<uint32_t>(rng) + 0x6D2B79F5u;
  rng = static_cast<int32_t>(a);
  uint32_t t = (a ^ (a >> 15)) * (a | 1u);
  t ^= t + (t ^ (t >> 7)) * (t | 61u);
  return (t ^ (t >> 14)) / 4294967296.0;
}
} // namespace commcap
