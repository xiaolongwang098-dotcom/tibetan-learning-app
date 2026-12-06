import { StageMeta } from '../types';

export const STAGE_METAS: StageMeta[] = [
  {
    stage: 1,
    title: '第 1 阶 · 基础单音节',
    shortTitle: '基础单音节',
    subtitle: '无叠字高频单音节',
    group: 'core',
    badge: '入门',
    goal: '常用基础单音节词汇',
  },
  {
    stage: 2,
    title: '第 2 阶 · 后加字单音节',
    shortTitle: '后加字单音节',
    subtitle: '带后加字的常用单音节',
    group: 'core',
    badge: '基础',
    goal: '高频带后加字单音节词汇',
  },
  {
    stage: 3,
    title: '第 3 阶 · 叠字单音节',
    shortTitle: '叠字单音节',
    subtitle: '带上下加字的常用单音节',
    group: 'core',
    badge: '进阶',
    goal: '高频上下加字单音节词汇',
  },
  {
    stage: 4,
    title: '第 4 阶 · 复合单音节',
    shortTitle: '复合单音节',
    subtitle: '带前加与再后加的完整音节',
    group: 'core',
    badge: '进阶',
    goal: '高频完整复杂音节词汇',
  },
  {
    stage: 5,
    title: '第 5 阶 · 日常高频双音节',
    shortTitle: '日常双音节',
    subtitle: '拉萨生活高频词与连读',
    group: 'core',
    badge: '口语',
    goal: '掌握日常交流核心双音节词与连读变调',
  },
  {
    stage: 6,
    title: '第 6 阶 · 实用短语与敬语',
    shortTitle: '短语与敬语',
    subtitle: '礼貌问候、星期与常用表达',
    group: 'core',
    badge: '表达',
    goal: '掌握常用寒暄、敬语、星期与数字连读',
  },
  {
    stage: 7,
    title: '第 7 阶 · 进阶单音节词根',
    shortTitle: '单音节词根',
    subtitle: '高频单音节扩展',
    group: 'advanced',
    badge: '进阶',
    goal: '扩充高频单音节词根，理解复合词构成',
  },
  {
    stage: 8,
    title: '第 8 阶 · 现代日常双音节',
    shortTitle: '现代双音节',
    subtitle: '生活、器物与人际常用词',
    group: 'advanced',
    badge: '实用',
    goal: '掌握现代藏语高频生活名词',
  },
  {
    stage: 9,
    title: '第 9 阶 · 现代高频动词',
    shortTitle: '高频动词',
    subtitle: '动作与日常表达拓展',
    group: 'advanced',
    badge: '动词',
    goal: '系统掌握现代与书面高频双音节动词',
  },
  {
    stage: 10,
    title: '第 10 阶 · 形容词与描写',
    shortTitle: '形容与描写',
    subtitle: '性质、情感与状态词汇',
    group: 'advanced',
    badge: '描写',
    goal: '丰富形容词与副词表达储备',
  },
  {
    stage: 11,
    title: '第 11 阶 · 社会文化与抽象词',
    shortTitle: '社会与抽象',
    subtitle: '教育、自然、文化与思维',
    group: 'advanced',
    badge: '阅读',
    goal: '衔接藏文书籍、新闻与文化阅读',
  },
  {
    stage: 12,
    title: '第 12 阶 · 敬语与书面拓展',
    shortTitle: '敬语与书面',
    subtitle: '藏语敬语体系与典雅词汇',
    group: 'advanced',
    badge: '高阶',
    goal: '掌握敬语（ཞེ་ས）与高阶书面语词汇',
  },
];

export const CORE_TOPICS = [
  { key: '寒暄礼貌', icon: '🙏', desc: '问候、致谢、告别与礼貌敬语' },
  { key: '人称代词', icon: '👤', desc: '人称、指示与常用疑问词' },
  { key: '数字时间', icon: '🕰️', desc: '数字、星期、季节与常用时间' },
  { key: '家庭人物', icon: '👨‍👩‍👧', desc: '亲属称谓、职业与身份' },
  { key: '饮食茶点', icon: '🍵', desc: '酥油茶、甜茶、糌粑与餐饮' },
  { key: '身体部位', icon: '🫀', desc: '五官、身体与健康常用词' },
  { key: '自然天文', icon: '🏔️', desc: '雪山、江河、天气与星辰' },
  { key: '动物植物', icon: '🐃', desc: '高原动物与常见植物' },
  { key: '颜色方位', icon: '🧭', desc: '颜色与前后左右东南西北' },
  { key: '居家出行', icon: '🏠', desc: '场所、交通、学习与现代物品' },
  { key: '日常动词', icon: '⚡', desc: '系动词、高频动作与敬语动词' },
  { key: '常用形容词', icon: '✨', desc: '大小冷热好坏与高频描写词' },
];

