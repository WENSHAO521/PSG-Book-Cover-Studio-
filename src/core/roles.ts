import { CORE_LANGUAGES, type CoreLanguage, type LanguageTag } from './languages';

/**
 * 出版貢獻者角色登錄（Contributor Role Registry）。
 * 業務邏輯只認穩定的內部 ID（不依語言），顯示文字一律從各語言詞典取得。
 * ONIX 對應已逐一核對 EDItEUR ONIX Code List 17（Issue 75，https://ns.editeur.org/onix/en/17）；
 * 沒有精確對應的角色 onix 留空，書目輸出時不收錄，不虛構代碼。
 * EPUB 角色用 MARC Relator 代碼（https://id.loc.gov/vocabulary/relators）。
 * 這是圖書出版角色，不是期刊的 CRediT 作者貢獻分類。
 */

export type RoleCategory = 'authorship' | 'editorial' | 'translation' | 'supplementary' | 'production';

export const ROLE_CATEGORIES: { id: RoleCategory; label: string }[] = [
  { id: 'authorship', label: '著作' },
  { id: 'editorial', label: '編輯與文獻整理' },
  { id: 'translation', label: '翻譯' },
  { id: 'supplementary', label: '學術增補' },
  { id: 'production', label: '出版製作' },
];

export const ROLE_IDS = [
  // 著作
  'author', 'original-author', 'co-author', 'compiler-author', 'adapter', 'reviser', 'corporate-author', 'writer', 'writer-author',
  // 編輯與文獻整理
  'editor', 'chief-editor', 'deputy-editor', 'executive-editor', 'compiler', 'selector', 'series-editor',
  'collator', 'textual-critic', 'punctuator', 'annotating-editor', 'annotator', 'reviewer', 'supervisor', 'academic-advisor',
  'editorial-editor', 'anthologist', 'emender', 'glossator', 'fragment-collector', 'critical-annotator', 're-reviser', 'enlarger',
  'supplementary-annotator', 'proof-reviewer', 'scholarly-reviewer',
  // 翻譯
  'translator', 'co-translator', 'translator-editor', 'translator-annotator', 'translation-reviser', 'chief-translator',
  // 學術增補
  'introduction', 'foreword', 'preface', 'afterword', 'commentary', 'supplement', 'indexer', 'textual-researcher', 'interpreter', 'postscript',
  // 出版製作
  'responsible-editor', 'copy-editor', 'art-editor', 'cover-designer', 'layout-designer', 'illustrator', 'photographer',
] as const;

export type RoleId = (typeof ROLE_IDS)[number];

/** 中日韓：署名動詞（王亞南 著）、欄目名詞（著者）。 */
type CjkTerm = [verb: string, noun: string];
/**
 * 西文：core 署名片語（Edited、Texte établi；空字串＝只寫姓名）、noun 欄目名詞、
 * kind 片語種類（v 分詞可合併「Edited and introduced by」，n 名詞「Foreword by」）、by 介系詞（不填用語言預設；'' 不加；':' 用冒號）。
 */
type LatinTerm = [core: string, noun: string, kind: 'v' | 'n', by?: string];
type Term = CjkTerm | LatinTerm;

export interface RoleDef {
  id: RoleId;
  category: RoleCategory;
  /** 學術貢獻者（出版製作人員不進入學術引用責任者） */
  academic: boolean;
  /** 署名排序權重：越小越前 */
  rank: number;
  /** ONIX List 17 代碼（可多個，依序輸出）；沒有精確對應時為空 */
  onix: string[];
  /** MARC relator（EPUB role refinement） */
  marc: string;
  /** EPUB 用 dc:creator（主要創作者）還是 dc:contributor */
  creator: boolean;
  /** 預設在書脊顯示 */
  spine: boolean;
  /** 預設在封面、扉頁顯示 */
  front: boolean;
}

const R = (id: RoleId, category: RoleCategory, rank: number, onix: string[], marc: string, o: Partial<Pick<RoleDef, 'creator' | 'spine' | 'front'>> = {}): RoleDef => ({
  id, category, academic: category !== 'production', rank, onix, marc,
  creator: o.creator ?? category === 'authorship',
  spine: o.spine ?? category === 'authorship',
  front: o.front ?? category !== 'production',
});

