/**
 * 2026AMF 现场互动拼图游戏 —— 后端
 * ------------------------------------------------------------
 * 技术栈：Node.js + Express + Socket.io
 *
 * 核心职责：
 *   1. 维护 27 个槽位（Slots）的状态：{ status, nickname }
 *   2. 手机端发来 light_up 事件 + nickname 时，随机锁定一个未点亮槽位
 *   3. 槽位满了则拒绝写入，并单独通知该手机端
 *   4. 每次更新都向所有客户端广播最新的 slots_status
 *   5. 第 27 块被点亮时，广播 all_completed 事件给大屏幕
 *
 * 路由：
 *   GET /        -> 手机端 H5 页面 (mobile.html)
 *   GET /screen  -> 大屏幕展示页面 (screen.html)
 * ------------------------------------------------------------
 */

const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

// ---------- 基础服务搭建 ----------
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }, // 现场环境允许任意来源，方便内网穿透 / 扫码访问
});

const PORT = process.env.PORT || 3000;
const TOTAL_SLOTS = 27; // 9 x 3 网格，共 27 块

// 管理口令：重置棋盘需要它。未设置时用随机口令（即：没人能重置，更安全）。
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || ('disabled-' + Math.random().toString(36).slice(2));
if (!process.env.ADMIN_TOKEN) {
  console.warn('[warn] 未设置 ADMIN_TOKEN，远程重置已禁用。需要现场重置请在环境变量里设置 ADMIN_TOKEN。');
}

// 部署在云平台（Railway/Render 等）时位于反向代理之后，需要信任代理以拿到真实客户端 IP
app.set('trust proxy', true);

// 健康检查（云平台探活用）
app.get('/healthz', (req, res) => res.json({ ok: true, lit: litCount(), total: TOTAL_SLOTS }));

// 静态资源（screen.html / mobile.html / 客户端脚本等）放在 public 目录
app.use(express.static(path.join(__dirname, 'public')));

// 手机端默认页
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'mobile.html'));
});

// 大屏幕展示页
app.get('/screen', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'screen.html'));
});

// 扫码入口页（现场投屏让学生扫码 / 生成二维码）
app.get('/qr', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'qr.html'));
});

// ---------- 状态：27 个槽位 ----------
// 每个槽位结构：{ status: 是否点亮, nickname: 点亮者昵称 }
function createEmptySlots() {
  return Array.from({ length: TOTAL_SLOTS }, () => ({
    status: false,
    nickname: '',
  }));
}

let slots = createEmptySlots();

// 已点亮的数量
function litCount() {
  return slots.filter((s) => s.status).length;
}

// 从未点亮的槽位里随机取一个下标，没有则返回 -1
function pickRandomEmptySlot() {
  const emptyIndexes = [];
  slots.forEach((slot, idx) => {
    if (!slot.status) emptyIndexes.push(idx);
  });
  if (emptyIndexes.length === 0) return -1;
  const r = Math.floor(Math.random() * emptyIndexes.length);
  return emptyIndexes[r];
}

// ---------- 简单防滥用：限制单 IP 短时间内的点亮频率 ----------
// key: IP -> { count, windowStart }。窗口内超过上限则拒绝。
const RATE = { windowMs: 10000, max: 5 }; // 每 10 秒最多 5 次（足够手滑重试，挡住脚本刷屏）
const rateMap = new Map();
function tooMany(ip) {
  const now = Date.now();
  const e = rateMap.get(ip);
  if (!e || now - e.windowStart > RATE.windowMs) {
    rateMap.set(ip, { count: 1, windowStart: now });
    return false;
  }
  e.count += 1;
  return e.count > RATE.max;
}
// 定期清理过期的限频记录，避免内存增长
setInterval(() => {
  const now = Date.now();
  for (const [ip, e] of rateMap) if (now - e.windowStart > RATE.windowMs * 2) rateMap.delete(ip);
}, 60000).unref();

