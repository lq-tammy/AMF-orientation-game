# 部署上线指南（公网发布）

把这个游戏发布到公网，任何人扫码即可参与。下面用 **Render** 和 **Railway** 两个免费/低价平台举例，二选一即可。两者都原生支持 WebSocket（本游戏靠 Socket.io 实时通信，必须支持 WebSocket）。

> ⚠️ 重要：本游戏的进度（27 块点亮状态）存在**内存**里。服务重启 / 重新部署会清空，重新从 0 开始。对一次性现场活动来说没问题；若要跨重启保留，需要接数据库（可另说）。

---

## 准备：把代码放到 Git 仓库

云平台从 Git 仓库拉代码部署。先把本目录推到 GitHub（或 GitLab）：

```bash
cd ~/Desktop/现场互动游戏
git init
git add .
git commit -m "2026AMF 玉兰花点亮墙"
# 在 GitHub 新建一个空仓库后：
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git branch -M main
git push -u origin main
```

`.gitignore` 已配置好，`node_modules`、日志、临时文件不会被提交。

---

## 方式 A：Render（推荐，免费档够用）

1. 打开 https://render.com 注册 / 登录（可用 GitHub 账号登录）。
2. 右上角 **New +** → **Web Service**。
3. 连接你的 GitHub 仓库，选中本项目。
4. 关键配置（多数会自动识别）：
   - **Runtime**：Node
   - **Build Command**：`npm install --omit=dev`
   - **Start Command**：`node server.js`
   - **Health Check Path**：`/healthz`
5. **Environment** 里加一个环境变量（用于现场重置棋盘）：
   - `ADMIN_TOKEN` = 你自己设的一串口令（例如 `amf2026-reset-8x9k`）
   - 不设也能跑，但那样**没人能远程重置**（更安全；多场次复用才需要）。
6. 点 **Create Web Service**，等几分钟构建完成。
7. 拿到一个形如 `https://amf-2026-yulan.onrender.com` 的公网地址。

> 仓库里已带 `render.yaml`，也可以在 Render 选 **Blueprint** 一键带出上述配置（它会自动生成随机 ADMIN_TOKEN，去 Environment 里查看）。

> 免费档注意：长时间无访问会休眠，下次访问需冷启动几十秒。活动开始前先打开大屏页面把它"唤醒"。

---

## 方式 B：Railway

1. 打开 https://railway.app，用 GitHub 登录。
2. **New Project** → **Deploy from GitHub repo** → 选中仓库。
3. Railway 会自动识别 Node 项目并用 `npm start` 启动。
4. 项目 **Variables** 里加 `ADMIN_TOKEN` = 你的口令。
5. 在 **Settings → Networking** 里点 **Generate Domain**，得到公网地址。
6. Railway 不休眠，但超出免费额度后按用量计费。

---

## 上线后怎么用

假设你的公网地址是 `https://你的域名`：

| 页面 | 地址 | 用途 |
|---|---|---|
| 大屏幕 | `https://你的域名/screen` | 投影到现场大屏，按 F11 全屏 |
| 手机端 | `https://你的域名/` | 观众扫码后进入、输入名字点亮 |
| 二维码页 | `https://你的域名/qr` | 现场展示二维码给大家扫 |

**二维码会自动指向公网地址**——大屏页 / 二维码页用浏览器当前域名生成二维码，所以只要从公网地址打开，扫出来就是公网地址，手机在任何网络下都能访问。

### 现场重置棋盘（多场次复用）

大屏页面的重置目前由代码事件触发。需要重置时，在浏览器控制台（大屏页面按 F12）执行：

```js
io().emit('admin_reset', { token: '你设置的 ADMIN_TOKEN' });
```

口令不对会被拒绝，普通观众无法清空大家的成果。

---

## 安全说明（已内置的防护）

- **重置需口令**：`admin_reset` 必须带正确 `ADMIN_TOKEN`，否则拒绝。
- **一人一次**：同一个连接只能点亮一次（服务端兜底，绕过前端也没用）。
- **限频**：同一 IP 每 10 秒最多 5 次点亮尝试，挡住脚本刷屏。
- **昵称兜底**：服务端强制 6 字以内、过滤换行。

这些足以应对一般公开活动。若预期有针对性攻击（恶意刷量、压测），可再加验证码 / 登录，需要的话告诉我。

---

## 本地联调（部署前自测）

```bash
cd ~/Desktop/现场互动游戏
npm install                      # 装全部依赖（含演示用 socket.io-client）
ADMIN_TOKEN=test123 npm start    # 本地起服务
# 另开一个终端跑满屏演示：
ADMIN_TOKEN=test123 node demo_fill.js 3000 500
```

打开 http://localhost:3000/screen 观看。
