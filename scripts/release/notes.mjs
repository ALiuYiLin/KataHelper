/**
 * 从根 `CHANGELOG.md` 里抽出当前 `package.json` 版本对应的段落，
 * 生成 GitHub Release 的正文（`release-notes.md`）。
 *
 * 没有 CHANGELOG（第一次发版）时给一段兜底文案，不让 release job 失败。
 * 由 `.github/workflows/release.yml` 调用，本地也可以手动跑。
 */
import { readFileSync, writeFileSync } from 'node:fs'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))

function sectionForVersion() {
  try {
    const lines = readFileSync('CHANGELOG.md', 'utf8').split(/\r?\n/)
    const heading = `## ${version}`
    const start = lines.findIndex((line) => line.trim() === heading)
    if (start < 0) return ''
    let end = lines.length
    for (let i = start + 1; i < lines.length; i++) {
      if (/^##\s/.test(lines[i])) {
        end = i
        break
      }
    }
    return lines
      .slice(start + 1, end)
      .join('\n')
      .trim()
  } catch {
    return ''
  }
}

const changes = sectionForVersion() || `本版本发布 \`${version}\`。`

const notes = `${changes}

---

**安装**

- Windows x64：下载 \`kata-helper-${version}-setup.exe\`，安装向导里可以自选安装路径。
- 安装包使用**自签名证书**做了 Authenticode 签名，签名信息可在文件属性 → 数字签名里查看。
- 校验值见 Release 附件里的 \`SHA256SUMS.txt\`。
- 系统要求：Windows 10 / 11 x64。

**首次安装前：信任自签名证书**

1. 下载 Release 里的 \`kata-helper-selfsigned.cer\`。
2. 双击 → 安装证书 → **本地计算机** → 将所有证书放入「受信任的根证书颁发机构」。
3. 完成后再运行安装包；文件属性 → 数字签名应显示发布者 \`KataHelper\` 且签名有效。

> 自签名证书不会建立 SmartScreen 信誉，仍可能提示「Windows 已保护你的电脑」，
> 点「更多信息 → 仍要运行」即可。
`

writeFileSync('release-notes.md', notes, 'utf8')
console.log(`[release] wrote release-notes.md for v${version}`)
