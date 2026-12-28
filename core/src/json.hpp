// A small JSON reader and writer. Numbers keep every digit, and objects keep their order, as in JavaScript.
#pragma once
#include <charconv>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <optional>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

namespace commcap {
class Json {
public:
  enum class Type { Null, Bool, Number, String, Array, Object };
  using Member = std::pair<std::string, Json>;

  Type type = Type::Null;
  bool flag = false;
  double num = 0;
  std::string str;
  std::vector<Json> items;
  std::vector<Member> members;

  Json() = default;
  Json(bool v) : type(Type::Bool), flag(v) {}
  Json(int v) : type(Type::Number), num(v) {}
  Json(double v) : type(Type::Number), num(v) {}
  Json(const char *v) : type(Type::String), str(v) {}
  Json(std::string v) : type(Type::String), str(std::move(v)) {}
  static Json array() { Json j; j.type = Type::Array; return j; }
  static Json object() { Json j; j.type = Type::Object; return j; }
  template <class T> static Json list(const std::vector<T> &v) {
    Json j = array();
    for (const auto &x : v) j.items.emplace_back(x);
    return j;
  }

  bool isNull() const { return type == Type::Null; }
  const Json *find(const std::string &key) const {
    for (const auto &m : members) if (m.first == key) return &m.second;
    return nullptr;
  }
  const Json &at(const std::string &key) const {
    if (const Json *j = find(key)) return *j;
    throw std::runtime_error("missing field: " + key);
  }
  Json &operator[](const std::string &key) {
    if (type == Type::Null) type = Type::Object;
    for (auto &m : members) if (m.first == key) return m.second;
    members.emplace_back(key, Json());
    return members.back().second;
  }
  void erase(const std::string &key) {
    for (auto m = members.begin(); m != members.end(); ++m) if (m->first == key) { members.erase(m); return; }
  }
  // For orders and other loose data: a missing field, or one of another kind, counts as nothing
  std::string word(const std::string &key) const { const Json *x = find(key); return x && x->type == Type::String ? x->str : ""; }
  std::optional<double> whole(const std::string &key) const {
    const Json *x = find(key);
    return x && x->type == Type::Number && std::floor(x->num) == x->num ? std::optional<double>(x->num) : std::nullopt;
  }
  bool truth(const std::string &key) const { // what JavaScript counts as true
    const Json *x = find(key);
    if (!x) return false;
    switch (x->type) {
      case Type::Null: return false;
      case Type::Bool: return x->flag;
      case Type::Number: return x->num != 0;
      case Type::String: return !x->str.empty();
      default: return true;
    }
  }
  double number() const { if (type != Type::Number) throw std::runtime_error("not a number"); return num; }
  int integer() const {
    const double v = number();
    const int i = static_cast<int>(v);
    if (i != v) throw std::runtime_error("not a whole number: " + std::to_string(v));
    return i;
  }
  const std::string &text() const { if (type != Type::String) throw std::runtime_error("not a text"); return str; }
  std::vector<double> numbers() const { std::vector<double> v; for (const auto &x : items) v.push_back(x.number()); return v; }
  std::vector<int> integers() const { std::vector<int> v; for (const auto &x : items) v.push_back(x.integer()); return v; }
  std::vector<std::string> texts() const { std::vector<std::string> v; for (const auto &x : items) v.push_back(x.text()); return v; }

