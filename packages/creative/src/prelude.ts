/**
 * @suanxin/cpp-creative 创意图形与多媒体扩展引擎
 *
 * 核心安全重构：
 * 1. 所有海龟、几何向量、多图层与音频算法已移至 packages/creative/crate (Rust 原生扩展)；
 * 2. 该扩展实现核心的扩展注入接口 (VmExtension)，由 CreativeWasmEngine 构造时挂载，编译为独立产物 suanxincpp_creative_bg.wasm；
 * 3. 产物经 wasm-opt -Oz --strip-debug 深度擦除调试信息与符号，彻底废除前端明文 C++ 前导源码注入 (Prelude Injection)，商业逻辑零泄露；
 * 4. 解释器直接识别内建符号，避免运行时额外的词法与语法解析开销。
 */

export const SUANXINCPP_CREATIVE_PRELUDE_HEADER = '';

export function injectCreativePrelude(userSource: string): string {
  // 创意指令已由 Rust 扩展在引擎构造期注入核心扩展接口，此处无需拼接任何明文 C++ 前导代码，直接返回用户源码
  return userSource;
}
