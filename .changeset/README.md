# Changesets

这个目录存放 `kata-helper` 待发布的 [changesets](https://github.com/changesets/changesets)。
`version` 字段与 `CHANGELOG.md` 由 changesets 维护，不要手改。

发布只通过 GitHub Actions 的 [Release](../.github/workflows/release.yml) 工作流：

1. 带 `.changeset/*.md` 的 PR 合并到 `master` 后，`version` job 会开 / 更新
   **Version Packages** PR（只改版本号、CHANGELOG、删除已消费的 changeset）。
2. Version Packages PR 合并后，`release` job 在 `windows-latest` 上构建 NSIS 安装包，
   校验 Authenticode 签名，然后创建 `v<version>` GitHub Release 并上传安装包。

本地不要执行 `changeset version` / 手动打 tag：版本号和 tag 都交给 CI。

## 日常命令

- `pnpm changeset` — 记录一次改动（选 bump 类型 + 写说明），说明会成为 changelog 条目。
- `pnpm changeset:status` — 只读检查：当前有哪些 changeset、会升到哪个版本。
- `pnpm changeset:version` — 本地手动执行版本升级（会改 `package.json` / `CHANGELOG.md`；
  通常由 CI 的 version job 执行，本地一般不用跑）。
- `pnpm release:win` — 本地构建 Windows 安装包（`electron-builder --win --publish never`，
  没有签名证书时会跳过签名）。

## 版本策略

- 只有根包 `kata-helper`（private app）参与版本化，semver 走 `patch` / `minor` / `major`。
- `packages/*` 是 private `0.0.0` 工作区包，已在 `ignore` 里排除，不单独发版。
- 安装包文件名里的版本号来自根 `package.json`，由 changesets 自动写入。
