/**
 * 范例元数据条目契约
 */
export interface ExampleMetadata {
    id: string;
    title: string;
    category: string;
    description: string;
    filename: string;
    defaultInput?: string;
}
/**
 * 兼容旧接口的 ExampleCode (code 可选异步填充，或通过 loadCode 获取)
 */
export interface ExampleCode extends ExampleMetadata {
    code?: string;
    loadCode?: () => Promise<string>;
}
/**
 * 范例索引列表 (轻量纯元数据，页面加载时仅消耗微量内存)
 */
export declare const EXAMPLE_LIST: ExampleMetadata[];
/**
 * 按需异步加载指定范例的 C++ 源代码
 * @param filenameOrId 范例 ID（如 'hanoi'）或文件名（如 '01_hanoi.cpp'）
 */
export declare function loadExampleCode(filenameOrId: string): Promise<string>;
/**
 * 兼容旧版 EXAMPLES 数组（按需加载 loadCode）
 */
export declare const EXAMPLES: ExampleCode[];
/**
 * 获取或按需加载指定范例的源码
 */
export declare function getOrLoadExampleCode(item: ExampleMetadata | ExampleCode): Promise<string>;
//# sourceMappingURL=index.d.ts.map