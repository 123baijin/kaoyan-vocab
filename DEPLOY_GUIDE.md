# 红宝研词 PWA · 真 0 元三端离线部署与云同步指南

适用设备：**Windows 电脑 + 荣耀手机 + 联想拯救者 13 平板**  
特点：永久免费 · 不买服务器不买域名 · 0ms 本地离线秒开 · 国内直连 MemFire 云同步 · DeepSeek Key 绝不出本机

---

## 一、安全检查清单（推送 GitHub 前必看）

本仓库（`kaoyan-vocab-pwa`）采用「公共空壳应用 + 纯公共基础词库」设计：
- 公共词库 `public/vocab-seed.json` 只包含 4,981 个标准红宝书/真题词条，**不含任何学习记录、个人笔记或生词**；
- 仓库内**绝不包含 `.env` 文件和任何 `sk-...` DeepSeek API Key**；
- 你的 DeepSeek Key 与 MemFire 登录态只会保存在每台设备自己的浏览器 `localStorage` 中，别人即使访问你的网址也只看到空白工具，花不到你的额度，也看不到你的进度。

---

## 二、第 1 步（约 3 分钟）：免费开通 MemFire Cloud 云同步底座

1. 打开 MemFire Cloud 官网（[https://cloud.memfiredb.com](https://cloud.memfiredb.com)），注册并免费新建一个应用（免费版赠送 **500 MB** 数据库 + 每小时 3.6 万次请求，国内直连无需代理）。
2. 在新建应用的控制台左侧，进入 **「SQL 编辑器」**，把本仓库的 `supabase/memfire-schema.sql` 全部复制进去并点击 **运行**。
   > 这会创建 6 张同步表，并全部开启 **Row Level Security (RLS)** 行级权限隔离：只有你自己账号登录后才能读写自己的背词数据。
3. （推荐）在控制台「认证 → 认证设置」里确认 **Email 邮箱登录** 已开启；若想注册完立刻免验证登录，可暂时关闭「开启邮箱确认 (Confirm email)」。
4. 进入控制台 **「应用设置 → API」**，记下这两项：
   - **Project URL**（形如 `https://xxxxxx.baseapi.memfiredb.com`）
   - **anon public Key**（一长串 `eyJhbGci...`）

---

## 三、第 2 步（约 3 分钟）：一键免费托管到 GitHub Pages

1. 在 GitHub 上新建一个 **Public（公开）** 仓库，例如 `kaoyan-vocab`。
2. 在本目录 `e:\english\kaoyan-vocab-pwa` 打开终端执行（把仓库地址换成你的）：
   ```bash
   git init -b main
   git add .
   git commit -m "init kaoyan vocab pwa"
   git remote add origin https://github.com/你的用户名/kaoyan-vocab.git
   git push -u origin main
   ```
3. 打开 GitHub 仓库页面 → **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
4. 等待约 1 分钟部署完成，即可拿到永久 HTTPS 网址：  
   `https://你的用户名.github.io/kaoyan-vocab/`

---

## 四、第 3 步（约 1 分钟）：迁移你电脑上已背过的记录

为了不把你的历史记录放进公开仓库，我们已经把你原有 `3001` 版本里的全部学习进度单独导出到了程序目录之外：  
**`E:\english\我的背词记录\pwa-migration-backup.json`**

1. 用电脑浏览器打开你的 GitHub Pages 永久网址；
2. 进入左侧 **「AI 与云同步设置」**：
   - 在 **MemFire Cloud** 卡片填入你的 `Project URL` 和 `anon Key`，用邮箱注册或登录一个个人同步账号；
   - 在下方 **「一键导出 / 导入 JSON 备份 → 一键导入 JSON 恢复」** 中选择 `E:\english\我的背词记录\pwa-migration-backup.json`；
   - 导入后点击右上角 **「待同步 N」 / 「立即同步」**，原本背过的 8 个词、14 条复习曲线、84 个已混脸熟词汇、错词短文与写作金句就立刻加密同步上云了！
3. 最后在 **「AI 模型配置」** 填入你的 DeepSeek API Key，点击「保存设置」（此 Key 仅留在当前电脑浏览器本机）。

---

## 五、第 4 步（约 2 分钟）：配置荣耀手机与联想拯救者 13 平板

1. **装成桌面独立 App（PWA 离线秒开）**：
   - 荣耀手机用系统浏览器或 Chrome/Edge、拯救者平板用 Edge/Chrome 打开一次你的 GitHub Pages 网址（如校园网抽风仅首次打开切 5G 流量加载一次即可）；
   - 点击浏览器菜单里的 **「添加到主屏幕」 / 「安装应用」**，桌面就会出现「红宝研词」图标，之后即使完全断网也是 0ms 秒开！
2. **连接云同步**：
   - 在电脑端设置页点击 **「复制配置给手机/平板」** 发给自己（微信/QQ 文件传输助手）；
   - 在手机/平板进入设置页点 **「从剪贴板一键填入」**，输入同一个邮箱密码点「登录并同步」，所有进度瞬间对齐！
3. **本机填写 DeepSeek Key**：
   - 如需在手机/平板端也一键 AI 生成错词短文或助记，在同一设置页各自粘贴一次 DeepSeek Key 即可。

---

## 六、日常使用提示

- **批量省流自动同步**：平时点「认识 / 模糊 / 忘了」只写本机 IndexedDB，零网络卡顿；累计 10 条改动、切换 App/锁屏或点击顶部「立即同步」按钮时自动批量上传。
- **定期保险备份**：每隔一两周顺手在设置页点一次「一键导出 JSON 备份」，数据 100% 稳妥握在自己手里。
- **MemFire 免费版休眠**：连续 7 天完全无任何同步请求时 MemFire 免费版会暂停实例，登录 MemFire 控制台点一下唤醒即可恢复（数据不会丢失）。
