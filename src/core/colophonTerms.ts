import { CORE_LANGUAGES, type CoreLanguage, type LanguageTag } from './languages';

/**
 * 版權頁詞典：所有自動產生的公開文字（欄目名、權利標題、法律聲明句型、權利範圍、出版類型、法域名稱）。
 * 第一批七種語言完整；第二批語言只有基本欄目名，其餘以英文代替並由品質檢查標示「缺少翻譯」（實驗性）。
 * 自訂聲明不經這裡，系統不翻譯具有法律效力的自訂文字。
 */

export type RightsScope =
  | 'original-work' | 'revision' | 'translation' | 'editorial' | 'annotation' | 'introduction' | 'preface'
  | 'illustration' | 'cover-art' | 'typography' | 'third-party' | 'other';

export type PublicationType =
  | 'original' | 'translation' | 'revised' | 'reprint' | 'critical-edition' | 'annotated' | 'facsimile' | 'composite' | 'open-access';

export const RIGHTS_SCOPES: RightsScope[] = ['original-work', 'revision', 'translation', 'editorial', 'annotation', 'introduction', 'preface', 'illustration', 'cover-art', 'typography', 'third-party', 'other'];
export const PUBLICATION_TYPES: PublicationType[] = ['original', 'translation', 'revised', 'reprint', 'critical-edition', 'annotated', 'facsimile', 'composite', 'open-access'];
/** 屬於「新增原創內容」的範圍：同一權利人、同一年份時合併成一行。 */
export const NEW_MATERIAL: RightsScope[] = ['revision', 'editorial', 'annotation', 'introduction', 'preface'];

export const REGION_IDS = ['HK', 'CN', 'GB', 'US', 'MO', 'TW', 'EU', 'DE', 'FR', 'KR', 'JP', 'SG', 'AU', 'CA'] as const;
type RegionId = (typeof REGION_IDS)[number];

export interface ColophonTerms {
  labels: {
    publisherCatalog: string; official: string; custom: string; unconfirmedCatalog: string;
    title: string; series: string; author: string; publisher: string; imprint: string; website: string;
    editor: string; designer: string; layoutDesigner: string; printer: string; place: string; date: string;
    size: string; format: string; pages: string; sheets: string; setSheets: string;
    words: string; volumeWords: string; setWords: string; edition: string; printing: string;
    isbn: string; setIsbn: string; price: string; setPrice: string; set: string; pending: string;
    agency: string; control: string; source: string; subjects: string; classification: string;
    license: string; rightsHolder: string; draft: string;
    originalInfo: string; originalTitle: string; originalAuthor: string; originalLanguage: string; originalPublished: string;
    originalPublisher: string; originalPlace: string; originalEdition: string; baseText: string; collated: string;
    editionType: string; editionYear: string; editionHistory: string;
    /** 精簡合併：底本、參校版本與版本記錄合成一行時的欄目名 */
    textualBasis: string;
  };
  headings: {
    work: string; originalStatus: string; newMaterial: string; typography: string; translation: string;
    illustration: string; coverArt: string; thirdParty: string; publicDomain: string;
  };
  sentences: {
    reserved: string;
    reservedScoped: string;
    ccAll: (name: string) => string;
    ccScoped: (scope: string, name: string) => string;
    cc0All: string;
    cc0Scoped: (scope: string) => string;
    pd: (subject: string, region: string) => string;
    pdNoClaim: string;
    /** reserved／reservedScoped 裡的一般法律用語；所選法域有正式條文時以該法域用語替換 */
    lawPhrase: string;
    /** 原著為公有領域時，新增內容著作權的範圍限定（只及於依法受保護、具獨創性的新增內容） */
    editorialOriginality: string;
    /** 適用地區後綴（同一範圍在不同法域狀態不同時） */
    inRegions: (regions: string) => string;
    licensed: (scope: string, holder: string) => string;
    thirdParty: (scope: string, holder: string) => string;
    pending: (scope: string) => string;
    /** 公有領域原著的主語：原著《書名》（作者著，年份首次出版） */
    original: (title: string, author: string, year: string) => string;
  };
  /** 原創著作（沒有原著資訊、非重刊或翻譯）時「original-work」範圍的說法 */
  ownWork: string;
  scopes: Record<RightsScope, string>;
  types: Record<PublicationType, string>;
  regions: Record<RegionId, string>;
  /** 精簡合併輸出用的短語（底本／參校／版本記錄合併、欄目名合併） */
  merge: { base: string; collated: string; history: string; baseIsFirst: string; labelJoin: string; valueJoin: string };
  /** 列舉分隔 */
  list: string;
}

const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