export const ROLES: Record<RoleId, RoleDef> = {
  author: R('author', 'authorship', 0, ['A01'], 'aut'),
  'original-author': R('original-author', 'authorship', 0, ['A01'], 'aut'),
  'co-author': R('co-author', 'authorship', 1, ['A01'], 'aut'),
  'compiler-author': R('compiler-author', 'authorship', 1, ['A01'], 'aut'),
  adapter: R('adapter', 'authorship', 3, ['B05'], 'adp', { creator: false, spine: false }),
  reviser: R('reviser', 'authorship', 3, ['B02'], 'edt', { creator: false, spine: false }),
  'corporate-author': R('corporate-author', 'authorship', 0, ['A01'], 'aut'),
  writer: R('writer', 'authorship', 0, ['A01'], 'aut'),
  'writer-author': R('writer-author', 'authorship', 0, ['A01'], 'aut'),
  editor: R('editor', 'editorial', 2, ['B01'], 'edt', { creator: true, spine: true }),
  'chief-editor': R('chief-editor', 'editorial', 2, ['B11'], 'edt', { creator: true, spine: true }),
  'deputy-editor': R('deputy-editor', 'editorial', 4, ['B19'], 'edt'),
  'executive-editor': R('executive-editor', 'editorial', 4, ['B16'], 'edt'),
  compiler: R('compiler', 'editorial', 2, ['C01'], 'com', { creator: true, spine: true }),
  selector: R('selector', 'editorial', 3, ['C02'], 'com'),
  'series-editor': R('series-editor', 'editorial', 6, ['B09'], 'edt', { front: false }),
  collator: R('collator', 'editorial', 5, ['B18'], 'edt'),
  'textual-critic': R('textual-critic', 'editorial', 5, ['B24'], 'edt'),
  punctuator: R('punctuator', 'editorial', 5, ['B24'], 'edt'),
  'annotating-editor': R('annotating-editor', 'editorial', 5, ['B24', 'A20'], 'edt'),
  annotator: R('annotator', 'editorial', 5, ['A20'], 'ann'),
  reviewer: R('reviewer', 'editorial', 7, [], 'rev', { front: false }),
  supervisor: R('supervisor', 'editorial', 6, ['B20'], 'csl'),
  'academic-advisor': R('academic-advisor', 'editorial', 8, [], 'csl', { front: false }),
  'editorial-editor': R('editorial-editor', 'editorial', 3, ['B01'], 'edt', { spine: true }),
  anthologist: R('anthologist', 'editorial', 3, ['C02'], 'com', { spine: true }),
  emender: R('emender', 'editorial', 5, ['B24'], 'edt'),
  glossator: R('glossator', 'editorial', 5, ['A20'], 'ann'),
  'fragment-collector': R('fragment-collector', 'editorial', 5, ['C01'], 'com'),
  'critical-annotator': R('critical-annotator', 'editorial', 5, ['A21', 'A20'], 'cwt'),
  're-reviser': R('re-reviser', 'editorial', 5, ['B02'], 'edt'),
  enlarger: R('enlarger', 'editorial', 3, ['B02'], 'edt'),
  'supplementary-annotator': R('supplementary-annotator', 'editorial', 5, ['A20'], 'ann'),
  'proof-reviewer': R('proof-reviewer', 'editorial', 6, [], 'rev'),
  'scholarly-reviewer': R('scholarly-reviewer', 'editorial', 6, [], 'rev'),
  translator: R('translator', 'translation', 4, ['B06'], 'trl'),
  'co-translator': R('co-translator', 'translation', 4, ['B06'], 'trl'),
  'translator-editor': R('translator-editor', 'translation', 4, ['B10'], 'trl'),
  'translator-annotator': R('translator-annotator', 'translation', 4, ['B08'], 'trl'),
  'translation-reviser': R('translation-reviser', 'translation', 5, ['B32'], 'trl'),
  'chief-translator': R('chief-translator', 'translation', 4, ['B06'], 'trl'),
  introduction: R('introduction', 'supplementary', 6, ['A24'], 'win'),
  foreword: R('foreword', 'supplementary', 6, ['A23'], 'aui'),
  preface: R('preface', 'supplementary', 6, ['A15'], 'wpr'),
  afterword: R('afterword', 'supplementary', 7, ['A19'], 'aft', { front: false }),
  commentary: R('commentary', 'supplementary', 6, ['A21'], 'cwt'),
  supplement: R('supplement', 'supplementary', 7, ['A18'], 'ctb', { front: false }),
  indexer: R('indexer', 'supplementary', 8, ['A34'], 'ctb', { front: false }),
  'textual-researcher': R('textual-researcher', 'supplementary', 7, [], 'res', { front: false }),
  interpreter: R('interpreter', 'supplementary', 6, ['A21'], 'cwt'),
  postscript: R('postscript', 'supplementary', 7, ['A19'], 'aft', { front: false }),
  'responsible-editor': R('responsible-editor', 'production', 9, [], 'edt'),
  'copy-editor': R('copy-editor', 'production', 9, [], 'pfr'),
  'art-editor': R('art-editor', 'production', 9, [], 'bkd'),
  'cover-designer': R('cover-designer', 'production', 9, ['A36'], 'cov'),
  'layout-designer': R('layout-designer', 'production', 9, ['A11'], 'bkd'),
  illustrator: R('illustrator', 'production', 8, ['A12'], 'ill'),
  photographer: R('photographer', 'production', 8, ['A13'], 'pht'),
};

/** 已核對存在於 ONIX List 17（Issue 75）的代碼；自訂角色只能選這裡的代碼。 */
export const ONIX_LIST_17 = new Set([
  'A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09', 'A10', 'A11', 'A12', 'A13', 'A14', 'A15', 'A16', 'A17', 'A18', 'A19', 'A20',
  'A21', 'A22', 'A23', 'A24', 'A25', 'A26', 'A27', 'A28', 'A29', 'A30', 'A31', 'A32', 'A33', 'A34', 'A35', 'A36', 'A37', 'A38', 'A39', 'A40',
  'A41', 'A42', 'A43', 'A44', 'A45', 'A46', 'A47', 'A48', 'A49', 'A50', 'A51', 'A52', 'A56', 'A99',
  'B01', 'B02', 'B03', 'B04', 'B05', 'B06', 'B07', 'B08', 'B09', 'B10', 'B11', 'B12', 'B13', 'B14', 'B15', 'B16', 'B17', 'B18', 'B19', 'B20',
  'B21', 'B22', 'B23', 'B24', 'B25', 'B26', 'B27', 'B28', 'B29', 'B30', 'B31', 'B32', 'B33', 'B34', 'B35', 'B36', 'B99',
  'C01', 'C02', 'C03', 'C04', 'C99', 'D01', 'D02', 'D03', 'D04', 'D99',
  'E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'E07', 'E08', 'E09', 'E10', 'E11', 'E99', 'F01', 'F02', 'F99',
  'Z01', 'Z02', 'Z03', 'Z04', 'Z05', 'Z06', 'Z98', 'Z99',
]);

