import type { ChineseScript } from '../core/types';

/** 校對檢查：只列出可疑之處，不改稿件。 */
export interface ProofHit {
  kind: 'script' | 'variant' | 'pair' | 'repeat';
  title: string;
  detail: string;
  /** 所在章節 id */
  chapter: string;
  /** 前後文 */
  excerpt: string;
  /** 在章節原文中的位置與長度，用來跳過去選取 */
  offset: number;
  length: number;
}

// 簡體字 → 繁體字，只收兩岸寫法不會混用的常見字（后、里、干、发、面等一對多的字不收）
const PAIRS =
  '这這们們来來时時国國说說为為会會对對学學经經动動现現进進实實体體关關从從门門问問间間点點开開长長东東书書车車买買卖賣华華认認记記论論设設识識语語读讀让讓应應业業产產头頭电電无無机機观觀历歷层層处處写寫军軍农農选選边邊还還过過运運远遠连連达達义義乐樂万萬与與专專两兩严嚴个個丰豐临臨举舉么麼习習乡鄉乱亂争爭亏虧亚亞亲親亿億仅僅仓倉仪儀众眾优優伤傷传傳伟偉侠俠债債倾傾偿償储儲儿兒党黨兰蘭兴興养養兽獸内內册冊冯馮决決况況冻凍净淨凉涼减減凤鳳凭憑击擊刘劉则則刚剛创創删刪别別剂劑剑劍剧劇劝勸办辦务務励勵劳勞势勢区區医醫协協单單卫衛却卻厂廠厅廳厉厲压壓厌厭县縣参參双雙变變叙敘号號叹嘆吗嗎启啟吴吳员員听聽响響团團园園围圍图圖圆圓圣聖场場坏壞块塊坚堅坛壇执執报報墙牆壮壯声聲备備夹夾夺奪奋奮奖獎妇婦妈媽娱娛婴嬰孙孫宁寧宝寶审審宪憲宽寬宾賓寻尋导導将將尔爾尘塵尝嘗属屬岁歲岛島峡峽币幣师師帐帳带帶帮幫广廣庆慶库庫废廢异異弃棄张張弹彈强強归歸当當录錄彻徹径徑忆憶忧憂怀懷态態总總恋戀恳懇恶惡悬懸惊驚惧懼惨慘惯慣愿願戏戲战戰扩擴扫掃扬揚扰擾抚撫抢搶护護担擔拟擬拥擁择擇挂掛挥揮损損换換据據摄攝摆擺敌敵数數断斷旧舊显顯晓曉暂暫术術杀殺杂雜权權条條杨楊极極构構枪槍标標树樹样樣桥橋档檔梦夢检檢楼樓欢歡欧歐残殘毁毀气氣汇匯汉漢汤湯沟溝没沒泪淚泽澤洁潔浅淺测測济濟浓濃润潤涨漲渐漸温溫湾灣湿濕满滿滥濫灭滅灯燈灵靈灾災炉爐炼煉烟煙烦煩烧燒热熱爱愛爷爺犹猶狮獅独獨狱獄猎獵献獻环環玛瑪画畫畅暢疗療疯瘋盖蓋监監盘盤矿礦码碼础礎确確礼禮祸禍离離种種积積称稱税稅稳穩穷窮窃竊竞競笔筆节節篮籃类類粮糧紧緊纠糾红紅约約级級纪紀纯純纲綱纳納纵縱纸紙线線练練组組细細织織终終结結绕繞绘繪给給络絡绝絕统統继繼绩績续續维維综綜绿綠缓緩编編缘緣网網罗羅罚罰职職联聯肃肅肤膚胁脅胜勝脑腦脚腳舰艦艺藝苏蘇荣榮药藥获獲营營虽雖补補装裝见見规規视視览覽觉覺誉譽计計讨討训訓议議讯訊讲講许許访訪证證评評诉訴词詞译譯试試诗詩诚誠话話询詢该該详詳误誤请請诸諸课課谁誰调調谈談谋謀谓謂谢謝谱譜贝貝负負贡貢财財责責败敗货貨质質购購贯貫费費贸貿资資赋賦赏賞赔賠赞贊赵趙趋趨跃躍践踐轨軌转轉轮輪软軟轻輕载載较較辑輯输輸辞辭辽遼迁遷迈邁违違迟遲适適递遞逻邏遗遺邓鄧邮郵邻鄰郑鄭释釋针針钟鐘钢鋼钱錢铁鐵铜銅银銀销銷锁鎖锋鋒错錯键鍵镇鎮闭閉闲閒闹鬧闻聞阁閣阅閱队隊阳陽阴陰阵陣阶階际際陆陸陈陳险險随隨隐隱难難雾霧静靜页頁顶頂项項顺順须須顾顧顿頓预預领領频頻题題颜顏额額风風飞飛饭飯饮飲馆館马馬驱驅验驗骑騎鱼魚鸟鳥鸡雞麦麥龙龍齐齊齿齒';

const S2T = new Map<string, string>();
const T2S = new Map<string, string>();
for (let i = 0; i + 1 < PAIRS.length; i += 2) {
  S2T.set(PAIRS[i]!, PAIRS[i + 1]!);
  T2S.set(PAIRS[i + 1]!, PAIRS[i]!);
}

/** 同一本書裡應統一的異體字（繁體） */
const VARIANTS: [string, string][] = [
  ['裏', '裡'], ['爲', '為'], ['綫', '線'], ['衆', '眾'], ['峯', '峰'], ['羣', '群'], ['敎', '教'], ['眞', '真'],
  ['啓', '啟'], ['户', '戶'], ['册', '冊'], ['汙', '污'], ['牀', '床'], ['綉', '繡'], ['歎', '嘆'], ['着', '著'],
  ['鷄', '雞'], ['甚麼', '什麼'], ['纔', '才'], ['麪', '麵'], ['僞', '偽'],
];

