#include "profile.hpp"
#include <stdexcept>

namespace commcap {
const std::array<const char *, NEEDS> NEED_NAMES = {"home", "work", "cost", "health", "learn", "reach", "faith", "rest", "more"};
static const std::array<Profile, 12> PROFILES = {{
    // id, district, work, households, children, skilled, trained, extra      home work cost health learn reach faith rest
    {"themba", "quarry", "kiln", 50, 0.65, false, false, 0, {1.5, 1.3, 1, 1, 1.3, 1, 1, 1}},
    {"palesa", "quarry", "kiln", 36, 0.3, false, false, 0, {1.6, 1, 1, 1, 1, 1.3, 1, 1.3}},
    {"baraka", "quarry", "farm", 38, 0.9, false, false, 0, {1, 1.5, 1, 1, 1, 1, 1.4, 1}},
    {"ines", "old", "shop", 34, 0.65, false, false, 0, {1, 1, 1.2, 1, 1, 1, 1.2, 1}},
    {"tomas", "old", "pension", 42, 0, false, false, -0.1, {1, 1, 1.6, 1.7, 0.2, 1, 1, 1}},
    {"nandi", "old", "state", 24, 0.5, true, true, 0.06, {1.2, 1, 1, 1.5, 1, 1, 1, 1}},
    {"rosa", "old", "state", 24, 0.65, true, true, 0.06, {1, 1, 1, 1, 1.8, 1, 1, 1}},
    {"karel", "old", "build", 38, 0.65, true, false, 0, {1, 1.6, 1, 1, 1.2, 1, 1, 1}},
    {"amara", "harbour", "mill", 54, 0.8, false, false, 0, {1, 1.7, 1.2, 1, 1.3, 1, 1, 1}},
    {"davi", "harbour", "mill", 28, 0.65, true, true, 0.06, {1, 1.5, 1, 1, 1, 1, 1, 1.2}},
    {"jonah", "harbour", "port", 44, 0.65, false, false, 0, {1, 1.5, 1, 1, 1, 1, 1.2, 1}},
    {"yara", "harbour", "owner", 10, 0.6, false, true, 0.06, {0.5, 1.4, 1, 1, 1, 1, 1, 1.3}},
}};
const Profile &profile(const std::string &id) {
  for (const auto &p : PROFILES) if (id[0] == p.id[0] && id == p.id) return p; // asked for every household, many times a week
  throw std::runtime_error("unknown group: " + id);
}
} // namespace commcap
