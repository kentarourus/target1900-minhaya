import type { WordEntry } from '../types.ts';

export type CurriculumCategory = 'etymology' | 'confusables' | 'themes' | 'pos';

export interface CurriculumGroup {
  id: string;
  category: CurriculumCategory;
  title: string;
  subtitle: string;
  tip: string;
  wordIds: number[];
}

export interface ConfusableComparisonRow {
  groupId: string;
  title: string;
  point: string;
  words: WordEntry[];
}

interface EtymologyRule {
  id: string;
  title: string;
  subtitle: string;
  tip: string;
  pattern: RegExp;
  etymologyHint?: RegExp;
}

const ETYMOLOGY_RULES: EtymologyRule[] = [
  {
    id: 'ety-con',
    title: '接頭辞 con- / com- / col- / cor-',
    subtitle: '「共に・一緒に・完全に」のネットワーク',
    tip: '後ろの子音に合わせて com(b/p/m), col(l), cor(r) と変化。複数の要素がまとまるイメージで一網打尽！',
    pattern: /^(?:con|com|col|cor)[a-z]{3,}/,
  },
  {
    id: 'ety-re',
    title: '接頭辞 re-',
    subtitle: '「再び・後ろへ・元の状態へ」',
    tip: 're- は「もう一度」だけでなく「後ろへ（retreat）」「反対に（resist）」「完全に（resolve）」も頻出。',
    pattern: /^re[a-z]{3,}/,
  },
  {
    id: 'ety-in-im',
    title: '接頭辞 in- / im- / il- / ir- / en- / em-',
    subtitle: '「中へ・〜にする」と「否定（〜でない）」',
    tip: '動詞では「中へ・〜にする（include, inspire, ensure）」、形容詞では「否定（inevitable, immune, irregular）」が多い。',
    pattern: /^(?:in|im|il|ir|en|em)[a-z]{3,}/,
  },
  {
    id: 'ety-de',
    title: '接頭辞 de-',
    subtitle: '「下へ・離れて・完全に・逆転」',
    tip: 'decrease（下へ増える＝減る）、depart（離れる）、detect（覆いを取る＝見抜く）のように方向イメージで整理。',
    pattern: /^de[a-z]{3,}/,
  },
  {
    id: 'ety-ex',
    title: '接頭辞 ex- / e- / ef-',
    subtitle: '「外へ・完全に・元〜」',
    tip: '外へ出す・広がるイメージ（expand, export, emerge, efficient）。in-/im- と対で覚えると最強。',
    pattern: /^(?:ex|ef|emerge|emit|evade|evaluate|evolve|elaborate|eliminate|erode|erupt)/,
  },
  {
    id: 'ety-pre-pro',
    title: '接頭辞 pre- / pro- / per-',
    subtitle: '「前へ・あらかじめ・貫いて」',
    tip: 'pre-＝時間的に前（predict）、pro-＝前方へ・賛成（promote）、per-＝完全に貫く（persist, persuade）。',
    pattern: /^(?:pre|pro|per)[a-z]{3,}/,
  },
  {
    id: 'ety-dis-un',
    title: '否定・分離の接頭辞 dis- / di- / un- / mis- / anti-',
    subtitle: '「離す・打ち消す・誤る・対抗」',
    tip: 'マイナス方向や分離を表す接頭辞群。語根の意味を反転させるだけで未知語も推測できる。',
    pattern: /^(?:dis|un|mis|anti|counter|non|ab)[a-z]{3,}/,
  },
  {
    id: 'ety-ad',
    title: '接頭辞 ad- / ac- / af- / ap- / as- / at-',
    subtitle: '「〜の方へ・方向・付加」',
    tip: '後ろの頭文字に同化して子音が重なる（accept, affect, approach, assist, attract）。「〜へ向かう」が核。',
    pattern: /^(?:ad|ac|af|ag|al|ap|ar|as|at)[a-z]{3,}/,
  },
  {
    id: 'ety-sub-super',
    title: '上下・横断の接頭辞 sub- / sup- / sur- / over- / under- / trans- / inter-',
    subtitle: '空間的位置で意味が決まる語群',
    tip: 'sub/sup＝下から支える、sur/super/over＝上を越える、trans＝向こう側へ、inter＝互いの間。',
    pattern: /^(?:sub|sup|sus|suc|suf|sur|super|over|under|trans|inter|out|up|fore)[a-z]{2,}/,
  },
  {
    id: 'ety-roots-core',
    title: '入試最頻出ラテン語根（spect / duc / fer / port / mit / pos / cept / tain / vert / press / struct / ject / scribe）',
    subtitle: '1つの語根から10語以上が芋づる式に繋がる核心語根',
    tip: 'spect（見る）、fer/port（運ぶ）、mit（送る）、pos（置く）、cept（つかむ）、tain（保つ）、vert（向ける）。',
    pattern: /(?:spect|spic|vid|vis|duc|duct|tract|fer|port|mit|miss|vert|vers|pos|pon|cept|cap|cip|tain|ten|press|ject|scrib|script|dict|grad|gress|cur|pel|puls|struct|fac|fect|fic|form|serv|sist|stat|stit|tribut|clud|clus|flu|rupt|cred|voc|vok|log|path|bio|graph|chron|auto|sym|syn)/,
  },
  {
    id: 'ety-suffix-verb',
    title: '動詞化接尾辞 -ate / -ize / -ify / -ish',
    subtitle: '語尾だけで動詞と即判別できる高頻度語',
    tip: '-ate / -ize / -ify は「〜にする・〜化する」。早押しで品詞ヒントが出た瞬間にスペル末尾が絞れる！',
    pattern: /(?:ate|ize|ify|ish)$/,
  },
  {
    id: 'ety-suffix-adj',
    title: '形容詞化接尾辞 -ous / -ive / -able / -ible / -al / -ic / -ent / -ant',
    subtitle: '意味のニュアンスと品詞を同時に捉える語尾パターン',
    tip: '-ous＝〜に満ちた、-able/-ible＝〜できる、-ive＝〜する傾向の。派生語変換や語形変化問題でも大活躍。',
    pattern: /(?:ous|ive|able|ible|al|ic|ent|ant|ful|less|ary|ory)$/,
  },
];