const ZH_HANT: ColophonTerms = {
  labels: {
    publisherCatalog: '出版者編目', official: '圖書在版編目（CIP）資料', custom: '自訂編目', unconfirmedCatalog: '編目資料待確認',
    title: '書名', series: '叢書', author: '著者', publisher: '出版發行', imprint: '出版品牌', website: '網址',
    editor: '責任編輯', designer: '封面設計', layoutDesigner: '版式設計', printer: '印刷', place: '出版地', date: '出版年月',
    size: '成品尺寸', format: '開本', pages: '頁數', sheets: '印張', setSheets: '全套印張',
    words: '字數', volumeWords: '本冊字數', setWords: '全套字數', edition: '版次', printing: '印次',
    isbn: '書號', setIsbn: '全套書號', price: '定價', setPrice: '全套定價', set: '全套', pending: 'ISBN（待填）',
    agency: '編目機構', control: 'CIP 核字號', source: '來源', subjects: '主題詞', classification: '中圖分類號',
    license: '版權與授權', rightsHolder: '權利人', draft: '待核查草稿',
    originalInfo: '原版出版資訊', originalTitle: '原著書名', originalAuthor: '原著作者', originalLanguage: '原著語言', originalPublished: '原著初版',
    originalPublisher: '原出版者', originalPlace: '原出版地', originalEdition: '原著版次', baseText: '整理底本', collated: '參校版本',
    editionType: '出版類型', editionYear: '本版年份', editionHistory: '版本記錄', textualBasis: '底本與版本',
  },
  headings: {
    work: '作品著作權', originalStatus: '原著權利狀態', newMaterial: '新增原創內容著作權', typography: '版式設計版權', translation: '翻譯作品著作權',
    illustration: '插畫及攝影著作權', coverArt: '封面美術著作權', thirdParty: '第三方材料', publicDomain: '公有領域',
  },
  sentences: {
    reserved: '版權所有。除適用法律准許或現有許可授權的使用外，未經相關權利人或其獲授權代表書面許可，不得複製、發行、改編、翻譯或傳播本書的全部或部分內容。',
    reservedScoped: '本書受著作權保護的內容（公有領域內容及另有授權標示的材料除外），除適用法律准許或現有許可授權的使用外，未經相關權利人或其獲授權代表書面許可，不得複製、發行、改編、翻譯或傳播。',
    ccAll: (n) => `本書內容採用 Creative Commons ${n} 授權，另有標示的材料依其所列條款使用。`,
    ccScoped: (s, n) => `${s}採用 Creative Commons ${n} 授權；此授權不適用於本書其他部分。`,
    cc0All: '本書內容依 Creative Commons CC0 1.0 通用公眾領域貢獻聲明（CC0 1.0 Universal），在法律准許的範圍內貢獻至公有領域。另有標示的材料依其所列條款使用。',
    cc0Scoped: (s) => `${s}依 CC0 1.0 通用公眾領域貢獻聲明，在法律准許的範圍內貢獻至公有領域。`,
    pd: (subj, region) => `${subj}在${region}屬公有領域。`,
    pdNoClaim: '出版者不對公有領域原著主張著作財產權。',
    lawPhrase: '適用法律准許',
    editorialOriginality: '上述著作權僅及於本版新增且依法受保護、具有獨創性的內容（例如校勘記、註釋、導讀及整理說明），不及於原著文本。',
    inRegions: (r) => `（適用於${r}）`,
    licensed: (s, h) => `${s}經${h}授權使用。`,
    thirdParty: (s, h) => `${s}的權利由${h}保留，本書其他授權條款不適用於此部分。`,
    pending: (s) => `【待確認】${s}的權利狀態`,
    original: (t, a, y) => `原著${t ? '《' + t + '》' : ''}${a || y ? '（' + [a ? a + '著' : '', y ? y + '年首次出版' : ''].filter(Boolean).join('，') + '）' : ''}`,
  },
  ownWork: '本書正文',
  scopes: {
    'original-work': '原著', revision: '本版修訂內容', translation: '翻譯', editorial: '學術整理內容', annotation: '原創學術註釋', introduction: '原創學術導讀',
    preface: '序言及其他新增文章', illustration: '插畫及攝影作品', 'cover-art': '封面原創美術', typography: '版式設計', 'third-party': '第三方授權材料', other: '其他受保護的出版內容',
  },
  types: {
    original: '原創著作', translation: '翻譯著作', revised: '修訂版', reprint: '原著重刊', 'critical-edition': '校勘整理本',
    annotated: '學術校註本', facsimile: '影印重刊本', composite: '多來源複合權利出版物', 'open-access': '開放獲取出版物',
  },
  regions: { HK: '中國香港', CN: '中國內地', GB: '英國', US: '美國', MO: '中國澳門', TW: '中國台灣地區', EU: '歐盟', DE: '德國', FR: '法國', KR: '韓國', JP: '日本', SG: '新加坡', AU: '澳大利亞', CA: '加拿大' },
  merge: { base: '底本', collated: '參校', history: '版本記錄', baseIsFirst: '原著初版本', labelJoin: '／', valueJoin: '　' },
  list: '、',
};

const ZH_HANS: ColophonTerms = {
  labels: {
    publisherCatalog: '出版者编目', official: '图书在版编目（CIP）数据', custom: '自订编目', unconfirmedCatalog: '编目资料待确认',
    title: '书名', series: '丛书', author: '著者', publisher: '出版发行', imprint: '出版品牌', website: '网址',
    editor: '责任编辑', designer: '封面设计', layoutDesigner: '版式设计', printer: '印刷', place: '出版地', date: '出版年月',
    size: '成品尺寸', format: '开本', pages: '页数', sheets: '印张', setSheets: '全套印张',
    words: '字数', volumeWords: '本册字数', setWords: '全套字数', edition: '版次', printing: '印次',
    isbn: '书号', setIsbn: '全套书号', price: '定价', setPrice: '全套定价', set: '全套', pending: 'ISBN（待填）',
    agency: '编目机构', control: 'CIP 核字号', source: '来源', subjects: '主题词', classification: '中图分类号',
    license: '版权与授权', rightsHolder: '权利人', draft: '待核查草稿',
    originalInfo: '原版出版信息', originalTitle: '原著书名', originalAuthor: '原著作者', originalLanguage: '原著语言', originalPublished: '原著初版',
    originalPublisher: '原出版者', originalPlace: '原出版地', originalEdition: '原著版次', baseText: '整理底本', collated: '参校版本',
    editionType: '出版类型', editionYear: '本版年份', editionHistory: '版本记录', textualBasis: '底本与版本',
  },
  headings: {
    work: '作品著作权', originalStatus: '原著权利状态', newMaterial: '新增原创内容著作权', typography: '版式设计版权', translation: '翻译作品著作权',
    illustration: '插画及摄影著作权', coverArt: '封面美术著作权', thirdParty: '第三方材料', publicDomain: '公有领域',
  },
  sentences: {
    reserved: '版权所有。除适用法律允许或现有许可授权的使用外，未经相关权利人或其授权代表书面许可，不得复制、发行、改编、翻译或传播本书的全部或部分内容。',
    reservedScoped: '本书受著作权保护的内容（公有领域内容及另有授权标示的材料除外），除适用法律允许或现有许可授权的使用外，未经相关权利人或其授权代表书面许可，不得复制、发行、改编、翻译或传播。',
    ccAll: (n) => `本书内容采用知识共享 ${n} 许可协议授权，另有标示的材料依其所列条款使用。`,
    ccScoped: (s, n) => `${s}采用知识共享 ${n} 许可协议授权；此授权不适用于本书其他部分。`,
    cc0All: '本书内容依据知识共享 CC0 1.0 通用公共领域贡献声明（CC0 1.0 Universal），在法律允许的范围内贡献至公有领域。另有标示的材料依其所列条款使用。',
    cc0Scoped: (s) => `${s}依据 CC0 1.0 通用公共领域贡献声明，在法律允许的范围内贡献至公有领域。`,
    pd: (subj, region) => `${subj}在${region}属公有领域。`,
    pdNoClaim: '出版者不对公有领域原著主张著作财产权。',
    lawPhrase: '适用法律允许',
    editorialOriginality: '上述著作权仅及于本版新增且依法受保护、具有独创性的内容（例如校勘记、注释、导读及整理说明），不及于原著文本。',
    inRegions: (r) => `（适用于${r}）`,
    licensed: (s, h) => `${s}经${h}授权使用。`,
    thirdParty: (s, h) => `${s}的权利由${h}保留，本书其他授权条款不适用于此部分。`,
    pending: (s) => `【待确认】${s}的权利状态`,
    original: (t, a, y) => `原著${t ? '《' + t + '》' : ''}${a || y ? '（' + [a ? a + '著' : '', y ? y + '年首次出版' : ''].filter(Boolean).join('，') + '）' : ''}`,
  },
  ownWork: '本书正文',
  scopes: {
    'original-work': '原著', revision: '本版修订内容', translation: '翻译', editorial: '学术整理内容', annotation: '原创学术注释', introduction: '原创学术导读',
    preface: '序言及其他新增文章', illustration: '插画及摄影作品', 'cover-art': '封面原创美术', typography: '版式设计', 'third-party': '第三方授权材料', other: '其他受保护的出版内容',
  },
  types: {
    original: '原创著作', translation: '翻译著作', revised: '修订版', reprint: '原著重刊', 'critical-edition': '校勘整理本',
    annotated: '学术校注本', facsimile: '影印重刊本', composite: '多来源复合权利出版物', 'open-access': '开放获取出版物',
  },
  regions: { HK: '中国香港', CN: '中国内地', GB: '英国', US: '美国', MO: '中国澳门', TW: '中国台湾地区', EU: '欧盟', DE: '德国', FR: '法国', KR: '韩国', JP: '日本', SG: '新加坡', AU: '澳大利亚', CA: '加拿大' },
  merge: { base: '底本', collated: '参校', history: '版本记录', baseIsFirst: '原著初版本', labelJoin: '／', valueJoin: '　' },
  list: '、',
};

