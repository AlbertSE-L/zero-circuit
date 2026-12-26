# 新游戏接入

## 第一次运行

在仓库根目录运行 npm run template，打开输出的本机链接，在独立浏览器会话中加入同一房间。停止进程会清除预览房间。模板不挂到大厅或生产路由。模板的“同频”是 2–12 人匿名选择示例，结算仅显示总数。

用 npm run new:game -- mosaic 创建独立目录，标识仅示例。生成器遇到同名目录会退出。先运行 node --test mosaic/contract.test.mjs，再用 node mosaic/preview.mjs 预览。生成器不会替你修改正式服务。

## 接口与不变量

- handler.mjs 组合共享房间、离线清单、人数上限、初始玩家字段。若有版型，initialize 仅在创建时验证并绑定，不接受加入者改写。
- rules.mjs 的 move(r,i,b) 在房间副本上执行。服务端检查阶段、权限、目标与次数。并发选择时保持 step 不变，切阶段时更新。服务已处理 prepare、unprepare、swap、accept、cancel，again 默认转为 stop。主动退出、踢人及重开应清除旧私密数据。
- view(r,i) 逐字段构造本人投影。不要展开完整房间或其他玩家对象。同步按 v 跳过未变化视图。客户端只对可核对的动作配置 retryable，清理快照中的敏感字段，注意离线待提交动作也可能含私密选择。
- app.js 负责交互与重连。加入按房号恢复，分享链接只含房号。preview.mjs 是测试入口，不在生产服务器导入。修改规则时同步调整 contract.test.mjs。
- 正式接入前在 shared/version.mjs 登记规则版本，移除示例 handler 的 ruleVersion 覆盖；在 server.mjs 把 dataDir、sweeps 和 allow 传给 handler，映射斜杠路径且保留静态白名单。给 public/hub.html 添加入口并检查主题导航。将新游戏的 contract.test.mjs 纳入根测试清单，并在 lab/adapters.mjs 注册适配器。
- 运行 [多人验收](multiplayer-checklist.md)、[虚拟玩家实验室](lab.md) 和 [发布检查](deployment.md)。不要把测试路由或预览账户加入生产包。
