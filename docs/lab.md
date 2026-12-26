# 虚拟玩家实验室

在仓库根目录运行，使用合成席位，不连接 Render 或 D1。白蔷薇适配器需已安装 rose-app 的开发依赖。批量运行使用 npm run lab，参数依次为游戏、每组局数、人数、每隔几步模拟存档恢复、种子、行动上限、是否保存成功局。

```sh
npm run lab -- all 25 auto 7 P1
npm run lab -- tb 200 5 3 hunt
npm run lab -- avalon 1 8 4 demo 500 save
npm run replay -- .data/lab/替换为命令输出的文件名.json
```

- 游戏取 circuit、gang、avalon、dream、cipher、harbor、tb 或 rose。auto 优先选 8 人，超过上限则取上限。all 指定人数时自动过滤不支持的游戏。
- 不给种子时生成并打印种子。组内按 #1 起编号。默认只记录首个失败并以非零状态退出。行动上限设为 1 可验证失败流程。保留成功记录时控制局数，避免磁盘累积。
- 文件包含模拟器与规则源码指纹、种子、参数、阶段、合成席位动作和结果。回放重算并逐项比对动作与终局或失败点。源码变动会拒绝旧包，可在对应提交回放或用同一种子重新跑验证修复。文件保存在 Git 忽略的 .data/lab 下。不要导入真人房间。
- 每次动作后检查每个席位的关键隐私字段。恢复间隔设为正数时进行 JSON 往返并比较视角。统计含动作数、视角检查次数、模拟恢复次数、结果分布及平均轮次。轮次口径分别为零点单关、帮派小局、阿瓦隆任务轮、梦境织梦轮、密语线索轮、暮港夜数、白蔷薇轮次。
- 机器人遵循测试策略。零点用已知配对，帮派随机筹码，主持采用基准答案，白蔷薇使用引擎托管。结果仅用于发现卡局和回归，不能代表真人平衡性或网络吞吐量。
- JSON 恢复不包含断网或进程退出。并发、重传、跨服务重启分别用 node --test test/avalon.test.mjs test/gang.test.mjs test/dream.test.mjs test/harbor-resume.test.mjs 复核。断开主持并恢复可用 node test/harbor-recovery.cjs，需要 Chrome、Playwright 和 Node 24。