// Curated high-yield university entrance exam confusable word sets
const CURATED_CONFUSABLE_SETS: {
  id: string;
  title: string;
  point: string;
  words: string[];
}[] = [
  {
    id: 'conf-adapt-adopt',
    title: 'adapt / adopt / adept',
    point: 'a=apt（適する→適応させる）、o=opt（選ぶ→採用・養子にする）',
    words: ['adapt', 'adopt', 'adept', 'adjust', 'admit'],
  },
  {
    id: 'conf-affect-effect',
    title: 'affect / effect / effort / afford',
    point: 'affect（動詞：影響を与える）と effect（名詞：効果／動詞：もたらす）の区別は超頻出',
    words: ['affect', 'effect', 'effort', 'afford', 'defect', 'infect'],
  },
  {
    id: 'conf-acquire-require',
    title: 'acquire / require / inquire / request',
    point: '語根 quir（求める）：ac(手に入れる) / re(要求する) / in(尋ねる)',
    words: ['acquire', 'require', 'inquire', 'request', 'conquer'],
  },
  {
    id: 'conf-assure-ensure-insure',
    title: 'assure / ensure / insure / secure',
    point: 'assure(人に保証) / ensure(確実にする) / insure(保険をかける)',
    words: ['assure', 'ensure', 'insure', 'secure', 'reassure'],
  },
  {
    id: 'conf-tribute',
    title: 'attribute / contribute / distribute',
    point: '語根 tribut（与える）：at(〜のせいにする) / con(貢献する) / dis(分配する)',
    words: ['attribute', 'contribute', 'distribute', 'tribute'],
  },
  {
    id: 'conf-pose',
    title: 'compose / expose / impose / oppose / propose / suppose / dispose',
    point: '語根 pos（置く）＋接頭辞で意味が激変！入試長文の最重要ファミリー',
    words: ['compose', 'expose', 'impose', 'oppose', 'propose', 'suppose', 'dispose', 'deposit', 'purpose'],
  },
  {
    id: 'conf-serve',
    title: 'conserve / observe / preserve / reserve / deserve',
    point: '語根 serv（守る・保つ）：con(資源保護) / ob(観察・遵守) / pre(保存) / re(予約・取っておく)',
    words: ['conserve', 'observe', 'preserve', 'reserve', 'deserve', 'serve'],
  },
  {
    id: 'conf-consider',
    title: 'considerable / considerate / consistent / constant',
    point: '-able（かなりの量）vs -ate（思いやりのある）、consistent（一貫した）vs constant（絶え間ない）',
    words: ['consider', 'considerable', 'considerate', 'consistent', 'constant', 'insist', 'persist', 'resist'],
  },
  {
    id: 'conf-respect',
    title: 'respect / aspect / inspect / prospect / suspect / perspective',
    point: '語根 spect（見る）の超頻出グループ。respective（それぞれの）にも注意',
    words: ['respect', 'respective', 'aspect', 'inspect', 'prospect', 'suspect', 'perspective', 'expect', 'spectacle'],
  },
  {
    id: 'conf-sense',
    title: 'sensible / sensitive / sensation / sentiment / consent / resent',
    point: 'sensible（分別のある）と sensitive（敏感な・繊細な）の混同は定番ひっかけ',
    words: ['sensible', 'sensitive', 'sense', 'sensation', 'sentiment', 'consent', 'resent'],
  },
  {
    id: 'conf-expand-extend',
    title: 'expand / expend / extend / intend / pretend / attend / contend',
    point: 'expand（膨張・拡大）、extend（延長・差し伸べる）、expend（費やす）',
    words: ['expand', 'expend', 'extend', 'intend', 'pretend', 'attend', 'contend', 'tend', 'intense', 'extent'],
  },
  {
    id: 'conf-precede-proceed',
    title: 'precede / proceed / exceed / succeed / concede / recede',
    point: '語根 cede/ceed（行く）：pre(先行) / pro(進む) / ex(超える) / suc(成功・継承)',
    words: ['precede', 'proceed', 'exceed', 'succeed', 'concede', 'recede', 'access', 'excess', 'process', 'successive'],
  },
  {
    id: 'conf-principal',
    title: 'principal / principle / discipline / privilege / priority',
    point: 'principal（主要な・校長）と principle（原理・原則・主義）の -al / -le に注意',
    words: ['principal', 'principle', 'discipline', 'privilege', 'priority', 'primary', 'primitive'],
  },
  {
    id: 'conf-attitude',
    title: 'altitude / attitude / aptitude / gratitude / multitude / solitude',
    point: '-tude で終わる抽象名詞のスペル見分け（高・態・適・感・多・孤）',
    words: ['altitude', 'attitude', 'aptitude', 'gratitude', 'multitude', 'solitude', 'latitude', 'magnitude'],
  },
  {
    id: 'conf-complement',
    title: 'complement / compliment / implement / supplement / complete',
    point: 'e=complete（補完する）、i=praise（褒め言葉）と母音1文字で見抜く',
    words: ['complement', 'compliment', 'implement', 'supplement', 'complete', 'comply', 'accomplish'],
  },
  {
    id: 'conf-literal',
    title: 'literal / literary / literate / literature / liberal / liberty',
    point: 'literal（文字通りの）/ literary（文学の）/ literate（読み書きできる）',
    words: ['literal', 'literary', 'literate', 'literature', 'liberal', 'liberty', 'deliberate'],
  },
  {
    id: 'conf-emigrate',
    title: 'emigrate / immigrate / migrate / imitate / intimate / ultimate',
    point: 'e-(外へ移住) vs im-(中へ移住)、imitate（真似る）vs intimate（親密な）',
    words: ['emigrate', 'immigrate', 'migrate', 'imitate', 'intimate', 'ultimate', 'estimate', 'legitimate'],
  },
  {
    id: 'conf-simulate',
    title: 'simulate / stimulate / accumulate / formulate / manipulate / speculate',
    point: '似通った -ulate 動詞群：simulate（模擬実験）vs stimulate（刺激する）',
    words: ['simulate', 'stimulate', 'accumulate', 'formulate', 'manipulate', 'speculate', 'circulate', 'regulate', 'calculate'],
  },
  {
    id: 'conf-moral-mortal',
    title: 'moral / mortal / mental / mutual / neutral / brutal / vital',
    point: 'moral（道徳の）と mortal（致命的な・死すべき）は t 1文字の違い！',
    words: ['moral', 'mortal', 'mental', 'mutual', 'neutral', 'brutal', 'vital', 'fatal'],
  },
  {
    id: 'conf-prescribe',
    title: 'describe / prescribe / subscribe / inscribe / ascribe / manuscript',
    point: '語根 scrib（書く）：de(描写) / pre(処方・規定) / sub(定期購読・賛同)',
    words: ['describe', 'prescribe', 'subscribe', 'inscribe', 'ascribe', 'script', 'manuscript'],
  },
  {
    id: 'conf-sustain',
    title: 'contain / obtain / maintain / retain / sustain / entertain / attain / detain',
    point: '語根 tain（保つ）：接頭辞だけで意味がクリアに整理できる最重要動詞群',
    words: ['contain', 'obtain', 'maintain', 'retain', 'sustain', 'entertain', 'attain', 'detain', 'abstain', 'pertain'],
  },
  {
    id: 'conf-fer',
    title: 'confer / defer / differ / infer / offer / prefer / refer / suffer / transfer',
    point: '語根 fer（運ぶ）：infer（推論する）と refer（言及する）の区別は必出',
    words: ['confer', 'defer', 'differ', 'infer', 'offer', 'prefer', 'refer', 'suffer', 'transfer', 'fertile'],
  },
  {
    id: 'conf-tract',
    title: 'abstract / attract / contract / distract / extract / subtract',
    point: '語根 tract（引く）：abs(抜き出す→抽象的) / dis(気をそらす) / ex(抽出する)',
    words: ['abstract', 'attract', 'contract', 'distract', 'extract', 'subtract', 'trace', 'track', 'trait'],
  },
  {
    id: 'conf-mit',
    title: 'admit / commit / emit / omit / permit / submit / transmit / dismiss',
    point: '語根 mit/miss（送る）：omit（省く）と emit（放出する）の頭文字1字差に注意',
    words: ['admit', 'commit', 'emit', 'omit', 'permit', 'submit', 'transmit', 'dismiss', 'commission', 'compromise'],
  },
  {
    id: 'conf-ceive',
    title: 'achieve / conceive / deceive / perceive / receive / accept / concept / except',
    point: 'ei/ie の綴り罠が多い語群（c の後ろは ei：receive / perceive / conceive / deceive）',
    words: ['achieve', 'conceive', 'deceive', 'perceive', 'receive', 'accept', 'concept', 'except', 'intercept', 'receptive'],
  },
  {
    id: 'conf-misc-pairs',
    title: '超頻出スペル激似ペア（desert / device / wander / quiet / flour / reign）',
    point: '1〜2文字違いで全く別語になる入試定番トラップ集',
    words: [
      'desert', 'deserve', 'device', 'devise', 'advice', 'advise',
      'wander', 'wonder', 'quiet', 'quite', 'quit', 'quote',
      'reign', 'resign', 'assign', 'design', 'flourish', 'nourish',
      'arise', 'arouse', 'raise', 'rise', 'lay', 'lie',
      'crash', 'crush', 'clash', 'flash', 'flesh', 'fresh',
      'statue', 'status', 'statute', 'costume', 'custom', 'consume',
    ],
  },
];