  static Json parse(const std::string &s) {
    const char *p = s.c_str(), *end = p + s.size();
    Json j = value(p, end, 0);
    space(p);
    if (p != end) throw std::runtime_error("text after the end of the JSON");
    return j;
  }
  std::string dump() const { std::string out; write(out); return out; }

private:
  static void space(const char *&p) { while (*p == ' ' || *p == '\n' || *p == '\r' || *p == '\t') p++; }
  static void expect(const char *&p, char c) {
    space(p);
    if (*p != c) throw std::runtime_error(std::string("expected ") + c);
    p++;
  }
  static bool word(const char *&p, const char *w) {
    const char *q = p;
    while (*w) if (*q++ != *w++) return false;
    p = q;
    return true;
  }
  static unsigned hex4(const char *&p) {
    unsigned v = 0;
    for (int i = 0; i < 4; i++, p++) {
      const char c = *p;
      v = v * 16 + (c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : throw std::runtime_error("bad \\u"));
    }
    return v;
  }
  static void utf8(std::string &o, unsigned c) {
    if (c < 0x80) o += char(c);
    else if (c < 0x800) { o += char(0xC0 | c >> 6); o += char(0x80 | (c & 63)); }
    else if (c < 0x10000) { o += char(0xE0 | c >> 12); o += char(0x80 | (c >> 6 & 63)); o += char(0x80 | (c & 63)); }
    else { o += char(0xF0 | c >> 18); o += char(0x80 | (c >> 12 & 63)); o += char(0x80 | (c >> 6 & 63)); o += char(0x80 | (c & 63)); }
  }
  static std::string quoted(const char *&p, const char *end) {
    expect(p, '"');
    std::string o;
    while (*p != '"') {
      if (p >= end) throw std::runtime_error("text without an end");
      if (*p != '\\') { o += *p++; continue; }
      p++;
      switch (*p++) {
        case 'n': o += '\n'; break;
        case 't': o += '\t'; break;
        case 'r': o += '\r'; break;
        case 'b': o += '\b'; break;
        case 'f': o += '\f'; break;
        case 'u': {
          unsigned c = hex4(p);
          if (c >= 0xD800 && c < 0xDC00 && p[0] == '\\' && p[1] == 'u') { p += 2; c = 0x10000 + ((c - 0xD800) << 10) + (hex4(p) - 0xDC00); }
          utf8(o, c);
          break;
        }
        case '"': o += '"'; break;
        case '\\': o += '\\'; break;
        case '/': o += '/'; break;
        default: throw std::runtime_error("bad escape");
      }
    }
    p++;
    return o;
  }
  static Json value(const char *&p, const char *end, int depth) {
    if (depth > 64) throw std::runtime_error("JSON nested too deeply");
    space(p);
    if (*p == '{') {
      Json j = object();
      p++; space(p);
      if (*p == '}') { p++; return j; }
      for (;;) {
        space(p);
        std::string k = quoted(p, end);
        expect(p, ':');
        j.members.emplace_back(std::move(k), value(p, end, depth + 1));
        space(p);
        if (*p == ',') { p++; continue; }
        expect(p, '}');
        return j;
      }
    }
    if (*p == '[') {
      Json j = array();
      p++; space(p);
      if (*p == ']') { p++; return j; }
      for (;;) {
        j.items.push_back(value(p, end, depth + 1));
        space(p);
        if (*p == ',') { p++; continue; }
        expect(p, ']');
        return j;
      }
    }
    if (*p == '"') return Json(quoted(p, end));
    if (word(p, "true")) return Json(true);
    if (word(p, "false")) return Json(false);
    if (word(p, "null")) return Json();
    if (double v; plain(p, v)) return Json(v);
    char *after = nullptr;
    const double v = std::strtod(p, &after);
    if (after == p) throw std::runtime_error("unknown JSON value");
    p = after;
    return Json(v);
  }
  /** Short numbers without an exponent. Up to 15 digits and a power of ten both fit into a double exactly, so one division rounds as well as strtod does. */
  static bool plain(const char *&p, double &v) {
    static const double TEN[] = {1, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15};
    const char *q = p;
    const bool minus = *q == '-';
    if (minus) q++;
    int64_t n = 0;
    int digits = 0, after = 0;
    if (*q < '0' || *q > '9') return false;
    for (; *q >= '0' && *q <= '9'; q++, digits++) if (digits < 16) n = n * 10 + (*q - '0');
    if (*q == '.') for (q++; *q >= '0' && *q <= '9'; q++, digits++, after++) if (digits < 16) n = n * 10 + (*q - '0');
    if (digits > 15 || *q == 'e' || *q == 'E') return false;
    v = static_cast<double>(n) / TEN[after];
    if (minus) v = -v;
    p = q;
    return true;
  }
  static void quote(std::string &out, const std::string &s) {
    static const char *hex = "0123456789abcdef";
    out += '"';
    for (const char c : s) {
      if (c == '"' || c == '\\') { out += '\\'; out += c; }
      else if (c == '\n') out += "\\n";
      else if (static_cast<unsigned char>(c) < 0x20) { out += "\\u00"; out += hex[c >> 4]; out += hex[c & 15]; }
      else out += c;
    }
    out += '"';
  }
  void write(std::string &out) const {
    switch (type) {
      case Type::Null: out += "null"; break;
      case Type::Bool: out += flag ? "true" : "false"; break;
      case Type::Number: {
        char b[32];
        const auto r = std::to_chars(b, b + sizeof b, num); // the shortest text that gives the same number back
        out.append(b, r.ptr);
        break;
      }
      case Type::String: quote(out, str); break;
      case Type::Array:
        out += '[';
        for (size_t i = 0; i < items.size(); i++) { if (i) out += ','; items[i].write(out); }
        out += ']';
        break;
      case Type::Object:
        out += '{';
        for (size_t i = 0; i < members.size(); i++) { if (i) out += ','; quote(out, members[i].first); out += ':'; members[i].second.write(out); }
        out += '}';
        break;
    }
  }
};
} // namespace commcap
