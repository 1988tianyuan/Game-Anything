# Street Band

Run `npx ga serve .` (or `node harness/cli/ga.mjs serve games/harmony` from the repo root) and open the
printed URL. Any static server serving `game/index.html` works. Add `?lang=zh-CN` or `?lang=en`.

You play the keytar in a four-piece street band. Otis sings each bar's melody note (shown on the
lead sheet at the top: the note now and the next two). Before the downbeat, tap the chord to play
under it. Chords that contain the note, flow home → away → tension → home, keep the bass from
shadowing the tune, and land the right cadence at phrase ends keep the crowd and the tips coming.
Run out of crowd and the set is over. Keys: 1–9, 0, - for the pads, Space to hold.

RL environment: `node harness/cli/ga.mjs env games/harmony`, `node harness/cli/ga.mjs arena games/harmony`.
Balance and rule tests: `node games/harmony/tools/sim.mjs 200`, `node games/harmony/tools/rules-test.mjs`.

# 街头乐队

在仓库根目录运行 `node harness/cli/ga.mjs serve games/harmony`，打开终端显示的链接，加 `?lang=zh-CN` 切换中文。

你是街头乐队的键盘手。奥蒂斯每小节唱一个旋律音（上方乐谱显示当前和后两个音）。在重拍到来前，
点一个和弦垫在它下面：和弦要包含这个音，功能要按「主→下属→属→主」流动，低音别跟旋律平行，
乐句结尾要用对终止式。观众人气耗光就散场。键盘 1–9、0、- 弹和弦，空格延续。
