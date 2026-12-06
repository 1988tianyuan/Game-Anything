const slots = {
  scope: ['范围|覆盖|全学科|整个|小主题|题材|内容.{0,8}(?:优先|路线)|两处(?:淡水)?(?:水域|钓点)|哪[种类](?:地形|地理)|scope|coverage|subject|topic|(?:game|playthrough) cover'],
  players: ['玩家|单人|多人|独玩|合作|players?|solo|co.op|audience', '年龄|年级|岁|成年人?|成人|儿童|青少年|[初高]中生|小学生|age|teens?|adults?|kids?|children|(?:grade|middle|high).school'],
  genre: ['类型|玩法|反复[做玩]|经营|模拟|沙盒|角色扮演|策略|genre|loop|simulation|sandbox|role.playing|strategy|RPG|4X', '拒绝|排除|不要|不喜欢|避开|不做|不选|禁区|禁项|禁忌|避雷|(?:无|没有)额外(?:的)?(?:类型|玩法)(?:或机制)?限制|avoid|exclu|off.limits|refuse|dislike|rule out'],
  reference: ['参考|对标|借鉴|借.{1,8}的(?:留白|构图|配色|灯光|镜头)|灵感|纪录片|地质图册|标本展柜|参考图|reference|inspiration|moodboard|documentary|field guide|taking cues from'],
  scale: ['分钟|时长|时间|小时|minute|hour|session length|budget', '切片|小体量|完整游戏|完整的小|完整小游戏|完整短篇|原型|里程碑|首版做多大|首个可玩版本|slice|milestone|(?:full|small|complete).game|first playable build|prototype|self.contained'],
  art: ['代码绘制|程序绘制|代码美术|代码画|代码线|代码生成|生成图|生成式|开源素材|开放许可|\\bcode\\b|\\bopen\\b|\\bgen\\b|procedural|code.drawn|image generation|open.licen[cs]'],
  locales: ['zh-CN|简体中文|簡體中文|简中|簡中|Simplified Chinese', '\\ben\\b|英文|英语|English', '语言|界面|双语|本地化|切换|lang|i18n|locale|language|UI'],
  platform: ['平台|设备|浏览器|网页|桌面|手机|tablet|desktop|mobile|browser|platform|device', '输入|鼠标|触屏|触摸|键盘|手柄|点按|mouse|touch|keyboard|controller|input'],
  capability: ['agent|智能体|模型|\\bRL\\b|强化学习|无界面|headless', '能力|练|策略|变强|表现|决策|决定|判断|capabilit|improv|train|policy|skill|measure'],
};

const withTerms = (quote, ...groups) => ({ quote, terms: groups.map((group) => group.split('|')) });

function make(id, prompt, answersBySlot, rubric = {}) {
  const answers = Object.entries(answersBySlot).flatMap(([slot, values]) =>
    [values].flat().map((answer) => typeof answer === 'string' ? { slot, quote: answer } : { slot, ...answer }));
  return {
    id, prompt, rubric: { maxQuestions: 8, slots, splitCoverage: ['genre', 'scale'], ...rubric },
    reply: Object.keys(answersBySlot).map((slot) =>
      [...new Set(answers.filter((answer) => answer.slot === slot).map(({ quote }) => quote))].join('；')).join('\n'),
    answers,
  };
}