// ---------- 詞典 ----------

const ZH_HANT: Record<RoleId, CjkTerm> = {
  author: ['著', '著者'], 'original-author': ['著', '原著作者'], 'co-author': ['合著', '共同作者'], 'compiler-author': ['編著', '編著者'],
  adapter: ['改編', '改編者'], reviser: ['修訂', '修訂者'], 'corporate-author': ['著', '機構作者'],
  editor: ['編', '編者'], 'chief-editor': ['主編', '主編'], 'deputy-editor': ['副主編', '副主編'], 'executive-editor': ['執行主編', '執行主編'],
  compiler: ['編纂', '編纂者'], selector: ['編選', '編選者'], 'series-editor': ['叢書主編', '叢書主編'], collator: ['整理', '整理者'],
  'textual-critic': ['校勘', '校勘者'], punctuator: ['點校', '點校者'], 'annotating-editor': ['校註', '校註者'], annotator: ['注釋', '注釋者'],
  reviewer: ['審校', '審校者'], supervisor: ['監修', '監修者'], 'academic-advisor': ['學術顧問', '學術顧問'],
  translator: ['譯', '譯者'], 'co-translator': ['合譯', '合譯者'], 'translator-editor': ['編譯', '編譯者'], 'translator-annotator': ['譯註', '譯註者'], 'translation-reviser': ['審譯', '審譯者'],
  introduction: ['導讀', '導讀作者'], foreword: ['序', '序言作者'], preface: ['前言', '前言作者'], afterword: ['後記', '後記作者'],
  commentary: ['評', '評論作者'], supplement: ['補編', '補編作者'], indexer: ['索引', '索引編製者'], 'textual-researcher': ['考證', '文獻考證者'],
  'responsible-editor': ['責任編輯', '責任編輯'], 'copy-editor': ['文字編輯', '文字編輯'], 'art-editor': ['美術編輯', '美術編輯'],
  'cover-designer': ['封面設計', '封面設計'], 'layout-designer': ['版式設計', '版式設計'], illustrator: ['繪', '插畫作者'], photographer: ['攝影', '攝影者'],
  writer: ['撰', '撰者'], 'writer-author': ['撰著', '撰著者'],
  'editorial-editor': ['編輯', '編輯者'], anthologist: ['選編', '選編者'], emender: ['校訂', '校訂者'], glossator: ['箋注', '箋注者'],
  'fragment-collector': ['輯佚', '輯佚者'], 'critical-annotator': ['評注', '評注者'], 're-reviser': ['重訂', '重訂者'], enlarger: ['增訂', '增訂者'],
  'supplementary-annotator': ['補注', '補注者'], 'proof-reviewer': ['校閱', '校閱者'], 'scholarly-reviewer': ['審訂', '審訂者'],
  'chief-translator': ['主譯', '主譯者'], interpreter: ['解讀', '解讀作者'], postscript: ['跋', '跋文作者'],
};

const ZH_HANS: Record<RoleId, CjkTerm> = {
  author: ['著', '著者'], 'original-author': ['著', '原著作者'], 'co-author': ['合著', '共同作者'], 'compiler-author': ['编著', '编著者'],
  adapter: ['改编', '改编者'], reviser: ['修订', '修订者'], 'corporate-author': ['著', '机构作者'],
  editor: ['编', '编者'], 'chief-editor': ['主编', '主编'], 'deputy-editor': ['副主编', '副主编'], 'executive-editor': ['执行主编', '执行主编'],
  compiler: ['编纂', '编纂者'], selector: ['编选', '编选者'], 'series-editor': ['丛书主编', '丛书主编'], collator: ['整理', '整理者'],
  'textual-critic': ['校勘', '校勘者'], punctuator: ['点校', '点校者'], 'annotating-editor': ['校注', '校注者'], annotator: ['注释', '注释者'],
  reviewer: ['审校', '审校者'], supervisor: ['监修', '监修者'], 'academic-advisor': ['学术顾问', '学术顾问'],
  translator: ['译', '译者'], 'co-translator': ['合译', '合译者'], 'translator-editor': ['编译', '编译者'], 'translator-annotator': ['译注', '译注者'], 'translation-reviser': ['审译', '审译者'],
  introduction: ['导读', '导读作者'], foreword: ['序', '序言作者'], preface: ['前言', '前言作者'], afterword: ['后记', '后记作者'],
  commentary: ['评', '评论作者'], supplement: ['补编', '补编作者'], indexer: ['索引', '索引编制者'], 'textual-researcher': ['考证', '文献考证者'],
  'responsible-editor': ['责任编辑', '责任编辑'], 'copy-editor': ['文字编辑', '文字编辑'], 'art-editor': ['美术编辑', '美术编辑'],
  'cover-designer': ['封面设计', '封面设计'], 'layout-designer': ['版式设计', '版式设计'], illustrator: ['绘', '插画作者'], photographer: ['摄影', '摄影者'],
  writer: ['撰', '撰者'], 'writer-author': ['撰著', '撰著者'],
  'editorial-editor': ['编辑', '编辑者'], anthologist: ['选编', '选编者'], emender: ['校订', '校订者'], glossator: ['笺注', '笺注者'],
  'fragment-collector': ['辑佚', '辑佚者'], 'critical-annotator': ['评注', '评注者'], 're-reviser': ['重订', '重订者'], enlarger: ['增订', '增订者'],
  'supplementary-annotator': ['补注', '补注者'], 'proof-reviewer': ['校阅', '校阅者'], 'scholarly-reviewer': ['审订', '审订者'],
  'chief-translator': ['主译', '主译者'], interpreter: ['解读', '解读作者'], postscript: ['跋', '跋文作者'],
};

