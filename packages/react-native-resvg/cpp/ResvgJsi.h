#pragma once

#include <jsi/jsi.h>
#include <ReactCommon/CallInvoker.h>

#include <memory>

namespace rabby_resvg {

bool install(
    facebook::jsi::Runtime& runtime,
    std::shared_ptr<facebook::react::CallInvoker> callInvoker);

}  // namespace rabby_resvg