const EN: ColophonTerms = {
  labels: {
    publisherCatalog: "Publisher's cataloging data", official: 'Cataloging-in-Publication Data', custom: 'Cataloging data', unconfirmedCatalog: 'Cataloging data pending verification',
    title: 'Title', series: 'Series', author: 'Authors', publisher: 'Publisher', imprint: 'Imprint', website: 'Website',
    editor: 'Editor', designer: 'Cover design', layoutDesigner: 'Book design', printer: 'Printer', place: 'Place', date: 'Publication date',
    size: 'Trim size', format: 'Format', pages: 'Pages', sheets: 'Print sheets', setSheets: 'Set print sheets',
    words: 'Word count', volumeWords: 'Volume word count', setWords: 'Set word count', edition: 'Edition', printing: 'Printing',
    isbn: 'ISBN', setIsbn: 'Set ISBN', price: 'Price', setPrice: 'Set price', set: 'Set', pending: 'ISBN pending',
    agency: 'Cataloging agency', control: 'CIP control number', source: 'Source', subjects: 'Subjects', classification: 'CLC classification',
    license: 'Rights and permissions', rightsHolder: 'Rights holder', draft: 'Draft pending verification',
    originalInfo: 'Original publication', originalTitle: 'Original title', originalAuthor: 'Original author', originalLanguage: 'Original language', originalPublished: 'First published',
    originalPublisher: 'Original publisher', originalPlace: 'Place of original publication', originalEdition: 'Original edition', baseText: 'Base text', collated: 'Collated editions',
    editionType: 'Edition type', editionYear: 'Year of this edition', editionHistory: 'Edition history', textualBasis: 'Text and editions',
  },
  headings: {
    work: 'Copyright', originalStatus: 'Rights status of the original work', newMaterial: 'Copyright in newly contributed material', typography: 'Typographical arrangement',
    translation: 'Translation copyright', illustration: 'Illustrations and photographs', coverArt: 'Cover artwork', thirdParty: 'Third-party material', publicDomain: 'Public domain',
  },
  sentences: {
    reserved: 'All rights reserved. Except as permitted by applicable law or an existing licence, no part of this publication may be reproduced, distributed, adapted, translated or communicated to the public without the prior written permission of the relevant rights holder or their authorised representative.',
    reservedScoped: 'Except for public-domain content and material credited under other terms, and except as permitted by applicable law or an existing licence, no copyright-protected part of this publication may be reproduced, distributed, adapted, translated or communicated to the public without the prior written permission of the relevant rights holder or their authorised representative.',
    ccAll: (n) => `The contents of this book are licensed under a Creative Commons ${n} licence. Material credited separately is subject to the terms stated in its credit line.`,
    ccScoped: (s, n) => `${cap(s)} is licensed under a Creative Commons ${n} licence. This licence does not extend to other parts of this publication.`,
    cc0All: 'The contents of this book are dedicated to the public domain under Creative Commons CC0 1.0 Universal to the extent permitted by law. Material credited separately is subject to the terms stated in its credit line.',
    cc0Scoped: (s) => `${cap(s)} is dedicated to the public domain under Creative Commons CC0 1.0 Universal to the extent permitted by law.`,
    pd: (subj, region) => `${cap(subj)} is in the public domain in ${region}.`,
    pdNoClaim: 'The publisher claims no copyright in the public-domain original work.',
    lawPhrase: 'applicable law',
    editorialOriginality: 'This copyright extends only to protected original material newly contributed to this edition, such as textual notes, annotations, the introduction and editorial notes, and not to the text of the original work.',
    inRegions: (r) => ` (in ${r})`,
    licensed: (s, h) => `${cap(s)} is used under licence from ${h}.`,
    thirdParty: (s, h) => `${cap(s)}: rights reserved by ${h}. The licence terms of this publication do not apply to this material.`,
    pending: (s) => `[Pending] Rights status of ${s}`,
    original: (t, a, y) => `the original work${t ? ', ' + t + ',' : ''}${a ? ' by ' + a : ''}${y ? ' (first published ' + y + ')' : ''}`,
  },
  ownWork: 'the main text of this book',
  scopes: {
    'original-work': 'the original work', revision: 'the revisions in this edition', translation: 'the translation', editorial: 'the editorial preparation of the text',
    annotation: 'the original annotations', introduction: 'the original introduction', preface: 'the prefaces and other new texts', illustration: 'the illustrations and photographs',
    'cover-art': 'the original cover artwork', typography: 'the typographical arrangement', 'third-party': 'the third-party material', other: 'other protected material',
  },
  types: {
    original: 'Original work', translation: 'Translation', revised: 'Revised edition', reprint: 'Reprint edition', 'critical-edition': 'Critical edition',
    annotated: 'Annotated scholarly edition', facsimile: 'Facsimile reprint', composite: 'Composite-rights publication', 'open-access': 'Open-access publication',
  },
  regions: { HK: 'Hong Kong, China', CN: 'Mainland China', GB: 'the United Kingdom', US: 'the United States', MO: 'Macao, China', TW: 'Taiwan, China', EU: 'the European Union', DE: 'Germany', FR: 'France', KR: 'the Republic of Korea', JP: 'Japan', SG: 'Singapore', AU: 'Australia', CA: 'Canada' },
  merge: { base: 'Base text', collated: 'Collated', history: 'History', baseIsFirst: 'the first edition', labelJoin: ' / ', valueJoin: '; ' },
  list: ', ',
};