export interface ConsonantInfo {
  ch: string;
  zhou: string;
  refined: string;
  wylie: string;
  tone: 'f' | 'v';
  row: number;
  col: number;
  group: string;
}

export const CONSONANT_TABLE: ConsonantInfo[] = [
  // Row 1
  { ch: 'ཀ', zhou: 'gaf', refined: 'gā', wylie: 'ka', tone: 'f', row: 1, col: 1, group: '舌根音' },
  { ch: 'ཁ', zhou: 'kaf', refined: 'kā', wylie: 'kha', tone: 'f', row: 1, col: 2, group: '舌根音' },
  { ch: 'ག', zhou: 'kav', refined: 'ká', wylie: 'ga', tone: 'v', row: 1, col: 3, group: '舌根音' },
  { ch: 'ང', zhou: 'ngav', refined: 'ngá', wylie: 'nga', tone: 'v', row: 1, col: 4, group: '舌根音' },
  // Row 2
  { ch: 'ཅ', zhou: 'jaf', refined: 'jā', wylie: 'ca', tone: 'f', row: 2, col: 1, group: '舌面音' },
  { ch: 'ཆ', zhou: 'qaf', refined: 'qā', wylie: 'cha', tone: 'f', row: 2, col: 2, group: '舌面音' },
  { ch: 'ཇ', zhou: 'qav', refined: 'qá', wylie: 'ja', tone: 'v', row: 2, col: 3, group: '舌面音' },
  { ch: 'ཉ', zhou: 'nyav', refined: 'nyá', wylie: 'nya', tone: 'v', row: 2, col: 4, group: '舌面音' },
  // Row 3
  { ch: 'ཏ', zhou: 'daf', refined: 'dā', wylie: 'ta', tone: 'f', row: 3, col: 1, group: '舌尖中音' },
  { ch: 'ཐ', zhou: 'taf', refined: 'tā', wylie: 'tha', tone: 'f', row: 3, col: 2, group: '舌尖中音' },
  { ch: 'ད', zhou: 'tav', refined: 'tá', wylie: 'da', tone: 'v', row: 3, col: 3, group: '舌尖中音' },
  { ch: 'ན', zhou: 'nav', refined: 'ná', wylie: 'na', tone: 'v', row: 3, col: 4, group: '舌尖中音' },
  // Row 4
  { ch: 'པ', zhou: 'baf', refined: 'bā', wylie: 'pa', tone: 'f', row: 4, col: 1, group: '双唇音' },
  { ch: 'ཕ', zhou: 'paf', refined: 'pā', wylie: 'pha', tone: 'f', row: 4, col: 2, group: '双唇音' },
  { ch: 'བ', zhou: 'pav', refined: 'pá', wylie: 'ba', tone: 'v', row: 4, col: 3, group: '双唇音' },
  { ch: 'མ', zhou: 'mav', refined: 'má', wylie: 'ma', tone: 'v', row: 4, col: 4, group: '双唇音' },
  // Row 5
  { ch: 'ཙ', zhou: 'zaf', refined: 'zā', wylie: 'tsa', tone: 'f', row: 5, col: 1, group: '舌尖前音' },
  { ch: 'ཚ', zhou: 'caf', refined: 'cā', wylie: 'tsha', tone: 'f', row: 5, col: 2, group: '舌尖前音' },
  { ch: 'ཛ', zhou: 'cav', refined: 'cá', wylie: 'dza', tone: 'v', row: 5, col: 3, group: '舌尖前音' },
  { ch: 'ཝ', zhou: 'wav', refined: 'wá', wylie: 'wa', tone: 'v', row: 5, col: 4, group: '唇齿音' },
  // Row 6
  { ch: 'ཞ', zhou: 'xav', refined: 'xá', wylie: 'zha', tone: 'v', row: 6, col: 1, group: '擦音' },
  { ch: 'ཟ', zhou: 'sav', refined: 'sá', wylie: 'za', tone: 'v', row: 6, col: 2, group: '擦音' },
  { ch: 'འ', zhou: 'av', refined: 'á', wylie: "'a", tone: 'v', row: 6, col: 3, group: '低零声母' },
  { ch: 'ཡ', zhou: 'yav', refined: 'yá', wylie: 'ya', tone: 'v', row: 6, col: 4, group: '半元音' },
  // Row 7
  { ch: 'ར', zhou: 'rav', refined: 'rá', wylie: 'ra', tone: 'v', row: 7, col: 1, group: '颤音' },
  { ch: 'ལ', zhou: 'lav', refined: 'lá', wylie: 'la', tone: 'v', row: 7, col: 2, group: '边音' },
  { ch: 'ཤ', zhou: 'xaf', refined: 'xā', wylie: 'sha', tone: 'f', row: 7, col: 3, group: '清擦音' },
  { ch: 'ས', zhou: 'saf', refined: 'sā', wylie: 'sa', tone: 'f', row: 7, col: 4, group: '清擦音' },
  // Row 8
  { ch: 'ཧ', zhou: 'haf', refined: 'hā', wylie: 'ha', tone: 'f', row: 8, col: 1, group: '喉擦音' },
  { ch: 'ཨ', zhou: 'af', refined: 'ā', wylie: 'a', tone: 'f', row: 8, col: 2, group: '高零声母' },
];

