#include "ResvgJsi.h"

#include <cstring>
#include <mutex>
#include <optional>
#include <stdexcept>
#include <string>
#include <unordered_map>

#include "ResvgConverter.h"

namespace rabby_resvg {
namespace {

namespace jsi = facebook::jsi;

class OwnedMutableBuffer final : public jsi::MutableBuffer {
 public:
  explicit OwnedMutableBuffer(std::vector<uint8_t> bytes)
      : bytes_(std::move(bytes)) {}

  size_t size() const override { return bytes_.size(); }
  uint8_t* data() override { return bytes_.data(); }

 private:
  std::vector<uint8_t> bytes_;
};

struct State {
  std::mutex mutex;
  uint64_t nextId = 1;
  std::unordered_map<uint64_t, std::shared_ptr<Converter>> converters;
};

std::optional<std::string> optionalString(
    jsi::Runtime& runtime,
    const jsi::Value& value) {
  if (value.isUndefined() || value.isNull()) return std::nullopt;
  if (!value.isString()) {
    throw std::runtime_error("expected a string");
  }
  return value.asString(runtime).utf8(runtime);
}

std::optional<float> optionalNumber(
    jsi::Runtime& runtime,
    const jsi::Value& value) {
  (void)runtime;
  if (value.isUndefined() || value.isNull()) return std::nullopt;
  if (!value.isNumber()) {
    throw std::runtime_error("expected a number");
  }
  return static_cast<float>(value.asNumber());
}

uint64_t requireId(const jsi::Value& value) {
  if (!value.isNumber()) {
    throw std::runtime_error("converter id must be a number");
  }
  const double id = value.asNumber();
  if (id <= 0 || id != static_cast<double>(static_cast<uint64_t>(id))) {
    throw std::runtime_error("converter id is invalid");
  }
  return static_cast<uint64_t>(id);
}

std::shared_ptr<Converter> requireConverter(
    const std::shared_ptr<State>& state,
    uint64_t id) {
  std::lock_guard<std::mutex> lock(state->mutex);
  const auto found = state->converters.find(id);
  if (found == state->converters.end()) {
    throw std::runtime_error("converter is not available");
  }
  return found->second;
}

jsi::Value makeArrayBuffer(
    jsi::Runtime& runtime,
    std::vector<uint8_t> bytes) {
  auto buffer = std::make_shared<OwnedMutableBuffer>(std::move(bytes));
  return jsi::Value(runtime, jsi::ArrayBuffer(runtime, std::move(buffer)));
}

}  // namespace

bool install(
    jsi::Runtime& runtime,
    std::shared_ptr<facebook::react::CallInvoker> callInvoker) {
  (void)callInvoker;
  auto state = std::make_shared<State>();
  jsi::Object api(runtime);

  api.setProperty(
      runtime,
      "createConverter",
      jsi::Function::createFromHostFunction(
          runtime,
          jsi::PropNameID::forAscii(runtime, "createConverter"),
          5,
          [state](
              jsi::Runtime& runtime,
              const jsi::Value&,
              const jsi::Value* args,
              size_t count) -> jsi::Value {
            try {
              auto converter = std::make_shared<Converter>(
                  count > 0 ? optionalString(runtime, args[0]) : std::nullopt,
                  count > 1 ? optionalString(runtime, args[1]) : std::nullopt,
                  count > 2 ? optionalString(runtime, args[2]) : std::nullopt,
                  count > 3 ? optionalString(runtime, args[3]) : std::nullopt,
                  count > 4 ? optionalString(runtime, args[4]) : std::nullopt);
              std::lock_guard<std::mutex> lock(state->mutex);
              const uint64_t id = state->nextId++;
              state->converters.emplace(id, std::move(converter));
              return jsi::Value(static_cast<double>(id));
            } catch (const std::exception& error) {
              throw jsi::JSError(runtime, error.what());
            }
          }));

  api.setProperty(
      runtime,
      "destroyConverter",
      jsi::Function::createFromHostFunction(
          runtime,
          jsi::PropNameID::forAscii(runtime, "destroyConverter"),
          1,
          [state](
              jsi::Runtime& runtime,
              const jsi::Value&,
              const jsi::Value* args,
              size_t count) -> jsi::Value {
            try {
              if (count < 1) {
                throw std::runtime_error("converter id is required");
              }
              const uint64_t id = requireId(args[0]);
              std::lock_guard<std::mutex> lock(state->mutex);
              state->converters.erase(id);
              return jsi::Value::undefined();
            } catch (const std::exception& error) {
              throw jsi::JSError(runtime, error.what());
            }
          }));

  api.setProperty(
      runtime,
      "registerFont",
      jsi::Function::createFromHostFunction(
          runtime,
          jsi::PropNameID::forAscii(runtime, "registerFont"),
          2,
          [state](
              jsi::Runtime& runtime,
              const jsi::Value&,
              const jsi::Value* args,
              size_t count) -> jsi::Value {
            try {
              if (count < 2 || !args[1].isObject()) {
                throw std::runtime_error("font ArrayBuffer is required");
              }
              const auto converter = requireConverter(state, requireId(args[0]));
              auto object = args[1].asObject(runtime);
              if (!object.isArrayBuffer(runtime)) {
                throw std::runtime_error("font must be an ArrayBuffer");
              }
              auto buffer = object.getArrayBuffer(runtime);
              const auto* begin = buffer.data(runtime);
              converter->registerFont(
                  std::vector<uint8_t>(begin, begin + buffer.size(runtime)));
              return jsi::Value::undefined();
            } catch (const std::exception& error) {
              throw jsi::JSError(runtime, error.what());
            }
          }));

  api.setProperty(
      runtime,
      "listFonts",
      jsi::Function::createFromHostFunction(
          runtime,
          jsi::PropNameID::forAscii(runtime, "listFonts"),
          1,
          [state](
              jsi::Runtime& runtime,
              const jsi::Value&,
              const jsi::Value* args,
              size_t count) -> jsi::Value {
            try {
              if (count < 1) {
                throw std::runtime_error("converter id is required");
              }
              const auto converter = requireConverter(state, requireId(args[0]));
              const auto families = converter->listFonts();
              jsi::Array result(runtime, families.size());
              for (size_t index = 0; index < families.size(); ++index) {
                result.setValueAtIndex(
                    runtime,
                    index,
                    jsi::String::createFromUtf8(runtime, families[index]));
              }
              return jsi::Value(runtime, std::move(result));
            } catch (const std::exception& error) {
              throw jsi::JSError(runtime, error.what());
            }
          }));

  api.setProperty(
      runtime,
      "convert",
      jsi::Function::createFromHostFunction(
          runtime,
          jsi::PropNameID::forAscii(runtime, "convert"),
          6,
          [state](
              jsi::Runtime& runtime,
              const jsi::Value&,
              const jsi::Value* args,
              size_t count) -> jsi::Value {
            try {
              if (count < 2 || !args[1].isString()) {
                throw std::runtime_error("SVG string is required");
              }
              const auto converter = requireConverter(state, requireId(args[0]));
              RenderOptions options;
              options.scale =
                  count > 2 ? optionalNumber(runtime, args[2]) : std::nullopt;
              options.width =
                  count > 3 ? optionalNumber(runtime, args[3]) : std::nullopt;
              options.height =
                  count > 4 ? optionalNumber(runtime, args[4]) : std::nullopt;
              options.background =
                  count > 5 ? optionalString(runtime, args[5]) : std::nullopt;
              auto png = converter->convert(
                  args[1].asString(runtime).utf8(runtime), options);
              return makeArrayBuffer(runtime, std::move(png));
            } catch (const std::exception& error) {
              throw jsi::JSError(runtime, error.what());
            }
          }));

  runtime.global().setProperty(runtime, "NativeResvgCpp", std::move(api));
  return true;
}

}  // namespace rabby_resvg
