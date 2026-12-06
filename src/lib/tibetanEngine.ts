import type { SyllablePart } from '../types';

const CONSONANTS = new Set('ཀཁགངཅཆཇཉཏཐདནཔཕབམཙཚཛཝཞཟའཡརལཤསཧཨ'.split(''));
const FIXED_RA = 'ཪ';

const VOWEL_MAP: Record<string, string> = {
  '\u0F72': 'i',
  '\u0F74': 'u',
  '\u0F7A': 'e',
  '\u0F7C': 'o',
};

const SANSKRIT_CHARS = new Set(
  'གྷཌྷདྷབྷཛྷཊཋཌཎཥཀྵཱཱིུྲྀཷླྀཹཻཽཾཿཱྀ\u0F93\u0F9D\u0FA2\u0FA7\u0FAC\u0F9A\u0F9B\u0F9C\u0F9E\u0FB5\u0FB9'.split('')
);

const PREFIXES = new Set('གདབམའ'.split(''));
const SUFFIXES = new Set('གངདནབམའརལས'.split(''));
const POST_SUFFIX_S = new Set('གངབམ'.split(''));
const POST_SUFFIX_D = new Set('ནརལ'.split(''));

function makePairSet(pairs: Array<[string, string]>): Set<string> {
  return new Set(pairs.map(([a, b]) => `${a}|${b}`));
}

const LEGAL_SUPER_ROOT = makePairSet([
  ...'ཀགངཇཉཏདནབམཙཛ'.split('').map((r): [string, string] => ['ར', r]),
  ...'ཀགངཅཇཏདཔབཧ'.split('').map((r): [string, string] => ['ལ', r]),
  ...'ཀགངཉཏདནཔབམཙ'.split('').map((r): [string, string] => ['ས', r]),
]);

const LEGAL_ROOT_SUB = makePairSet([
  ...'ཀཁགཔཕབམཧ'.split('').map((r): [string, string] => [r, 'ཡ']),
  ...'ཀཁགཏཐདནཔཕབམཤསཧ'.split('').map((r): [string, string] => [r, 'ར']),
  ...'ཀགབཟརས'.split('').map((r): [string, string] => [r, 'ལ']),
  ...'ཀཁགཅཉཏདཙཚཞཟརལཤསཧ'.split('').map((r): [string, string] => [r, 'ཝ']),
]);

const LEGAL_PREFIX_ROOT = makePairSet([
  ...'ཅཉཏདནཙཞཟཡཤས'.split('').map((r): [string, string] => ['ག', r]),
  ...'ཀགངཔབམ'.split('').map((r): [string, string] => ['ད', r]),
  ...'ཀགཅཏདཙཞཟཤས'.split('').map((r): [string, string] => ['བ', r]),
  ...'ཁགངཆཇཉཐདནཚཛ'.split('').map((r): [string, string] => ['མ', r]),
  ...'ཁགཆཇཐདཕབཚཛ'.split('').map((r): [string, string] => ['འ', r]),
]);

const LEGAL_PREFIX_WITH_SUPER = new Set([
  ...'ཀགངཇཉཏདནཙཛ'.split('').map((r) => `བ|ར|${r}`),
  ...'ཏད'.split('').map((r) => `བ|ལ|${r}`),
  ...'ཀགངཉཏདནཙ'.split('').map((r) => `བ|ས|${r}`),
]);

const LEGAL_PREFIX_WITH_SUB = new Set([
  ...'ཀགཔབམ'.split('').map((r) => `ད|${r}|ཡ`),
  ...'ཀགཔབ'.split('').map((r) => `ད|${r}|ར`),
  ...'ཀག'.split('').map((r) => `བ|${r}|ཡ`),
  ...'ཀགས'.split('').map((r) => `བ|${r}|ར`),
  ...'ཀརསཟ'.split('').map((r) => `བ|${r}|ལ`),
  ...'ཁག'.split('').map((r) => `མ|${r}|ཡ`),
  ...'ཁག'.split('').map((r) => `མ|${r}|ར`),
  ...'ཁགཕབ'.split('').map((r) => `འ|${r}|ཡ`),
  ...'ཁགདཕབ'.split('').map((r) => `འ|${r}|ར`),
]);

