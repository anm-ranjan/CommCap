// Reads one request a line and writes one answer a line. Used by compare.mjs.
#include <iostream>
#include <string>
extern "C" const char *commcap_run(const char *);
int main() {
  std::ios::sync_with_stdio(false);
  for (std::string line; std::getline(std::cin, line);) std::cout << commcap_run(line.c_str()) << '\n';
}