const JA: ColophonTerms = {
  labels: {
    publisherCatalog: '出版者による書誌データ', official: '出版前書誌情報（CIP）', custom: '書誌データ', unconfirmedCatalog: '書誌データ（要確認）',
    title: '書名', series: 'シリーズ', author: '著者', publisher: '発行所', imprint: 'レーベル', website: 'ウェブサイト',
    editor: '編集担当', designer: '装丁', layoutDesigner: '本文デザイン', printer: '印刷所', place: '発行地', date: '発行年月',
    size: '仕上がり寸法', format: '判型', pages: 'ページ数', sheets: '全紙換算', setSheets: '全巻全紙換算',
    words: '字数', volumeWords: '本巻字数', setWords: '全巻字数', edition: '版', printing: '刷',
    isbn: 'ISBN', setIsbn: 'セットISBN', price: '定価', setPrice: 'セット定価', set: 'セット', pending: 'ISBN（未定）',
    agency: '書誌作成機関', control: 'CIP番号', source: '出典', subjects: '件名', classification: '中国図書館分類法',
    license: '著作権・利用許諾', rightsHolder: '権利者', draft: '要確認の校正刷り',
    originalInfo: '原書情報', originalTitle: '原題', originalAuthor: '原著者', originalLanguage: '原著の言語', originalPublished: '原著初版',
    originalPublisher: '原著の発行所', originalPlace: '原著の発行地', originalEdition: '原著の版', baseText: '底本', collated: '校合本',
    editionType: '本版の種別', editionYear: '本版の発行年', editionHistory: '版歴', textualBasis: '底本・校合本',
  },
  headings: {
    work: '著作権', originalStatus: '原著の権利状態', newMaterial: '新たに加えた内容の著作権', typography: '版面デザインの権利', translation: '翻訳の著作権',
    illustration: '図版・写真の著作権', coverArt: '装画の著作権', thirdParty: '第三者の資料', publicDomain: 'パブリックドメイン',
  },
  sentences: {
    reserved: '本書の全部または一部を、適用法令または既存の利用許諾で認められる場合を除き、権利者またはその正当な代理人の書面による許諾なく、複製、頒布、翻案、翻訳または公衆送信することを禁じます。',
    reservedScoped: 'パブリックドメインの内容および別途表示された資料を除く本書の著作権で保護された内容を、適用法令または既存の利用許諾で認められる場合を除き、権利者またはその正当な代理人の書面による許諾なく、複製、頒布、翻案、翻訳または公衆送信することを禁じます。',
    ccAll: (n) => `本書の内容はクリエイティブ・コモンズ ${n} ライセンスの下で提供されています。別途表示された資料は、その表示に従います。`,
    ccScoped: (s, n) => `${s}はクリエイティブ・コモンズ ${n} ライセンスの下で提供されています。このライセンスは本書のその他の部分には適用されません。`,
    cc0All: '本書の内容は、法令で認められる範囲で、クリエイティブ・コモンズ CC0 1.0 全世界によりパブリックドメインに提供されています。別途表示された資料は、その表示に従います。',
    cc0Scoped: (s) => `${s}は、法令で認められる範囲で、CC0 1.0 全世界によりパブリックドメインに提供されています。`,
    pd: (subj, region) => `${subj}は${region}においてパブリックドメインです。`,
    pdNoClaim: '発行者はパブリックドメインの原著について著作財産権を主張しません。',
    lawPhrase: '適用法令',
    editorialOriginality: '上記の著作権は、本版で新たに加えた、法律上保護される創作的な内容（校勘注、注釈、解説、凡例など）にのみ及び、原著の本文には及びません。',
    inRegions: (r) => `（${r}）`,
    licensed: (s, h) => `${s}は${h}の許諾を得て使用しています。`,
    thirdParty: (s, h) => `${s}の権利は${h}が保有しており、本書の利用許諾条件は適用されません。`,
    pending: (s) => `【要確認】${s}の権利状態`,
    original: (t, a, y) => `原著${t ? '『' + t + '』' : ''}${a || y ? '（' + [a ? a + '著' : '', y ? y + '年初版' : ''].filter(Boolean).join('、') + '）' : ''}`,
  },
  ownWork: '本書の本文',
  scopes: {
    'original-work': '原著', revision: '本版の改訂内容', translation: '翻訳', editorial: '本文の整理', annotation: '注釈', introduction: '解説',
    preface: '序文その他の新稿', illustration: '図版・写真', 'cover-art': '装画', typography: '版面デザイン', 'third-party': '第三者の資料', other: 'その他の保護対象',
  },
  types: {
    original: '原著作', translation: '翻訳書', revised: '改訂版', reprint: '原著の復刊', 'critical-edition': '校勘整理本',
    annotated: '学術校注本', facsimile: '影印復刻版', composite: '複合権利出版物', 'open-access': 'オープンアクセス出版物',
  },
  regions: { HK: '中国香港', CN: '中国本土', GB: '英国', US: '米国', MO: '中国マカオ', TW: '中国台湾地区', EU: '欧州連合', DE: 'ドイツ', FR: 'フランス', KR: '韓国', JP: '日本', SG: 'シンガポール', AU: 'オーストラリア', CA: 'カナダ' },
  merge: { base: '底本', collated: '校合', history: '版歴', baseIsFirst: '原著初版', labelJoin: '・', valueJoin: '　' },
  list: '、',
};