const WYLIE_CONSONANT: Record<string, string> = {
  ཀ: 'k', ཁ: 'kh', ག: 'g', ང: 'ng',
  ཅ: 'c', ཆ: 'ch', ཇ: 'j', ཉ: 'ny',
  ཏ: 't', ཐ: 'th', ད: 'd', ན: 'n',
  པ: 'p', ཕ: 'ph', བ: 'b', མ: 'm',
  ཙ: 'ts', ཚ: 'tsh', ཛ: 'dz', ཝ: 'w',
  ཞ: 'zh', ཟ: 'z', འ: "'", ཡ: 'y',
  ར: 'r', ལ: 'l', ཤ: 'sh', ས: 's',
  ཧ: 'h', ཨ: '',
};

const FORCE_ROOT_SUFFIX_POST = new Set(['བགས', 'མངས', 'དགས']);

export interface ParsedSyllableDetail extends SyllablePart {
  valid: boolean;
  error: string;
  tier: number;
  initial: string;
  rhyme: string;
  hasNasalPre: boolean;
  steps: string[];
}

export interface WordAnalysis {
  tibetan: string;
  valid: boolean;
  errors: string[];
  sylCount: number;
  tier: number;
  wylie: string;
  zhouBase: string;
  zhouSandhi: string;
  sandhiNotes: string[];
  syllables: ParsedSyllableDetail[];
}

function subjoinedToBase(ch: string): string | null {
  const cp = ch.codePointAt(0) ?? 0;
  if (ch === '\u0FBA') return 'ཝ';
  if (ch === '\u0FBB') return 'ཡ';
  if (ch === '\u0FBC') return 'ར';
  if (cp >= 0x0f90 && cp <= 0x0fb8) {
    const base = String.fromCodePoint(cp - 0x50);
    if (CONSONANTS.has(base)) return base;
  }
  return null;
}

export function cleanTibetanSyllable(raw: string): string {
  return raw
    .replace(/[^\u0F00-\u0FFF]+/g, '')
    .replace(/^[་།༏༐༑༔༄༅༆༇༈༉༊༒༓༕༖༗༘༙]+|[་།༏༐༑༔༄༅༆༇༈༉༊༒༓༕༖༗༘༙]+$/g, '');
}