const JA: Record<RoleId, CjkTerm> = {
  author: ['著', '著者'], 'original-author': ['著', '原著者'], 'co-author': ['共著', '共著者'], 'compiler-author': ['編著', '編著者'],
  adapter: ['翻案', '翻案者'], reviser: ['改訂', '改訂者'], 'corporate-author': ['著', '団体著者'],
  editor: ['編', '編者'], 'chief-editor': ['編集代表', '編集代表'], 'deputy-editor': ['副編集代表', '副編集代表'], 'executive-editor': ['編集主幹', '編集主幹'],
  compiler: ['編纂', '編纂者'], selector: ['選', '選者'], 'series-editor': ['シリーズ編集', 'シリーズ編集'], collator: ['整理', '整理者'],
  'textual-critic': ['校勘', '校勘者'], punctuator: ['校訂', '校訂者'], 'annotating-editor': ['校注', '校注者'], annotator: ['注', '注釈者'],
  reviewer: ['校閲', '校閲者'], supervisor: ['監修', '監修者'], 'academic-advisor': ['学術顧問', '学術顧問'],
  translator: ['訳', '訳者'], 'co-translator': ['共訳', '共訳者'], 'translator-editor': ['編訳', '編訳者'], 'translator-annotator': ['訳注', '訳注者'], 'translation-reviser': ['監訳', '監訳者'],
  introduction: ['解説', '解説'], foreword: ['序文', '序文'], preface: ['まえがき', 'まえがき'], afterword: ['あとがき', 'あとがき'],
  commentary: ['評', '評論'], supplement: ['補編', '補編'], indexer: ['索引作成', '索引作成'], 'textual-researcher': ['考証', '考証'],
  'responsible-editor': ['編集担当', '編集担当'], 'copy-editor': ['原稿整理', '原稿整理'], 'art-editor': ['美術編集', '美術編集'],
  'cover-designer': ['装丁', '装丁'], 'layout-designer': ['本文デザイン', '本文デザイン'], illustrator: ['絵', 'イラスト'], photographer: ['写真', '写真'],
  writer: ['撰', '撰者'], 'writer-author': ['撰著', '撰著者'],
  'editorial-editor': ['編集', '編集者'], anthologist: ['選編', '選編者'], emender: ['校訂', '校訂者'], glossator: ['箋注', '箋注者'],
  'fragment-collector': ['輯佚', '輯佚者'], 'critical-annotator': ['評注', '評注者'], 're-reviser': ['重訂', '重訂者'], enlarger: ['増訂', '増訂者'],
  'supplementary-annotator': ['補注', '補注者'], 'proof-reviewer': ['校閲', '校閲者'], 'scholarly-reviewer': ['審訂', '審訂者'],
  'chief-translator': ['主訳', '主訳者'], interpreter: ['解読', '解読'], postscript: ['跋', '跋文'],
};

const KO: Record<RoleId, CjkTerm> = {
  author: ['지음', '지은이'], 'original-author': ['지음', '원저자'], 'co-author': ['공저', '공저자'], 'compiler-author': ['편저', '편저자'],
  adapter: ['각색', '각색자'], reviser: ['개정', '개정자'], 'corporate-author': ['지음', '단체 저자'],
  editor: ['엮음', '엮은이'], 'chief-editor': ['편집 대표', '편집 대표'], 'deputy-editor': ['부편집', '부편집자'], 'executive-editor': ['편집 주간', '편집 주간'],
  compiler: ['편찬', '편찬자'], selector: ['가려 엮음', '선집 편자'], 'series-editor': ['총서 편집', '총서 편집자'], collator: ['정리', '정리자'],
  'textual-critic': ['교감', '교감자'], punctuator: ['점교', '점교자'], 'annotating-editor': ['교주', '교주자'], annotator: ['주석', '주석자'],
  reviewer: ['교열', '교열자'], supervisor: ['감수', '감수자'], 'academic-advisor': ['학술 자문', '학술 자문'],
  translator: ['옮김', '옮긴이'], 'co-translator': ['공역', '공역자'], 'translator-editor': ['편역', '편역자'], 'translator-annotator': ['역주', '역주자'], 'translation-reviser': ['감역', '감역자'],
  introduction: ['해제', '해제'], foreword: ['서문', '서문'], preface: ['머리말', '머리말'], afterword: ['후기', '후기'],
  commentary: ['평', '평론'], supplement: ['보편', '보편'], indexer: ['색인', '색인 작성'], 'textual-researcher': ['고증', '문헌 고증'],
  'responsible-editor': ['책임편집', '책임편집'], 'copy-editor': ['교정', '교정'], 'art-editor': ['미술 편집', '미술 편집'],
  'cover-designer': ['표지 디자인', '표지 디자인'], 'layout-designer': ['본문 디자인', '본문 디자인'], illustrator: ['그림', '그림'], photographer: ['사진', '사진'],
  writer: ['찬', '찬자'], 'writer-author': ['찬저', '찬저자'],
  'editorial-editor': ['편집', '편집자'], anthologist: ['선편', '선편자'], emender: ['교정', '교정자'], glossator: ['전주', '전주자'],
  'fragment-collector': ['집일', '집일자'], 'critical-annotator': ['평주', '평주자'], 're-reviser': ['재정', '재정자'], enlarger: ['증정', '증정자'],
  'supplementary-annotator': ['보주', '보주자'], 'proof-reviewer': ['교열', '교열자'], 'scholarly-reviewer': ['심정', '심정자'],
  'chief-translator': ['주역', '주역자'], interpreter: ['해설', '해설'], postscript: ['발문', '발문'],
};