const KO: ColophonTerms = {
  labels: {
    publisherCatalog: '출판사 서지 정보', official: '출판 예정 도서 목록(CIP)', custom: '서지 정보', unconfirmedCatalog: '서지 정보(확인 필요)',
    title: '도서명', series: '총서', author: '지은이', publisher: '펴낸곳', imprint: '임프린트', website: '웹사이트',
    editor: '책임편집', designer: '표지 디자인', layoutDesigner: '본문 디자인', printer: '인쇄', place: '발행지', date: '발행 연월',
    size: '완성 치수', format: '판형', pages: '쪽수', sheets: '전지 환산', setSheets: '전집 전지 환산',
    words: '글자 수', volumeWords: '권별 글자 수', setWords: '전집 글자 수', edition: '판', printing: '쇄',
    isbn: 'ISBN', setIsbn: '세트 ISBN', price: '정가', setPrice: '세트 정가', set: '세트', pending: 'ISBN(미정)',
    agency: '목록 작성 기관', control: 'CIP 제어번호', source: '출처', subjects: '주제어', classification: '중국도서관분류법',
    license: '저작권과 이용 허락', rightsHolder: '권리자', draft: '확인 전 교정본',
    originalInfo: '원서 정보', originalTitle: '원서명', originalAuthor: '원저자', originalLanguage: '원저 언어', originalPublished: '원저 초판',
    originalPublisher: '원저 출판사', originalPlace: '원저 출판지', originalEdition: '원저 판차', baseText: '저본', collated: '대교본',
    editionType: '이번 판의 유형', editionYear: '이번 판 발행 연도', editionHistory: '판 이력', textualBasis: '저본 및 판본',
  },
  headings: {
    work: '저작권', originalStatus: '원저작물의 권리 상태', newMaterial: '새로 추가된 내용의 저작권', typography: '판면 디자인 권리', translation: '번역 저작권',
    illustration: '그림·사진 저작권', coverArt: '표지 미술 저작권', thirdParty: '제3자 자료', publicDomain: '퍼블릭 도메인',
  },
  sentences: {
    reserved: '이 책의 전부 또는 일부를 관계 법령이나 기존 이용 허락에서 허용하는 경우를 제외하고, 권리자 또는 그 대리인의 서면 허락 없이 복제·배포·각색·번역하거나 공중송신할 수 없습니다.',
    reservedScoped: '퍼블릭 도메인 내용과 별도로 표시된 자료를 제외한 이 책의 저작권 보호 대상 내용을 관계 법령이나 기존 이용 허락에서 허용하는 경우를 제외하고, 권리자 또는 그 대리인의 서면 허락 없이 복제·배포·각색·번역하거나 공중송신할 수 없습니다.',
    ccAll: (n) => `이 책의 내용은 크리에이티브 커먼즈 ${n} 라이선스에 따라 이용할 수 있습니다. 별도로 표시된 자료는 해당 표시에 따릅니다.`,
    ccScoped: (s, n) => `${s}은(는) 크리에이티브 커먼즈 ${n} 라이선스에 따라 이용할 수 있으며, 이 라이선스는 이 책의 다른 부분에는 적용되지 않습니다.`,
    cc0All: '이 책의 내용은 법이 허용하는 범위에서 크리에이티브 커먼즈 CC0 1.0 보편 퍼블릭 도메인 기증에 따라 퍼블릭 도메인으로 제공됩니다. 별도로 표시된 자료는 해당 표시에 따릅니다.',
    cc0Scoped: (s) => `${s}은(는) 법이 허용하는 범위에서 CC0 1.0에 따라 퍼블릭 도메인으로 제공됩니다.`,
    pd: (subj, region) => `${subj}은(는) ${region}에서 퍼블릭 도메인입니다.`,
    pdNoClaim: '출판사는 퍼블릭 도메인인 원저작물에 대해 저작재산권을 주장하지 않습니다.',
    lawPhrase: '관계 법령',
    editorialOriginality: '위 저작권은 이번 판에 새로 추가된, 법적으로 보호되는 창작적 내용(교감기, 주석, 해제, 범례 등)에만 미치며 원저작물의 본문에는 미치지 않습니다.',
    inRegions: (r) => ` (${r})`,
    licensed: (s, h) => `${s}은(는) ${h}의 허락을 받아 사용했습니다.`,
    thirdParty: (s, h) => `${s}의 권리는 ${h}에게 있으며, 이 책의 이용 허락 조건은 적용되지 않습니다.`,
    pending: (s) => `[확인 필요] ${s}의 권리 상태`,
    original: (t, a, y) => `원저작물${t ? ' 《' + t + '》' : ''}${a || y ? '(' + [a ? a + ' 지음' : '', y ? y + '년 초판' : ''].filter(Boolean).join(', ') + ')' : ''}`,
  },
  ownWork: '이 책의 본문',
  scopes: {
    'original-work': '원저작물', revision: '이번 판의 개정 내용', translation: '번역', editorial: '본문 정리', annotation: '주석', introduction: '해제',
    preface: '서문 및 새 원고', illustration: '그림·사진', 'cover-art': '표지 미술', typography: '판면 디자인', 'third-party': '제3자 자료', other: '기타 보호 대상',
  },
  types: {
    original: '창작 저작물', translation: '번역서', revised: '개정판', reprint: '원저 재간행', 'critical-edition': '교감 정리본',
    annotated: '학술 교주본', facsimile: '영인 재간본', composite: '복합 권리 출판물', 'open-access': '오픈 액세스 출판물',
  },
  regions: { HK: '중국 홍콩', CN: '중국 본토', GB: '영국', US: '미국', MO: '중국 마카오', TW: '중국 타이완 지역', EU: '유럽연합', DE: '독일', FR: '프랑스', KR: '대한민국', JP: '일본', SG: '싱가포르', AU: '오스트레일리아', CA: '캐나다' },
  merge: { base: '저본', collated: '대교', history: '판 이력', baseIsFirst: '원저 초판본', labelJoin: ' / ', valueJoin: ', ' },
  list: ', ',
};