export function parseSyllable(raw: string): ParsedSyllableDetail {
  let s = cleanTibetanSyllable(raw).replaceAll(FIXED_RA, 'ར');
  const res: ParsedSyllableDetail = {
    r: s,
    p: '',
    sp: '',
    rt: '',
    sb: '',
    v: 'a',
    vc: '',
    sf: '',
    ps: '',
    cl: '',
    t: '',
    z: '',
    w: '',
    valid: true,
    error: '',
    tier: 1,
    initial: '',
    rhyme: '',
    hasNasalPre: false,
    steps: [],
  };

  if (!s) {
    res.valid = false;
    res.error = '空音节';
    return res;
  }

  for (const ch of s) {
    if (SANSKRIT_CHARS.has(ch)) {
      res.valid = false;
      res.error = '含梵文转写或外来字符';
      return res;
    }
  }

  type Slot = { base: string; subs: string[]; vowel: string };
  const slots: Slot[] = [];
  for (const ch of s) {
    if (CONSONANTS.has(ch)) {
      slots.push({ base: ch, subs: [], vowel: '' });
    } else if (VOWEL_MAP[ch]) {
      if (!slots.length || slots[slots.length - 1].vowel) {
        res.valid = false;
        res.error = '元音符号位置异常';
        return res;
      }
      slots[slots.length - 1].vowel = ch;
    } else {
      const sub = subjoinedToBase(ch);
      if (sub && slots.length) {
        slots[slots.length - 1].subs.push(sub);
      } else {
        res.valid = false;
        res.error = `未知藏文字符 ${ch}`;
        return res;
      }
    }
  }

  // Detach clitics (འི, འིས, འིར, འོ, འུ, འམ, འང)
  if (slots.length >= 2) {
    const last = slots[slots.length - 1];
    const prev = slots[slots.length - 2];
    if (
      slots.length >= 3 &&
      prev.base === 'འ' &&
      !prev.subs.length &&
      prev.vowel === '\u0F72' &&
      (last.base === 'ས' || last.base === 'ར') &&
      !last.subs.length &&
      !last.vowel
    ) {
      res.cl = 'འི' + last.base;
      slots.splice(-2, 2);
    } else if (
      slots.length >= 3 &&
      prev.base === 'འ' &&
      !prev.subs.length &&
      !prev.vowel &&
      (last.base === 'མ' || last.base === 'ང') &&
      !last.subs.length &&
      !last.vowel
    ) {
      res.cl = 'འ' + last.base;
      slots.splice(-2, 2);
    } else if (
      last.base === 'འ' &&
      !last.subs.length &&
      (last.vowel === '\u0F72' || last.vowel === '\u0F74' || last.vowel === '\u0F7C')
    ) {
      res.cl = 'འ' + last.vowel;
      slots.pop();
    }
  }

  const complexIdxs = slots
    .map((sl, idx) => (sl.subs.length || sl.vowel ? idx : -1))
    .filter((i) => i >= 0);

  if (complexIdxs.length > 1) {
    res.valid = false;
    res.error = '同一音节出现多个带元音或叠加字的槽位';
    return res;
  }

  let rootIdx = 0;
  const n = slots.length;
  if (complexIdxs.length === 1) {
    rootIdx = complexIdxs[0];
    if (rootIdx > 1) {
      res.valid = false;
      res.error = '前加字数量超过 1 个';
      return res;
    }
  } else {
    if (n === 1 || n === 2) {
      rootIdx = 0;
    } else if (n === 3) {
      const c0 = slots[0].base;
      const c1 = slots[1].base;
      const c2 = slots[2].base;
      if (FORCE_ROOT_SUFFIX_POST.has(c0 + c1 + c2)) {
        rootIdx = 0;
      } else if (c2 === 'ས' && POST_SUFFIX_S.has(c1)) {
        rootIdx = LEGAL_PREFIX_ROOT.has(`${c0}|${c1}`) ? 1 : 0;
      } else if (c2 === 'ད' && POST_SUFFIX_D.has(c1) && !LEGAL_PREFIX_ROOT.has(`${c0}|${c1}`)) {
        rootIdx = 0;
      } else {
        rootIdx = 1;
      }
    } else if (n === 4) {
      rootIdx = 1;
    } else {
      res.valid = false;
      res.error = '音节字母数量超出藏文正字法上限';
      return res;
    }
  }

  if (rootIdx === 1) {
    res.p = slots[0].base;
    if (!PREFIXES.has(res.p)) {
      res.valid = false;
      res.error = `非法前加字「${res.p}」`;
      return res;
    }
  }

  const tail = slots.slice(rootIdx + 1);
  if (tail.length > 2) {
    res.valid = false;
    res.error = '后加字数量过多';
    return res;
  }
  if (tail.length >= 1) {
    res.sf = tail[0].base;
    if (!SUFFIXES.has(res.sf)) {
      res.valid = false;
      res.error = `非法后加字「${res.sf}」`;
      return res;
    }
  }
  if (tail.length === 2) {
    res.ps = tail[1].base;
    const validPost =
      (res.ps === 'ས' && POST_SUFFIX_S.has(res.sf)) ||
      (res.ps === 'ད' && POST_SUFFIX_D.has(res.sf));
    if (!validPost) {
      res.valid = false;
      res.error = `非法再后加字组合「${res.sf}${res.ps}」`;
      return res;
    }
  }

  const rootSlot = slots[rootIdx];
  res.vc = rootSlot.vowel;
  res.v = VOWEL_MAP[rootSlot.vowel] ?? 'a';
  const subs = rootSlot.subs;
  const subList: string[] = [];

  if (subs.length === 0) {
    res.rt = rootSlot.base;
  } else if (subs.length === 1) {
    if (LEGAL_SUPER_ROOT.has(`${rootSlot.base}|${subs[0]}`)) {
      res.sp = rootSlot.base;
      res.rt = subs[0];
    } else if (LEGAL_ROOT_SUB.has(`${rootSlot.base}|${subs[0]}`)) {
      res.rt = rootSlot.base;
      subList.push(subs[0]);
    } else {
      res.valid = false;
      res.error = `非法叠字组合「${rootSlot.base}+${subs[0]}」`;
      return res;
    }
  } else if (subs.length === 2) {
    if (
      LEGAL_SUPER_ROOT.has(`${rootSlot.base}|${subs[0]}`) &&
      LEGAL_ROOT_SUB.has(`${subs[0]}|${subs[1]}`)
    ) {
      res.sp = rootSlot.base;
      res.rt = subs[0];
      subList.push(subs[1]);
    } else if (LEGAL_ROOT_SUB.has(`${rootSlot.base}|${subs[0]}`) && subs[1] === 'ཝ') {
      res.rt = rootSlot.base;
      subList.push(subs[0], subs[1]);
    } else {
      res.valid = false;
      res.error = `非法三层叠字「${rootSlot.base}+${subs.join('+')}」`;
      return res;
    }
  } else {
    res.valid = false;
    res.error = '叠字层数过多';
    return res;
  }
  res.sb = subList.join('');

  // Validate prefix rules
  if (res.p) {
    const nonWa = subList.filter((x) => x !== 'ཝ');
    if (res.sp) {
      if (!LEGAL_PREFIX_WITH_SUPER.has(`${res.p}|${res.sp}|${res.rt}`)) {
        res.valid = false;
        res.error = `非法前加字+上加字「${res.p}+${res.sp}+${res.rt}」`;
        return res;
      }
    } else if (nonWa.length) {
      if (!LEGAL_PREFIX_WITH_SUB.has(`${res.p}|${res.rt}|${nonWa[0]}`)) {
        res.valid = false;
        res.error = `非法前加字+下加字「${res.p}+${res.rt}+${nonWa[0]}」`;
        return res;
      }
    } else {
      if (!LEGAL_PREFIX_ROOT.has(`${res.p}|${res.rt}`)) {
        res.valid = false;
        res.error = `非法前加字+基字「${res.p}+${res.rt}」`;
        return res;
      }
    }
  }

  // Wylie
  let w = '';
  if (res.p) {
    w += WYLIE_CONSONANT[res.p];
    if (res.p === 'ག' && res.rt === 'ཡ' && !res.sp && !subList.length) w += '.';
  }
  if (res.sp) w += WYLIE_CONSONANT[res.sp];
  w += WYLIE_CONSONANT[res.rt];
  for (const sb of subList) w += WYLIE_CONSONANT[sb];
  w += res.v;
  if (res.sf) w += WYLIE_CONSONANT[res.sf];
  if (res.ps) w += WYLIE_CONSONANT[res.ps];
  if (res.cl) {
    const clMap: Record<string, string> = {
      'འི': "'i",
      'འིས': "'is",
      'འིར': "'ir",
      'འོ': "'o",
      'འུ': "'u",
      'འམ': "'am",
      'འང': "'ang",
    };
    w += clMap[res.cl] ?? '';
  }
  res.w = w;

  // Orthographic tier
  if (res.p || res.ps) res.tier = 4;
  else if (res.sp || subList.length) res.tier = 3;
  else if (res.sf) res.tier = 2;
  else res.tier = 1;

  computeZhou(res, subList);
  return res;
}

