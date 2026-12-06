import type { CoreLanguage, LanguageTag } from './languages';

/**
 * 各司法管轄區的版權法律用語（PSG Smart Colophon 2.0）。
 *
 * 只收錄有正式條文可以核對的用語：
 * - exceptions：保留權利聲明中「法律准許的使用」改用該法域的正式法律名稱及條文；
 * - zhCopyright：中文稱「版權」或「著作權」（香港《版權條例》用「版權」）；
 * - typographic：排印編排／版式設計權（只有條文明定的法域才有，其他法域不得聲明）；
 * - scholarlyEdition：學術版本權（德國 UrhG §70）。
 * 系統只用這些用語排印聲明與檢查資料，不據此判定任何作品的權利狀態。
 */

export interface LawSource {
  name: string;
  provision: string;
  url: string;
}

export interface LegalProfile {
  /** 中文法律用語：版權或著作權 */
  zhCopyright: 'banquan' | 'zhuzuoquan';
  /** 法律准許的使用（依語言；未列語言用一般說法） */
  exceptions?: { text: Partial<Record<CoreLanguage, string>>; source: LawSource };
  /** 排印編排／版式設計權的保護年期 */
  typographic?: { years: number; source: LawSource };
  /** 學術版本權（公有領域文本的科學整理版本） */
  scholarlyEdition?: { years: number; term: string; source: LawSource };
}

const HK_LAW: LawSource = { name: '香港《版權條例》（第528章）', provision: '第II部第III分部（准許的作為）；第10、17、21條', url: 'https://www.elegislation.gov.hk/hk/cap528' };
const CN_LAW: LawSource = { name: '《中華人民共和國著作權法》（2020年修正）', provision: '第13、23、24、37條', url: 'https://www.wipo.int/wipolex/zh/legislation/details/21065' };

export const LEGAL_PROFILES: Partial<Record<string, LegalProfile>> = {
  HK: {
    zhCopyright: 'banquan',
    exceptions: {
      text: {
        'zh-Hant': '《版權條例》（第528章）准許（包括公平處理）', 'zh-Hans': '《版权条例》（第528章）准许（包括公平处理）',
        en: 'the Copyright Ordinance (Cap. 528), including fair dealing,',
      },
      source: HK_LAW,
    },
    typographic: { years: 25, source: HK_LAW },
  },
  CN: {
    zhCopyright: 'zhuzuoquan',
    exceptions: {
      text: {
        'zh-Hans': '《中华人民共和国著作权法》准许', 'zh-Hant': '《中華人民共和國著作權法》准許',
        en: 'the Copyright Law of the People’s Republic of China',
      },
      source: CN_LAW,
    },
    typographic: { years: 10, source: CN_LAW },
  },
  TW: {
    zhCopyright: 'zhuzuoquan',
    exceptions: {
      text: { 'zh-Hant': '《著作權法》第44條至第65條准許', 'zh-Hans': '《著作权法》第44条至第65条准许', en: 'Articles 44 to 65 of the Copyright Act' },
      source: { name: '《著作權法》', provision: '第44條至第65條（著作財產權之限制）', url: 'https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=J0070017' },
    },
  },
  // 澳門：法令條文尚未逐條核對，保留權利聲明沿用一般說法
  MO: { zhCopyright: 'zhuzuoquan' },
  GB: {
    zhCopyright: 'zhuzuoquan',
    exceptions: {
      text: { en: 'the Copyright, Designs and Patents Act 1988, including fair dealing,', 'zh-Hant': '英國《1988年版權、設計及專利法》准許（包括公平處理）', 'zh-Hans': '英国《1988年版权、设计及专利法》准许（包括公平处理）' },
      source: { name: 'Copyright, Designs and Patents Act 1988', provision: 'Part I, Chapter III (Acts permitted); s. 15', url: 'https://www.legislation.gov.uk/ukpga/1988/48/part/I' },
    },
    typographic: { years: 25, source: { name: 'Copyright, Designs and Patents Act 1988', provision: 'ss. 8, 15', url: 'https://www.legislation.gov.uk/ukpga/1988/48/section/15' } },
  },
  US: {
    zhCopyright: 'zhuzuoquan',
    exceptions: {
      text: { en: 'the U.S. Copyright Act, including fair use under 17 U.S.C. § 107,', 'zh-Hant': '美國《版權法》准許（包括《美國法典》第17編第107條的合理使用）', 'zh-Hans': '美国《版权法》准许（包括《美国法典》第17编第107条的合理使用）' },
      source: { name: 'U.S. Copyright Act (Title 17, U.S. Code)', provision: '§§ 107–122', url: 'https://www.copyright.gov/title17/' },
    },
  },
  JP: {
    zhCopyright: 'zhuzuoquan',
    exceptions: { text: { ja: '著作権法' }, source: { name: '著作権法', provision: '第30条〜第50条（著作権の制限）', url: 'https://laws.e-gov.go.jp/law/345AC0000000048' } },
  },
  KR: {
    zhCopyright: 'zhuzuoquan',
    exceptions: { text: { ko: '저작권법' }, source: { name: '저작권법', provision: '제23조~제38조(저작재산권의 제한)', url: 'https://www.law.go.kr/법령/저작권법' } },
  },
  DE: {
    zhCopyright: 'zhuzuoquan',
    exceptions: { text: { de: 'das Urheberrechtsgesetz (§§ 44a ff. UrhG)' }, source: { name: 'Urheberrechtsgesetz (UrhG)', provision: '§§ 44a ff.', url: 'https://www.gesetze-im-internet.de/urhg/' } },
    scholarlyEdition: { years: 25, term: 'Wissenschaftliche Ausgabe', source: { name: 'Urheberrechtsgesetz (UrhG)', provision: '§ 70', url: 'https://www.gesetze-im-internet.de/urhg/__70.html' } },
  },
  FR: {
    zhCopyright: 'zhuzuoquan',
    exceptions: { text: { fr: 'le Code de la propriété intellectuelle (art. L. 122-5)' }, source: { name: 'Code de la propriété intellectuelle', provision: 'art. L. 122-5', url: 'https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044365553' } },
  },
};

export const legalProfile = (region: string): LegalProfile | undefined => LEGAL_PROFILES[region.trim().toUpperCase()];

/** 該法域是否明定排印編排（版式設計）權。 */
export const hasTypographicRight = (region: string) => !!legalProfile(region)?.typographic;

/** 法律准許使用的正式說法；沒有收錄時傳回 undefined（沿用一般說法）。 */
export const exceptionPhrase = (region: string, lang: LanguageTag) =>
  (legalProfile(region)?.exceptions?.text as Partial<Record<LanguageTag, string>> | undefined)?.[lang];

/**
 * 中文法律用語：香港《版權條例》稱「版權」。只套用在系統產生的文字，不改使用者的自訂聲明。
 */
export function applyLegalVocabulary(text: string, lang: LanguageTag, region: string): string {
  if (legalProfile(region)?.zhCopyright !== 'banquan') return text;
  if (lang === 'zh-Hant') return text.replace(/著作財產權/g, '版權').replace(/著作權/g, '版權');
  if (lang === 'zh-Hans') return text.replace(/著作财产权/g, '版权').replace(/著作权/g, '版权');
  return text;
}
