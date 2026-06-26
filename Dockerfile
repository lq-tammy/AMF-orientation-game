# 使用官方 Node LTS 精简镜像
FROM node:20-alpine

WORKDIR /app

# 先装依赖（利用层缓存）。只装生产依赖，跳过 devDependencies。
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund

# 拷贝应用代码
COPY . .

# 云平台会注入 PORT 环境变量；这里仅作文档说明
ENV PORT=3000
EXPOSE 3000

# 健康检查（云平台多数也会用 /healthz HTTP 探活）
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -qO- http://localhost:${PORT}/healthz || exit 1

CMD ["node", "server.js"]