// ---------- Socket.io 事件 ----------
io.on('connection', (socket) => {
  const ip = socket.handshake.headers['x-forwarded-for']?.split(',')[0].trim()
    || socket.handshake.address;
  let hasLit = false; // 该连接是否已成功点亮（一个连接只允许点亮一次）

  console.log(`[connect] 客户端接入: ${socket.id} (${ip})，当前已点亮 ${litCount()}/${TOTAL_SLOTS}`);

  // 任何端一连上来，先把当前完整状态推给它（大屏幕刷新后也能恢复现场）
  socket.emit('slots_status', slots);

  // 如果连上来时已经全亮，补发一次完成事件（防止大屏幕错过仪式时刻）
  if (litCount() >= TOTAL_SLOTS) {
    socket.emit('all_completed', slots);
  }

  /**
   * 手机端点亮事件
   * payload: { nickname: string }
   */
  socket.on('light_up', (payload = {}) => {
    // 同一连接只能点亮一次（服务端兜底，挡住绕过前端的重复点亮）
    if (hasLit) {
      socket.emit('light_up_failed', { reason: 'already', message: '你已经点亮过啦', slots });
      return;
    }
    // 单 IP 限频，挡住脚本刷屏
    if (tooMany(ip)) {
      socket.emit('light_up_failed', { reason: 'rate', message: '操作太频繁，请稍后再试', slots });
      console.log(`[rate] ${ip} 触发限频`);
      return;
    }

    let nickname = (payload.nickname || '').toString().trim();

    // 兜底：限制 6 字（按字符计，含中文），并过滤换行
    nickname = nickname.replace(/[\r\n\t]/g, ' ');
    if (Array.from(nickname).length > 6) nickname = Array.from(nickname).slice(0, 6).join('');
    if (!nickname) nickname = '神秘嘉宾';

    const index = pickRandomEmptySlot();

    // 槽位已满 —— 拒绝写入，单独通知这台手机
    if (index === -1) {
      socket.emit('light_up_failed', {
        reason: 'full',
        message: '使命已达成',
        slots,
      });
      console.log(`[full] ${socket.id} 尝试点亮但已满`);
      return;
    }

    // 锁定槽位，写入昵称
    slots[index] = { status: true, nickname };
    hasLit = true;
    const current = litCount();
    console.log(`[light_up] 槽位#${index} 由「${nickname}」点亮，进度 ${current}/${TOTAL_SLOTS}`);

    // 单独告知该手机点亮成功（前端据此切换按钮 + 写 localStorage）
    socket.emit('light_up_success', {
      index,
      nickname,
      count: current,
      total: TOTAL_SLOTS,
    });

    // 向所有端广播最新状态（大屏幕据此渲染）
    io.emit('slots_status', slots);

    // 第 27 块点亮 —— 触发全场仪式
    if (current >= TOTAL_SLOTS) {
      console.log('[all_completed] 🎉 27 块全部点亮！触发全场仪式');
      io.emit('all_completed', slots);
    }
  });

  /**
   * 管理员重置（现场彩排 / 多场次复用）
   * 需携带正确口令：admin_reset({ token })。口令由环境变量 ADMIN_TOKEN 设置。
   */
  socket.on('admin_reset', (payload = {}) => {
    const token = (payload && payload.token) || '';
    if (token !== ADMIN_TOKEN) {
      socket.emit('admin_reset_failed', { message: '口令错误，无法重置' });
      console.warn(`[reset] ${ip} 重置被拒：口令错误`);
      return;
    }
    slots = createEmptySlots();
    console.log('[reset] 状态已清空（口令校验通过）');
    io.emit('slots_status', slots);
    io.emit('reset_done');
  });

  socket.on('disconnect', () => {
    console.log(`[disconnect] 客户端断开: ${socket.id}`);
  });
});

// ---------- 启动 ----------
server.listen(PORT, () => {
  console.log('============================================');
  console.log('  2026AMF 现场互动拼图游戏 后端已启动');
  console.log(`  大屏幕端: http://localhost:${PORT}/screen`);
  console.log(`  手机端  : http://localhost:${PORT}/`);
  console.log(`  共 ${TOTAL_SLOTS} 个槽位`);
  console.log('============================================');
});