const DE: ColophonTerms = {
  labels: {
    publisherCatalog: 'Bibliografische Angaben des Verlags', official: 'CIP-Kurztitelaufnahme', custom: 'Bibliografische Angaben', unconfirmedCatalog: 'Bibliografische Angaben (ungeprüft)',
    title: 'Titel', series: 'Reihe', author: 'Verfasser', publisher: 'Verlag', imprint: 'Imprint', website: 'Website',
    editor: 'Lektorat', designer: 'Umschlaggestaltung', layoutDesigner: 'Satz und Gestaltung', printer: 'Druck', place: 'Verlagsort', date: 'Erscheinungsdatum',
    size: 'Endformat', format: 'Bogenformat', pages: 'Seitenzahl', sheets: 'Druckbogen', setSheets: 'Druckbogen (Gesamtwerk)',
    words: 'Umfang (Wörter)', volumeWords: 'Umfang dieses Bandes', setWords: 'Umfang des Gesamtwerks', edition: 'Ausgabe', printing: 'Auflage',
    isbn: 'ISBN', setIsbn: 'ISBN (Gesamtwerk)', price: 'Preis', setPrice: 'Preis (Gesamtwerk)', set: 'Gesamtwerk', pending: 'ISBN folgt',
    agency: 'Katalogisierungsstelle', control: 'CIP-Kontrollnummer', source: 'Quelle', subjects: 'Schlagwörter', classification: 'CLC-Klassifikation',
    license: 'Rechte und Genehmigungen', rightsHolder: 'Rechteinhaber', draft: 'Entwurf, ungeprüft',
    originalInfo: 'Angaben zur Originalausgabe', originalTitle: 'Originaltitel', originalAuthor: 'Originalautor', originalLanguage: 'Originalsprache', originalPublished: 'Erstveröffentlichung',
    originalPublisher: 'Originalverlag', originalPlace: 'Erscheinungsort der Originalausgabe', originalEdition: 'Originalausgabe', baseText: 'Textgrundlage', collated: 'Vergleichsausgaben',
    editionType: 'Art dieser Ausgabe', editionYear: 'Erscheinungsjahr dieser Ausgabe', editionHistory: 'Ausgabengeschichte', textualBasis: 'Textgrundlage und Ausgaben',
  },
  headings: {
    work: 'Urheberrecht', originalStatus: 'Rechtsstatus des Originalwerks', newMaterial: 'Urheberrecht an neu hinzugefügten Inhalten', typography: 'Typografische Gestaltung',
    translation: 'Urheberrecht an der Übersetzung', illustration: 'Abbildungen und Fotografien', coverArt: 'Umschlagbild', thirdParty: 'Material Dritter', publicDomain: 'Gemeinfrei',
  },
  sentences: {
    reserved: 'Alle Rechte vorbehalten. Soweit nicht durch geltendes Recht oder eine bestehende Lizenz gestattet, darf kein Teil dieser Publikation ohne vorherige schriftliche Genehmigung der jeweiligen Rechteinhaber oder ihrer bevollmächtigten Vertreter vervielfältigt, verbreitet, bearbeitet, übersetzt oder öffentlich zugänglich gemacht werden.',
    reservedScoped: 'Mit Ausnahme gemeinfreier Inhalte und gesondert gekennzeichneter Materialien darf kein urheberrechtlich geschützter Teil dieser Publikation, soweit nicht durch geltendes Recht oder eine bestehende Lizenz gestattet, ohne vorherige schriftliche Genehmigung der jeweiligen Rechteinhaber oder ihrer bevollmächtigten Vertreter vervielfältigt, verbreitet, bearbeitet, übersetzt oder öffentlich zugänglich gemacht werden.',
    ccAll: (n) => `Der Inhalt dieses Buches steht unter einer Creative-Commons-Lizenz ${n}. Gesondert gekennzeichnete Materialien unterliegen den dort angegebenen Bedingungen.`,
    ccScoped: (s, n) => `Creative-Commons-Lizenz ${n}: ${s}. Diese Lizenz erstreckt sich nicht auf andere Teile dieser Publikation.`,
    cc0All: 'Der Inhalt dieses Buches wird, soweit gesetzlich zulässig, gemäß Creative Commons CC0 1.0 Universell gemeinfrei zur Verfügung gestellt. Gesondert gekennzeichnete Materialien unterliegen den dort angegebenen Bedingungen.',
    cc0Scoped: (s) => `Gemeinfrei gemäß CC0 1.0 Universell, soweit gesetzlich zulässig: ${s}.`,
    pd: (subj, region) => `${cap(subj)} ist gemeinfrei (${region}).`,
    pdNoClaim: 'Der Verlag beansprucht keine Urheberrechte am gemeinfreien Originalwerk.',
    lawPhrase: 'geltendes Recht',
    editorialOriginality: 'Dieses Urheberrecht erstreckt sich nur auf die in dieser Ausgabe neu hinzugefügten, rechtlich geschützten eigenschöpferischen Inhalte wie textkritische Anmerkungen, Kommentare, Einleitung und editorische Hinweise, nicht auf den Text des Originalwerks.',
    inRegions: (r) => ` (in ${r})`,
    licensed: (s, h) => `Mit Genehmigung von ${h}: ${s}.`,
    thirdParty: (s, h) => `${cap(s)}: Rechte vorbehalten von ${h}. Die Lizenzbedingungen dieser Publikation gelten hierfür nicht.`,
    pending: (s) => `[Zu prüfen] Rechtsstatus: ${s}`,
    original: (t, a, y) => `das Originalwerk${t ? ' „' + t + '“' : ''}${a ? ' von ' + a : ''}${y ? ' (Erstveröffentlichung ' + y + ')' : ''}`,
  },
  ownWork: 'der Haupttext dieses Buches',
  scopes: {
    'original-work': 'das Originalwerk', revision: 'die Überarbeitungen dieser Ausgabe', translation: 'die Übersetzung', editorial: 'die Textredaktion', annotation: 'die Anmerkungen',
    introduction: 'die Einführung', preface: 'Vorworte und weitere neue Texte', illustration: 'Abbildungen und Fotografien', 'cover-art': 'das Umschlagbild',
    typography: 'die typografische Gestaltung', 'third-party': 'Material Dritter', other: 'sonstige geschützte Inhalte',
  },
  types: {
    original: 'Originalwerk', translation: 'Übersetzung', revised: 'Überarbeitete Ausgabe', reprint: 'Neuausgabe', 'critical-edition': 'Kritische Ausgabe',
    annotated: 'Kommentierte wissenschaftliche Ausgabe', facsimile: 'Faksimile-Nachdruck', composite: 'Publikation mit zusammengesetzten Rechten', 'open-access': 'Open-Access-Publikation',
  },
  regions: { HK: 'Hongkong (China)', CN: 'Festlandchina', GB: 'Vereinigtes Königreich', US: 'Vereinigte Staaten', MO: 'Macau (China)', TW: 'Taiwan (China)', EU: 'Europäische Union', DE: 'Deutschland', FR: 'Frankreich', KR: 'Republik Korea', JP: 'Japan', SG: 'Singapur', AU: 'Australien', CA: 'Kanada' },
  merge: { base: 'Textgrundlage', collated: 'Verglichen', history: 'Ausgaben', baseIsFirst: 'die Erstausgabe', labelJoin: ' / ', valueJoin: '; ' },
  list: ', ',
};

