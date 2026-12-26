# 本地验证与发布

1. 使用 Node 24 和已有 rose-app 开发依赖。首次安装运行 npm --prefix rose-app ci。修改白蔷薇源码后按 README 重建并检查跟踪的 dist、release 产物。
2. 根 package.json 为应用版本来源，CHANGELOG.md 记录变化。修改 shared/version.mjs 中对应规则版本前先准备旧档迁移测试。format.save 是六款 JSON 存档的结构版本，独立于请求 protocol、房间修订号和白蔷薇内存状态。无标记历史档按第一版读取，下一次写入加标记。未知格式停止读取，不做强制降级。
3. 运行 npm run release:check。检查在本机运行，清除子进程 D1 凭据，使用临时房间和模拟账户，生成 .data/release-check.json。检查 clean、head 和时间。工作区含未跟踪图时也会标记为非纯净。另按 [验收清单](multiplayer-checklist.md) 执行适用手机实测。检查不会自动标记版本、推送或部署。
4. 发布前确认 Render 的自动部署分支与用户授权，保留上一个验证通过的提交号。上线后核对 /api/version、/healthz、/games 及目标版型。公网测试需使用受控测试标记，勿把测试密钥放进浏览器脚本。
5. 回退预演用 npm run rollback:preview -- 提交号。在同级新目录检出独立只读用途的代码副本，不覆盖当前代码和房间。用复制的兼容存档、独立端口复测。公网切换仍需明确授权，代码回退无法恢复已丢失的数据。
