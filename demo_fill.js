/**
 * 演示脚本：模拟 27 台手机依次点亮，看大屏幕从空到满、最后触发全场仪式。
 * 用法：node demo_fill.js [端口] [每次间隔ms]
 * 打开 http://localhost:<端口>/screen 同步观看。
 */
const { io } = require('socket.io-client');

const PORT = process.argv[2] || 8080;
const STEP = Number(process.argv[3] || 700); // 每片花瓣间隔
const URL = `http://localhost:${PORT}`;

const NAMES = [
  '小明', '阿伟', '婷婷', '大鹏', '思琪', '浩然', '梓涵', '一帆', '诺诺',
  '子轩', '欣怡', '俊杰', '佳琪', '宇航', '语桐', '晨曦', '乐乐', '可可',
  '天天', '冉冉', '泽宇', '若曦', '安安', '嘉怡', '小满', '阳阳', '果果',
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // 用一个管理连接先重置，保证从 0 开始
  const admin = io(URL, { transports: ['websocket'] });
  await new Promise((res) => admin.on('connect', res));
  admin.emit('admin_reset', { token: process.env.ADMIN_TOKEN || '' });
  console.log('[demo] 已重置棋盘，从 0/27 开始');
  await sleep(800);

  let done = 0;
  for (let i = 0; i < 27; i++) {
    const nickname = NAMES[i] || ('嘉宾' + (i + 1));
    const phone = io(URL, { transports: ['websocket'], forceNew: true });
    await new Promise((res) => phone.on('connect', res));

    await new Promise((res) => {
      phone.on('light_up_success', (d) => {
        done = d.count;
        console.log(`[demo] 第 ${d.count}/27 片点亮  ←  「${d.nickname}」`);
        res();
      });
      phone.on('light_up_failed', (d) => { console.log('[demo] 已满:', d.message); res(); });
      phone.emit('light_up', { nickname });
    });

    // 保持连接一会儿再断（贴近真实手机），不影响服务端状态
    setTimeout(() => phone.close(), 1500);
    await sleep(STEP);
  }

  console.log(`\n[demo] ✅ 全部点亮完成：${done}/27`);
  console.log('[demo] 大屏幕此刻应已：花朵全亮 → 粉色光晕增强 → 彩带雨 → 「2026AMF，我们来了！」');
  await sleep(1500);
  admin.close();
  process.exit(0);
})().catch((e) => { console.error('[demo] 出错:', e.message); process.exit(1); });