// Curated Synonym / Antonym Contrast Groups for entrance exam mastery
const CURATED_SYNONYM_ANTONYM_GROUPS: {
  id: string;
  title: string;
  subtitle: string;
  tip: string;
  words: string[];
}[] = [
  {
    id: 'syn-change-scale',
    title: '類義・対義：増減・拡大・縮小',
    subtitle: 'increase / expand / boost ⇔ reduce / diminish / shrink',
    tip: 'グラフ・統計・経済長文で必出。自動詞・他動詞の使い分けも同時に意識しよう。',
    words: [
      'increase', 'decrease', 'reduce', 'expand', 'extend', 'shrink', 'diminish',
      'decline', 'boost', 'enhance', 'magnify', 'multiply', 'accumulate', 'escalate',
      'fluctuate', 'dwindle', 'soar', 'plunge', 'surge', 'curb', 'moderate',
    ],
  },
  {
    id: 'syn-approve-deny',
    title: '類義・対義：認める・賛成 ⇔ 拒む・否定',
    subtitle: 'approve / endorse / acknowledge ⇔ reject / deny / prohibit',
    tip: '筆者の主張（賛成か反対か）を判定する最重要キーワード群。',
    words: [
      'allow', 'admit', 'accept', 'approve', 'acknowledge', 'confirm', 'consent',
      'endorse', 'grant', 'permit', 'justify', 'validate', 'refuse', 'reject',
      'deny', 'forbid', 'prohibit', 'ban', 'oppose', 'object', 'contradict', 'refute', 'veto',
    ],
  },
  {
    id: 'syn-cause-effect',
    title: '類義・対義：原因・きっかけ・結果',
    subtitle: 'cause / trigger / provoke ⇒ outcome / consequence / impact',
    tip: '因果関係の矢印（原因→結果）を正確に読むための核となる語彙。',
    words: [
      'cause', 'trigger', 'provoke', 'induce', 'generate', 'yield', 'stem',
      'derive', 'originate', 'attribute', 'result', 'outcome', 'consequence',
      'impact', 'effect', 'influence', 'factor', 'motive', 'incentive', 'catalyst',
    ],
  },
  {
    id: 'syn-important-trivial',
    title: '類義・対義：重要・本質的 ⇔ 些細・表面的',
    subtitle: 'crucial / vital / essential ⇔ trivial / minor / superficial',
    tip: '長文の主題・設問の根拠が置かれやすい強調語と対比語。',
    words: [
      'major', 'significant', 'essential', 'vital', 'crucial', 'critical',
      'fundamental', 'primary', 'principal', 'prominent', 'paramount', 'indispensable',
      'minor', 'trivial', 'slight', 'marginal', 'superficial', 'negligible', 'subtle',
    ],
  },
  {
    id: 'syn-clear-vague',
    title: '類義・対義：明確・具体 ⇔ 曖昧・抽象',
    subtitle: 'explicit / obvious / concrete ⇔ vague / obscure / ambiguous',
    tip: '評論文の二項対立（明確 vs 曖昧、具体 vs 抽象）を一発で見抜く語群。',
    words: [
      'obvious', 'evident', 'apparent', 'explicit', 'distinct', 'precise',
      'accurate', 'specific', 'concrete', 'vivid', 'transparent', 'lucid',
      'vague', 'obscure', 'ambiguous', 'abstract', 'implicit', 'uncertain', 'elusive',
    ],
  },
  {
    id: 'syn-temp-perm',
    title: '類義・対義：一時的・現代 ⇔ 永続的・古代',
    subtitle: 'temporary / transient / contemporary ⇔ permanent / eternal / ancient',
    tip: '時間軸の対比は歴史・科学・社会テーマの長文で定番の出題ポイント。',
    words: [
      'recent', 'modern', 'contemporary', 'current', 'temporary', 'brief',
      'instant', 'immediate', 'transient', 'fleeting', 'ancient', 'primitive',
      'permanent', 'eternal', 'perpetual', 'chronic', 'constant', 'lasting', 'enduring',
    ],
  },
  {
    id: 'syn-abundant-scarce',
    title: '類義・対義：豊富・十分 ⇔ 不足・希少',
    subtitle: 'abundant / ample / sufficient ⇔ scarce / rare / deficient',
    tip: '環境・資源・経済問題で頻出する量・充足度の対義ペア。',
    words: [
      'abundant', 'ample', 'plenty', 'sufficient', 'adequate', 'excessive',
      'surplus', 'profound', 'scarce', 'rare', 'shortage', 'lack', 'deficit',
      'deficient', 'insufficient', 'sparse', 'meager', 'deplete', 'exhaust',
    ],
  },
  {
    id: 'syn-reveal-hide',
    title: '類義・対義：明らかにする・示す ⇔ 隠す・偽る',
    subtitle: 'reveal / disclose / expose ⇔ conceal / disguise / suppress',
    tip: '情報の開示と隠蔽をめぐる動詞群。語源（dis-close＝閉じたものを開く）も有効。',
    words: [
      'reveal', 'expose', 'disclose', 'display', 'demonstrate', 'illustrate',
      'indicate', 'manifest', 'unveil', 'clarify', 'hide', 'conceal',
      'disguise', 'mask', 'suppress', 'withhold', 'obscure', 'deceive', 'distort',
    ],
  },
];