function computeZhou(p: ParsedSyllableDetail, subList: string[]): void {
  const steps: string[] = [];

  if (p.r === 'མེད') {
    p.initial = 'm';
    p.rhyme = 'ae';
    p.t = 'w';
    p.z = 'maew';
    p.steps = ['常用词 མེད 拉萨音习惯变元音读 maew（低升降调）'];
    return;
  }
  if (p.r === 'གཉིས') {
    p.initial = 'ny';
    p.rhyme = 'ii';
    p.t = 'f';
    p.z = 'nyiif';
    p.steps = ['数词 གཉིས 前加字 ག 使鼻音 ཉ 升为高平调，惯读长高平 nyiif'];
    return;
  }

  const pre = p.p;
  const sup = p.sp;
  const root = p.rt;
  const nonWa = subList.filter((x) => x !== 'ཝ');
  const sub = nonWa[0] ?? '';
  const hasWa = subList.includes('ཝ');
  const v = p.v;
  const suf = p.sf;
  const post = p.ps;

  let init = '';
  let reg: 'f' | 'v' = 'f';
  const hasMod = Boolean(pre || sup);
  const modLabel = [pre, sup].filter(Boolean).join('/');
  const nasalMod = ((pre === 'མ' || pre === 'འ') && !sup) || sup === 'ལ';

  if (pre === 'ད' && root === 'བ') {
    reg = 'f';
    if (sub === 'ཡ') {
      init = 'y';
      steps.push('特殊规则：前加 ད + བྱ 读高平调 y-');
    } else if (sub === 'ར') {
      init = 'r';
      steps.push('特殊规则：前加 ད + བྲ 读高平调 r-');
    } else {
      init = v === 'u' ? '' : 'w';
      steps.push(v === 'u' ? '特殊规则：དབུ 读高平调 u-' : '特殊规则：前加 ད + 基字 བ 读高平调 w-');
    }
  } else if (sup === 'ལ' && root === 'ཧ') {
    init = 'lh';
    reg = 'f';
    steps.push('特殊叠字 ལྷ 读高平清边音 lh-');
  } else if (sub === 'ལ') {
    if (root === 'ཟ') {
      init = 'nd';
      reg = 'v';
      p.hasNasalPre = true;
      steps.push('下加字 ལ 接 ཟ（ཟླ）特读低升带鼻冠音 nd-');
    } else {
      init = 'l';
      reg = 'f';
      steps.push(`下加字 ལ 使 ${root}ླ 统一读高平调 l-`);
    }
  } else if (sub === 'ཡ') {
    if (root === 'ཀ') { init = 'gy'; reg = 'f'; steps.push('基字 ཀ + 下加 ཡ → 高平调 gy-'); }
    else if (root === 'ཁ') { init = 'ky'; reg = 'f'; steps.push('基字 ཁ + 下加 ཡ → 高平送气 ky-'); }
    else if (root === 'ག') {
      reg = 'v';
      if (nasalMod) { init = 'ngy'; p.hasNasalPre = true; steps.push(`གྱ 受前/上加字「${modLabel}」影响：送气变不送气并带鼻冠音 ngy-（低升）`); }
      else if (hasMod) { init = 'gy'; steps.push(`གྱ 受前/上加字「${modLabel}」影响：送气变不送气 gy-（低升）`); }
      else { init = 'ky'; steps.push('基字 ག + 下加 ཡ → 低升送气 ky-'); }
    }
    else if (root === 'པ') { init = 'j'; reg = 'f'; steps.push('པྱ 腭化读高平调 j-（同 ཅ）'); }
    else if (root === 'ཕ') { init = 'q'; reg = 'f'; steps.push('ཕྱ 腭化读高平送气 q-（同 ཆ）'); }
    else if (root === 'བ') {
      reg = 'v';
      if (nasalMod) { init = 'nj'; p.hasNasalPre = true; steps.push(`བྱ 腭化并受「${modLabel}」影响：读低升鼻冠不送气 nj-`); }
      else if (hasMod) { init = 'j'; steps.push(`བྱ 腭化并受「${modLabel}」影响：送气变不送气 j-（低升）`); }
      else { init = 'q'; steps.push('བྱ 腭化读低升送气 q-（同 ཇ）'); }
    }
    else if (root === 'མ') {
      init = 'ny';
      reg = hasMod ? 'f' : 'v';
      steps.push(hasMod ? `མྱ 腭化为 ny-，受前/上加字影响由低升变为高平调` : 'མྱ 腭化读低升调 ny-（同 ཉ）');
    } else {
      init = 'hy';
      reg = 'f';
    }
  } else if (sub === 'ར') {
    if (root === 'ཀ' || root === 'ཏ' || root === 'པ') {
      init = 'zh'; reg = 'f';
      steps.push(`基字 ${root} + 下加 ར → 卷舌高平不送气 zh-`);
    } else if (root === 'ཁ' || root === 'ཐ' || root === 'ཕ') {
      init = 'ch'; reg = 'f';
      steps.push(`基字 ${root} + 下加 ར → 卷舌高平送气 ch-`);
    } else if (root === 'ག' || root === 'ད' || root === 'བ') {
      reg = 'v';
      if (nasalMod) { init = 'nzh'; p.hasNasalPre = true; steps.push(`${root}ྲ 卷舌并受「${modLabel}」影响：不送气带鼻冠 nzh-（低升）`); }
      else if (hasMod) { init = 'zh'; steps.push(`${root}ྲ 卷舌并受「${modLabel}」影响：送气变不送气 zh-（低升）`); }
      else { init = 'ch'; steps.push(`基字 ${root} + 下加 ར → 卷舌低升送气 ch-`); }
    } else if (root === 'ཧ') { init = 'sh'; reg = 'f'; steps.push('ཧྲ 读高平卷舌 sh-'); }
    else if (root === 'མ') { init = 'm'; reg = hasMod ? 'f' : 'v'; steps.push('མྲ 声母读 m-'); }
    else if (root === 'ས') { init = 's'; reg = 'f'; steps.push('སྲ 常规读高平调 s-'); }
    else if (root === 'ཤ') { init = 'x'; reg = 'f'; }
    else if (root === 'ན') { init = 'n'; reg = hasMod ? 'f' : 'v'; }
    else { init = 'r'; reg = 'v'; }
  } else {
    const HIGH_UNASP: Record<string, string> = { ཀ: 'g', ཅ: 'j', ཏ: 'd', པ: 'b', ཙ: 'z' };
    const HIGH_ASP: Record<string, string> = { ཁ: 'k', ཆ: 'q', ཐ: 't', ཕ: 'p', ཚ: 'c' };
    const HIGH_OTHER: Record<string, string> = { ཤ: 'x', ས: 's', ཧ: 'h', ཨ: '' };
    const LOW_ASP: Record<string, string> = { ག: 'k', ཇ: 'q', ད: 't', བ: 'p', ཛ: 'c' };
    const LOW_UNASP: Record<string, string> = { ག: 'g', ཇ: 'j', ད: 'd', བ: 'b', ཛ: 'z' };
    const LOW_NASAL: Record<string, string> = { ག: 'ngg', ཇ: 'nj', ད: 'nd', བ: 'mb', ཛ: 'nz' };
    const SONORANTS: Record<string, string> = { ང: 'ng', ཉ: 'ny', ན: 'n', མ: 'm', ཡ: 'y' };
    const LOW_FIXED: Record<string, string> = { ཝ: 'w', ཞ: 'x', ཟ: 's', འ: '', ར: 'r', ལ: 'l' };

    if (root in HIGH_UNASP) {
      init = HIGH_UNASP[root]; reg = 'f';
      steps.push(`基字 ${root} 属高平不送气声母 ${init}-`);
    } else if (root in HIGH_ASP) {
      init = HIGH_ASP[root]; reg = 'f';
      steps.push(`基字 ${root} 属高平送气声母 ${init}-`);
    } else if (root in HIGH_OTHER) {
      init = HIGH_OTHER[root]; reg = 'f';
      steps.push(`基字 ${root} 属高平调${init ? `声母 ${init}-` : '零声母'}`);
    } else if (root in LOW_ASP) {
      reg = 'v';
      if (nasalMod) {
        init = LOW_NASAL[root];
        p.hasNasalPre = true;
        steps.push(`基字 ${root} 受「${modLabel}」影响：低升送气变为不送气带鼻冠 ${init}-`);
      } else if (hasMod) {
        init = LOW_UNASP[root];
        steps.push(`基字 ${root} 受「${modLabel}」影响：低升送气变为不送气 ${init}-`);
      } else {
        init = LOW_ASP[root];
        steps.push(`基字 ${root} 属低升送气声母 ${init}-`);
      }
    } else if (root in SONORANTS) {
      init = SONORANTS[root];
      reg = hasMod ? 'f' : 'v';
      steps.push(
        hasMod
          ? `鼻/半元音基字 ${root} 受前/上加字「${modLabel}」影响，由低升调升为高平调 ${init}-`
          : `基字 ${root} 属低升调声母 ${init}-`
      );
    } else if (root in LOW_FIXED) {
      init = LOW_FIXED[root]; reg = 'v';
      steps.push(`基字 ${root} 属低升调${init ? `声母 ${init}-` : '零声母'}`);
    }
  }

  if (hasWa) {
    steps.push('下加字 ཝ（ཝ་ཟུར）仅作字形区分，不改变发音');
  }

  let tone: 'f' | 'v' | 'h' | 'w' = reg;
  let rhyme = v;
  if (v !== 'a') {
    steps.push(`元音符号 ${p.vc} → 元音 ${v}`);
  }

  if (p.cl === 'འི' || p.cl === 'འིས') {
    const front: Record<string, string> = { a: 'ae', o: 'oe', u: 'ue', i: 'ii', e: 'ee' };
    rhyme = front[v];
    if (p.cl === 'འིས') {
      tone = reg === 'f' ? 'h' : 'w';
      steps.push(`连写具格 -འིས 使元音前化拉长为 ${rhyme}，且声调变为短降（${reg}→${tone}）`);
    } else {
      steps.push(`连写属格 -འི 使元音前化拉长为 ${rhyme}，声调不变`);
    }
  } else if (suf === '' || suf === 'འ') {
    if (suf === 'འ') steps.push('后加字 འ 仅提示前字为基字，不发音');
  } else if (suf === 'ག') {
    rhyme = v;
    tone = reg === 'f' ? 'h' : 'w';
    steps.push(
      `后加字 ག 使音节短促煞尾，声调变化（${reg}→${tone}）${post === 'ས' ? '；再后加字 ས 不发音' : ''}`
    );
  } else if (suf === 'བ') {
    rhyme = v === 'a' ? 'ǎb' : `${v}b`;
    tone = reg === 'f' ? 'h' : 'w';
    steps.push(
      `后加字 བ 带不爆破 -b 韵尾并短促变调（${reg}→${tone}）${v === 'a' ? '，元音 a 弱化写作 ǎb' : ''}${
        post === 'ས' ? '；再后加字 ས 不发音' : ''
      }`
    );
  } else if (suf === 'ང') {
    rhyme = `${v}ng`;
    if (post === 'ས') {
      tone = reg === 'f' ? 'h' : 'w';
      steps.push(`后加字 ང 带鼻音 -ng，再后加字 ས 使声调变为降调（${reg}→${tone}）`);
    } else {
      steps.push('后加字 ང 带舒长鼻韵尾 -ng，声调不变');
    }
  } else if (suf === 'མ') {
    rhyme = `${v}m`;
    if (post === 'ས') {
      tone = reg === 'f' ? 'h' : 'w';
      steps.push(`后加字 མ 带闭口鼻韵 -m，再后加字 ས 使声调变为降调（${reg}→${tone}）`);
    } else {
      steps.push('后加字 མ 带舒长闭口韵 -m，声调不变');
    }
  } else if (suf === 'ན') {
    const frontN: Record<string, string> = { a: 'aen', o: 'oen', u: 'uen', i: 'in', e: 'en' };
    rhyme = frontN[v];
    if (post === 'ད') {
      tone = reg === 'f' ? 'h' : 'w';
      steps.push(`后加字 ན 令元音前化带鼻韵 ${rhyme}，古再后加字 ད 使声调降化（${reg}→${tone}）`);
    } else {
      steps.push(`后加字 ན 令元音 a/o/u 前化并带鼻韵 ${rhyme}，声调不变`);
    }
  } else if (suf === 'ལ') {
    const frontL: Record<string, string> = { a: 'ae', o: 'oe', u: 'ue', i: 'ii', e: 'ee' };
    rhyme = frontL[v];
    if (post === 'ད') {
      tone = reg === 'f' ? 'h' : 'w';
      steps.push(`后加字 ལ 令元音前化舒长 ${rhyme}，再后加字 ད 使声调降化（${reg}→${tone}）`);
    } else {
      steps.push(`后加字 ལ 令元音前化舒长读 ${rhyme}，声调不变`);
    }
  } else if (suf === 'ད' || suf === 'ས') {
    const frontDS: Record<string, string> = { a: 'ae', o: 'oe', u: 'ue', i: 'i', e: 'e' };
    rhyme = frontDS[v];
    tone = reg === 'f' ? 'h' : 'w';
    steps.push(`后加字 ${suf} 使 a/o/u 前化为 ${rhyme}，并短促变调（${reg}→${tone}）`);
  } else if (suf === 'ར') {
    rhyme = v + v;
    if (post === 'ད') {
      tone = reg === 'f' ? 'h' : 'w';
      steps.push(`后加字 ར 使元音拉长写作 ${rhyme}，再后加字 ད 使其变降调（${reg}→${tone}）`);
    } else {
      steps.push(`后加字 ར 使元音舒展拉长（周氏双写为 ${rhyme}），声调不变`);
    }
  }

  let extra = '';
  if (p.cl === 'འོ') extra = ' ov';
  else if (p.cl === 'འམ') extra = ' amv';
  else if (p.cl === 'འང') extra = ' angv';
  else if (p.cl === 'འུ') extra = ' uf';

  p.initial = init;
  p.rhyme = rhyme;
  p.t = tone;
  p.z = `${init}${rhyme}${tone}${extra}`.trim();
  p.steps = steps;
}

