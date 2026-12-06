# Tomorrow's Sky

Run `node harness/cli/ga.mjs serve games/weather` from the repo root, or serve `games/weather/` with any
static server, then open `game/index.html`. Add `?lang=en` or `?lang=zh-CN` to pick the language
and `?seed=N` to fix the season.

Each evening at 18:00:
1. Read today's sky. The 8:00 / 13:00 / 18:00 chips replay the day.
2. Read the barometer (the gold hand shows where it stood at 6:00), the barograph, the hygrometer, the vane and windsock, and the telegraph from Westbrook (west) and Eastfield (east).
3. Clip a temperature pennant (warmer or cooler), or keep the temperature the same.
4. Hoist tomorrow's weather flag, or keep "same as today".

The night then plays out and tomorrow is revealed. Correct calls build the town's trust. Finish
the season above the target, or Grandpa Gu takes the flagpole.

# 明日天空

在仓库根目录运行 `node harness/cli/ga.mjs serve games/weather`，或者用任意静态服务器打开
`games/weather/game/index.html`。在网址末尾加 `?lang=zh-CN` 或 `?lang=en` 切换语言，加
`?seed=N` 固定一季天气。

每天傍晚 18:00：
1. 看今天的天空。点 8:00、13:00、18:00 可以回看。
2. 看气压表（金色指针是早上 6 点的位置）、气压曲线、湿度表、风向标和风袋，再看西溪（西边）和东坪（东边）发来的电报。
3. 挂一面温度小旗：升温或降温，也可以选气温不变。
4. 升起明天的天气旗，或者照抄今天。

夜里天气会演完，第二天揭晓结果。报准了，小镇就更信任你。季末信任要高于目标，否则旗杆归顾爷爷。