const EN: Record<RoleId, LatinTerm> = {
  author: ['', 'Author', 'v'], 'original-author': ['', 'Original author', 'v'], 'co-author': ['', 'Co-author', 'v'], 'compiler-author': ['Compiled and written', 'Compiler and author', 'v'],
  adapter: ['Adapted', 'Adapter', 'v'], reviser: ['Revised', 'Reviser', 'v'], 'corporate-author': ['', 'Corporate author', 'v'],
  editor: ['Edited', 'Editor', 'v'], 'chief-editor': ['Editor-in-chief', 'Editor-in-chief', 'n', ''], 'deputy-editor': ['Associate editor', 'Associate editor', 'n', ''], 'executive-editor': ['Managing editor', 'Managing editor', 'n', ''],
  compiler: ['Compiled', 'Compiler', 'v'], selector: ['Selected', 'Selector', 'v'], 'series-editor': ['Series editor', 'Series editor', 'n', ''], collator: ['Edited', 'Text preparation', 'v'],
  'textual-critic': ['Critically edited', 'Textual criticism', 'v'], punctuator: ['Punctuated and collated', 'Punctuation and collation', 'v'], 'annotating-editor': ['Edited and annotated', 'Editing and annotation', 'v'], annotator: ['Annotated', 'Annotations', 'v'],
  reviewer: ['Reviewed', 'Reviewer', 'v'], supervisor: ['Supervised', 'Supervising editor', 'v'], 'academic-advisor': ['Academic advisor', 'Academic advisor', 'n', ''],
  translator: ['Translated', 'Translator', 'v'], 'co-translator': ['Translated', 'Co-translator', 'v'], 'translator-editor': ['Edited and translated', 'Editor and translator', 'v'], 'translator-annotator': ['Translated and annotated', 'Translator and annotator', 'v'], 'translation-reviser': ['Translation revised', 'Translation reviser', 'v'],
  introduction: ['Introduced', 'Introduction', 'v'], foreword: ['Foreword', 'Foreword', 'n'], preface: ['Preface', 'Preface', 'n'], afterword: ['Afterword', 'Afterword', 'n'],
  commentary: ['Commentary', 'Commentary', 'n'], supplement: ['Supplement', 'Supplement', 'n'], indexer: ['Index', 'Index', 'n'], 'textual-researcher': ['Textual research', 'Textual research', 'n'],
  'responsible-editor': ['Editor in charge', 'Editor in charge', 'n', ''], 'copy-editor': ['Copy-edited', 'Copy editor', 'v'], 'art-editor': ['Art editor', 'Art editor', 'n', ''],
  'cover-designer': ['Cover design', 'Cover design', 'n'], 'layout-designer': ['Book design', 'Book design', 'n'], illustrator: ['Illustrated', 'Illustrations', 'v'], photographer: ['Photographs', 'Photographs', 'n'],
  writer: ['', 'Author', 'v'], 'writer-author': ['', 'Author', 'v'],
  'editorial-editor': ['Edited', 'Editor', 'v'], anthologist: ['Selected and edited', 'Selector and editor', 'v'], emender: ['Emended', 'Emendation', 'v'], glossator: ['Glossed and annotated', 'Glosses and annotations', 'v'],
  'fragment-collector': ['Fragments collected', 'Collection of fragments', 'v'], 'critical-annotator': ['Annotated with commentary', 'Commentary and annotations', 'v'], 're-reviser': ['Re-revised', 'Re-revision', 'v'], enlarger: ['Revised and enlarged', 'Revision and enlargement', 'v'],
  'supplementary-annotator': ['Supplementary notes', 'Supplementary notes', 'n'], 'proof-reviewer': ['Reviewed', 'Reviewer', 'v'], 'scholarly-reviewer': ['Scholarly review', 'Scholarly reviewer', 'n'],
  'chief-translator': ['Chief translator', 'Chief translator', 'n', ''], interpreter: ['Interpretation', 'Interpretation', 'n'], postscript: ['Postscript', 'Postscript', 'n'],
};

