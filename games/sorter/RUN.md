# Big-O Warehouse

Run `node harness/cli/ga.mjs serve games/sorter` from the repository root (or `npx ga serve .` from this
folder) and open the printed URL. Any static server serving `game/index.html` works. Add
`?lang=en` or `?lang=zh-CN` to pick the language and `?seed=N` to replay a shift.

Sort every truck before the robot's battery runs out. Each comparison ("weighing") costs one
charge; each sorted truck pays back ⌈lg n!⌉ × a small bonus. Tap an algorithm card that suits the
crates (nearly sorted, reversed, shuffled, small weights), place late crates with a search, and
pick one card or upgrade after each truck. Eight trucks, about eight minutes.

# 大O仓库

在仓库根目录运行 `node harness/cli/ga.mjs serve games/sorter`（或在本目录运行 `npx ga serve .`），打开终端
显示的链接。也可以用任意静态服务器打开 `game/index.html`。网址末尾加 `?lang=zh-CN` 或 `?lang=en`
切换语言，加 `?seed=N` 重玩同一班。

在机器人电量耗尽前，把每辆货车的箱子排好。每比较一次（称一次）耗 1 格电；每排好一车，货车付
⌈lg n!⌉ 乘一个小系数的电。根据这车箱子的样子（几乎有序、反序、完全乱序、轻小件）点一张合适的排序
牌；迟到的箱子用查找放进货架；每车之后挑一张牌或一样升级。共八车，约八分钟。