const THEME_DESCRIPTIONS: Record<string, { subtitle: string; tip: string }> = {
  '思考・判断': {
    subtitle: '推論・評価・分析・認識に関わる評論文のコア語彙',
    tip: '筆者の思考プロセスを追う最重要語。assume / infer / assess などの微差を押さえよう。',
  },
  '変化・増減': {
    subtitle: '変化・移行・成長・衰退・増減を表す動詞・名詞群',
    tip: 'プラス変化かマイナス変化か、自発的か他動的かを意識すると長文読解が加速する。',
  },
  '行動・創造': {
    subtitle: '実行・達成・創造・努力・取り組みのアクション語彙',
    tip: '主語が「人」か「仕組み・政策」かで取る目的語のイメージを結びつけよう。',
  },
  '伝達・言語': {
    subtitle: '主張・説明・議論・説得・表現のコミュニケーション語彙',
    tip: '「主張の強さ（suggest < claim < assert < insist）」のグラデーションで整理！',
  },
  '感情・心理': {
    subtitle: '不安・共感・意欲・葛藤・心理反応を表す語彙',
    tip: '人物の心情変化を問う物語文・エッセイ問題で得点源になるグループ。',
  },
  '人間関係・交流': {
    subtitle: '協力・信頼・対立・家族・コミュニティの語彙',
    tip: '前置詞（with / to / between）との結びつきを例文ごと頭に入れよう。',
  },
  '社会・政治': {
    subtitle: '公共・政策・民主主義・福祉・社会問題の頻出語彙',
    tip: '現代文的な社会評論に直結。抽象名詞を具体的な日本語イメージに落とし込もう。',
  },
  '法律・ルール': {
    subtitle: '許可・規制・義務・権利・違反・司法の語彙',
    tip: '制度や制約を述べる文で必須。allow / regulate / violate などの対比が鍵。',
  },
  '経済・ビジネス': {
    subtitle: '産業・金融・消費・投資・労働・市場の語彙',
    tip: '共通テストや私立大のビジネス・経済グラフ問題で毎年問われる語群。',
  },
  '科学・技術': {
    subtitle: '実験・仮説・装置・革新・AI・データ分析の語彙',
    tip: '理系テーマの英文では専門語より「実験手順・検証」を表す動詞が差をつける。',
  },
  '自然・環境': {
    subtitle: '気候・生態系・資源・災害・持続可能性の語彙',
    tip: '環境問題の長文は最頻出トピック。conserve / emit / species などを一気に固めよう。',
  },
  '健康・身体': {
    subtitle: '医療・病気・免疫・栄養・運動・ストレスの語彙',
    tip: '健康科学・脳科学の長文で頻出。症状・治療・予防の3視点で整理すると覚えやすい。',
  },
  '教育・学問': {
    subtitle: '研究・学習・専門分野・学術・知識の語彙',
    tip: '大学講義風の長文やリスニングでよく登場するアカデミック語彙。',
  },
  '文化・歴史': {
    subtitle: '伝統・芸術・宗教・文明・遺産・価値観の語彙',
    tip: '異文化理解や歴史比較の評論文で背景知識とセットで定着させよう。',
  },
  '時間・空間': {
    subtitle: '期間・頻度・位置・距離・範囲・順序の語彙',
    tip: '時間・空間の限定語は正誤問題（内容一致）のひっかけポイントになりやすい。',
  },
  '状態・性質': {
    subtitle: '特徴・程度・構造・性質を描写する形容詞・名詞中心の語彙',
    tip: '対義語とペアで覚えると記憶定着率が2倍に跳ね上がる。',
  },
  '評価・価値': {
    subtitle: '重要度・優劣・適切さ・利点と欠点を評価する語彙',
    tip: 'プラス評価（＋）かマイナス評価（−）かを瞬時に判別する訓練に最適。',
  },
  '資源・生活': {
    subtitle: '衣食住・供給・貯蔵・日用品・生活基盤の語彙',
    tip: '身近な具体物から抽象的な「資源・供給」まで幅広くカバー。',
  },
  '移動・輸送': {
    subtitle: '交通・移動・移住・経路・探索の語彙',
    tip: '物理的な移動から比喩的な「移行・推移」への意味の広がりを意識しよう。',
  },
  '論理・構造': {
    subtitle: '包含・因果・対比・基準・接続を支える論理骨格語彙',
    tip: 'despite / via / criterion / factor など、文と文の論理関係を決める最重要パーツ。',
  },
};

