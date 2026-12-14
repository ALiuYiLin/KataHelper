# 自签名代码签名证书

这个目录只放**公钥证书**，用于让使用者手动信任自签名安装包。
私钥（`.pfx`）**不在仓库里**，只存在于维护者本机和 GitHub Actions Secrets。

## 证书信息

| 项                 | 值                                                                 |
| ------------------ | ------------------------------------------------------------------ |
| Subject            | `CN=KataHelper, O=KataHelper, C=CN`                                |
| Thumbprint (SHA-1) | `BB83418CF7B4EC0D6EE51306D05E2D0D97C4CD17`                         |
| 签名算法           | `sha256RSA`                                                        |
| 有效期至           | `2031-12-14`                                                       |
| 公钥文件           | `kata-helper-selfsigned.cer`（DER）                                |
| 公钥 SHA256        | `D221CAED3DDEB1B5D07E1CDF07A975C1794349D267288A7DA3FAFF6119E561A0` |

## 使用者首次安装

> 自签名证书不会自动被 Windows 信任。不装证书时，安装包仍会显示「未知发布者」，
> 并可能被 SmartScreen 拦截。

1. 从 GitHub Release 下载 `kata-helper-selfsigned.cer`。
2. 双击 → **安装证书** → **本地计算机** → **下一步**。
3. 选择「将所有的证书都放入下列存储」→ 浏览 → **受信任的根证书颁发机构** → 确定。
4. 下一步 → 完成 → 确认安全警告。
5. 重新打开 `kata-helper-<version>-setup.exe`，文件属性 → 数字签名应显示
   `KataHelper`，且签名有效。

可选：把同一张证书也装到 **受信任的发布者**，某些 SmartScreen 提示会更友好，
但自签名证书没有微软信誉，仍可能出现「Windows 已保护你的电脑」，
点「更多信息 → 仍要运行」即可。

## 维护者：Secrets 配置

私钥文件（不要提交、不要放进仓库）：

```
C:\code\kata-helper-secrets\kata-helper-selfsigned.pfx
C:\code\kata-helper-secrets\pfx-password.txt
```

在 GitHub 仓库 **Settings → Secrets and variables → Actions** 添加：

| Name               | Value                       |
| ------------------ | --------------------------- |
| `CSC_LINK`         | PFX 的 base64（见下面命令） |
| `CSC_KEY_PASSWORD` | `pfx-password.txt` 里的密码 |

复制 base64 到剪贴板（不会打印到终端）：

```powershell
[Convert]::ToBase64String(
  [IO.File]::ReadAllBytes("C:\code\kata-helper-secrets\kata-helper-selfsigned.pfx")
) | Set-Clipboard
```

加完 secret 后建议删除 `pfx-password.txt`，并把 PFX 备份到密码管理器/加密盘。
PFX 丢失就只能重新生成证书，届时所有用户需要重新信任新证书。

## 证书过期 / 更换

1. 重新生成 PFX + `.cer`（下面命令，按需改 Subject / 有效期）。
2. 用新 `.cer` 覆盖 `build/codesign/kata-helper-selfsigned.cer`。
3. 更新 `CSC_LINK` / `CSC_KEY_PASSWORD` secrets。
4. 发一个 patch 版本，Release notes 里提醒用户重新安装新证书。

```powershell
$cert = New-SelfSignedCertificate `
  -Type CodeSigningCert `
  -Subject 'CN=KataHelper, O=KataHelper, C=CN' `
  -KeyAlgorithm RSA -KeyLength 4096 -HashAlgorithm SHA256 `
  -KeyExportPolicy Exportable -KeyUsage DigitalSignature `
  -NotAfter (Get-Date).AddYears(5) `
  -CertStoreLocation Cert:\CurrentUser\My

$pwd = ConvertTo-SecureString '<强密码>' -AsPlainText -Force
Export-PfxCertificate -Cert $cert -FilePath .\kata-helper-selfsigned.pfx -Password $pwd
Export-Certificate -Cert $cert -FilePath .\kata-helper-selfsigned.cer -Type CERT
```

> 安全提醒：让用户把自签名证书装进「受信任的根证书颁发机构」意味着**信任这张证书签发的一切**。
> 只适合小范围/内部使用；公开分发建议改用 CA 证书或 Azure Trusted Signing。
