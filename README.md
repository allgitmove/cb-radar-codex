# 转债雷达 · CB Radar

沪深可转债行情、公告、条款与个人复盘。默认按成交额选取前 50 只，可切换多级排序或加权评分。个人标注和选债方案保存在各自浏览器，建议换设备前先导出备份。

## 运行与测试

使用 Node.js 22 和 Python 3.11 以上版本，运行时不需要第三方库。

```sh
python scripts/serve.py
```

在本机浏览器打开 http://127.0.0.1:18763/ 。另开终端执行下列测试。

```sh
node --test tests/engine.test.mjs
python -m unittest discover -s tests
node scripts/verify.mjs
```

## 部署和归档

Netlify 从主分支执行 `node scripts/build.mjs` 并发布 dist，函数目录为 netlify/functions。GitHub Actions 在北京时间工作日 12:17、15:18、15:47、20:19 和 21:43 更新 radar-data 数据分支，也可手动运行 Archive market snapshots。构建时从仓库地址生成 /feed/ 的同源代理规则，如有需要可通过 RADAR_REPO 指定 owner/repo。GitHub/CDN 缓存与调度可能延迟。使用前请核对行情日、采集时间和字段覆盖率。

## 数据说明

行情与公告来自东方财富、新浪、腾讯和集思录的公开接口。流通余额以最近披露的持有人名单估算，无法据此确认实际锁仓。≈ 代表按未复权日线和当前触发价估计，盘中计数可能随收盘价变化。暂缺表示没有可信数据。风险标签用于研究筛选，请以交易所、募集说明书及发行人最新公告为准。