export interface CurriculumData {
  groups: CurriculumGroup[];
  confusableRows: ConfusableComparisonRow[];
  coveredWordIds: Set<number>;
}

/**
 * Builds the full Systematic Study curriculum across all 1900 words,
 * guaranteeing 100% coverage across POS & Semantic Theme groups plus rich
 * Etymology Map, Confusable Spellings, and Synonym/Antonym drill sets.
 */
export function buildSystematicCurriculum(words: WordEntry[]): CurriculumData {
  const byWord = new Map<string, WordEntry>();
  for (const w of words) {
    byWord.set(w.word.toLowerCase(), w);
  }

  const groups: CurriculumGroup[] = [];
  const confusableRows: ConfusableComparisonRow[] = [];

  // 1. Etymology Map (Prefix / Root / Suffix families)
  for (const rule of ETYMOLOGY_RULES) {
    const matched = words.filter(
      (w) =>
        rule.pattern.test(w.word) ||
        (rule.etymologyHint ? rule.etymologyHint.test(w.etymology) : false),
    );
    if (matched.length > 0) {
      groups.push({
        id: rule.id,
        category: 'etymology',
        title: rule.title,
        subtitle: rule.subtitle,
        tip: rule.tip,
        wordIds: matched.map((w) => w.id),
      });
    }
  }

  // 2. Confusable Spellings Comparison Table
  for (const set of CURATED_CONFUSABLE_SETS) {
    const resolved = set.words
      .map((w) => byWord.get(w))
      .filter((entry): entry is WordEntry => Boolean(entry));
    if (resolved.length >= 2) {
      confusableRows.push({
        groupId: set.id,
        title: set.title,
        point: set.point,
        words: resolved,
      });
      groups.push({
        id: set.id,
        category: 'confusables',
        title: set.title,
        subtitle: `${resolved.length}語の綴り・意味を見分ける`,
        tip: set.point,
        wordIds: resolved.map((w) => w.id),
      });
    }
  }

  // 3. Synonym / Antonym Contrast Groups + All Semantic Theme Groups (100% coverage)
  for (const syn of CURATED_SYNONYM_ANTONYM_GROUPS) {
    const resolved = syn.words
      .map((w) => byWord.get(w))
      .filter((entry): entry is WordEntry => Boolean(entry));
    if (resolved.length >= 4) {
      groups.push({
        id: syn.id,
        category: 'themes',
        title: syn.title,
        subtitle: syn.subtitle,
        tip: syn.tip,
        wordIds: resolved.map((w) => w.id),
      });
    }
  }

  const byTheme = new Map<string, WordEntry[]>();
  for (const w of words) {
    const list = byTheme.get(w.themeTag) ?? [];
    list.push(w);
    byTheme.set(w.themeTag, list);
  }
  for (const [tag, list] of [...byTheme.entries()].sort(
    (a, b) => b[1].length - a[1].length,
  )) {
    const meta = THEME_DESCRIPTIONS[tag] ?? {
      subtitle: `${tag}に関連する重要単語グループ`,
      tip: '共通テーマの語をまとめて早押し演習すると意味ネットワークが強固になります。',
    };
    groups.push({
      id: `theme-${tag}`,
      category: 'themes',
      title: `テーマ別：${tag}`,
      subtitle: meta.subtitle,
      tip: meta.tip,
      wordIds: list.map((w) => w.id),
    });
  }

  // 4. POS-based Important Word Groups (100% coverage across all parts & POS)
  const posBuckets: {
    id: string;
    title: string;
    subtitle: string;
    tip: string;
    match: (w: WordEntry) => boolean;
  }[] = [
    {
      id: 'pos-verb-p1',
      title: '動詞｜Part 1（基本800語）',
      subtitle: '英文の骨格を作る最優先動詞',
      tip: '他動詞か自動詞か、後ろに取る前置詞・目的語を例文でセット確認しよう。',
      match: (w) => w.pos === '動詞' && w.part === 1,
    },
    {
      id: 'pos-verb-p2',
      title: '動詞｜Part 2（重要700語）',
      subtitle: '国公立・難関私大の読解力を押し上げる動詞',
      tip: '語源の接頭辞（con-/de-/ex-/re-）でイメージを掴むと一気に定着。',
      match: (w) => w.pos === '動詞' && w.part === 2,
    },
    {
      id: 'pos-verb-p3',
      title: '動詞｜Part 3（難単語400語）',
      subtitle: '最難関大で差をつけるハイレベル動詞',
      tip: '早押しの日本語訳から瞬時に連想できるよう、語源・対義語と紐づけよう。',
      match: (w) => w.pos === '動詞' && w.part === 3,
    },
    {
      id: 'pos-noun-p1',
      title: '名詞｜Part 1（基本800語）',
      subtitle: '現代社会・科学・日常の必須名詞',
      tip: '抽象名詞は例文の中でどんな動詞と結びつくかを見ると忘れにくい。',
      match: (w) => w.pos === '名詞' && w.part === 1,
    },
    {
      id: 'pos-noun-p2',
      title: '名詞｜Part 2（重要700語）',
      subtitle: '評論文・学術テーマの中核名詞',
      tip: '接尾辞 -tion / -ment / -ity / -ance から元の動詞・形容詞も連想しよう。',
      match: (w) => w.pos === '名詞' && w.part === 2,
    },
    {
      id: 'pos-noun-p3',
      title: '名詞｜Part 3（難単語400語）',
      subtitle: '難関大の専門・抽象テーマ攻略名詞',
      tip: 'テーマタグごとに背景知識とセットで押さえるのが王道。',
      match: (w) => w.pos === '名詞' && w.part === 3,
    },
    {
      id: 'pos-adj-p1',
      title: '形容詞｜Part 1（基本800語）',
      subtitle: '性質・評価・比較を表す基本形容詞',
      tip: 'プラス／マイナス評価と対義語ペアで整理しよう。',
      match: (w) => w.pos === '形容詞' && w.part === 1,
    },
    {
      id: 'pos-adj-p2',
      title: '形容詞｜Part 2（重要700語）',
      subtitle: '筆者の態度・微妙なニュアンスを捉える形容詞',
      tip: 'sensible/sensitive や considerable/considerate 等の語尾違いに要注意。',
      match: (w) => w.pos === '形容詞' && w.part === 2,
    },
    {
      id: 'pos-adj-p3',
      title: '形容詞｜Part 3（難単語400語）',
      subtitle: '最難関大の精密読解を制する形容詞',
      tip: '文脈でのプラス・マイナス極性を意識しながら4択パネルで綴りを定着。',
      match: (w) => w.pos === '形容詞' && w.part === 3,
    },
    {
      id: 'pos-adv-all',
      title: '副詞｜全Part横断重要語',
      subtitle: '文全体の論理・程度・頻度をコントロールする副詞',
      tip: 'barely / nevertheless / simultaneously など、1語で文意を反転・限定する重要語が満載。',
      match: (w) => w.pos === '副詞',
    },
    {
      id: 'pos-func-all',
      title: '前置詞・接続詞・その他機能語',
      subtitle: '長文の論理構造と語法問題を制する少数精鋭',
      tip: 'despite / via / whereas / provided など、数こそ少ないが配点影響は絶大！',
      match: (w) =>
        w.pos !== '動詞' &&
        w.pos !== '名詞' &&
        w.pos !== '形容詞' &&
        w.pos !== '副詞',
    },
  ];

  for (const bucket of posBuckets) {
    const matched = words.filter(bucket.match);
    if (matched.length > 0) {
      groups.push({
        id: bucket.id,
        category: 'pos',
        title: bucket.title,
        subtitle: bucket.subtitle,
        tip: bucket.tip,
        wordIds: matched.map((w) => w.id),
      });
    }
  }

  const coveredWordIds = new Set<number>();
  for (const g of groups) {
    for (const id of g.wordIds) {
      coveredWordIds.add(id);
    }
  }

  return { groups, confusableRows, coveredWordIds };
}