export function analyzeWord(input: string): WordAnalysis {
  const cleaned = input
    .replace(/[།༏༐༑༔༄༅\s]+/g, '')
    .replace(/^་+|་+$/g, '');
  const rawSyls = cleaned.split('་').filter(Boolean);
  const parsed = rawSyls.map(parseSyllable);
  const allValid = parsed.length > 0 && parsed.every((p) => p.valid);
  const wylie = parsed.map((p) => p.w).filter(Boolean).join(' ');
  const zhouBase = parsed.map((p) => p.z).filter(Boolean).join(' ');

  let zhouSandhi = zhouBase;
  const sandhiNotes: string[] = [];

  if (allValid && parsed.length === 2) {
    const [p1, p2] = parsed;
    let init1 = p1.initial;
    let rhyme1 = p1.rhyme;
    let tone1 = p1.t;
    let init2 = p2.initial;
    const rhyme2 = p2.rhyme;
    let tone2 = p2.t;

    if (p1.sf === 'ག') {
      rhyme1 = `${p1.v}g`;
      sandhiNotes.push('前音节带后加字 ག，连读时常保留轻 -g 韵尾');
    }
    if (tone1 === 'h') {
      tone1 = 'f';
      sandhiNotes.push('双音节变调：前音节高降调(h) → 高平调(f)');
    } else if (tone1 === 'w') {
      tone1 = 'v';
      sandhiNotes.push('双音节变调：前音节低升降调(w) → 低升调(v)');
    }
    if (tone2 === 'v') {
      tone2 = 'f';
      sandhiNotes.push('双音节变调：后音节低升调(v) → 高平调(f)');
    } else if (tone2 === 'w') {
      tone2 = 'h';
      sandhiNotes.push('双音节变调：后音节低升降调(w) → 高降调(h)');
    }

    if (!p2.p && !p2.sp && !p2.sb && p2.rt === 'བ' && (p2.sf === '' || p2.sf === 'འ') && (p2.v === 'a' || p2.v === 'o')) {
      init2 = 'w';
      sandhiNotes.push('后音节单字 བ/བོ 连读弱化为 w-');
    } else if (!p2.p && !p2.sp && 'གཇདབཛ'.includes(p2.rt)) {
      const deasp: Record<string, string> = { k: 'g', q: 'j', t: 'd', p: 'b', c: 'z', ky: 'gy', ch: 'zh' };
      if (deasp[init2]) {
        sandhiNotes.push(`后音节基字 ${p2.rt} 连读时由送气 ${init2} 变为不送气 ${deasp[init2]}`);
        init2 = deasp[init2];
      }
    }

    if (
      (p1.sf === '' || p1.sf === 'འ') &&
      p2.hasNasalPre &&
      (p2.p === 'འ' || p2.sp === 'ལ') &&
      /^(ngg|nj|nd|mb|nz|nzh)/.test(init2)
    ) {
      if (init2.startsWith('mb')) {
        rhyme1 += 'm';
        init2 = 'b' + init2.slice(2);
      } else if (init2.startsWith('ngg')) {
        rhyme1 += 'ng';
        init2 = 'g' + init2.slice(3);
      } else if (init2.startsWith('nzh')) {
        rhyme1 += 'n';
        init2 = 'zh' + init2.slice(3);
      } else {
        rhyme1 += 'n';
        init2 = init2.slice(1);
      }
      sandhiNotes.push('后音节鼻冠音前移至前音节韵尾');
    }

    if (
      (p1.sf === '' || p1.sf === 'འ') &&
      p2.p === 'བ' &&
      (p1.r === 'བཅུ' || p1.r === 'བཞི') &&
      (p2.r === 'བཞི' || p2.r === 'བཅུ')
    ) {
      rhyme1 += 'b';
      sandhiNotes.push('数词连读：后音节前加字 བ 前移读作前音节 -b 韵尾');
    }

    zhouSandhi = `${init1}${rhyme1}${tone1} ${init2}${rhyme2}${tone2}`;
  }

  let tier = 0;
  if (parsed.length === 1) tier = parsed[0].tier;
  else if (parsed.length === 2) tier = 5;
  else if (parsed.length >= 3) tier = 6;

  return {
    tibetan: cleaned,
    valid: allValid,
    errors: parsed.filter((p) => !p.valid).map((p) => p.error),
    sylCount: parsed.length,
    tier,
    wylie,
    zhouBase,
    zhouSandhi,
    sandhiNotes,
    syllables: parsed,
  };
}

