# 血角考勤 · GitHub Actions 云端自动编纯离线安卓 APK 教程

本目录是一套完整的 **Capacitor 6 + GitHub Actions** 云端打包工程：
- **本机零安装** Android Studio / JDK / Gradle
- 编出来的是 **100% 纯离线独立 `.apk`**（全部画面、音效、代码内置在包里，断网可玩）
- 已自动配置：**全屏沉浸模式（隐藏状态栏与虚拟导航栏）+ 横屏锁定 + 刘海屏适配 + 游戏常亮 + 高清黑山羊全密度图标**

---

## 只需要 4 步就能拿到 `.apk`

### 第 1 步：新建一个 GitHub 仓库
1. 登录 [GitHub](https://github.com/) → 点右上角 `+` → **New repository**。
2. 名字随便填，比如 `cult-sheep-apk`（公开或私有都可以），**不要**勾选 Add README → 点 **Create repository**。

### 第 2 步：把本目录文件传上去
> **重要提醒！** GitHub 网页拖拽上传会**跳过隐藏文件夹 `.github/`**！请用下面任意一种方式确保 `.github/workflows/build-apk.yml` 传上去：

- **方式 A（推荐，最稳）**：在本目录打开终端用 Git 推送：
  ```bash
  git init
  git add .
  git commit -m "init: android offline apk project"
  git branch -M main
  git remote add origin https://github.com/你的用户名/cult-sheep-apk.git
  git push -u origin main
  ```
- **方式 B（完全不用装 Git，纯网页操作）**：
  1. 先用网页 **Upload files** 把 `package.json`、`capacitor.config.json`、`.gitignore`、`scripts/`、`www/` 拖上去提交。
  2. 再点 **Add file → Create new file**，在文件名框里直接输入：
     `.github/workflows/build-apk.yml`
     然后把本目录 `.github/workflows/build-apk.yml` 的全部内容复制粘贴进去并点 **Commit changes**！

### 第 3 步：等 GitHub 云端自动编译（约 3 分钟）
1. 点仓库顶部 **Actions** 标签页。
2. 你会看到 **Build Android Offline APK** 正在运行（也可以点进去随时点 **Run workflow** 手动触发）。
3. 等它变成绿色对勾 ✅。

### 第 4 步：下载 `.apk` 发给朋友！
1. 点进刚才那次绿勾的运行记录。
2. 拉到页面最底部的 **Artifacts** 区域。
3. 点击 **`sheep-overtime-offline-apk`** 下载压缩包，解压出来就是 **`sheep-overtime-offline.apk`**！
   *(这是自动签名的 Debug APK，任何安卓手机都能直接安装；首次安装时系统提示“未知来源”点继续安装即可。)*

---

## 以后改了游戏怎么重打新版 APK？
1. 在上一层目录双击 **`同步最新游戏到APK工程.bat`**（会自动把最新网页文件同步到本目录 `www/`）。
2. 把 `www/` 更新推送到 GitHub（或网页重新上传覆盖 `www/` 里的文件）。
3. 等 3 分钟去 **Actions → Artifacts** 下载新版 `.apk`！

## 微信发 `.apk` 给朋友的小贴士
微信发 `.apk` 文件会自动给文件名加 `.1`（如 `sheep-overtime-offline.apk.1`）。
朋友收到后保存，重命名去掉 `.1` 就能装；或者用 QQ / 网盘 / 飞书直接传原始 `.apk` 最省事。