export const VOWEL_LIST = [
  { mark: '', name: '默认 a', tibName: '（无符号）', sound: 'a' },
  { mark: '\u0F72', name: '吉古 i', tibName: 'གི་གུ', sound: 'i' },
  { mark: '\u0F74', name: '夏居 u', tibName: 'ཞབས་ཀྱུ', sound: 'u' },
  { mark: '\u0F7A', name: '郑布 e', tibName: 'འགྲེང་བུ', sound: 'e' },
  { mark: '\u0F7C', name: '那若 o', tibName: 'ན་རོ', sound: 'o' },
];

export const SUFFIX_LIST = [
  { ch: '', label: '无后加字', effect: '保持原元音与声调' },
  { ch: 'ག', label: 'ག', effect: '短促变调 f→h, v→w' },
  { ch: 'ང', label: 'ང', effect: '舒长鼻韵 -ng，调不变' },
  { ch: 'ད', label: 'ད', effect: 'a/o/u 前化 ae/oe/ue + 短降' },
  { ch: 'ན', label: 'ན', effect: 'a/o/u 前化带鼻音 -n，调不变' },
  { ch: 'བ', label: 'བ', effect: '不爆破 -b 韵尾 + 短降' },
  { ch: 'མ', label: 'མ', effect: '舒长闭口 -m，调不变' },
  { ch: 'འ', label: 'འ', effect: '仅提示前字为基字，不发音' },
  { ch: 'ར', label: 'ར', effect: '元音舒长（双写 aa/oo…）' },
  { ch: 'ལ', label: 'ལ', effect: 'a/o/u 前化舒长，调不变' },
  { ch: 'ས', label: 'ས', effect: 'a/o/u 前化 + 短促变调' },
];

export const DEMO_WORDS = [
  { tb: 'བསྒྲུབས', label: '完整 7 构件' },
  { tb: 'བོད་ཡིག', label: '双音节连读' },
  { tb: 'ལག་པ', label: '前音节留 -g' },
  { tb: 'རེ་བ', label: '后音节 བ→w' },
  { tb: 'སེང་གེ', label: '后音节不送气' },
  { tb: 'འདི་འདྲ', label: '鼻冠音前移' },
  { tb: 'སངས་རྒྱས', label: '再后加+上加' },
  { tb: 'དབུས', label: '特殊 དབ 规则' },
  { tb: 'ཟླ་བ', label: '特殊 ཟླ 读 nd' },
  { tb: 'ལྷ་ས', label: '特殊 ལྷ 清边音' },
  { tb: 'གཡག', label: '威利 g.yag' },
  { tb: 'བཀྲ་ཤིས་བདེ་ལེགས', label: '经典问候语' },
];