const FR: ColophonTerms = {
  labels: {
    publisherCatalog: 'Données de catalogage de l’éditeur', official: 'Catalogage avant publication (CIP)', custom: 'Données de catalogage', unconfirmedCatalog: 'Données de catalogage à vérifier',
    title: 'Titre', series: 'Collection', author: 'Auteur', publisher: 'Éditeur', imprint: 'Marque éditoriale', website: 'Site web',
    editor: 'Suivi éditorial', designer: 'Couverture', layoutDesigner: 'Mise en page', printer: 'Imprimeur', place: 'Lieu de publication', date: 'Date de publication',
    size: 'Format fini', format: 'Format', pages: 'Nombre de pages', sheets: 'Feuilles d’impression', setSheets: 'Feuilles d’impression (ensemble)',
    words: 'Nombre de mots', volumeWords: 'Nombre de mots (volume)', setWords: 'Nombre de mots (ensemble)', edition: 'Édition', printing: 'Tirage',
    isbn: 'ISBN', setIsbn: 'ISBN de l’ensemble', price: 'Prix', setPrice: 'Prix de l’ensemble', set: 'Ensemble', pending: 'ISBN en attente',
    agency: 'Organisme de catalogage', control: 'Numéro de contrôle CIP', source: 'Source', subjects: 'Sujets', classification: 'Classification CLC',
    license: 'Droits et autorisations', rightsHolder: 'Titulaire des droits', draft: 'Épreuve à vérifier',
    originalInfo: 'Publication originale', originalTitle: 'Titre original', originalAuthor: 'Auteur de l’œuvre originale', originalLanguage: 'Langue originale', originalPublished: 'Première publication',
    originalPublisher: 'Éditeur original', originalPlace: 'Lieu de publication original', originalEdition: 'Édition originale', baseText: 'Texte de base', collated: 'Éditions collationnées',
    editionType: 'Type de la présente édition', editionYear: 'Année de la présente édition', editionHistory: 'Historique des éditions', textualBasis: 'Texte et éditions',
  },
  headings: {
    work: 'Droit d’auteur', originalStatus: 'Statut juridique de l’œuvre originale', newMaterial: 'Droit d’auteur sur les contenus nouveaux', typography: 'Présentation typographique',
    translation: 'Droit d’auteur de la traduction', illustration: 'Illustrations et photographies', coverArt: 'Illustration de couverture', thirdParty: 'Éléments de tiers', publicDomain: 'Domaine public',
  },
  sentences: {
    reserved: 'Tous droits réservés. Sauf dans les cas autorisés par la loi applicable ou par une licence existante, aucune partie de cette publication ne peut être reproduite, distribuée, adaptée, traduite ou communiquée au public sans l’autorisation écrite préalable des titulaires de droits concernés ou de leurs représentants autorisés.',
    reservedScoped: 'À l’exception des contenus relevant du domaine public et des éléments faisant l’objet d’une mention distincte, et sauf dans les cas autorisés par la loi applicable ou par une licence existante, aucune partie protégée de cette publication ne peut être reproduite, distribuée, adaptée, traduite ou communiquée au public sans l’autorisation écrite préalable des titulaires de droits concernés ou de leurs représentants autorisés.',
    ccAll: (n) => `Le contenu de ce livre est mis à disposition selon les termes de la licence Creative Commons ${n}. Les éléments faisant l’objet d’une mention distincte sont soumis aux conditions qui y sont indiquées.`,
    ccScoped: (s, n) => `Licence Creative Commons ${n} : ${s}. Cette licence ne s’étend pas aux autres parties de cette publication.`,
    cc0All: 'Le contenu de ce livre est versé dans le domaine public au titre de Creative Commons CC0 1.0 Universel, dans la mesure permise par la loi. Les éléments faisant l’objet d’une mention distincte sont soumis aux conditions qui y sont indiquées.',
    cc0Scoped: (s) => `Domaine public (CC0 1.0 Universel, dans la mesure permise par la loi) : ${s}.`,
    pd: (subj, region) => `Domaine public (${region}) : ${subj}.`,
    pdNoClaim: 'L’éditeur ne revendique aucun droit d’auteur sur l’œuvre originale relevant du domaine public.',
    lawPhrase: 'la loi applicable',
    editorialOriginality: 'Ce droit d’auteur ne porte que sur les contenus originaux protégés ajoutés dans la présente édition, tels que l’apparat critique, les notes, l’introduction et les notes éditoriales, et non sur le texte de l’œuvre originale.',
    inRegions: (r) => ` (${r})`,
    licensed: (s, h) => `Reproduit avec l’autorisation de ${h} : ${s}.`,
    thirdParty: (s, h) => `${cap(s)} : droits réservés par ${h}. Les conditions de licence de cette publication ne s’y appliquent pas.`,
    pending: (s) => `[À vérifier] Statut juridique : ${s}`,
    original: (t, a, y) => `l’œuvre originale${t ? ', « ' + t + ' »' : ''}${a ? ', de ' + a : ''}${y ? ' (première publication ' + y + ')' : ''}`,
  },
  ownWork: 'le texte principal du présent ouvrage',
  scopes: {
    'original-work': 'l’œuvre originale', revision: 'les révisions de la présente édition', translation: 'la traduction', editorial: 'l’établissement du texte', annotation: 'les notes originales',
    introduction: 'la présentation originale', preface: 'les préfaces et autres textes nouveaux', illustration: 'les illustrations et photographies', 'cover-art': 'l’illustration de couverture originale',
    typography: 'la présentation typographique', 'third-party': 'les éléments de tiers', other: 'les autres contenus protégés',
  },
  types: {
    original: 'Œuvre originale', translation: 'Traduction', revised: 'Édition révisée', reprint: 'Réédition', 'critical-edition': 'Édition critique',
    annotated: 'Édition savante annotée', facsimile: 'Réimpression en fac-similé', composite: 'Publication à droits composites', 'open-access': 'Publication en libre accès',
  },
  regions: { HK: 'Hong Kong (Chine)', CN: 'Chine continentale', GB: 'Royaume-Uni', US: 'États-Unis', MO: 'Macao (Chine)', TW: 'Taïwan (Chine)', EU: 'Union européenne', DE: 'Allemagne', FR: 'France', KR: 'République de Corée', JP: 'Japon', SG: 'Singapour', AU: 'Australie', CA: 'Canada' },
  merge: { base: 'Texte de base', collated: 'Collation', history: 'Éditions', baseIsFirst: 'l’édition originale', labelJoin: ' / ', valueJoin: ' ; ' },
  list: ', ',
};

const CORE: Record<CoreLanguage, ColophonTerms> = { 'zh-Hant': ZH_HANT, 'zh-Hans': ZH_HANS, en: EN, ja: JA, ko: KO, de: DE, fr: FR };

