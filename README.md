# 收银台耗时分析报表

Windows Server 使用 Node.js 24 或更新版本。在项目目录运行 npm.cmd ci 和 npm.cmd run build。复制 .env.example 为 .env，在服务器上设置 MYSQL_PASSWORD，限制该文件的读取权限。使用 npm.cmd start 启动，默认端口 18082，健康检查 /api/health。Docker 可使用 docker compose up -d --build --wait。

打开页面读取北京时间昨天的数据，手动切换 1 至 90 天。PV/UV 对比额外读取此前七天日汇总。数据表 dwd_report_marki_report_marki_buss_delay。仅通过可信内网或认证代理提供访问。数据库密码仅在服务端设置。