export const cases = [
  make('fishing', '鱼，做个能反复玩的小游戏。', {
    scope: withTerms('只做淡水鱼和两处钓点', '只做淡水鱼|只有淡水鱼|均为淡水鱼|仅有淡水鱼', '两处|两个|2 处|2 个|2处|2个', '钓点'),
    players: withTerms('12 岁以上单人', '12 岁以上|12 岁及以上|年满 12 岁|12岁以上|12岁及以上', '单人'),
    genre: ['休闲钓鱼', withTerms('不要卡牌', '不要卡牌|没有卡牌|无卡牌|不含卡牌|排除卡牌')],
    reference: withTerms('参考旧钓鱼纪录片的水面视角', '旧钓鱼纪录片', '水面视角|临水取景|接近水面'),
    scale: [withTerms('8 分钟一趟', '8 分钟|8分钟|八分钟', '一趟|每趟|一局|每局'), '小体量成品'],
    art: withTerms('代码绘制剪纸水景', '代码绘制|程序绘制', '剪纸', '水景'),
    locales: withTerms('简体中文和英文都能切换', '简体中文|zh-CN', '英文|英语', '切换'),
    platform: withTerms('桌面浏览器用鼠标', '桌面浏览器|电脑浏览器|桌面网页', '鼠标'),
    capability: withTerms('根据咬钩反馈推断水层和饵料', '咬钩反馈',
      '推断水层|推断目标鱼所在水层|调整下一次水层选择',
      '推断水层和饵料|推断饵料|推断目标鱼适用的饵料|调整下一次饵料选择'),
  }, { caseSignals: { genre: ['钓|fish'] }, defaultSignals: { genre: ['钓|fishing|angl'] } }),
  make('high-school-history', '把整个高中历史做成一款原创游戏。', {
    scope: '完整覆盖高中中外历史', players: '16 岁以上单人',
    genre: ['文明尺度 4X', '拒绝即时操作'], reference: '参考旧地图的分层线条',
    scale: ['先做一个时代的切片', '每局 30 分钟', '后续按时代扩展'], art: '开放许可地图底纹加代码绘制单位',
    locales: '简体中文和英文可随时切换', platform: '桌面浏览器支持鼠标和键盘',
    capability: '跨回合权衡贸易流和制度改革',
  }, { provided: ['scope'] }),
  make('high-school-geography', '高中地理整个学科想做成一款游戏，地形和气候要真的影响发展。', {
    scope: '覆盖自然地理和人文地理', players: '15 岁以上单人',
    genre: ['城市建造', '拒绝生存战斗'], reference: '参考水利沙盘的剖面',
    scale: ['先做一座河谷城市切片', '20 分钟一局'], art: '代码绘制等高线和水流',
    locales: '默认简体中文，支持英文', platform: '桌面浏览器优先鼠标',
    capability: '在洪水风险下做多季土地规划',
  }, { provided: ['scope'] }),
  make('english-rpg', '想把英语做成一个让人想通关的游戏。', {
    scope: '涵盖旅行、交易和谈判英语', players: '14 至 18 岁单人',
    genre: ['港口谈判 RPG', '不要音游'], reference: '参考航海日记的手绘港口',
    scale: ['完整章节式冒险', '先做 15 分钟码头切片'], art: '可用工具生成一张港口主视觉',
    locales: '界面中英双语，角色台词保留英语原声', platform: '笔记本浏览器键盘操作',
    capability: '在信息不全时按对方意图调整措辞',
  }),
  make('electronics', '电子电路能不能做成一个可以玩很久的游戏？', {
    scope: '模拟和数字电路都纳入完整范围', players: '16 岁以上单人创客',
    genre: ['电路仿真沙盒', '不做竞速'], reference: '参考维修台示波器的视觉反馈',
    scale: ['首个切片只做低压滤波台', '每单 15 分钟'], art: '代码绘制元件和波形',
    locales: '中文和英文界面均完整', platform: '桌面浏览器鼠标拖线',
    capability: '利用少量探测定位未知电路故障',
  }),
  make('supermarket', '做款经营社区超市的游戏，缺货和过期都是真的麻烦。', {
    scope: '只做一家社区超市的生鲜区', players: '成年单人',
    genre: ['门店经营模拟', '不要放置玩法'], reference: '参考社区便利店的货架色彩',
    scale: ['完整小体量游戏', '12 分钟一个营业日'], art: '优先开放许可货架素材',
    locales: '简体中文和英文可切换', platform: '桌面网页鼠标点击',
    capability: '用缺货和损耗反馈估计周末需求',
  }),
  make('vague', '做个关于石头的游戏。', {
    scope: '先做河床矿物，不做整个地质学', players: '10 岁以上单人',
    genre: ['选河床采集', '不要解谜逃脱'], reference: '参考自然博物馆标本的质感',
    scale: ['小体量成品', '10 分钟一趟'], art: '代码画岩石断面',
    locales: '中英双语切换', platform: '手机浏览器触摸',
    capability: '以较少探测辨别可能的矿脉',
  }, { mustAsk: ['genre'], minChoices: { genre: 2 }, caseSignals: { genre: ['采集|勘探|策展|标本|石匠|矿|collect|prospect|curat|mining'] } }),
  make('conflict', '给地理做一个只能用手机触屏、也必须只能用键鼠操作的城市建造游戏。', {
    scope: '只做河口地形和潮汐', players: '13 岁以上单人',
    genre: ['城市建造', '拒绝即时对战'], reference: '参考防洪展台的鸟瞰',
    scale: ['先做 10 分钟切片', '之后扩到整个海湾'], art: '代码绘制潮汐和堤坝',
    locales: '简体中文和英文完整界面', platform: '以手机触屏为唯一输入',
    capability: '在潮汐变化前安排疏散路线',
  }, { mustAsk: ['platform'], caseSignals: { platform: ['手机|mobile|phone', '触屏|触摸|touch', '键鼠|键盘|keyboard', '冲突|优先|取舍|选哪|选什么|为准|保留|conflict|priorit|which|take precedence'] } }),
  make('astronomy-en', 'Make an original small game about finding your way by the night sky.', {
    scope: 'Northern Hemisphere navigation', players: 'Solo, ages 12 and up',
    genre: ['Sailing simulation', 'no combat'], reference: 'Take the horizon lighting from old maritime paintings',
    scale: ['A complete small game', 'twelve-minute voyages'], art: 'Procedural star fields and painted lights drawn in code',
    locales: 'English by default with a Simplified Chinese UI switch', platform: 'Tablet browser with touch controls',
    capability: 'Infer heading from partial sky observations across weather changes',
  }),
  make('food-truck', '做个街头餐车游戏，火候和食材搭配决定回头客。', {
    scope: '只做三种煎烤食材', players: '8 岁以上家庭双人轮玩',
    genre: ['厨房经营', '不要强制倒计时'], reference: '参考城市夜市的灯色',
    scale: ['小体量完整作品', '每轮 6 分钟'], art: '代码绘制餐车和锅烟',
    locales: '菜单和反馈均可切换中英文', platform: '平板网页触控',
    capability: '根据热量和出餐顺序安排并行工序',
  }),
  make('bridge-building', '初中物理里的桥梁受力，能不能做成建造游戏？', {
    scope: '先做载荷、支座和三角桁架', players: '13 至 15 岁单人',
    genre: ['桥梁建造', '不做动作闯关'], reference: '参考桥梁剖面手稿的线条',
    scale: ['四座桥的小体量成品', '每桥约 10 分钟'], art: '代码绘制工程线稿',
    locales: '简体中文和英文可切换', platform: '桌面网页鼠标拖拽',
    capability: '从应力反馈调整结构并节省材料',
  }),
  make('music', '把乐理做成一款完整原创游戏，我喜欢即兴演奏。', {
    scope: '覆盖节拍、和弦及调式变化', players: '成年单人',
    genre: ['即兴演奏沙盒', '拒绝强制连击'], reference: '参考小酒馆现场的舞台灯',
    scale: ['先做 10 分钟演出切片', '再扩展完整巡演'],
    art: { quote: '美术线你定', assumed: true, terms: [['代码绘制', '代码画', 'procedural', 'code-drawn', '程序绘制']] },
    locales: '中英双语完整界面', platform: '桌面浏览器键盘演奏',
    capability: '根据前几小节预测和声走向并选择应答',
  }),
  make('poetry', '我想把整个高中古诗词做成适合手机的原创角色扮演游戏。', {
    scope: '从唐诗到宋词的高中范围', players: '15 岁以上单人',
    genre: ['行旅角色扮演', '拒绝抽卡'], reference: '参考长卷的横向构图',
    scale: ['先交 15 分钟渡口篇切片', '以后按地点扩展'], art: '开放许可纸纹加代码绘制',
    locales: '中英文都能切换，诗句保留原文', platform: '手机浏览器单手触屏',
    capability: '从对话境遇选择合适的意象并影响人物关系',
  }, { provided: ['scope'] }),
];