const PAIR_MARKS: [string, string][] = [['「', '」'], ['『', '』'], ['（', '）'], ['《', '》'], ['〈', '〉'], ['“', '”'], ['【', '】']];

/** 常見的誤疊字：虛詞連打兩次、標點重複 */
const REPEAT = /(的的|了了了|是是|在在|和和|與與|与与|及及|也也|就就|都都|把把|被被|而而|之之|，，|。。|、、|；；|：：|\b(the|a|of|and|to|in) \2\b)/g;

const CJK = /[㐀-鿿]/;

/** Markdown 標記、注釋定義與程式碼不算正文。 */
const plain = (md: string) => md.replace(/`[^`\n]*`/g, (m) => ' '.repeat(m.length)).replace(/\]\([^)]*\)/g, (m) => ' '.repeat(m.length)).replace(/<!--[\s\S]*?-->/g, (m) => ' '.repeat(m.length));

const excerptAt = (text: string, i: number, len = 1) => {
  const a = Math.max(0, i - 10);
  const b = Math.min(text.length, i + len + 10);
  return `${a > 0 ? '…' : ''}${text.slice(a, b).replace(/\s+/g, ' ')}${b < text.length ? '…' : ''}`;
};

// 品質檢查總覽與出版交付每次量完封面版面都會重算全部檢查；稿件沒改時沿用上次的校對結果（每冊一份）。
const recent: { chapters: { id: string; md: string }[]; script: ChineseScript; hits: ProofHit[] }[] = [];
export function proofread(chapters: { id: string; md: string; title: string }[], script: ChineseScript): ProofHit[] {
  const same = recent.find((r) => r.script === script && r.chapters.length === chapters.length && r.chapters.every((c, i) => c.id === chapters[i]!.id && c.md === chapters[i]!.md));
  if (same) return same.hits;
  const hits = proofreadNow(chapters, script);
  recent.unshift({ chapters: chapters.map(({ id, md }) => ({ id, md })), script, hits });
  if (recent.length > 8) recent.pop();
  return hits;
}

function proofreadNow(chapters: { id: string; md: string; title: string }[], script: ChineseScript): ProofHit[] {
  const hits: ProofHit[] = [];
  const foreign = script === 'tc' ? S2T : T2S;
  const label = script === 'tc' ? '簡體字' : '繁體字';
  const variantSeen = new Map<string, { chapter: string; offset: number; count: number; excerpt: string; length: number }>();
  for (const ch of chapters) {
    const text = plain(ch.md);
    // 簡繁混用：每章每個字只報第一次
    const reported = new Set<string>();
    for (let i = 0; i < text.length; i++) {
      const c = text[i]!;
      const other = foreign.get(c);
      if (!other || reported.has(c)) continue;
      reported.add(c);
      const count = text.split(c).length - 1;
      hits.push({ kind: 'script', title: `${label}「${c}」`, detail: `應為「${other}」${count > 1 ? `，本章共 ${count} 處` : ''}`, chapter: ch.id, excerpt: excerptAt(text, i), offset: i, length: 1 });
    }
    if (script === 'tc') {
      for (const [a, b] of VARIANTS) {
        for (const v of [a, b]) {
          const i = text.indexOf(v);
          if (i < 0) continue;
          const prev = variantSeen.get(v);
          const count = text.split(v).length - 1;
          if (prev) prev.count += count;
          else variantSeen.set(v, { chapter: ch.id, offset: i, count, excerpt: excerptAt(text, i, v.length), length: v.length });
        }
      }
    }
    // 成對標點：整章計數（引號可以跨段）
    for (const [open, close] of PAIR_MARKS) {
      const o = text.split(open).length - 1;
      const c = text.split(close).length - 1;
      if (o === c) continue;
      // 找出第一個沒配對的位置
      let depth = 0;
      let at = -1;
      for (let i = 0; i < text.length; i++) {
        if (text[i] === open) depth++;
        else if (text[i] === close) {
          if (depth === 0) { at = i; break; }
          depth--;
        }
      }
      if (at < 0) at = text.lastIndexOf(open);
      hits.push({ kind: 'pair', title: `${open}${close} 不成對`, detail: `本章有 ${o} 個「${open}」、${c} 個「${close}」`, chapter: ch.id, excerpt: excerptAt(text, at), offset: at, length: 1 });
    }
    for (const m of text.matchAll(REPEAT)) {
      const i = m.index ?? 0;
      if (m[0] === '了了了' || CJK.test(m[0]) || /\w/.test(m[0]) || /[，。、；：]/.test(m[0])) {
        hits.push({ kind: 'repeat', title: `重複「${m[0]}」`, detail: '可能多打了一次', chapter: ch.id, excerpt: excerptAt(text, i, m[0].length), offset: i, length: m[0].length });
      }
    }
  }
  if (script === 'tc') {
    for (const [a, b] of VARIANTS) {
      const x = variantSeen.get(a);
      const y = variantSeen.get(b);
      if (!x || !y) continue;
      const [minor, major] = x.count <= y.count ? [a, b] : [b, a];
      const m = variantSeen.get(minor)!;
      hits.push({ kind: 'variant', title: `「${a}」「${b}」混用`, detail: `「${a}」${x.count} 處、「${b}」${y.count} 處，建議統一為「${major}」`, chapter: m.chapter, excerpt: m.excerpt, offset: m.offset, length: m.length });
    }
  }
  return hits;
}