export const TONE_META: Record<string, { label: string; value: string; color: string; desc: string }> = {
  f: { label: '高平调', value: '55', color: '#B42318', desc: '高而平（类似汉语第一声）' },
  v: { label: '低升调', value: '13', color: '#1F5C70', desc: '低起略升（类似汉语第二声低起）' },
  h: { label: '高降调', value: '52', color: '#B45309', desc: '高起短降（类似汉语第四声短促）' },
  w: { label: '低升降调', value: '132', color: '#6D28D9', desc: '低起先升后降，短促收尾' },
};

/**
 * Return the single natural Zhou Jiwen pronunciation for display & quizzes:
 * - For disyllabic words, use connected sandhi reading (连读音).
 * - For monosyllabic / 3+ syllable words, use base reading.
 * - Never return prose placeholders like "按本调分组读" or "待核".
 */
export function getDisplayZhou(word: { zhouSandhi?: string; zhouBase?: string; sylCount?: number }): string {
  const s = (word.zhouSandhi ?? '').trim();
  const b = (word.zhouBase ?? '').trim();
  const isClean = (v: string) => Boolean(v) && !v.includes('按') && v !== '待核' && !v.includes('随前');
  if (isClean(s)) return s;
  if (isClean(b)) return b;
  return b || s;
}