type BasicLabels = Pick<ColophonTerms['labels'], 'title' | 'author' | 'publisher' | 'place' | 'date' | 'edition' | 'printing' | 'pages' | 'price' | 'license' | 'rightsHolder' | 'series' | 'website'>;
/** 第二批語言（實驗性）：基本欄目名；其餘用英文代替。 */
const EXTENDED_LABELS: Record<string, BasicLabels & { publicDomain: string }> = {
  es: { title: 'Título', author: 'Autor', publisher: 'Editorial', place: 'Lugar de publicación', date: 'Fecha de publicación', edition: 'Edición', printing: 'Impresión', pages: 'Páginas', price: 'Precio', license: 'Derechos y permisos', rightsHolder: 'Titular de los derechos', series: 'Colección', website: 'Sitio web', publicDomain: 'Dominio público' },
  pt: { title: 'Título', author: 'Autor', publisher: 'Editora', place: 'Local de publicação', date: 'Data de publicação', edition: 'Edição', printing: 'Impressão', pages: 'Páginas', price: 'Preço', license: 'Direitos e permissões', rightsHolder: 'Titular dos direitos', series: 'Coleção', website: 'Site', publicDomain: 'Domínio público' },
  it: { title: 'Titolo', author: 'Autore', publisher: 'Editore', place: 'Luogo di pubblicazione', date: 'Data di pubblicazione', edition: 'Edizione', printing: 'Ristampa', pages: 'Pagine', price: 'Prezzo', license: 'Diritti e autorizzazioni', rightsHolder: 'Titolare dei diritti', series: 'Collana', website: 'Sito web', publicDomain: 'Pubblico dominio' },
  ru: { title: 'Название', author: 'Автор', publisher: 'Издательство', place: 'Место издания', date: 'Дата издания', edition: 'Издание', printing: 'Тираж', pages: 'Страниц', price: 'Цена', license: 'Права и разрешения', rightsHolder: 'Правообладатель', series: 'Серия', website: 'Сайт', publicDomain: 'Общественное достояние' },
  ar: { title: 'العنوان', author: 'المؤلف', publisher: 'الناشر', place: 'مكان النشر', date: 'تاريخ النشر', edition: 'الطبعة', printing: 'الطبعة المطبوعة', pages: 'عدد الصفحات', price: 'السعر', license: 'الحقوق والأذونات', rightsHolder: 'صاحب الحقوق', series: 'السلسلة', website: 'الموقع الإلكتروني', publicDomain: 'الملك العام' },
  fa: { title: 'عنوان', author: 'نویسنده', publisher: 'ناشر', place: 'محل نشر', date: 'تاریخ نشر', edition: 'ویرایش', printing: 'نوبت چاپ', pages: 'تعداد صفحات', price: 'قیمت', license: 'حقوق و مجوزها', rightsHolder: 'دارنده حقوق', series: 'مجموعه', website: 'وب‌سایت', publicDomain: 'مالکیت عمومی' },
  he: { title: 'כותר', author: 'מחבר', publisher: 'הוצאה לאור', place: 'מקום ההוצאה', date: 'תאריך ההוצאה', edition: 'מהדורה', printing: 'הדפסה', pages: 'עמודים', price: 'מחיר', license: 'זכויות והרשאות', rightsHolder: 'בעל הזכויות', series: 'סדרה', website: 'אתר', publicDomain: 'נחלת הכלל' },
  tr: { title: 'Başlık', author: 'Yazar', publisher: 'Yayınevi', place: 'Yayın yeri', date: 'Yayın tarihi', edition: 'Baskı', printing: 'Basım', pages: 'Sayfa', price: 'Fiyat', license: 'Haklar ve izinler', rightsHolder: 'Hak sahibi', series: 'Dizi', website: 'Web sitesi', publicDomain: 'Kamu malı' },
  vi: { title: 'Nhan đề', author: 'Tác giả', publisher: 'Nhà xuất bản', place: 'Nơi xuất bản', date: 'Ngày xuất bản', edition: 'Lần xuất bản', printing: 'Lần in', pages: 'Số trang', price: 'Giá', license: 'Bản quyền và cấp phép', rightsHolder: 'Chủ sở hữu quyền', series: 'Tủ sách', website: 'Trang web', publicDomain: 'Phạm vi công cộng' },
  th: { title: 'ชื่อเรื่อง', author: 'ผู้แต่ง', publisher: 'สำนักพิมพ์', place: 'สถานที่พิมพ์', date: 'วันที่พิมพ์', edition: 'ฉบับพิมพ์', printing: 'พิมพ์ครั้งที่', pages: 'จำนวนหน้า', price: 'ราคา', license: 'ลิขสิทธิ์และการอนุญาต', rightsHolder: 'ผู้ถือสิทธิ์', series: 'ชุด', website: 'เว็บไซต์', publicDomain: 'สาธารณสมบัติ' },
  id: { title: 'Judul', author: 'Penulis', publisher: 'Penerbit', place: 'Tempat terbit', date: 'Tanggal terbit', edition: 'Edisi', printing: 'Cetakan', pages: 'Halaman', price: 'Harga', license: 'Hak dan izin', rightsHolder: 'Pemegang hak', series: 'Seri', website: 'Situs web', publicDomain: 'Domain publik' },
  ms: { title: 'Judul', author: 'Pengarang', publisher: 'Penerbit', place: 'Tempat terbit', date: 'Tarikh terbit', edition: 'Edisi', printing: 'Cetakan', pages: 'Halaman', price: 'Harga', license: 'Hak dan kebenaran', rightsHolder: 'Pemegang hak', series: 'Siri', website: 'Laman web', publicDomain: 'Domain awam' },
  hi: { title: 'शीर्षक', author: 'लेखक', publisher: 'प्रकाशक', place: 'प्रकाशन स्थान', date: 'प्रकाशन तिथि', edition: 'संस्करण', printing: 'मुद्रण', pages: 'पृष्ठ', price: 'मूल्य', license: 'अधिकार और अनुमतियाँ', rightsHolder: 'अधिकार धारक', series: 'श्रृंखला', website: 'वेबसाइट', publicDomain: 'सार्वजनिक डोमेन' },
};

export const isCoreColophonLanguage = (lang: LanguageTag): lang is CoreLanguage => (CORE_LANGUAGES as readonly string[]).includes(lang);

/** 某語言的版權頁詞典；第二批語言以英文補齊（missing 列出用英文代替的欄目）。 */
export function colophonTerms(lang: LanguageTag): ColophonTerms & { missing: string[] } {
  if (isCoreColophonLanguage(lang)) return { ...CORE[lang], missing: [] };
  const own = EXTENDED_LABELS[lang];
  if (!own) return { ...EN, missing: ['*'] };
  const { publicDomain, ...labels } = own;
  return {
    ...EN,
    labels: { ...EN.labels, ...labels },
    headings: { ...EN.headings, publicDomain },
    list: EN.list,
    missing: Object.keys(EN.labels).filter((k) => !(k in labels)).concat(['headings', 'sentences', 'scopes', 'types', 'regions']),
  };
}

/** 法域名稱（JURISDICTIONS 的 ID）或自由文字。 */
export const regionName = (terms: ColophonTerms, region: string) => (REGION_IDS as readonly string[]).includes(region) ? terms.regions[region as RegionId] : region.trim();

/** 出版類型樣式：控制資訊排序與層級，不確認任何權利狀態；與司法管轄區模板互相獨立。 */
export const COLOPHON_TYPE_TEMPLATES = [
  { id: 'monograph', label: '標準學術專著', original: false },
  { id: 'edited', label: '多作者編著', original: false },
  { id: 'proceedings', label: '主編論文集', original: false },
  { id: 'translation', label: '翻譯著作', original: true },
  { id: 'classic-reprint', label: '學術經典重刊', original: true },
  { id: 'critical-edition', label: '文獻校勘整理本', original: true },
  { id: 'annotated', label: '學術校註本', original: true },
  { id: 'revised', label: '修訂增補版', original: true },
  { id: 'open-access', label: '開放獲取著作', original: false },
  { id: 'multilingual', label: '多語言出版物', original: false },
  { id: 'multivolume', label: '多卷本及套書', original: false },
] as const;
export type ColophonTypeTemplate = (typeof COLOPHON_TYPE_TEMPLATES)[number]['id'];
