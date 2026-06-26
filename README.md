# 2026AMF 现场互动拼图游戏

27 块「微光汇聚」点亮墙：观众扫码 → 输入昵称 → 大屏随机点亮一块拼图 → 27 块全亮拼成玉兰花 → 金色彩带雨 + 「2026AMF，我们来了！」

技术栈：Node.js + Express + Socket.io，前端 Tailwind + canvas-confetti（均走 CDN）。

```
现场互动游戏/
├─ server.js          后端（27 槽位状态机 + Socket 广播）
├─ package.json
└─ public/
   ├─ screen.html     大屏幕展示端
   ├─ mobile.html     手机 H5 端
   ├─ qr.html         扫码入口 / 二维码生成页
   └─ vendor/         本地内置的前端库（离线可用）
      ├─ tailwind.js
      ├─ confetti.browser.min.js
      └─ qrcode.min.js
```

> 前端三个库（Tailwind / confetti / qrcode）已下载到 `public/vendor/` 本地内置，
> socket.io 客户端由后端自带。**全程无需外网 CDN，现场断网也能跑。**

---

## 一、本地运行

需要 Node.js 16+（建议 18 LTS）。

```bash
cd ~/Desktop/现场互动游戏
npm install      # 安装 express + socket.io
npm start        # 启动，默认 3000 端口
```

启动后：

- 大屏幕端：在现场电脑浏览器打开 **http://localhost:3000/screen**（按 F11 全屏）
- 手机端  ：**http://localhost:3000/**

> 改端口：`PORT=8080 npm start`

---

## 二、让现场手机能扫码访问（内网穿透，无需买服务器）

本地服务只能本机访问，手机要访问需要一个公网链接。任选其一：

### 方案 A：ngrok

```bash
# 安装一次：https://ngrok.com/download
ngrok http 3000
```

终端会输出形如 `https://xxxx.ngrok-free.app` 的 HTTPS 链接。
**这个链接就是手机端入口**，大屏幕端则是 `https://xxxx.ngrok-free.app/screen`。

### 方案 B：cpolar（国内更稳）

```bash
cpolar http 3000
```

同样拿到一个公网 HTTPS 地址。

> ⚠️ HTTPS 很重要：很多手机浏览器/微信对 http 的 WebSocket 有限制，穿透工具给的 https 链接可避免。

---

## 三、做成二维码

最省事：直接用内置的扫码页 **http://localhost:3000/qr**

- 把 ngrok/cpolar 穿透后的公网链接粘进输入框、回车，页面本地生成二维码（不联网、不经第三方）。
- 这个 `/qr` 页可以直接投到大屏幕一角让学生扫，也可截图打印到易拉宝。

或用命令行生成图片：

```bash
npx qrcode "https://xxxx.ngrok-free.app" -o qr.png
```

---

## 四、现场控场（仪式感）流程

1. **铺垫**：活动开始前，大屏幕打开 `/screen`，此时一片深蓝、27 块未亮，顶部流光字「付出善意，彼此连接」。
2. **放码**：主持人引导扫码，学生陆续输入昵称点亮，大屏拼图逐块 3D 翻转成香槟金，进度数实时跳动。
3. **高潮**：第 27 块点亮瞬间 → 全屏金色 + 白色彩带雨，淡入「2026AMF，我们来了！」。
4. **配乐**：在这一刻手动放史诗感 BGM（Victory / 豪车发布会纯音乐）。

### 防刷机制

手机端点亮成功后写 `localStorage`，刷新页面直接显示「你我同行」完成态，无法重复占名额。后端也会在 27 满后对新请求返回「使命已达成」。

### 多场次 / 彩排重置

需要清空重来时，在大屏幕浏览器控制台执行：

```js
io().emit('admin_reset');   // 或在任意已连接页面的 console
```

更简单的做法：直接重启 `npm start`（状态在内存，重启即清空）。
> 注意：重置只清后端状态，已点亮过的手机因 localStorage 仍显示完成态。彩排时可让测试手机清缓存，或用无痕窗口。

---

## 五、现场检查清单

- [ ] 现场电脑能联网（ngrok/cpolar 需要外网）
- [ ] 大屏幕 `/screen` 已全屏，确认 27 块布局正常
- [ ] 用自己手机扫码实测点亮一次，确认大屏同步
- [ ] 前端库已全部本地内置（`public/vendor/`），断网也能加载 ✅
- [ ] BGM 音频与触发时机彩排一遍
- [ ] 备好重置方案（重启服务）
