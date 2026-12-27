/**
 * 随堂挑战本地判定比对工具
 *
 * 文本规范化严格对齐 HOJ Docker Judge 的标准比对策略：
 * 统一换行符、剥离每行行尾空白、去除全文末尾空行，
 * 规避"本地通过、判题 WA"的挫败感。
 */

export function normalizeOutput(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n+$/, '');
}

export function compareTestOutput(actual: string, expect: string): boolean {
  return normalizeOutput(actual) === normalizeOutput(expect);
}
