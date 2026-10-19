import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * shadcn-vue 的类名合并工具（`cn()`），也是本仓库工具类写法的唯一入口。
 *
 * 为什么必须用它而不是拼字符串：`twMerge` 会按 Tailwind 的冲突规则裁掉前面的类
 * （`px-4 px-2` → 只剩 `px-2`），组件的默认尺寸才能被调用方安全覆盖。
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