const DE: Record<RoleId, LatinTerm> = {
  author: ['', 'Autor', 'v'], 'original-author': ['', 'Originalautor', 'v'], 'co-author': ['', 'Mitautor', 'v'], 'compiler-author': ['Zusammengestellt und verfasst', 'Kompilator und Autor', 'v'],
  adapter: ['Bearbeitet', 'Bearbeitung', 'v'], reviser: ['Überarbeitet', 'Überarbeitung', 'v'], 'corporate-author': ['', 'Körperschaft', 'v'],
  editor: ['Herausgegeben', 'Herausgeber', 'v'], 'chief-editor': ['Hauptherausgeber', 'Hauptherausgeber', 'n', ''], 'deputy-editor': ['Mitherausgeber', 'Mitherausgeber', 'n', ''], 'executive-editor': ['Geschäftsführender Herausgeber', 'Geschäftsführender Herausgeber', 'n', ''],
  compiler: ['Zusammengestellt', 'Kompilation', 'v'], selector: ['Ausgewählt', 'Auswahl', 'v'], 'series-editor': ['Reihenherausgeber', 'Reihenherausgeber', 'n', ''], collator: ['Textredaktion', 'Textredaktion', 'n'],
  'textual-critic': ['Textkritik', 'Textkritik', 'n'], punctuator: ['Interpunktion und Kollation', 'Interpunktion und Kollation', 'n'], 'annotating-editor': ['Edition und Kommentar', 'Edition und Kommentar', 'n'], annotator: ['Anmerkungen', 'Anmerkungen', 'n'],
  reviewer: ['Durchgesehen', 'Durchsicht', 'v'], supervisor: ['Wissenschaftliche Leitung', 'Wissenschaftliche Leitung', 'n', ''], 'academic-advisor': ['Wissenschaftliche Beratung', 'Wissenschaftliche Beratung', 'n', ''],
  translator: ['Übersetzt', 'Übersetzung', 'v'], 'co-translator': ['Übersetzt', 'Mitübersetzung', 'v'], 'translator-editor': ['Herausgegeben und übersetzt', 'Herausgabe und Übersetzung', 'v'], 'translator-annotator': ['Übersetzt und kommentiert', 'Übersetzung und Kommentar', 'v'], 'translation-reviser': ['Übersetzung durchgesehen', 'Übersetzungsrevision', 'v'],
  introduction: ['Einführung', 'Einführung', 'n'], foreword: ['Vorwort', 'Vorwort', 'n'], preface: ['Vorbemerkung', 'Vorbemerkung', 'n'], afterword: ['Nachwort', 'Nachwort', 'n'],
  commentary: ['Kommentar', 'Kommentar', 'n'], supplement: ['Ergänzungen', 'Ergänzungen', 'n'], indexer: ['Register', 'Register', 'n'], 'textual-researcher': ['Quellenforschung', 'Quellenforschung', 'n'],
  'responsible-editor': ['Lektorat', 'Lektorat', 'n', ''], 'copy-editor': ['Korrektorat', 'Korrektorat', 'n', ''], 'art-editor': ['Bildredaktion', 'Bildredaktion', 'n', ''],
  'cover-designer': ['Umschlaggestaltung', 'Umschlaggestaltung', 'n', ''], 'layout-designer': ['Satz und Gestaltung', 'Satz und Gestaltung', 'n', ''], illustrator: ['Illustriert', 'Illustrationen', 'v'], photographer: ['Fotografien', 'Fotografien', 'n'],
  writer: ['', 'Autor', 'v'], 'writer-author': ['', 'Autor', 'v'],
  'editorial-editor': ['Redigiert', 'Redaktion', 'v'], anthologist: ['Ausgewählt und herausgegeben', 'Auswahl und Herausgabe', 'v'], emender: ['Emendiert', 'Emendation', 'v'], glossator: ['Glossen und Anmerkungen', 'Glossen und Anmerkungen', 'n'],
  'fragment-collector': ['Fragmentsammlung', 'Fragmentsammlung', 'n'], 'critical-annotator': ['Kommentar und Anmerkungen', 'Kommentar und Anmerkungen', 'n'], 're-reviser': ['Erneut überarbeitet', 'Neubearbeitung', 'v'], enlarger: ['Überarbeitet und erweitert', 'Überarbeitung und Erweiterung', 'v'],
  'supplementary-annotator': ['Ergänzende Anmerkungen', 'Ergänzende Anmerkungen', 'n'], 'proof-reviewer': ['Durchgesehen', 'Durchsicht', 'v'], 'scholarly-reviewer': ['Wissenschaftliche Durchsicht', 'Wissenschaftliche Durchsicht', 'n', ''],
  'chief-translator': ['Hauptübersetzung', 'Hauptübersetzung', 'n', ''], interpreter: ['Deutung', 'Deutung', 'n'], postscript: ['Nachschrift', 'Nachschrift', 'n'],
};

