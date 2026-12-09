# 真实抓地力

路面抓地力改变汽车的制动和过弯表现。

- 适合：在 GTA V FiveM 服务器上开车的玩家
- 约 1 分钟即可看到变化。
- 游戏内反馈：路面停车线、抓地力指示点和车内反应

## 需要什么

- GTA V · FiveM 私服，游戏版本 fxserver
- 加载器：fivem cerulean
- 由服务器房主安装；其他玩家只需加入服务器。

## 放到哪里

房主：把 `ga-real-grip` 文件夹放进 FXServer 的 `resources` 目录，在 `server.cfg` 里加一行 `ensure ga-real-grip`。

## 如何启用

用 FiveM 加入服务器，像平时一样开车。松开刹车时按 F7 查看含反应时间的停车线，踩脚刹时显示制动距离。停车线按键可在 FiveM 的按键绑定中更改。

## 进游戏后留意什么

上车后按住 F7，查看预计停车线。

## 设置与移除

- 编辑 `grip_config.lua` 后重启资源。指示点、停车线和乘客反应可分别开关。货箱默认关闭，开启 `looseCargo` 后才出现。
- 先执行 `stop ga-real-grip`，再从 `server.cfg` 删掉 `ensure ga-real-grip` 即可移除。
