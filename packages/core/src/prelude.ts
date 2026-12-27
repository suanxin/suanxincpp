/**
 * suanxinCPP 语言微内核前导声明
 *
 * 重构说明：
 * 信奥 C++ 标准库与内置系统调用已由 Rust 微内核原生集成。
 * 无需向用户代码强制拼合明文前导头，保障执行性能与代码纯粹性。
 */

export const SUANXINCPP_PRELUDE_HEADER = '';

export function injectPrelude(userSource: string): string {
  return userSource;
}