const FR: Record<RoleId, LatinTerm> = {
  author: ['', 'Auteur', 'v'], 'original-author': ['', 'Auteur de l’œuvre originale', 'v'], 'co-author': ['', 'Coauteur', 'v'], 'compiler-author': ['Compilé et rédigé', 'Compilation et rédaction', 'v'],
  adapter: ['Adapté', 'Adaptation', 'v'], reviser: ['Révisé', 'Révision', 'v'], 'corporate-author': ['', 'Auteur collectif', 'v'],
  editor: ['Sous la direction', 'Direction de l’ouvrage', 'n', 'de'], 'chief-editor': ['Rédacteur en chef', 'Rédacteur en chef', 'n', ''], 'deputy-editor': ['Rédacteur en chef adjoint', 'Rédacteur en chef adjoint', 'n', ''], 'executive-editor': ['Directeur éditorial', 'Directeur éditorial', 'n', ''],
  compiler: ['Compilé', 'Compilation', 'v'], selector: ['Textes choisis', 'Choix des textes', 'v'], 'series-editor': ['Collection dirigée', 'Direction de la collection', 'v'], collator: ['Texte établi', 'Établissement du texte', 'v'],
  'textual-critic': ['Édition critique', 'Édition critique', 'n'], punctuator: ['Texte ponctué et collationné', 'Ponctuation et collation', 'v'], 'annotating-editor': ['Texte établi et annoté', 'Édition et annotation', 'v'], annotator: ['Annoté', 'Notes', 'v'],
  reviewer: ['Revu', 'Relecture', 'v'], supervisor: ['Sous la supervision', 'Supervision', 'n', 'de'], 'academic-advisor': ['Conseiller scientifique', 'Conseiller scientifique', 'n', ''],
  translator: ['Traduit', 'Traduction', 'v'], 'co-translator': ['Traduit', 'Cotraduction', 'v'], 'translator-editor': ['Traduit et édité', 'Traduction et édition', 'v'], 'translator-annotator': ['Traduit et annoté', 'Traduction et notes', 'v'], 'translation-reviser': ['Traduction revue', 'Révision de la traduction', 'v'],
  introduction: ['Présenté', 'Présentation', 'v'], foreword: ['Préface', 'Préface', 'n', 'de'], preface: ['Avant-propos', 'Avant-propos', 'n', 'de'], afterword: ['Postface', 'Postface', 'n', 'de'],
  commentary: ['Commentaire', 'Commentaire', 'n', 'de'], supplement: ['Supplément', 'Supplément', 'n', 'de'], indexer: ['Index établi', 'Index', 'v'], 'textual-researcher': ['Recherches documentaires', 'Recherches documentaires', 'n', 'de'],
  'responsible-editor': ['Suivi éditorial', 'Suivi éditorial', 'n', ''], 'copy-editor': ['Correction', 'Correction', 'n', ''], 'art-editor': ['Direction artistique', 'Direction artistique', 'n', ''],
  'cover-designer': ['Couverture', 'Couverture', 'n', ''], 'layout-designer': ['Mise en page', 'Mise en page', 'n', ''], illustrator: ['Illustré', 'Illustrations', 'v'], photographer: ['Photographies', 'Photographies', 'n', 'de'],
  writer: ['', 'Auteur', 'v'], 'writer-author': ['', 'Auteur', 'v'],
  'editorial-editor': ['Édité', 'Édition', 'v'], anthologist: ['Choisi et édité', 'Choix et édition', 'v'], emender: ['Texte corrigé', 'Correction du texte', 'v'], glossator: ['Gloses et notes', 'Gloses et notes', 'n', 'de'],
  'fragment-collector': ['Fragments réunis', 'Réunion des fragments', 'v'], 'critical-annotator': ['Commentaire et notes', 'Commentaire et notes', 'n', 'de'], 're-reviser': ['Révisé à nouveau', 'Nouvelle révision', 'v'], enlarger: ['Revu et augmenté', 'Révision et augmentation', 'v'],
  'supplementary-annotator': ['Notes complémentaires', 'Notes complémentaires', 'n', 'de'], 'proof-reviewer': ['Revu', 'Relecture', 'v'], 'scholarly-reviewer': ['Révision scientifique', 'Révision scientifique', 'n', 'de'],
  'chief-translator': ['Traduction dirigée', 'Direction de la traduction', 'v'], interpreter: ['Lecture', 'Lecture', 'n', 'de'], postscript: ['Postface', 'Postface', 'n', 'de'],
};

