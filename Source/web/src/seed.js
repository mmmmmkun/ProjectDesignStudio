import { today } from '../dates.cjs'
import { tr } from '../locale.cjs'
// 全部内容为交互演示而编写，与任何 UE 项目或正式参数无关。
export const uid = () => crypto.randomUUID()
export const tones = [
  '#d28c94',
  '#db9f82',
  '#d5b375',
  '#82bda3',
  '#829fd2',
  '#b7a0d6',
  '#d69bb3',
  '#c39a79',
  '#b9bd80',
  '#7eb8b9',
  '#ce8b79',
  '#b9a786',
  '#91b17f',
  '#7eafb4',
  '#9a9cd3',
  '#ba8eb0',
  '#a9948e',
  '#929cac',
  '#80a4b7',
  '#adadb5',
]
const notes = [
  '需要重新设计',
  '等待讨论',
  '调整数值',
  '设计已定稿',
  '已完成制作',
  '需要特殊处理',
  '等待美术资源',
  '等待程序实现',
  '待试玩',
  '新想法',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
]
export const types = {
  text: 'text',
  tag: 'tag',
  num: 'num',
  bool: 'bool',
  image: 'image',
  article: 'article',
  date: 'date',
}
export const col = (name, type = 'text', width = 155, options = [], multi = false) => ({
  id: uid(),
  name,
  type,
  width,
  options,
  multi,
})
export const row = (cols, values = [], color = -1, icon = '') => ({
  id: uid(),
  marks: icon ? { [cols[0].id]: { name: icon, color: -1 } } : {},
  color,
  data: Object.fromEntries(
    cols.map((c, i) => [
      c.id,
      values[i] ??
        (c.type === 'date' && c.defaultToday
          ? today()
          : c.type === 'bool'
            ? false
            : c.type === 'tag'
              ? []
              : ''),
    ])
  ),
})
function sheet(name, cols, list, marks = [], icons = []) {
  return {
    id: uid(),
    name,
    cols,
    freeze: 1,
    rows: list.map((values, i) => row(cols, values, marks[i] ?? -1, icons[i])),
  }
}
export function blank(name) {
  return sheet(
    name,
    [col(tr('name'), 'text', 210), col(tr('description'), 'text', 480), col(tr('complete'), 'bool', 126)],
    []
  )
}
export function copySheet(source, name, content) {
  const cols = source.cols.map((c) => ({ ...c, id: uid() }))
  const rows = content
    ? source.rows.map((r) =>
        row(
          cols,
          source.cols.map((c) => r.data[c.id]),
          r.color,
          ''
        )
      )
    : []
  if (content)
    rows.forEach((r, i) =>
      source.cols.forEach((c, j) => {
        const mark = source.rows[i].marks?.[c.id]
        if (mark) r.marks[cols[j].id] = { ...mark }
        if (source.rows[i].height) r.height = source.rows[i].height
      })
    )
  return { id: uid(), name, cols, rows, freeze: source.freeze }
}
const active = [
  ['火球术', 'Flame', '普通', '伤害 火焰', 1, 2, '对单个敌人造成 1.5 倍火焰伤害。', true, 3],
  ['寒冰箭', 'Snowflake', '稀有', '伤害 控制', 1, 3, '射出冰箭，使目标的下一次行动延后。', false, 2],
  ['雷霆一击', 'Zap', '史诗', '群体 伤害', 2, 4, '召唤落雷，对所有敌人造成雷电伤害。', true, 4],
  ['自然之愈', 'Leaf', '普通', '治疗', 1, 2, '为一名队友恢复 12 点生命。', true, 3],
  ['坚守', 'Shield', '普通', '防御', 1, 0, '本轮获得 4 点护甲。', true, -1],
  ['疾风步', 'Wind', '稀有', '增益 位移', 1, 1, '移动至空位，下次行动消耗减少 1 点。', false, 1],
  ['暗影突袭', 'Moon', '史诗', '伤害 位移', 2, 3, '潜入阴影，对后排单个敌人造成额外伤害。', false, 5],
  ['圣光庇护', 'Sun', '传说', '防御 群体', 2, 5, '为全队抵挡下一次受到的伤害。', false, 0],
  ['重击', 'Swords', '普通', '伤害', 1, 1, '对目标发动一次强力攻击。', true, 4],
  ['潮汐涌动', 'Waves', '稀有', '群体 治疗', 2, 3, '为全队恢复生命，并移除一层灼烧。', false, -1],
  ['荆棘缠绕', 'Flower2', '稀有', '控制', 1, 2, '缠住一名敌人，使其本轮无法移动。', true, 3],
  ['星火燎原', 'Sparkles', '史诗', '火焰 群体', 2, 4, '引燃相邻目标，灼烧持续两轮。', false, 2],
  ['鼓舞', 'HeartPulse', '普通', '增益', 1, 1, '提高一名队友的攻击力，持续一轮。', false, 1],
  ['暴风之眼', 'Tornado', '传说', '群体 控制', 2, 6, '卷起风暴，使敌方全体的下一次行动延后。', false, 5],
  ['岩壁', 'Mountain', '普通', '防御', 1, 1, '获得 3 点护甲，直到下次行动开始。', true, 4],
  ['回春', 'Leaf', '稀有', '治疗 增益', 1, 3, '连续三次行动前恢复少量生命。', true, -1],
  ['闪烁', 'Sparkles', '史诗', '位移', 1, 1, '与一名同伴交换站位。', false, 7],
  ['霜刃', 'Snowflake', '普通', '伤害', 1, 1, '对护甲耗尽的目标追加冰霜伤害。', true, 3],
  ['炽焰护盾', 'Flame', '稀有', '防御 火焰', 1, 2, '本轮受到攻击时使对方陷入灼烧。', false, 1],
  ['蓄势', 'Swords', '普通', '增益', 1, 0, '下次普通攻击额外造成 2 点伤害。', true, -1],
  ['净化', 'Sun', '稀有', '治疗', 1, 2, '移除一名队友的负面状态。', true, 4],
  ['逐影', 'Moon', '史诗', '位移', 1, 2, '前往最远的空位并获得隐匿。', false, 5],
  ['大地震颤', 'Mountain', '史诗', '群体 控制', 2, 3, '震动地面，降低全体敌人的护甲。', false, 2],
  ['惊涛', 'Waves', '普通', '伤害', 1, 2, '对首个敌人造成水属性伤害。', true, 3],
  ['风之祝福', 'Wind', '稀有', '群体 增益', 1, 3, '本轮全体队友的行动消耗减少。', false, -1],
  ['极寒领域', 'Snowflake', '传说', '群体 控制', 3, 6, '展开寒冰领域，持续两轮。', false, 6],
  ['追光', 'Sun', '稀有', '位移 治疗', 1, 3, '移动到同伴身边并恢复其生命。', true, -1],
  ['星辰坠落', 'Sparkles', '传说', '伤害 群体', 3, 7, '对敌方全体造成伤害，越靠近中心伤害越高。', false, 9],
]
const quality = ['普通', '稀有', '史诗', '传说']
const effects = ['伤害', '火焰', '控制', '群体', '治疗', '防御', '增益', '位移']
function skills() {
  const cols = [
    { ...col('技能名称', 'text', 185), icons: true },
    col('品质', 'tag', 118, quality),
    col('技能标签', 'tag', 172, effects, true),
    col('行动点', 'num', 111),
    col('能量', 'num', 100),
    col('效果描述', 'text', 295),
    col('已定稿', 'bool', 114),
  ]
  return sheet(
    '主动技能',
    cols,
    active.map(([n, , q, t, a, b, d, f]) => [n, [q], t.split(' '), a, b, d, f]),
    active.map((r) => r[8]),
    active.map((r) => r[1])
  )
}
function library(name, title, kind, opts, records) {
  return sheet(
    name,
    [
      col(title, 'text', 205),
      col(kind, 'tag', 152, opts),
      col('设计说明', 'text', 460),
      col('已定稿', 'bool', 122),
    ],
    records.map(([n, v, d], i) => [n, [v], d, i % 3 === 0]),
    [3, 2, -1, 4, 1, 6]
  )
}
export function seed() {
  const group = (name, icon, ...sheets) => ({ id: uid(), name, icon, sheets })
  const goods = (name, title, data) => library(name, title, '品质', quality, data)
  const people = (name, data) => library(name, '角色名称', '定位', ['先锋', '辅助', '输出', '防御'], data)
  const nodes = (name, data) => library(name, '节点名称', '出现区域', ['松林', '海岸', '遗迹'], data)
  const groups = [
    group(
      '节点',
      'Map',
      nodes('战斗节点', [
        ['林间伏击', '松林', '两名巡林者从树丛中出现。'],
        ['旧港守卫', '海岸', '正面突破废弃码头。'],
        ['回声之门', '遗迹', '击败守卫，开启遗迹。'],
      ]),
      nodes('普通事件', [
        ['歇脚小屋', '松林', '选择休息或修理装备。'],
        ['搁浅的船', '海岸', '调查船舱，或沿岸离开。'],
      ]),
      nodes('特殊事件', [['无名祭坛', '遗迹', '放下信物，唤醒沉睡的遗迹。']])
    ),
    group(
      '角色',
      'UsersRound',
      people('主角色', [
        ['旅人', '先锋', '以灵活的资源调度应对战局。'],
        ['守誓者', '防御', '受击时为同伴提供护甲。'],
      ]),
      people('同伴', [
        ['药师', '辅助', '擅长恢复与净化。'],
        ['斥候', '输出', '优先追击后排敌人。'],
      ]),
      people('普通敌人', [['巡林者', '输出', '先标记目标，再集中进攻。']]),
      people('首领', [['遗迹守卫', '防御', '护甲耗尽后进入第二阶段。']])
    ),
    group(
      '装备',
      'Shield',
      goods('普通装备', '装备名称', [
        ['旅人斗篷', '普通', '行动开始时补充 1 点护甲。'],
        ['林间护符', '稀有', '提高受到的治疗量。'],
      ]),
      goods('特殊装备', '装备名称', [['星石指环', '史诗', '每轮首次使用技能时回复能量。']])
    ),
    group(
      '技能',
      'WandSparkles',
      skills(),
      goods('被动技能', '技能名称', [
        ['坚韧', '普通', '护甲耗尽时恢复少量生命。'],
        ['迅捷', '稀有', '每轮第一次移动不消耗行动点。'],
        ['共鸣', '史诗', '队友施放技能时为自己恢复能量。'],
        ['逆境', '普通', '生命不足一半时获得护甲。'],
        ['沉着', '稀有', '跳过行动时保留一点能量。'],
        ['余烬', '史诗', '延长灼烧持续时间。'],
      ]),
      goods('特殊技能', '技能名称', [
        ['时光回溯', '传说', '回到本轮开始时的站位。'],
        ['命运交换', '史诗', '交换两名同伴的生命比例。'],
        ['破晓', '传说', '移除己方全部控制效果。'],
      ])
    ),
    group(
      '道具',
      'FlaskConical',
      goods('消耗道具', '道具名称', [
        ['治疗药', '普通', '恢复 8 点生命。'],
        ['凝神剂', '稀有', '为队伍恢复能量。'],
      ]),
      goods('特殊道具', '道具名称', [['古老钥匙', '史诗', '开启遗迹深处的门。']])
    ),
    group(
      '状态',
      'Activity',
      library(
        '正面状态',
        '状态名称',
        '持续方式',
        ['按轮', '按次数'],
        [
          ['守护', '按轮', '本轮护甲提升。'],
          ['专注', '按次数', '下次技能额外生效一次。'],
        ]
      ),
      library(
        '负面状态',
        '状态名称',
        '持续方式',
        ['按轮', '按次数'],
        [
          ['灼烧', '按轮', '轮初受到火焰伤害。'],
          ['冰冻', '按次数', '跳过一次行动。'],
        ]
      )
    ),
  ]
  return { name: '星港旅记', notes: [...notes], groups }
}
