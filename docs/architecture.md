# Game Hub 架构与冗余审计

审计基线为 0ef0932，覆盖七款内置游戏，外链不接管。结论来自本地代码与回归用例，未测量公网容量。

## 请求边界

[网关](../gateway.mjs) 分流白蔷薇的 HTTP、Socket.IO 与其他请求。主服务在 [server.mjs](../server.mjs) 挂接游戏，梦境首次访问延迟加载。网关健康检查只说明主进程能响应，无法证明白蔷薇子进程或 D1 可用。

| 入口 | 身份及并发控制 | 存档与例外 |
| --- | --- | --- |
| 零点回路 /api/rooms | Bearer、version，准备另用 lobbyRev | 根目录六位房号 JSON，有 schema 校验。调试信息取决于房主权限 |
| [帮派](../gang/handler.mjs) /gang/room | token、dealId、chipEpoch、筹码版本、requestId | gang 子目录，旧档补筹码版本。抢筹不能只看全房版本 |
| [阿瓦隆](../avalon/handler.mjs) /avalon/room | 席位 ID、token、gameId、actionId、requestId 与签名 | avalon 子目录，重建涉及房号映射 |
| [共享房间](../shared/rooms.mjs) /dream/room、/cipher/room、/harbor/room | protocol 1、token、step、每席最近 64 个 op 回执 | 分游戏 JSON，暮港另有 /harbor/desk、租约及可选加密备份 |
| [白蔷薇](../rose-app/src/server/dev-server.ts) /rose/、/seat-claim、/room-start、/socket.io/ | 独立凭据、会话及 boardgame.io | 独立进程，账户文件与对局内存不是同一种持久化 |

## 优先处理的风险和验收条件

1. 共享房间重试按 op 命中就返回旧结果，未像帮派和阿瓦隆比对请求内容。保留原协议，后续加动作摘要，同编号异载荷应拒绝。验证丢包重传与跨阶段提交。
2. 共享房间按游戏名称特判 again、cycles、换座与主持。新接入应声明重开动作，避免未实现 stop 的游戏被误路由。验收时测试非房主请求、重开后的旧动作、换座中的开局。
3. 四处维护 JSON 临时文件替换和恢复。先统一版本标记、读取校验和旧档夹具，再按需抽取写入。不能直接共用房号索引或把 D1 访问日志当成游戏备份。确保旧档可读、未来版本拒写。
4. 六个前端各有 readyBar。数据字段来自同一 [准备模块](../shared/lobby.mjs)，各自的按钮绑定、转义、离线包不同。先统一测试契约，修改页面时再合并渲染。白蔷薇沿用 React。
5. [访问记录](../analytics.mjs) 读取转发链首项，[限流](../limits.mjs) 使用末项。多级代理下统计与限流口径可能不同。待核对代理链后统一，不在本次猜测真实来源。共享 Wi-Fi 下多人共用额度。
6. 白蔷薇旧联机脚本直接开局，审计时未同步全员准备流程（0.2.0 已补齐）。发布门禁应先准备再开局，分别检查网关与子服务。网关 HTTP 限流不能代表 WebSocket 消息限流。
7. [发布配置](../render.yaml) 的构建仅检查主服务语法，白蔷薇依赖已提交的 dist 和 release。修改其源码时验证重新构建后的产物和无关差异。

## 复核方法

在仓库根目录运行 node --test test/architecture.test.mjs 验证入口归属。npm test 执行实际房间回归。审计只描述证据及建议，各项风险不等于已修复。
