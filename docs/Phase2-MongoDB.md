# Phase 2 第一步：MongoDB（2026-09-11）

## 现在的调用关系

Angular → Express 路由及权限检查 → 官方 MongoDB Node.js driver → MongoDB。
浏览器不直接连接数据库。运行时 API 不再读写 JSON；JSON 只作为一次性迁移源。

## 文件分工

- `server/server.js`：先连接数据库，成功后监听端口；退出时关闭连接池。
- `server/src/database.js`：连接池、索引、原子数字 ID 计数器、输出字段过滤。
- `server/src/app.js`：HTTP 接口、验证、鉴权和数据库查询。
- `server/src/passwords.js`：scrypt 密码哈希与验证。
- `server/src/migration.js`：导入前检查唯一性和父子成员关系，转换旧密码。
- `server/scripts/migrate-json.js`：执行一次性迁移。
- `server/test/api.test.js`：连接真实 MongoDB 的 HTTP 集成测试。

## Collections

| 集合 | 内容与索引 |
|---|---|
| users | 保留数字 id；usernameKey 和 email 唯一；password 为带盐 scrypt 哈希 |
| groups | 数字 id 唯一；nameKey 唯一；members 与 joinRequests 内嵌 |
| channels | 数字 id 唯一；groupId + nameKey 联合唯一；members |
| sessions | token 的 SHA-256 为 _id；userId；expiresAt 的 TTL 索引 |
| counters | 每个实体类型一个递增计数器；删除记录不回收 ID |
| migrations | phase1-json 完成标记，防止重跑覆盖当前数据 |

MongoDB 自动生成的 ObjectId 是内部 `_id`；现有 API 继续返回数字 `id`。
为保留前端兼容性，members 仍以不可改的 username 关联，channel.groupId 仍引用 group.id。没有声称已经迁移成 ObjectId 外键。

## 已验证的行为

13 项真实数据库测试覆盖：匿名访问/错误登录、自行注册且强制普通角色、密码哈希、越权拒绝、无关组管理员拒绝、group/channel 关联及移除、角色保护、退出、申请隐私与审批、拒绝后重申、重建后端与重新连接数据库后仍可审批、并发重复注册、会话过期、重复迁移、删除用户清理与 ID 不复用。

登录会话现在保存到 MongoDB，重启后端不强制退出；到期和退出仍会失效。TTL 删除有延迟，所以每次鉴权都检查 expiresAt。

## 你演示时要能解释

1. 为什么注册不能选择 admin？因为公开注册接口必须由后端固定角色。
2. 为什么数据库要有唯一索引？两个请求可能同时到达，数据库必须最终保证唯一。
3. 审批怎样保存？同一个 group 文档同时更新申请状态并 `$addToSet` 添加成员。
4. 为什么不用 `max(id)+1`？并发可能重复，而且删除最大 ID 后可能复用；计数器用 `$inc`。
5. 为什么重启后仍有账号？请求直接查询 MongoDB，数据不依赖 Node.js 内存或 JSON。
6. 为何密码不能原样保存？数据库泄漏时不能直接读出密码；每个密码使用独立随机盐。

## 当前限制（不是 Phase 2 最终完成）

- 本轮继续 Phase 1 权限模型。客户会议中的额外管理规则仍需核对。
- API 运行单进程，修改请求串行以避免跨集合操作交错；多个 API 实例不受此队列保护。
- 单文档审批具有原子性；删除用户/群组的跨集合清理不是事务，进程或数据库中断可能留下部分清理。正式多实例/事务支持需要 replica set 与事务，不能声称本轮已实现。
- 迁移期间必须停止旧 JSON 后端，避免数据快照变化；迁移中断后使用新数据库，不自动覆盖部分导入数据。
- Socket.IO、消息历史、图片、列表分页、限流、完整浏览器 E2E 和最终提交文档仍待后续里程碑。

## 本机数据目录

本次启动使用工作区的 `work/mongodb-data`，不是 Homebrew 默认目录；重新启动时应继续指定这个目录。切换为 Homebrew 服务前需要规划数据库备份/恢复，不能假定两个目录内容相同。

## Node 26 测试兼容

安装 MongoDB 依赖后，本机 Node 为 26.8.2。测试启动脚本向 Vitest 子进程传递 `--no-experimental-webstorage`，让 localStorage 使用 jsdom 浏览器实现，避免 Node 内置存储覆盖它。修正后前端 15 项测试通过，生产构建通过。