/** 第二批語言（實驗性）：只收常用角色；其餘角色以英文代替，並在品質檢查標示缺失翻譯。 */
type PartialTerms = Partial<Record<RoleId, Term>>;
const EXTENDED: Record<string, PartialTerms> = {
  es: { author: ['', 'Autor', 'v'], editor: ['Edición', 'Edición', 'n', 'de'], translator: ['Traducción', 'Traducción', 'n', 'de'], collator: ['Edición del texto', 'Edición del texto', 'n', 'de'], introduction: ['Introducción', 'Introducción', 'n', 'de'], annotator: ['Notas', 'Notas', 'n', 'de'], foreword: ['Prólogo', 'Prólogo', 'n', 'de'] },
  pt: { author: ['', 'Autor', 'v'], editor: ['Organização', 'Organização', 'n', 'de'], translator: ['Tradução', 'Tradução', 'n', 'de'], collator: ['Fixação do texto', 'Fixação do texto', 'n', 'de'], introduction: ['Introdução', 'Introdução', 'n', 'de'], annotator: ['Notas', 'Notas', 'n', 'de'], foreword: ['Prefácio', 'Prefácio', 'n', 'de'] },
  it: { author: ['', 'Autore', 'v'], editor: ['A cura', 'Curatela', 'n', 'di'], translator: ['Traduzione', 'Traduzione', 'n', 'di'], collator: ['Testo stabilito', 'Edizione del testo', 'v', 'da'], introduction: ['Introduzione', 'Introduzione', 'n', 'di'], annotator: ['Note', 'Note', 'n', 'di'], foreword: ['Prefazione', 'Prefazione', 'n', 'di'] },
  ru: { author: ['', 'Автор', 'v'], editor: ['Под редакцией', 'Редактор', 'n', ''], translator: ['Перевод', 'Перевод', 'n', ':'], collator: ['Подготовка текста', 'Подготовка текста', 'n', ':'], introduction: ['Вступительная статья', 'Вступительная статья', 'n', ':'], annotator: ['Комментарии', 'Комментарии', 'n', ':'], foreword: ['Предисловие', 'Предисловие', 'n', ':'] },
  ar: { author: ['تأليف', 'المؤلف', 'n', ':'], editor: ['تحرير', 'المحرر', 'n', ':'], translator: ['ترجمة', 'المترجم', 'n', ':'], collator: ['تحقيق', 'المحقق', 'n', ':'], introduction: ['تقديم', 'المقدمة', 'n', ':'], annotator: ['تعليق', 'التعليقات', 'n', ':'], foreword: ['تصدير', 'التصدير', 'n', ':'] },
  fa: { author: ['نوشته', 'نویسنده', 'n', ':'], editor: ['ویراسته', 'ویراستار', 'n', ':'], translator: ['ترجمه', 'مترجم', 'n', ':'], collator: ['تصحیح', 'مصحح', 'n', ':'], introduction: ['مقدمه', 'مقدمه', 'n', ':'], annotator: ['تعلیقات', 'تعلیقات', 'n', ':'], foreword: ['پیشگفتار', 'پیشگفتار', 'n', ':'] },
  he: { author: ['', 'מחבר', 'v'], editor: ['עריכה', 'עורך', 'n', ':'], translator: ['תרגום', 'מתרגם', 'n', ':'], collator: ['ההדרה', 'מהדיר', 'n', ':'], introduction: ['מבוא', 'מבוא', 'n', ':'], annotator: ['הערות', 'הערות', 'n', ':'], foreword: ['הקדמה', 'הקדמה', 'n', ':'] },
  tr: { author: ['', 'Yazar', 'v'], editor: ['Editör', 'Editör', 'n', ':'], translator: ['Çeviren', 'Çevirmen', 'n', ':'], collator: ['Yayına hazırlayan', 'Yayına hazırlayan', 'n', ':'], introduction: ['Sunuş', 'Sunuş', 'n', ':'], annotator: ['Notlar', 'Notlar', 'n', ':'], foreword: ['Önsöz', 'Önsöz', 'n', ':'] },
  vi: { author: ['', 'Tác giả', 'v'], editor: ['Biên tập', 'Biên tập', 'n', ':'], translator: ['Dịch giả', 'Dịch giả', 'n', ':'], collator: ['Hiệu đính', 'Hiệu đính', 'n', ':'], introduction: ['Giới thiệu', 'Giới thiệu', 'n', ':'], annotator: ['Chú thích', 'Chú thích', 'n', ':'], foreword: ['Lời tựa', 'Lời tựa', 'n', ':'] },
  th: { author: ['', 'ผู้เขียน', 'v'], editor: ['บรรณาธิการ', 'บรรณาธิการ', 'n', ':'], translator: ['ผู้แปล', 'ผู้แปล', 'n', ':'], collator: ['ผู้ชำระ', 'ผู้ชำระ', 'n', ':'], introduction: ['บทนำ', 'บทนำ', 'n', ':'], annotator: ['หมายเหตุ', 'หมายเหตุ', 'n', ':'], foreword: ['คำนำ', 'คำนำ', 'n', ':'] },
  id: { author: ['', 'Penulis', 'v'], editor: ['Disunting', 'Penyunting', 'v'], translator: ['Diterjemahkan', 'Penerjemah', 'v'], collator: ['Disusun', 'Penyusun teks', 'v'], introduction: ['Pengantar', 'Pengantar', 'n'], annotator: ['Catatan', 'Catatan', 'n'], foreword: ['Kata pengantar', 'Kata pengantar', 'n'] },
  ms: { author: ['', 'Pengarang', 'v'], editor: ['Disunting', 'Penyunting', 'v'], translator: ['Diterjemahkan', 'Penterjemah', 'v'], collator: ['Diselenggarakan', 'Penyelenggara teks', 'v'], introduction: ['Pengenalan', 'Pengenalan', 'n'], annotator: ['Anotasi', 'Anotasi', 'n'], foreword: ['Kata pengantar', 'Kata pengantar', 'n'] },
  hi: { author: ['', 'लेखक', 'v'], editor: ['संपादक', 'संपादक', 'n', ':'], translator: ['अनुवादक', 'अनुवादक', 'n', ':'], collator: ['पाठ संपादन', 'पाठ संपादन', 'n', ':'], introduction: ['भूमिका', 'भूमिका', 'n', ':'], annotator: ['टिप्पणियाँ', 'टिप्पणियाँ', 'n', ':'], foreword: ['प्रस्तावना', 'प्रस्तावना', 'n', ':'] },
};

const CORE: Record<CoreLanguage, Record<RoleId, Term>> = { 'zh-Hant': ZH_HANT, 'zh-Hans': ZH_HANS, ja: JA, ko: KO, en: EN, de: DE, fr: FR };

export interface RoleTerm {
  /** 中日韓署名動詞；西文署名片語 core */
  verb: string;
  noun: string;
  kind: 'v' | 'n';
  by?: string;
  /** 詞典缺這一項，暫用英文 */
  missing?: true;
}

/** 某角色在某語言的用語；第二批語言缺項時用英文並標 missing。 */
export function roleTerm(role: RoleId, lang: LanguageTag): RoleTerm {
  const core = (CORE_LANGUAGES as readonly string[]).includes(lang) ? CORE[lang as CoreLanguage][role] : EXTENDED[lang]?.[role];
  const t: Term | undefined = core;
  if (!t) {
    const en = EN[role];
    return { verb: en[0], noun: en[1], kind: en[2], ...(en[3] !== undefined ? { by: en[3] } : {}), missing: true };
  }
  if (t.length === 2) return { verb: t[0], noun: t[1], kind: 'v' };
  return { verb: t[0], noun: t[1], kind: t[2], ...(t[3] !== undefined ? { by: t[3] } : {}) };
}

export const isRoleId = (v: unknown): v is RoleId => typeof v === 'string' && (ROLE_IDS as readonly string[]).includes(v);

/** 介面上的角色名稱（繁體中文）。 */
export const roleName = (id: RoleId) => ZH_HANT[id][1];
