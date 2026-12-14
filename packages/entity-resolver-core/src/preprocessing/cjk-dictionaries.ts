/**
 * Embedded dictionaries for CJK normalisation and transliteration.
 *
 * Generated from two upstream datasets and committed as data, matching the
 * Dataline `include_str!` pattern: no runtime file I/O, no network access.
 *
 * - Simplified/Traditional pairs: OpenCC standard character tables
 *   (Apache-2.0, https://github.com/BYVoid/OpenCC), covering every common
 *   CJK Unified Ideograph with a distinct traditional form (3,563 traditional
 *   characters, 3,404 simplified characters), plus the fullwidth ASCII block.
 * - Pinyin readings: pypinyin 0.55.0 (MIT) default readings for the 6,763
 *   GB2312 characters, with alternative readings separated by `/`. Entries are
 *   whitespace-separated as `char<syllable>[/<syllable>...]`.
 *
 * Do not edit by hand; regenerate from the upstream tables when updating.
 */

// Traditional character -> Simplified character, positionally aligned.
export const TRADITIONAL_TO_SIMPLIFIED_FROM: string = [
  '丟並乾亂亙亞佇佈佔併來侖侶侷俁係俓俔俠俥俬倀倆倈倉個們倖倫倲偉偑側偵偽傌傑傖傘備傢傭傯傳傴債傷傾僂僅僉僑僕僞僤僥僨僱價儀儁儂億儈儉儎儐儔儕儘償儣優儭儲儷儸儺儻儼兇兌兒兗內兩冊冑冪凈凍凙凜凱別刪剄則剋剎剗剛剝剮剴創剷剾劃劄劇劉劊劌劍劏劑劚勁勑動務勛勝勞勢勣勩勱勳勵勸勻匭匯匱區協卹卻卽厙厠厤厭厲厴參叄叢吒吳吶呂咼員哯唄唓唸',
  '問啓啞啟啢喎喚喪喫喬單喲嗆嗇嗊嗎嗚嗩嗰嗶嗹嘆嘍嘓嘔嘖嘗嘜嘩嘪嘮嘯嘰嘳嘵嘸嘺嘽噁噅噓噚噝噞噠噥噦噯噲噴噸噹嚀嚇嚌嚐嚕嚙嚛嚥嚦嚧嚨嚮嚲嚳嚴嚶嚽囀囁囂囃囅囈囉囌囑囒囪圇國圍園圓圖團圞垻埡埨埬埰執堅堊堖堚堝堯報場塊塋塏塒塗塚塢塤塵塸塹塿墊墜墠墮墰墲墳墶墻墾壇壈壋壎壓壗壘壙壚壜壞壟壠壢壣壩壪壯壺壼壽夠夢夥夾奐奧奩奪奬奮奼妝姍姦娙',
  '娛婁婡婦婭媈媧媯媰媼媽嫋嫗嫵嫺嫻嫿嬀嬃嬇嬈嬋嬌嬙嬡嬣嬤嬦嬪嬰嬸嬻孃孄孆孇孋孌孎孫學孻孾孿宮寀寠寢實寧審寫寬寵寶將專尋對導尷屆屍屓屜屢層屨屩屬岡峯峴島峽崍崑崗崙崢崬嵐嵗嵼嵽嵾嶁嶄嶇嶈嶔嶗嶘嶠嶢嶧嶨嶮嶸嶹嶺嶼嶽巊巋巒巔巖巗巘巰巹帥師帳帶幀幃幓幗幘幝幟幣幩幫幬幷幹幾庫廁廂廄廈廎廕廚廝廞廟廠廡廢廣廧廩廬廳弒弔弳張強彃彄彆彈彌彎',
  '彔彙彠彥彫彲彿後徑從徠復徵徹徿恆恥悅悞悵悶悽惡惱惲惻愛愜愨愴愷愻愾慄態慍慘慚慟慣慤慪慫慮慳慶慺慼慾憂憊憐憑憒憖憚憢憤憫憮憲憶憸憹懀懇應懌懍懎懞懟懣懤懨懲懶懷懸懺懼懾戀戇戔戧戩戰戱戲戶扞拋拚挩挱挾捨捫捱捲掃掄掆掗掙掚掛採揀揚換揮揯損搖搗搧搵搶摋摐摑摜摟摯摳摶摺摻撈撊撏撐撓撝撟撣撥撧撫撲撳撻撾撿擁擄擇擊擋擓擔據擟擠擡擣擫擬',
  '擯擰擱擲擴擷擺擻擼擽擾攄攆攋攏攔攖攙攛攜攝攢攣攤攪攬敎敓敗敘敵數斂斃斅斆斕斬斷斸於旂旣昇時晉晛晝暈暉暐暘暢暫曄曆曇曉曊曏曖曠曥曨曬書會朥朧朮東枴柵柺査桱桿梔梖梘梜條梟梲棄棊棖棗棟棡棧棲棶椏椲楇楊楓楨業極榘榦榪榮榲榿構槍槓槤槧槨槫槮槳槶槼樁樂樅樑樓標樞樠樢樣樤樧樫樳樸樹樺樿橈橋機橢橫橯檁檉檔檜檟檢檣檭檮檯檳檵檸檻櫃櫅櫍櫓',
  '櫚櫛櫝櫞櫟櫠櫥櫧櫨櫪櫫櫬櫱櫳櫸櫻欄欅欇權欍欏欐欑欒欓欖欘欞欽歎歐歟歡歲歷歸歿殘殞殢殤殨殫殭殮殯殰殲殺殻殼毀毆毊毿氂氈氌氣氫氬氭氳氾汎汙決沒沖況泝洩洶浹浿涇涗涼淒淚淥淨淩淪淵淶淺渙減渢渦測渾湊湋湞湧湯溈準溝溡溫溮溳溼滄滅滌滎滙滬滯滲滷滸滻滾滿漁漊漍漚漢漣漬漲漵漸漿潁潑潔潕潙潚潛潣潤潯潰潷潿澀澅澆澇澐澗澠澤澦澩澫澬澮澱澾濁',
  '濃濄濆濕濘濚濛濜濟濤濧濫濰濱濺濼濾濿瀂瀃瀅瀆瀇瀉瀋瀏瀕瀘瀝瀟瀠瀦瀧瀨瀰瀲瀾灃灄灍灑灒灕灘灙灝灡灣灤灧灩災為烏烴無煇煉煒煙煢煥煩煬煱熂熅熉熌熒熓熗熚熡熰熱熲熾燀燁燈燉燒燖燙燜營燦燬燭燴燶燻燼燾爃爄爇爍爐爖爛爥爧爭爲爺爾牀牆牘牴牽犖犛犞犢犧狀狹狽猌猙猶猻獁獃獄獅獊獎獨獩獪獫獮獰獱獲獵獷獸獺獻獼玀玁珼現琱琺琿瑋瑒瑣瑤瑩瑪瑲瑻',
  '瑽璉璊璕璗璝璡璣璦璫璯環璵璸璼璽璾璿瓄瓅瓊瓏瓔瓕瓚瓛甌甕產産畝畢畫異畵當畼疇疊痙痠痮痾瘂瘋瘍瘓瘞瘡瘧瘮瘱瘲瘺瘻療癆癇癉癐癒癘癟癡癢癤癥癧癩癬癭癮癰癱癲發皁皚皟皰皸皺盃盜盞盡監盤盧盨盪眝眞眥眾睍睏睜睞瞘瞜瞞瞤瞶瞼矇矉矑矓矚矯硃硜硤硨硯碕碙碩碭碸確碼碽磑磚磠磣磧磯磽磾礄礎礐礒礙礦礪礫礬礮礱祕祿禍禎禕禡禦禪禮禰禱禿秈稅稈稏稜',
  '稟種稱穀穇穌積穎穠穡穢穩穫穭窩窪窮窯窵窶窺竄竅竇竈竊竚竪竱競筆筍筧筴箇箋箏箚節範築篋篔篘篠篢篤篩篳篸簀簂簍簑簞簡簢簣簫簹簽簾籃籅籋籌籔籙籛籜籟籠籤籩籪籬籮籲粵糉糝糞糧糰糲糴糶糹糺糾紀紂紃約紅紆紇紈紉紋納紐紓純紕紖紗紘紙級紛紜紝紞紟紡紬紮細紱紲紳紵紹紺紼紿絀絁終絃組絅絆絍絎結絕絙絛絝絞絡絢絥給絧絨絪絰統絲絳絶絹絺綀綁綃綄',
  '綆綇綈綉綋綌綎綏綐綑經綖綜綝綞綟綠綡綢綣綧綪綫綬維綯綰綱網綳綴綵綸綹綺綻綽綾綿緄緇緊緋緍緑緒緓緔緗緘緙線緝緞緟締緡緣緤緦編緩緬緮緯緰緱緲練緶緷緸緹緻緼縈縉縊縋縍縎縐縑縕縗縛縝縞縟縣縧縫縬縭縮縯縰縱縲縳縴縵縶縷縸縹縺總績繂繃繅繆繈繏繐繒繓織繕繚繞繟繡繢繨繩繪繫繬繭繮繯繰繳繶繷繸繹繻繼繽繾繿纁纆纇纈纊續纍纏纓纔纕纖纗纘纚纜',
  '缽罃罈罌罎罰罵罷羅羆羈羋羣羥羨義羵羶習翫翬翹翽耬耮聖聞聯聰聲聳聵聶職聹聻聽聾肅脅脈脛脣脥脩脫脹腎腖腡腦腪腫腳腸膃膕膚膞膠膢膩膹膽膾膿臉臍臏臗臘臚臟臠臢臥臨臺與興舉舊舖舘艙艣艤艦艫艱艷芻苧茲荊莊莖莢莧菕華菴菸萇萊萬萴萵葉葒葝葤葦葯葷蒍蒐蒓蒔蒕蒞蒭蒼蓀蓆蓋蓧蓮蓯蓴蓽蔄蔔蔘蔞蔣蔥蔦蔭蔯蔿蕁蕆蕎蕒蕓蕕蕘蕝蕢蕩蕪蕭蕳蕷蕽薀薆薈薊',
  '薌薑薔薘薟薦薩薳薴薵薹薺藍藎藝藥藪藭藴藶藷藹藺蘀蘄蘆蘇蘊蘋蘚蘞蘟蘢蘭蘺蘿虆虉處虛虜號虧虯蛺蛻蜆蝀蝕蝟蝦蝨蝸螄螞螢螮螻螿蟂蟄蟈蟎蟘蟜蟣蟬蟯蟲蟳蟶蟻蠀蠁蠅蠆蠍蠐蠑蠔蠙蠟蠣蠦蠨蠱蠶蠻蠾衆衊術衕衚衛衝袞袷裊裏補裝裡製複褌褘褲褳褸褻襀襇襉襏襓襖襗襘襝襠襤襪襬襯襰襲襴襵覈見覎規覓視覘覛覡覥覦親覬覯覲覷覹覺覼覽覿觀觴觶觸訁訂訃計訊訌',
  '討訏訐訑訒訓訕訖託記訛訜訝訞訟訢訣訥訨訩訪設許訴訶診註証詀詁詆詊詎詐詑詒詓詔評詖詗詘詛詝詞詠詡詢詣試詩詪詫詬詭詮詰話該詳詵詷詼詿誂誄誅誆誇誋誌認誑誒誕誘誚語誠誡誣誤誥誦誨說誫説誰課誳誴誶誷誹誺誼誾調諂諄談諉請諍諏諑諒諓論諗諛諜諝諞諟諡諢諣諤諥諦諧諫諭諮諯諰諱諲諳諴諶諷諸諺諼諾謀謁謂謄謅謆謉謊謎謏謐謔謖謗謙謚講謝謠謡謨謫',
  '謬謭謯謱謳謸謹謾譁譂譅譆證譊譎譏譑譓譖識譙譚譜譞譟譨譫譭譯議譴護譸譽譾讀讅變讋讌讎讒讓讕讖讚讜讞谿豈豎豐豔豬豵豶貍貓貗貙貝貞貟負財貢貧貨販貪貫責貯貰貲貳貴貶買貸貺費貼貽貿賀賁賂賃賄賅資賈賊賑賒賓賕賙賚賜賝賞賟賠賡賢賣賤賦賧質賫賬賭賰賴賵賺賻購賽賾贃贄贅贇贈贉贊贋贍贏贐贑贓贔贖贗贚贛贜赬趕趙趨趲跡踐踰踴蹌蹔蹕蹟蹠蹣蹤蹳蹺',
  '蹻躂躉躊躋躍躎躑躒躓躕躘躚躝躡躥躦躪軀軉車軋軌軍軏軑軒軔軕軗軛軜軝軟軤軨軫軬軲軷軸軹軺軻軼軾軿較輄輅輇輈載輊輋輒輓輔輕輖輗輛輜輝輞輟輢輥輦輨輩輪輬輮輯輳輶輷輸輻輼輾輿轀轂轄轅轆轇轉轊轍轎轐轔轗轟轠轡轢轣轤辦辭辮辯農迴逕這連週進遊運過達違遙遜遞遠遡適遱遲遶遷選遺遼邁還邇邊邏邐郟郵鄆鄉鄒鄔鄖鄟鄧鄩鄭鄰鄲鄳鄴鄶鄺酇酈醃醖醜醞',
  '醟醣醫醬醱醲醶釀釁釃釅釋釐釒釓釔釕釗釘釙釚針釟釣釤釦釧釨釩釲釳釴釵釷釹釺釾釿鈀鈁鈃鈄鈅鈆鈇鈈鈉鈋鈍鈎鈐鈑鈒鈔鈕鈖鈗鈛鈞鈠鈡鈣鈥鈦鈧鈮鈯鈰鈲鈳鈴鈷鈸鈹鈺鈽鈾鈿鉀鉁鉅鉆鉈鉉鉊鉋鉍鉑鉔鉕鉗鉚鉛鉝鉞鉠鉢鉤鉥鉦鉧鉬鉭鉮鉳鉶鉷鉸鉺鉻鉽鉾鉿銀銁銂銃銅銈銊銍銏銑銓銖銘銚銛銜銠銣銥銦銨銩銪銫銬銱銳銶銷銹銻銼鋁鋂鋃鋅鋇鋉鋌鋏鋐鋒鋗鋙鋝鋟鋠',
  '鋣鋤鋥鋦鋨鋩鋪鋭鋮鋯鋰鋱鋶鋸鋹鋼錀錁錂錄錆錇錈錏錐錒錕錘錙錚錛錜錝錞錟錠錡錢錤錥錦錨錩錫錮錯録錳錶錸錼錽鍀鍁鍃鍄鍅鍆鍇鍈鍉鍊鍋鍍鍒鍔鍘鍚鍛鍠鍤鍥鍩鍬鍭鍮鍰鍵鍶鍺鍼鍾鎂鎄鎇鎈鎊鎌鎍鎓鎔鎖鎘鎙鎚鎛鎝鎞鎡鎢鎣鎦鎧鎩鎪鎬鎭鎮鎯鎰鎲鎳鎵鎶鎷鎸鎿鏃鏆鏇鏈鏉鏌鏍鏏鏐鏑鏗鏘鏚鏜鏝鏞鏟鏡鏢鏤鏥鏦鏨鏰鏵鏷鏹鏺鏻鏽鏾鐃鐄鐇鐈鐋鐍鐎鐏鐐鐒鐓鐔',
  '鐘鐙鐝鐠鐥鐦鐧鐨鐩鐪鐫鐮鐯鐲鐳鐵鐶鐸鐺鐼鐽鐿鑀鑄鑉鑊鑌鑑鑒鑔鑕鑞鑠鑣鑥鑪鑭鑰鑱鑲鑴鑷鑹鑼鑽鑾鑿钁钂長門閂閃閆閈閉開閌閍閎閏閐閑閒間閔閗閘閝閞閡閣閤閥閨閩閫閬閭閱閲閵閶閹閻閼閽閾閿闃闆闇闈闉闊闋闌闍闐闑闒闓闔闕闖關闞闠闡闢闤闥陘陝陞陣陰陳陸陽隉隊階隑隕際隤隨險隮隯隱隴隸隻雋雖雙雛雜雞離難雲電霑霢霣霧霼霽靂靄靆靈靉靚靜靝靦',
  '靧靨鞏鞝鞦鞽鞾韁韃韆韉韋韌韍韓韙韚韛韜韝韞韠韻響頁頂頃項順頇須頊頌頍頎頏預頑頒頓頔頗領頜頠頡頤頦頫頭頮頰頲頴頵頷頸頹頻頽顂顃顅顆題額顎顏顒顓顔顗願顙顛類顢顣顥顧顫顬顯顰顱顳顴風颭颮颯颰颱颳颶颷颸颺颻颼颾飀飄飆飈飋飛飠飢飣飥飦飩飪飫飭飯飱飲飴飵飶飼飽飾飿餃餄餅餈餉養餌餎餏餑餒餓餔餕餖餗餘餚餛餜餞餡餦餧館餪餫餬餭餱餳餵餶餷',
  '餸餺餼餾餿饁饃饅饈饉饊饋饌饑饒饗饘饜饞饟饠饢馬馭馮馯馱馳馴馹馼駁駃駉駊駎駐駑駒駓駔駕駘駙駚駛駝駞駟駡駢駤駧駩駪駫駭駰駱駶駸駻駼駿騁騂騃騄騅騉騊騌騍騎騏騑騔騖騙騚騜騝騞騟騠騤騧騪騫騭騮騰騱騴騵騶騷騸騻騼騾驀驁驂驃驄驅驊驋驌驍驎驏驓驕驗驙驚驛驟驢驤驥驦驨驪驫骯髏髒體髕髖髮鬆鬍鬖鬚鬠鬢鬥鬧鬨鬩鬮鬱鬹魎魘魚魛魟魢魥魦魨魯魴魵魷',
  '魺魽鮀鮁鮃鮄鮅鮆鮈鮊鮋鮍鮎鮐鮑鮒鮓鮚鮜鮝鮞鮟鮠鮡鮣鮤鮦鮪鮫鮭鮮鮯鮰鮳鮵鮶鮸鮺鮿鯀鯁鯄鯆鯇鯉鯊鯒鯔鯕鯖鯗鯛鯝鯞鯡鯢鯤鯧鯨鯪鯫鯬鯰鯱鯴鯶鯷鯻鯽鯾鯿鰁鰂鰃鰆鰈鰉鰊鰋鰌鰍鰏鰐鰑鰒鰓鰕鰛鰜鰟鰠鰣鰤鰥鰦鰧鰨鰩鰫鰭鰮鰱鰲鰳鰵鰶鰷鰹鰺鰻鰼鰽鰾鱀鱂鱄鱅鱆鱇鱈鱉鱊鱒鱔鱖鱗鱘鱚鱝鱟鱠鱢鱣鱤鱧鱨鱭鱮鱯鱲鱷鱸鱺鳥鳧鳩鳬鳲鳳鳴鳶鳷鳼鳽鳾鴀鴃鴅鴆鴇',
  '鴉鴐鴒鴔鴕鴗鴛鴜鴝鴞鴟鴣鴥鴦鴨鴮鴯鴰鴲鴳鴴鴷鴻鴽鴿鵁鵂鵃鵊鵏鵐鵑鵒鵓鵚鵜鵝鵟鵠鵡鵧鵩鵪鵫鵬鵮鵯鵰鵲鵷鵾鶄鶇鶉鶊鶌鶒鶓鶖鶗鶘鶚鶠鶡鶥鶦鶩鶪鶬鶭鶯鶰鶱鶲鶴鶹鶺鶻鶼鶿鷀鷁鷂鷄鷅鷉鷊鷐鷓鷔鷖鷗鷙鷚鷟鷣鷤鷥鷦鷨鷩鷫鷭鷯鷲鷳鷴鷷鷸鷹鷺鷽鷿鸂鸇鸊鸋鸌鸏鸑鸕鸗鸘鸚鸛鸝鸞鹵鹹鹺鹼鹽麗麥麨麩麪麫麬麯麲麳麴麵麷麼麽黃黌點黨黲黴黶黷黽黿鼂鼉鼕',
  '鼴齊齋齎齏齒齔齕齗齘齙齜齟齠齡齣齦齧齩齪齬齭齮齯齰齲齴齶齷齼齾龍龎龐龑龓龔龕龜龭龯鿁鿓',
].join('');

export const TRADITIONAL_TO_SIMPLIFIED_TO: string = [
  '丢并干乱亘亚伫布占并来仑侣局俣系𠇹伣侠伡私伥俩俫仓个们幸伦㑈伟㐽侧侦伪㐷杰伧伞备家佣偬传伛债伤倾偻仅佥侨仆伪𫢸侥偾雇价仪俊侬亿侩俭傤傧俦侪尽偿𠆲优𠋆储俪㑩傩傥俨凶兑儿兖内两册胄幂净冻𪞝凛凯别删刭则克刹刬刚剥剐剀创铲𠛅划札剧刘刽刿剑㓥剂㔉劲𠡠动务勋胜劳势𪟝勚劢勋励劝匀匦汇匮区协恤却即厍厕历厌厉厣参叁丛咤吴呐吕呙员𠯟呗𪠳念',
  '问启哑启唡㖞唤丧吃乔单哟呛啬唝吗呜唢𠮶哔𪡏叹喽啯呕啧尝唛哗𪡃唠啸叽𪡞哓呒𪡀啴恶𠯠嘘㖊咝𪡋哒哝哕嗳哙喷吨当咛吓哜尝噜啮𪠸咽呖𠰷咙向亸喾严嘤𪢕啭嗫嚣𠱞冁呓啰苏嘱𪢠囱囵国围园圆图团𪢮坝垭𫭢𪣆采执坚垩垴𪣒埚尧报场块茔垲埘涂冢坞埙尘𫭟堑𪣻垫坠𫮃堕坛𪢸坟垯墙垦坛𡒄垱埙压𡋤垒圹垆坛坏垄垅坜𪤚坝塆壮壶壸寿够梦伙夹奂奥奁夺奖奋姹妆姗奸𫰛',
  '娱娄𫝫妇娅𫝨娲妫㛀媪妈袅妪妩娴娴婳妫媭𫝬娆婵娇嫱嫒𪥰嬷𫝩嫔婴婶𪥿娘𫝮𫝭𪥫㛤娈𡠟孙学𡥧𪧀孪宫采𪧘寝实宁审写宽宠宝将专寻对导尴届尸屃屉屡层屦𪨗属冈峰岘岛峡崃昆岗仑峥岽岚岁𡶴𫶇㟥嵝崭岖𡺃嵚崂𡺄峤峣峄峃崄嵘𫝵岭屿岳𪩎岿峦巅岩𪨷𪩘巯卺帅师帐带帧帏㡎帼帻𪩷帜币𪩸帮帱并干几库厕厢厩厦庼荫厨厮𫷷庙厂庑废广𪪞廪庐厅弑吊弪张强𪪼𫸩别弹弥弯',
  '录汇彟彦雕彨佛后径从徕复征彻𪫌恒耻悦悮怅闷凄恶恼恽恻爱惬悫怆恺𢙏忾栗态愠惨惭恸惯悫怄怂虑悭庆㥪戚欲忧惫怜凭愦慭惮𢙒愤悯怃宪忆𪫺𢙐𢙓恳应怿懔𢠁蒙怼懑㤽恹惩懒怀悬忏惧慑恋戆戋戗戬战戯戏户捍抛拼捝挲挟舍扪挨卷扫抡㧏挜挣𪭵挂采拣扬换挥搄损摇捣扇揾抢𢫬𪭢掴掼搂挚抠抟折掺捞𪭾挦撑挠㧑挢掸拨𪮖抚扑揿挞挝捡拥掳择击挡㧟担据𪭧挤抬捣𢬍拟',
  '摈拧搁掷扩撷摆擞撸㧰扰摅撵𪮶拢拦撄搀撺携摄攒挛摊搅揽教敚败叙敌数敛毙𢽾敩斓斩断𣃁于旗既升时晋𬀪昼晕晖𬀩旸畅暂晔历昙晓𪰶向暧旷𣆐昽晒书会𦛨胧术东拐栅拐查𣐕杆栀𪱷枧𬂩条枭棁弃棋枨枣栋㭎栈栖梾桠㭏𣒌杨枫桢业极矩干杩荣榅桤构枪杠梿椠椁𣏢椮桨椢椝桩乐枞梁楼标枢𣗊㭤样𣔌榝㭴桪朴树桦椫桡桥机椭横𣓿檩柽档桧槚检樯𣘴梼台槟𪲛柠槛柜𪲎𬃊橹',
  '榈栉椟橼栎𪲮橱槠栌枥橥榇蘖栊榉樱栏榉𪳍权𣐤椤𪲔𪴙栾𣗋榄𣚚棂钦叹欧欤欢岁历归殁残殒𣨼殇㱮殚僵殓殡㱩歼杀壳壳毁殴𪵑毵牦毡氇气氢氩𣱝氲泛泛污决没冲况溯泄汹浃𬇙泾涚凉凄泪渌净凌沦渊涞浅涣减沨涡测浑凑𣲗浈涌汤沩准沟𪶄温浉涢湿沧灭涤荥汇沪滞渗卤浒浐滚满渔溇𬇹沤汉涟渍涨溆渐浆颍泼洁𣲘沩㴋潜𫞗润浔溃滗涠涩𣶩浇涝沄涧渑泽滪泶𬇕𫞚浍淀㳠浊',
  '浓㳡𣸣湿泞溁蒙浕济涛㳔滥潍滨溅泺滤𪵱澛𣽷滢渎㲿泻沈浏濒泸沥潇潆潴泷濑弥潋澜沣滠𫞝洒𪷽漓滩𣺼灏㳕湾滦滟滟灾为乌烃无𪸩炼炜烟茕焕烦炀㶽𪸕煴𤈶𤇄荧𤆡炝𤇹𤋏𬉼热颎炽𬊤烨灯炖烧𬊈烫焖营灿毁烛烩㶶熏烬焘𫞡𤇃𦶟烁炉𤇭烂𪹳𫞠争为爷尔床墙牍抵牵荦牦𪺭犊牺状狭狈𪺽狰犹狲犸呆狱狮𪺷奖独𤞃狯猃狝狞㺍获猎犷兽獭献猕猡𤞤𫞥现雕珐珲玮玚琐瑶莹玛玱𪻲',
  '𪻐琏𫞩𬍤𬍡𪻺琎玑瑷珰㻅环玙瑸𫞨玺𫞦璇𪻨𬍛琼珑璎𤦀瓒𤩽瓯瓮产产亩毕画异画当𪽈畴叠痉酸𪽪疴痖疯疡痪瘗疮疟瘆𪽷疭瘘瘘疗痨痫瘅𤶊愈疠瘪痴痒疖症疬癞癣瘿瘾痈瘫癫发皂皑𤾀疱皲皱杯盗盏尽监盘卢𪾔荡𪾣真眦众𪾢困睁睐眍䁖瞒𥆧瞆睑蒙𪾸𪾦眬瞩矫朱硁硖砗砚埼𥐻硕砀砜确码䂵硙砖硵碜碛矶硗䃅硚础𬒈𥐟碍矿砺砾矾𪿫砻秘禄祸祯祎祃御禅礼祢祷秃籼税秆䅉棱',
  '禀种称谷䅟稣积颖秾穑秽稳获穞窝洼穷窑窎窭窥窜窍窦灶窃𥩟竖𫁟竞笔笋笕䇲个笺筝札节范筑箧筼𥬠筿𬕂笃筛筚𥮾箦𫂆篓蓑箪简𫂃篑箫筜签帘篮𥫣𥬞筹䉤箓篯箨籁笼签笾簖篱箩吁粤粽糁粪粮团粝籴粜纟𫄙纠纪纣𬘓约红纡纥纨纫纹纳纽纾纯纰纼纱纮纸级纷纭纴𬘘𫄛纺䌷扎细绂绁绅纻绍绀绋绐绌𫄟终弦组䌹绊𫟃绗结绝𫄠绦绔绞络绚𫄢给𫄡绒𬘡绖统丝绛绝绢𫄨𦈌绑绡𬘫',
  '绠𦈋绨绣𫟄绤𬘩绥䌼捆经𫄧综𬘭缍𫄫绿𫟅绸绻𬘯𬘬线绶维绹绾纲网绷缀彩纶绺绮绽绰绫绵绲缁紧绯𦈏绿绪绬绱缃缄缂线缉缎𫟆缔缗缘𫄬缌编缓缅𫄭纬𦈕缑缈练缏𦈉𦈑缇致缊萦缙缢缒𫄰𦈔绉缣缊缞缚缜缟缛县绦缝𦈚缡缩𬙂𫄳纵缧䌸纤缦絷缕𫄲缥𦈐总绩𫄴绷缫缪𫄶𦈝𰬸缯𦈛织缮缭绕𦈎绣缋𫄤绳绘系𫄱茧缰缳缲缴𫄷𫄣䍁绎𦈡继缤缱䍀𫄸𬙊颣缬纩续累缠缨才𬙋纤𫄹缵𫄥缆',
  '钵䓨坛罂坛罚骂罢罗罴羁芈群羟羡义𫅗膻习玩翚翘翙耧耢圣闻联聪声耸聩聂职聍𫆏听聋肃胁脉胫唇𣍰修脱胀肾胨脶脑𣍯肿脚肠腽腘肤䏝胶𦝼腻𪱥胆脍脓脸脐膑𣎑腊胪脏脔臜卧临台与兴举旧铺馆舱𫇛舣舰舻艰艳刍苎兹荆庄茎荚苋𰰨华庵烟苌莱万荝莴叶荭𫈎荮苇药荤𫇭搜莼莳蒀莅𫇴苍荪席盖𦰏莲苁莼荜𬜬卜参蒌蒋葱茑荫𫈟𫇭荨蒇荞荬芸莸荛𫈵蒉荡芜萧𫈉蓣𫇽蕰𫉁荟蓟',
  '芗姜蔷荙莶荐萨䓕苧䓓苔荠蓝荩艺药薮䓖蕴苈𫉄蔼蔺萚蕲芦苏蕴苹藓蔹𦻕茏兰蓠萝蔂𬟁处虚虏号亏虬蛱蜕蚬𬟽蚀猬虾虱蜗蛳蚂萤䗖蝼螀𫋇蛰蝈螨𫋌𫊸虮蝉蛲虫𫊻蛏蚁𧏗蚃蝇虿蝎蛴蝾蚝𧏖蜡蛎𫊮蟏蛊蚕蛮𧑏众蔑术同胡卫冲衮夹袅里补装里制复裈袆裤裢褛亵𫌀裥裥袯𫋹袄𫋷𫋻裣裆褴袜摆衬𧝝袭襕𫌇核见觃规觅视觇𫌪觋觍觎亲觊觏觐觑𫌭觉𫌨览觌观觞觯触讠订讣计讯讧',
  '讨𬣙讦𫍙讱训讪讫托记讹𫍛讶𫍚讼䜣诀讷𫟞讻访设许诉诃诊注证𧮪诂诋𫟟讵诈𫍡诒𫍜诏评诐诇诎诅𬣞词咏诩询诣试诗𬣳诧诟诡诠诘话该详诜𫍣诙诖𫍥诔诛诓夸𫍪志认诳诶诞诱诮语诚诫诬误诰诵诲说𫍨说谁课𫍮𫟡谇𫍬诽𫍧谊訚调谄谆谈诿请诤诹诼谅𬣡论谂谀谍谞谝𬤊谥诨𫍩谔𫍳谛谐谏谕咨𫍱𫍰讳𬤇谙𫍯谌讽诸谚谖诺谋谒谓誊诌𫍸𫍷谎谜𫍲谧谑谡谤谦谥讲谢谣谣谟谪',
  '谬谫𫍹𫍴讴𫍵谨谩哗𫟠𰶎𫍻证𫍢谲讥𫍤𬤝谮识谯谭谱𫍽噪𫍦谵毁译议谴护诪誉谫读谉变詟䜩雠谗让谰谶赞谠谳溪岂竖丰艳猪𫎆豮狸猫𫎌䝙贝贞贠负财贡贫货贩贪贯责贮贳赀贰贵贬买贷贶费贴贻贸贺贲赂赁贿赅资贾贼赈赊宾赇赒赉赐𫎩赏𧹖赔赓贤卖贱赋赕质赍账赌䞐赖赗赚赙购赛赜𧹗贽赘赟赠𫎫赞赝赡赢赆𫎬赃赑赎赝𫎦赣赃赪赶赵趋趱迹践逾踊跄𫏐跸迹跖蹒踪𫏆跷',
  '𫏋跶趸踌跻跃䟢踯跞踬蹰𨀁跹𨅬蹑蹿躜躏躯𨉗车轧轨军𫐄轪轩轫𫐅𨐅轭𫐇𬨂软轷𫐉轸𫐊轱𫐈轴轵轺轲轶轼𫐌较𨐈辂辁辀载轾𪨶辄挽辅轻𫐏𫐐辆辎辉辋辍𫐎辊辇𫐑辈轮辌𫐓辑辏𬨎𫐒输辐辒辗舆辒毂辖辕辘𫐖转𫐕辙轿𫐗辚𫐘轰𫐙辔轹𫐆轳办辞辫辩农回径这连周进游运过达违遥逊递远溯适𫐷迟绕迁选遗辽迈还迩边逻逦郏邮郓乡邹邬郧𫑘邓𬩽郑邻郸𫑡邺郐邝酂郦腌酝丑酝',
  '蒏糖医酱酦𬪩𫑷酿衅酾酽释厘钅钆钇钌钊钉钋𫟲针𫓥钓钐扣钏𫓦钒𫟳𨰿𬬩钗钍钕钎䥺𬬱钯钫钘钭钥𫓪𫓧钚钠𨱂钝钩钤钣钑钞钮𫟴𫟵𫓨钧𨱁钟钙钬钛钪铌𨱄铈𨱃钶铃钴钹铍钰钸铀钿钾𨱅巨钻铊铉𬬿铇铋铂𫓬钷钳铆铅𫟷钺𫓭钵钩𬬸钲𬭁钼钽𬬹锫铏𫟹铰铒铬𫟸𫓴铪银𫓲𫟻铳铜𫓯𫓰铚𫟶铣铨铢铭铫铦衔铑铷铱铟铵铥铕铯铐铞锐𨱇销锈锑锉铝𰾄锒锌钡𨱈铤铗𬭎锋𫓶铻锊锓𫓵',
  '铘锄锃锔锇铓铺锐铖锆锂铽锍锯𬬮钢𬬭锞𨱋录锖锫锩铔锥锕锟锤锱铮锛𫓻𫓽𬭚锬锭锜钱𫓹𫓾锦锚锠锡锢错录锰表铼镎𫓸锝锨锪𨱉钫钔锴锳𫔂炼锅镀𫔄锷铡钖锻锽锸锲锘锹𬭤𨱎锾键锶锗针钟镁锿镅𫟿镑镰𫔅𬭩镕锁镉𫔈锤镈𨱏𫔇镃钨蓥镏铠铩锼镐镇镇𨱍镒镋镍镓鿔𨰾镌镎镞𨱌旋链𨱒镆镙𬭬镠镝铿锵𬭭镗镘镛铲镜镖镂𫔊𫓩錾镚铧镤镪䥽𬭸锈𫔌铙𨱑𫔍𫓱铴𫔎𨱓𨱔镣铹镦镡',
  '钟镫镢镨䦅锎锏镄𬭼𫓺镌镰䦃镯镭铁镮铎铛𫔁𫟼镱𰾭铸𫠁镬镔鉴鉴镲锧镴铄镳镥𬬻镧钥镵镶𫔔镊镩锣钻銮凿镢镋长门闩闪闫闬闭开闶𨸂闳闰𨸃闲闲间闵𫔯闸𫠂𫔰阂阁合阀闺闽阃阆闾阅阅𫔴阊阉阎阏阍阈阌阒板暗闱𬮱阔阕阑阇阗𫔶阘闿阖阙闯关阚阓阐辟阛闼陉陕升阵阴陈陆阳陧队阶𬮿陨际𬯎随险𬯀陦隐陇隶只隽虽双雏杂鸡离难云电沾霡𫕥雾𪵣霁雳霭叇灵叆靓静靔腼',
  '𫖃靥巩绱秋鞒𫖇缰鞑千鞯韦韧韨韩韪𫠅𫖔韬鞲韫𫖒韵响页顶顷项顺顸须顼颂𫠆颀颃预顽颁顿𬱖颇领颌𬱟颉颐颏𫖯头颒颊颋颕𫖳颔颈颓频颓𩓋𩖖𫖶颗题额颚颜颙颛颜𫖮愿颡颠类颟𫖹颢顾颤颥显颦颅颞颧风飐飑飒𩙥台刮飓𩙪飔飏飖飕𩙫飗飘飙飚𫗋飞饣饥饤饦𫗞饨饪饫饬饭飧饮饴𫗢𫗣饲饱饰饳饺饸饼糍饷养饵饹饻饽馁饿𫗦馂饾𫗧余肴馄馃饯馅𫗠𫗪馆𫗬𫗥糊𫗮糇饧喂馉馇',
  '𩠌馎饩馏馊馌馍馒馐馑馓馈馔饥饶飨𫗴餍馋𫗵𫗩馕马驭冯𫘛驮驰驯驲𫘜驳𫘝𬳶𫘟𩧨驻驽驹𬳵驵驾骀驸𩧫驶驼𫘞驷骂骈𫘠𩧲𩧴𬳽𫘡骇骃骆𩧺骎𫘣𬳿骏骋骍𫘤𫘧骓𫘥𫘦骔骒骑骐𬴂𩨀骛骗𩨊𫘩𩨃𬴃𩨈𫘨骙䯄𩨄骞骘骝腾𫘬𫘫𫘪驺骚骟𫘭𫠋骡蓦骜骖骠骢驱骅𩧯骕骁𬴊骣𫘯骄验𫘰惊驿骤驴骧骥骦𫘱骊骉肮髅脏体髌髋发松胡𩭹须𫘽鬓斗闹哄阋阄郁鬶魉魇鱼鱽𫚉鱾𩽹𫚌鲀鲁鲂𫚍鱿',
  '鲄𫠐𬶍鲅鲆𫚒𫚑𫚖𬶋鲌鲉鲏鲇鲐鲍鲋鲊鲒鲘鲞鲕𩽾𬶏𬶐䲟𫚓鲖鲔鲛鲑鲜𫚗𫚔鲓𫚛鲪𩾃鲝𫚚鲧鲠𩾁𫚙鲩鲤鲨鲬鲻鲯鲭鲞鲷鲴𫚡鲱鲵鲲鲳鲸鲮鲰𫚞鲶𩾇鲺𩽼鳀𬶟鲫𫚣鳊鳈鲗鳂䲠鲽鳇𬶠𫚢䲡鳅鲾鳄𫚊鳆鳃𫚥鳁鳒鳑鳋鲥𫚕鳏𫚤䲢鳎鳐𫚦鳍鳁鲢鳌鳓鳘𬶭鲦鲣鲹鳗鳛𫚧鳔𬶨鳉𫚋鳙𫠒𩾌鳕鳖𫚪鳟鳝鳜鳞鲟𬶮鲼鲎鲙𫚫鳣鳡鳢鲿鲚𫚈鳠𫚭鳄鲈鲡鸟凫鸠凫鸤凤鸣鸢𫛛𪉃𫛚䴓𫛜𫛞𫛝鸩鸨',
  '鸦𫛤鸰𫛡鸵𫁡鸳𪉈鸲鸮鸱鸪𫛣鸯鸭𫛦鸸鸹𪉆𫛩鸻䴕鸿𫛪鸽䴔鸺鸼𫛥𬷕鹀鹃鹆鹁𪉍鹈鹅𫛭鹄鹉𫛨𫛳鹌𫛱鹏鹐鹎雕鹊鹓鹍䴖鸫鹑鹒𫛵𫛶鹋鹙𫛸鹕鹗𬸘鹖鹛𫛷鹜䴗鸧𫛯莺𫛫𬸣鹟鹤鹠鹡鹘鹣鹚鹚鹢鹞鸡𫛽䴘鹝𫜀鹧𪉑鹥鸥鸷鹨𬸦𫜃𫛴鸶鹪𪉊𫜁鹔𬸪鹩鹫鹇鹇𫜄鹬鹰鹭鸴𬸯㶉鹯䴙𫛢鹱鹲𬸚鸬𫛟鹴鹦鹳鹂鸾卤咸鹾碱盐丽麦𪎊麸面面𤿲曲𪎉𪎌曲面𫜑么么黄黉点党黪霉黡黩黾鼋鼌鼍冬',
  '鼹齐斋赍齑齿龀龁龂𬹼龅龇龃龆龄出龈啮𫜪龊龉𫜭𬺈𫠜𫜬龋𫜮腭龌𬺓𫜰龙厐庞䶮𫜲龚龛龟𩨎𨱆䜤鿒',
].join('');

export const SIMPLIFIED_TO_TRADITIONAL_FROM: string = [
  '个们为说时对现会机关开头无来实体电点门问见万与书买东业义乐习乡云亚产亲亿仅从仓仪价众优伟传伤伦伪余侦侧债倾储儿党兰养军农写决冻准几凤击刘则刚创剧动劳势区医华单卫厂厅历压县发变号台叶后吓听启员响吗呗国图圆场块坚坛坝处备复够奖孙学宁宝审宽专寻导寿将尔尘尝岁岂岗岛峡师帐帮带干广庄庆应庙废张强归当录彻征志忆忧怀态怜总恳悬惧戏龙',
  '丢并乱亘伫布占仑侣局俣系𠇹伣侠伡私伥俩俫幸㑈㐽㐷杰伧伞家佣偬伛偻佥侨仆𫢸侥偾雇俊侬侩俭傤傧俦侪尽偿𠆲𠋆俪㑩傩傥俨凶兑兖内两册胄幂净𪞝凛凯别删刭克刹刬剥剐剀铲𠛅划札刽刿剑㓥剂㔉劲𠡠务勋胜𪟝勚劢励劝匀匦汇匮协恤却即厍厕厌厉厣参叁丛咤吴呐吕呙𠯟𪠳念哑唡㖞唤丧吃乔哟呛啬唝呜唢𠮶哔𪡏叹喽啯呕啧唛哗𪡃唠啸叽𪡞哓呒𪡀啴恶𠯠嘘㖊咝𪡋哒',
  '哝哕嗳哙喷吨咛哜噜啮𪠸咽呖𠰷咙向亸喾严嘤𪢕啭嗫嚣𠱞冁呓啰苏嘱𪢠囱囵围园团𪢮垭𫭢𪣆采执垩垴𪣒埚尧报茔垲埘涂冢坞埙𫭟堑𪣻垫坠𫮃堕𪢸坟垯墙垦𡒄垱𡋤垒圹垆坏垄垅坜𪤚塆壮壶壸梦伙夹奂奥奁夺奋姹妆姗奸𫰛娱娄𫝫妇娅𫝨娲妫㛀媪妈袅妪妩娴婳媭𫝬娆婵娇嫱嫒𪥰嬷𫝩嫔婴婶𪥿娘𫝮𫝭𪥫㛤娈𡠟𡥧𪧀孪宫𪧘寝宠尴届尸屃屉屡层屦𪨗属冈峰岘崃昆峥岽岚𡶴𫶇㟥',
  '嵝崭岖𡺃嵚崂𡺄峤峣峄峃崄嵘𫝵岭屿岳𪩎岿峦巅岩𪨷𪩘巯卺帅帧帏㡎帼帻𪩷帜币𪩸帱库厢厩厦庼荫厨厮𫷷庑𪪞廪庐弑吊弪𪪼𫸩弹弥弯彟彦雕彨佛径徕𪫌恒耻悦悮怅闷凄恼恽恻爱惬悫怆恺𢙏忾栗愠惨惭恸惯怄怂虑悭㥪戚欲惫凭愦慭惮𢙒愤悯怃宪𪫺𢙐𢙓怿懔𢠁蒙怼懑㤽恹惩懒忏慑恋戆戋戗戬战戯户捍抛拼捝挲挟舍扪挨卷扫抡㧏挜挣𪭵挂拣扬换挥搄损摇捣扇揾抢𢫬𪭢掴',
  '掼搂挚抠抟折掺捞𪭾挦撑挠㧑挢掸拨𪮖抚扑揿挞挝捡拥掳择挡㧟担据𪭧挤抬𢬍拟摈拧搁掷扩撷摆擞撸㧰扰摅撵𪮶拢拦撄搀撺携摄攒挛摊搅揽教敚败叙敌数敛毙𢽾敩斓斩断𣃁于旗既升晋𬀪昼晕晖𬀩旸畅暂晔昙晓𪰶暧旷𣆐昽晒𦛨胧术拐栅查𣐕杆栀𪱷枧𬂩条枭棁弃棋枨枣栋㭎栈栖梾桠㭏𣒌杨枫桢极矩杩荣榅桤构枪杠梿椠椁𣏢椮桨椢椝桩枞梁楼标枢𣗊㭤样𣔌榝㭴桪朴树桦',
  '椫桡桥椭横𣓿檩柽档桧槚检樯𣘴梼槟𪲛柠槛柜𪲎𬃊橹榈栉椟橼栎𪲮橱槠栌枥橥榇蘖栊榉樱栏𪳍权𣐤椤𪲔𪴙栾𣗋榄𣚚棂钦欧欤欢殁残殒𣨼殇㱮殚僵殓殡㱩歼杀壳毁殴𪵑毵牦毡氇气氢氩𣱝氲泛污没冲况溯泄汹浃𬇙泾涚凉泪渌凌沦渊涞浅涣减沨涡测浑凑𣲗浈涌汤沩沟𪶄温浉涢湿沧灭涤荥沪滞渗卤浒浐滚满渔溇𬇹沤汉涟渍涨溆渐浆颍泼洁𣲘㴋潜𫞗润浔溃滗涠涩𣶩浇涝沄涧',
  '渑泽滪泶𬇕𫞚浍淀㳠浊浓㳡𣸣泞溁浕济涛㳔滥潍滨溅泺滤𪵱澛𣽷滢渎㲿泻沈浏濒泸沥潇潆潴泷濑潋澜沣滠𫞝洒𪷽漓滩𣺼灏㳕湾滦滟灾乌烃𪸩炼炜烟茕焕烦炀㶽𪸕煴𤈶𤇄荧𤆡炝𤇹𤋏𬉼热颎炽𬊤烨灯炖烧𬊈烫焖营灿烛烩㶶熏烬焘𫞡𤇃𦶟烁炉𤇭烂𪹳𫞠争爷床牍抵牵荦𪺭犊牺状狭狈𪺽狰犹狲犸呆狱狮𪺷独𤞃狯猃狝狞㺍获猎犷兽獭献猕猡𤞤𫞥珐珲玮玚琐瑶莹玛玱𪻲𪻐琏𫞩𬍤',
  '𬍡𪻺琎玑瑷珰㻅环玙瑸𫞨玺𫞦璇𪻨𬍛琼珑璎𤦀瓒𤩽瓯瓮亩毕画异𪽈畴叠痉酸𪽪疴痖疯疡痪瘗疮疟瘆𪽷疭瘘疗痨痫瘅𤶊愈疠瘪痴痒疖症疬癞癣瘿瘾痈瘫癫皂皑𤾀疱皲皱杯盗盏监盘卢𪾔荡𪾣真眦𪾢困睁睐眍䁖瞒𥆧瞆睑𪾸𪾦眬瞩矫朱硁硖砗砚埼𥐻硕砀砜确码䂵硙砖硵碜碛矶硗䃅硚础𬒈𥐟碍矿砺砾矾𪿫砻秘禄祸祯祎祃御禅礼祢祷秃籼税秆䅉棱禀种称谷䅟稣积颖秾穑秽稳穞',
  '窝洼穷窑窎窭窥窜窍窦灶窃𥩟竖𫁟竞笔笋笕䇲笺筝节范筑箧筼𥬠筿𬕂笃筛筚𥮾箦𫂆篓蓑箪简𫂃篑箫筜签帘篮𥫣𥬞筹䉤箓篯箨籁笼笾簖篱箩吁粤粽糁粪粮粝籴粜纟𫄙纠纪纣𬘓约红纡纥纨纫纹纳纽纾纯纰纼纱纮纸级纷纭纴𬘘𫄛纺䌷扎细绂绁绅纻绍绀绋绐绌𫄟终弦组䌹绊𫟃绗结绝𫄠绦绔绞络绚𫄢给𫄡绒𬘡绖统丝绛绢𫄨𦈌绑绡𬘫绠𦈋绨绣𫟄绤𬘩绥䌼捆经𫄧综𬘭缍𫄫绿𫟅绸',
  '绻𬘯𬘬线绶维绹绾纲网绷缀彩纶绺绮绽绰绫绵绲缁紧绯𦈏绪绬绱缃缄缂缉缎𫟆缔缗缘𫄬缌编缓缅𫄭纬𦈕缑缈练缏𦈉𦈑缇致缊萦缙缢缒𫄰𦈔绉缣缞缚缜缟缛缝𦈚缡缩𬙂𫄳纵缧䌸纤缦絷缕𫄲缥𦈐绩𫄴缫缪𫄶𦈝𰬸缯𦈛织缮缭绕𦈎缋𫄤绳绘𫄱茧缰缳缲缴𫄷𫄣䍁绎𦈡继缤缱䍀𫄸𬙊颣缬纩续累缠缨才𬙋𫄹缵𫄥缆钵䓨罂罚骂罢罗罴羁芈群羟羡𫅗膻玩翚翘翙耧耢圣闻联聪声耸聩聂',
  '职聍𫆏聋肃胁脉胫唇𣍰修脱胀肾胨脶脑𣍯肿脚肠腽腘肤䏝胶𦝼腻𪱥胆脍脓脸脐膑𣎑腊胪脏脔臜卧临兴举旧铺馆舱𫇛舣舰舻艰艳刍苎兹荆茎荚苋𰰨庵苌莱荝莴荭𫈎荮苇药荤𫇭搜莼莳蒀莅𫇴苍荪席盖𦰏莲苁荜𬜬卜蒌蒋葱茑𫈟荨蒇荞荬芸莸荛𫈵蒉芜萧𫈉蓣𫇽蕰𫉁荟蓟芗姜蔷荙莶荐萨䓕苧䓓苔荠蓝荩艺薮䓖蕴苈𫉄蔼蔺萚蕲芦苹藓蔹𦻕茏蓠萝蔂𬟁虚虏亏虬蛱蜕蚬𬟽蚀猬虾虱',
  '蜗蛳蚂萤䗖蝼螀𫋇蛰蝈螨𫋌𫊸虮蝉蛲虫𫊻蛏蚁𧏗蚃蝇虿蝎蛴蝾蚝𧏖蜡蛎𫊮蟏蛊蚕蛮𧑏蔑同胡衮里补装制裈袆裤裢褛亵𫌀裥袯𫋹袄𫋷𫋻裣裆褴袜衬𧝝袭襕𫌇核觃规觅视觇𫌪觋觍觎觊觏觐觑𫌭觉𫌨览觌观觞觯触讠订讣计讯讧讨𬣙讦𫍙讱训讪讫托记讹𫍛讶𫍚讼䜣诀讷𫟞讻访设许诉诃诊注证𧮪诂诋𫟟讵诈𫍡诒𫍜诏评诐诇诎诅𬣞词咏诩询诣试诗𬣳诧诟诡诠诘话该详诜𫍣诙诖',
  '𫍥诔诛诓夸𫍪认诳诶诞诱诮语诚诫诬误诰诵诲𫍨谁课𫍮𫟡谇𫍬诽𫍧谊訚调谄谆谈诿请诤诹诼谅𬣡论谂谀谍谞谝𬤊谥诨𫍩谔𫍳谛谐谏谕咨𫍱𫍰讳𬤇谙𫍯谌讽诸谚谖诺谋谒谓誊诌𫍸𫍷谎谜𫍲谧谑谡谤谦讲谢谣谟谪谬谫𫍹𫍴讴𫍵谨谩𫟠𰶎𫍻𫍢谲讥𫍤𬤝谮识谯谭谱𫍽噪𫍦谵译议谴护诪誉读谉詟䜩雠谗让谰谶赞谠谳溪丰猪𫎆豮狸猫𫎌䝙贝贞贠负财贡贫货贩贪贯责贮贳赀贰贵',
  '贬贷贶费贴贻贸贺贲赂赁贿赅资贾贼赈赊宾赇赒赉赐𫎩赏𧹖赔赓贤卖贱赋赕质赍账赌䞐赖赗赚赙购赛赜𧹗贽赘赟赠𫎫赝赡赢赆𫎬赃赑赎𫎦赣赪赶赵趋趱迹践逾踊跄𫏐跸跖蹒踪𫏆跷𫏋跶趸踌跻跃䟢踯跞踬蹰𨀁跹𨅬蹑蹿躜躏躯𨉗车轧轨𫐄轪轩轫𫐅𨐅轭𫐇𬨂软轷𫐉轸𫐊轱𫐈轴轵轺轲轶轼𫐌较𨐈辂辁辀载轾𪨶辄挽辅轻𫐏𫐐辆辎辉辋辍𫐎辊辇𫐑辈轮辌𫐓辑辏𬨎𫐒输辐辒辗舆',
  '毂辖辕辘𫐖转𫐕辙轿𫐗辚𫐘轰𫐙辔轹𫐆轳办辞辫辩回这连周进游运过达违遥逊递远适𫐷迟迁选遗辽迈还迩边逻逦郏邮郓邹邬郧𫑘邓𬩽郑邻郸𫑡邺郐邝酂郦腌酝丑蒏糖酱酦𬪩𫑷酿衅酾酽释厘钅钆钇钌钊钉钋𫟲针𫓥钓钐扣钏𫓦钒𫟳𨰿𬬩钗钍钕钎䥺𬬱钯钫钘钭钥𫓪𫓧钚钠𨱂钝钩钤钣钑钞钮𫟴𫟵𫓨钧𨱁钟钙钬钛钪铌𨱄铈𨱃钶铃钴钹铍钰钸铀钿钾𨱅巨钻铊铉𬬿铇铋铂𫓬钷钳',
  '铆铅𫟷钺𫓭𬬸钲𬭁钼钽𬬹锫铏𫟹铰铒铬𫟸𫓴铪银𫓲𫟻铳铜𫓯𫓰铚𫟶铣铨铢铭铫铦衔铑铷铱铟铵铥铕铯铐铞锐𨱇销锈锑锉铝𰾄锒锌钡𨱈铤铗𬭎锋𫓶铻锊锓𫓵铘锄锃锔锇铓铖锆锂铽锍锯𬬮钢𬬭锞𨱋锖锩铔锥锕锟锤锱铮锛𫓻𫓽𬭚锬锭锜钱𫓹𫓾锦锚锠锡锢错锰表铼镎𫓸锝锨锪𨱉钔锴锳𫔂锅镀𫔄锷铡钖锻锽锸锲锘锹𬭤𨱎锾键锶锗镁锿镅𫟿镑镰𫔅𬭩镕锁镉𫔈镈𨱏𫔇镃钨蓥镏铠',
  '铩锼镐镇𨱍镒镋镍镓鿔𨰾镌镞𨱌旋链𨱒镆镙𬭬镠镝铿锵𬭭镗镘镛镜镖镂𫔊𫓩錾镚铧镤镪䥽𬭸𫔌铙𨱑𫔍𫓱铴𫔎𨱓𨱔镣铹镦镡镫镢镨䦅锎锏镄𬭼𫓺䦃镯镭铁镮铎铛𫔁𫟼镱𰾭铸𫠁镬镔鉴镲锧镴铄镳镥𬬻镧镵镶𫔔镊镩锣銮凿长闩闪闫闬闭闶𨸂闳闰𨸃闲间闵𫔯闸𫠂𫔰阂阁合阀闺闽阃阆闾阅𫔴阊阉阎阏阍阈阌阒板暗闱𬮱阔阕阑阇阗𫔶阘闿阖阙闯阚阓阐辟阛闼陉陕阵阴陈陆阳陧',
  '队阶𬮿陨际𬯎随险𬯀陦隐陇隶只隽虽双雏杂鸡离难沾霡𫕥雾𪵣霁雳霭叇灵叆靓静靔腼𫖃靥巩秋鞒𫖇鞑千鞯韦韧韨韩韪𫠅𫖔韬鞲韫𫖒韵页顶顷项顺顸须顼颂𫠆颀颃预顽颁顿𬱖颇领颌𬱟颉颐颏𫖯颒颊颋颕𫖳颔颈颓频𩓋𩖖𫖶颗题额颚颜颙颛𫖮愿颡颠类颟𫖹颢顾颤颥显颦颅颞颧风飐飑飒𩙥刮飓𩙪飔飏飖飕𩙫飗飘飙飚𫗋飞饣饥饤饦𫗞饨饪饫饬饭飧饮饴𫗢𫗣饲饱饰饳饺饸饼糍',
  '饷饵饹饻饽馁饿𫗦馂饾𫗧肴馄馃饯馅𫗠𫗪𫗬𫗥糊𫗮糇饧喂馉馇𩠌馎饩馏馊馌馍馒馐馑馓馈馔饶飨𫗴餍馋𫗵𫗩馕马驭冯𫘛驮驰驯驲𫘜驳𫘝𬳶𫘟𩧨驻驽驹𬳵驵驾骀驸𩧫驶驼𫘞驷骈𫘠𩧲𩧴𬳽𫘡骇骃骆𩧺骎𫘣𬳿骏骋骍𫘤𫘧骓𫘥𫘦骔骒骑骐𬴂𩨀骛骗𩨊𫘩𩨃𬴃𩨈𫘨骙䯄𩨄骞骘骝腾𫘬𫘫𫘪驺骚骟𫘭𫠋骡蓦骜骖骠骢驱骅𩧯骕骁𬴊骣𫘯骄验𫘰惊驿骤驴骧骥骦𫘱骊骉肮髅髌髋松𩭹𫘽鬓',
  '斗闹哄阋阄郁鬶魉魇鱼鱽𫚉鱾𩽹𫚌鲀鲁鲂𫚍鱿鲄𫠐𬶍鲅鲆𫚒𫚑𫚖𬶋鲌鲉鲏鲇鲐鲍鲋鲊鲒鲘鲞鲕𩽾𬶏𬶐䲟𫚓鲖鲔鲛鲑鲜𫚗𫚔鲓𫚛鲪𩾃鲝𫚚鲧鲠𩾁𫚙鲩鲤鲨鲬鲻鲯鲭鲷鲴𫚡鲱鲵鲲鲳鲸鲮鲰𫚞鲶𩾇鲺𩽼鳀𬶟鲫𫚣鳊鳈鲗鳂䲠鲽鳇𬶠𫚢䲡鳅鲾鳄𫚊鳆鳃𫚥鳁鳒鳑鳋鲥𫚕鳏𫚤䲢鳎鳐𫚦鳍鲢鳌鳓鳘𬶭鲦鲣鲹鳗鳛𫚧鳔𬶨鳉𫚋鳙𫠒𩾌鳕鳖𫚪鳟鳝鳜鳞鲟𬶮鲼鲎鲙𫚫鳣鳡鳢鲿鲚𫚈鳠𫚭鲈鲡',
  '鸟凫鸠鸤鸣鸢𫛛𪉃𫛚䴓𫛜𫛞𫛝鸩鸨鸦𫛤鸰𫛡鸵𫁡鸳𪉈鸲鸮鸱鸪𫛣鸯鸭𫛦鸸鸹𪉆𫛩鸻䴕鸿𫛪鸽䴔鸺鸼𫛥𬷕鹀鹃鹆鹁𪉍鹈鹅𫛭鹄鹉𫛨𫛳鹌𫛱鹏鹐鹎鹊鹓鹍䴖鸫鹑鹒𫛵𫛶鹋鹙𫛸鹕鹗𬸘鹖鹛𫛷鹜䴗鸧𫛯莺𫛫𬸣鹟鹤鹠鹡鹘鹣鹚鹢鹞𫛽䴘鹝𫜀鹧𪉑鹥鸥鸷鹨𬸦𫜃𫛴鸶鹪𪉊𫜁鹔𬸪鹩鹫鹇𫜄鹬鹰鹭鸴𬸯㶉鹯䴙𫛢鹱鹲𬸚鸬𫛟鹴鹦鹳鹂鸾咸鹾碱盐丽麦𪎊麸面𤿲曲𪎉𪎌𫜑么黄黉黪霉黡黩黾',
  '鼋鼌鼍冬鼹齐斋齑齿龀龁龂𬹼龅龇龃龆龄出龈𫜪龊龉𫜭𬺈𫠜𫜬龋𫜮腭龌𬺓𫜰厐庞䶮𫜲龚龛龟𩨎𨱆䜤鿒',
].join('');

export const SIMPLIFIED_TO_TRADITIONAL_TO: string = [
  '個們為說時對現會機關開頭無來實體電點門問見萬與書買東業義樂習鄉雲亞產親億僅從倉儀價眾優偉傳傷倫偽餘偵側債傾儲兒黨蘭養軍農寫決凍準幾鳳擊劉則剛創劇動勞勢區醫華單衛廠廳歷壓縣發變號臺葉後嚇聽啟員響嗎唄國圖圓場塊堅壇壩處備復夠獎孫學寧寶審寬專尋導壽將爾塵嘗歲豈崗島峽師帳幫帶幹廣莊慶應廟廢張強歸當錄徹徵誌憶憂懷態憐總懇懸懼戲龍',
  '丟並亂亙佇佈佔侖侶侷俁係俓俔俠俥俬倀倆倈倖倲偑傌傑傖傘傢傭傯傴僂僉僑僕僤僥僨僱儁儂儈儉儎儐儔儕儘償儣儭儷儸儺儻儼兇兌兗內兩冊冑冪凈凙凜凱別刪剄剋剎剗剝剮剴剷剾劃劄劊劌劍劏劑劚勁勑務勛勝勣勩勱勵勸勻匭匯匱協卹卻卽厙厠厭厲厴參叄叢吒吳吶呂咼哯唓唸啞啢喎喚喪喫喬喲嗆嗇嗊嗚嗩嗰嗶嗹嘆嘍嘓嘔嘖嘜嘩嘪嘮嘯嘰嘳嘵嘸嘺嘽噁噅噓噚噝噞噠',
  '噥噦噯噲噴噸嚀嚌嚕嚙嚛嚥嚦嚧嚨嚮嚲嚳嚴嚶嚽囀囁囂囃囅囈囉囌囑囒囪圇圍園團圞埡埨埬埰執堊堖堚堝堯報塋塏塒塗塚塢塤塸塹塿墊墜墠墮墲墳墶墻墾壈壋壗壘壙壚壞壟壠壢壣壪壯壺壼夢夥夾奐奧奩奪奮奼妝姍姦娙娛婁婡婦婭媈媧媯媰媼媽嫋嫗嫵嫺嫿嬃嬇嬈嬋嬌嬙嬡嬣嬤嬦嬪嬰嬸嬻孃孄孆孇孋孌孎孻孾孿宮寠寢寵尷屆屍屓屜屢層屨屩屬岡峯峴崍崑崢崬嵐嵼嵽嵾',
  '嶁嶄嶇嶈嶔嶗嶘嶠嶢嶧嶨嶮嶸嶹嶺嶼嶽巊巋巒巔巖巗巘巰巹帥幀幃幓幗幘幝幟幣幩幬庫廂廄廈廎廕廚廝廞廡廧廩廬弒弔弳彃彄彈彌彎彠彥彫彲彿徑徠徿恆恥悅悞悵悶悽惱惲惻愛愜愨愴愷愻愾慄慍慘慚慟慣慪慫慮慳慺慼慾憊憑憒憖憚憢憤憫憮憲憸憹懀懌懍懎懞懟懣懤懨懲懶懺懾戀戇戔戧戩戰戱戶扞拋拚挩挱挾捨捫捱捲掃掄掆掗掙掚掛揀揚換揮揯損搖搗搧搵搶摋摐摑',
  '摜摟摯摳摶摺摻撈撊撏撐撓撝撟撣撥撧撫撲撳撻撾撿擁擄擇擋擓擔據擟擠擡擫擬擯擰擱擲擴擷擺擻擼擽擾攄攆攋攏攔攖攙攛攜攝攢攣攤攪攬敎敓敗敘敵數斂斃斅斆斕斬斷斸於旂旣昇晉晛晝暈暉暐暘暢暫曄曇曉曊曖曠曥曨曬朥朧朮枴柵査桱桿梔梖梘梜條梟梲棄棊棖棗棟棡棧棲棶椏椲楇楊楓楨極榘榪榮榲榿構槍槓槤槧槨槫槮槳槶槼樁樅樑樓標樞樠樢樣樤樧樫樳樸樹樺',
  '樿橈橋橢橫橯檁檉檔檜檟檢檣檭檮檳檵檸檻櫃櫅櫍櫓櫚櫛櫝櫞櫟櫠櫥櫧櫨櫪櫫櫬櫱櫳櫸櫻欄欇權欍欏欐欑欒欓欖欘欞欽歐歟歡歿殘殞殢殤殨殫殭殮殯殰殲殺殻毀毆毊毿氂氈氌氣氫氬氭氳氾汙沒沖況泝洩洶浹浿涇涗涼淚淥淩淪淵淶淺渙減渢渦測渾湊湋湞湧湯溈溝溡溫溮溳溼滄滅滌滎滬滯滲滷滸滻滾滿漁漊漍漚漢漣漬漲漵漸漿潁潑潔潕潚潛潣潤潯潰潷潿澀澅澆澇澐澗',
  '澠澤澦澩澫澬澮澱澾濁濃濄濆濘濚濜濟濤濧濫濰濱濺濼濾濿瀂瀃瀅瀆瀇瀉瀋瀏瀕瀘瀝瀟瀠瀦瀧瀨瀲瀾灃灄灍灑灒灕灘灙灝灡灣灤灧災烏烴煇煉煒煙煢煥煩煬煱熂熅熉熌熒熓熗熚熡熰熱熲熾燀燁燈燉燒燖燙燜營燦燭燴燶燻燼燾爃爄爇爍爐爖爛爥爧爭爺牀牘牴牽犖犞犢犧狀狹狽猌猙猶猻獁獃獄獅獊獨獩獪獫獮獰獱獲獵獷獸獺獻獼玀玁珼琺琿瑋瑒瑣瑤瑩瑪瑲瑻瑽璉璊璕',
  '璗璝璡璣璦璫璯環璵璸璼璽璾璿瓄瓅瓊瓏瓔瓕瓚瓛甌甕畝畢畫異畼疇疊痙痠痮痾瘂瘋瘍瘓瘞瘡瘧瘮瘱瘲瘺療癆癇癉癐癒癘癟癡癢癤癥癧癩癬癭癮癰癱癲皁皚皟皰皸皺盃盜盞監盤盧盨盪眝眞眥睍睏睜睞瞘瞜瞞瞤瞶瞼矉矑矓矚矯硃硜硤硨硯碕碙碩碭碸確碼碽磑磚磠磣磧磯磽磾礄礎礐礒礙礦礪礫礬礮礱祕祿禍禎禕禡禦禪禮禰禱禿秈稅稈稏稜稟種稱穀穇穌積穎穠穡穢穩穭',
  '窩窪窮窯窵窶窺竄竅竇竈竊竚竪竱競筆筍筧筴箋箏節範築篋篔篘篠篢篤篩篳篸簀簂簍簑簞簡簢簣簫簹簽簾籃籅籋籌籔籙籛籜籟籠籩籪籬籮籲粵糉糝糞糧糲糴糶糹糺糾紀紂紃約紅紆紇紈紉紋納紐紓純紕紖紗紘紙級紛紜紝紞紟紡紬紮細紱紲紳紵紹紺紼紿絀絁終絃組絅絆絍絎結絕絙絛絝絞絡絢絥給絧絨絪絰統絲絳絹絺綀綁綃綄綆綇綈綉綋綌綎綏綐綑經綖綜綝綞綟綠綡綢',
  '綣綧綪綫綬維綯綰綱網綳綴綵綸綹綺綻綽綾綿緄緇緊緋緍緒緓緔緗緘緙緝緞緟締緡緣緤緦編緩緬緮緯緰緱緲練緶緷緸緹緻緼縈縉縊縋縍縎縐縑縗縛縝縞縟縫縬縭縮縯縰縱縲縳縴縵縶縷縸縹縺績繂繅繆繈繏繐繒繓織繕繚繞繟繢繨繩繪繬繭繮繯繰繳繶繷繸繹繻繼繽繾繿纁纆纇纈纊續纍纏纓纔纕纗纘纚纜缽罃罌罰罵罷羅羆羈羋羣羥羨羵羶翫翬翹翽耬耮聖聞聯聰聲聳聵聶',
  '職聹聻聾肅脅脈脛脣脥脩脫脹腎腖腡腦腪腫腳腸膃膕膚膞膠膢膩膹膽膾膿臉臍臏臗臘臚臟臠臢臥臨興舉舊舖舘艙艣艤艦艫艱艷芻苧茲荊莖莢莧菕菴萇萊萴萵葒葝葤葦葯葷蒍蒐蒓蒔蒕蒞蒭蒼蓀蓆蓋蓧蓮蓯蓽蔄蔔蔞蔣蔥蔦蔯蕁蕆蕎蕒蕓蕕蕘蕝蕢蕪蕭蕳蕷蕽薀薆薈薊薌薑薔薘薟薦薩薳薴薵薹薺藍藎藝藪藭藴藶藷藹藺蘀蘄蘆蘋蘚蘞蘟蘢蘺蘿虆虉虛虜虧虯蛺蛻蜆蝀蝕蝟蝦蝨',
  '蝸螄螞螢螮螻螿蟂蟄蟈蟎蟘蟜蟣蟬蟯蟲蟳蟶蟻蠀蠁蠅蠆蠍蠐蠑蠔蠙蠟蠣蠦蠨蠱蠶蠻蠾衊衕衚袞裏補裝製褌褘褲褳褸褻襀襇襏襓襖襗襘襝襠襤襪襯襰襲襴襵覈覎規覓視覘覛覡覥覦覬覯覲覷覹覺覼覽覿觀觴觶觸訁訂訃計訊訌討訏訐訑訒訓訕訖託記訛訜訝訞訟訢訣訥訨訩訪設許訴訶診註証詀詁詆詊詎詐詑詒詓詔評詖詗詘詛詝詞詠詡詢詣試詩詪詫詬詭詮詰話該詳詵詷詼詿',
  '誂誄誅誆誇誋認誑誒誕誘誚語誠誡誣誤誥誦誨誫誰課誳誴誶誷誹誺誼誾調諂諄談諉請諍諏諑諒諓論諗諛諜諝諞諟諡諢諣諤諥諦諧諫諭諮諯諰諱諲諳諴諶諷諸諺諼諾謀謁謂謄謅謆謉謊謎謏謐謔謖謗謙講謝謠謨謫謬謭謯謱謳謸謹謾譂譅譆譊譎譏譑譓譖識譙譚譜譞譟譨譫譯議譴護譸譽讀讅讋讌讎讒讓讕讖讚讜讞谿豐豬豵豶貍貓貗貙貝貞貟負財貢貧貨販貪貫責貯貰貲貳貴',
  '貶貸貺費貼貽貿賀賁賂賃賄賅資賈賊賑賒賓賕賙賚賜賝賞賟賠賡賢賣賤賦賧質賫賬賭賰賴賵賺賻購賽賾贃贄贅贇贈贉贋贍贏贐贑贓贔贖贚贛赬趕趙趨趲跡踐踰踴蹌蹔蹕蹠蹣蹤蹳蹺蹻躂躉躊躋躍躎躑躒躓躕躘躚躝躡躥躦躪軀軉車軋軌軏軑軒軔軕軗軛軜軝軟軤軨軫軬軲軷軸軹軺軻軼軾軿較輄輅輇輈載輊輋輒輓輔輕輖輗輛輜輝輞輟輢輥輦輨輩輪輬輮輯輳輶輷輸輻輼輾輿',
  '轂轄轅轆轇轉轊轍轎轐轔轗轟轠轡轢轣轤辦辭辮辯迴這連週進遊運過達違遙遜遞遠適遱遲遷選遺遼邁還邇邊邏邐郟郵鄆鄒鄔鄖鄟鄧鄩鄭鄰鄲鄳鄴鄶鄺酇酈醃醖醜醟醣醬醱醲醶釀釁釃釅釋釐釒釓釔釕釗釘釙釚針釟釣釤釦釧釨釩釲釳釴釵釷釹釺釾釿鈀鈁鈃鈄鈅鈆鈇鈈鈉鈋鈍鈎鈐鈑鈒鈔鈕鈖鈗鈛鈞鈠鈡鈣鈥鈦鈧鈮鈯鈰鈲鈳鈴鈷鈸鈹鈺鈽鈾鈿鉀鉁鉅鉆鉈鉉鉊鉋鉍鉑鉔鉕鉗',
  '鉚鉛鉝鉞鉠鉥鉦鉧鉬鉭鉮鉳鉶鉷鉸鉺鉻鉽鉾鉿銀銁銂銃銅銈銊銍銏銑銓銖銘銚銛銜銠銣銥銦銨銩銪銫銬銱銳銶銷銹銻銼鋁鋂鋃鋅鋇鋉鋌鋏鋐鋒鋗鋙鋝鋟鋠鋣鋤鋥鋦鋨鋩鋮鋯鋰鋱鋶鋸鋹鋼錀錁錂錆錈錏錐錒錕錘錙錚錛錜錝錞錟錠錡錢錤錥錦錨錩錫錮錯錳錶錸錼錽鍀鍁鍃鍄鍆鍇鍈鍉鍋鍍鍒鍔鍘鍚鍛鍠鍤鍥鍩鍬鍭鍮鍰鍵鍶鍺鎂鎄鎇鎈鎊鎌鎍鎓鎔鎖鎘鎙鎛鎝鎞鎡鎢鎣鎦鎧',
  '鎩鎪鎬鎭鎯鎰鎲鎳鎵鎶鎷鎸鏃鏆鏇鏈鏉鏌鏍鏏鏐鏑鏗鏘鏚鏜鏝鏞鏡鏢鏤鏥鏦鏨鏰鏵鏷鏹鏺鏻鏾鐃鐄鐇鐈鐋鐍鐎鐏鐐鐒鐓鐔鐙鐝鐠鐥鐦鐧鐨鐩鐪鐯鐲鐳鐵鐶鐸鐺鐼鐽鐿鑀鑄鑉鑊鑌鑑鑔鑕鑞鑠鑣鑥鑪鑭鑱鑲鑴鑷鑹鑼鑾鑿長閂閃閆閈閉閌閍閎閏閐閑間閔閗閘閝閞閡閣閤閥閨閩閫閬閭閱閵閶閹閻閼閽閾閿闃闆闇闈闉闊闋闌闍闐闑闒闓闔闕闖闞闠闡闢闤闥陘陝陣陰陳陸陽隉',
  '隊階隑隕際隤隨險隮隯隱隴隸隻雋雖雙雛雜雞離難霑霢霣霧霼霽靂靄靆靈靉靚靜靝靦靧靨鞏鞦鞽鞾韃韆韉韋韌韍韓韙韚韛韜韝韞韠韻頁頂頃項順頇須頊頌頍頎頏預頑頒頓頔頗領頜頠頡頤頦頫頮頰頲頴頵頷頸頹頻顂顃顅顆題額顎顏顒顓顗願顙顛類顢顣顥顧顫顬顯顰顱顳顴風颭颮颯颰颳颶颷颸颺颻颼颾飀飄飆飈飋飛飠飢飣飥飦飩飪飫飭飯飱飲飴飵飶飼飽飾飿餃餄餅餈',
  '餉餌餎餏餑餒餓餔餕餖餗餚餛餜餞餡餦餧餪餫餬餭餱餳餵餶餷餸餺餼餾餿饁饃饅饈饉饊饋饌饒饗饘饜饞饟饠饢馬馭馮馯馱馳馴馹馼駁駃駉駊駎駐駑駒駓駔駕駘駙駚駛駝駞駟駢駤駧駩駪駫駭駰駱駶駸駻駼駿騁騂騃騄騅騉騊騌騍騎騏騑騔騖騙騚騜騝騞騟騠騤騧騪騫騭騮騰騱騴騵騶騷騸騻騼騾驀驁驂驃驄驅驊驋驌驍驎驏驓驕驗驙驚驛驟驢驤驥驦驨驪驫骯髏髕髖鬆鬖鬠鬢',
  '鬥鬧鬨鬩鬮鬱鬹魎魘魚魛魟魢魥魦魨魯魴魵魷魺魽鮀鮁鮃鮄鮅鮆鮈鮊鮋鮍鮎鮐鮑鮒鮓鮚鮜鮝鮞鮟鮠鮡鮣鮤鮦鮪鮫鮭鮮鮯鮰鮳鮵鮶鮸鮺鮿鯀鯁鯄鯆鯇鯉鯊鯒鯔鯕鯖鯛鯝鯞鯡鯢鯤鯧鯨鯪鯫鯬鯰鯱鯴鯶鯷鯻鯽鯾鯿鰁鰂鰃鰆鰈鰉鰊鰋鰌鰍鰏鰐鰑鰒鰓鰕鰛鰜鰟鰠鰣鰤鰥鰦鰧鰨鰩鰫鰭鰱鰲鰳鰵鰶鰷鰹鰺鰻鰼鰽鰾鱀鱂鱄鱅鱆鱇鱈鱉鱊鱒鱔鱖鱗鱘鱚鱝鱟鱠鱢鱣鱤鱧鱨鱭鱮鱯鱲鱸鱺',
  '鳥鳧鳩鳲鳴鳶鳷鳼鳽鳾鴀鴃鴅鴆鴇鴉鴐鴒鴔鴕鴗鴛鴜鴝鴞鴟鴣鴥鴦鴨鴮鴯鴰鴲鴳鴴鴷鴻鴽鴿鵁鵂鵃鵊鵏鵐鵑鵒鵓鵚鵜鵝鵟鵠鵡鵧鵩鵪鵫鵬鵮鵯鵲鵷鵾鶄鶇鶉鶊鶌鶒鶓鶖鶗鶘鶚鶠鶡鶥鶦鶩鶪鶬鶭鶯鶰鶱鶲鶴鶹鶺鶻鶼鶿鷁鷂鷅鷉鷊鷐鷓鷔鷖鷗鷙鷚鷟鷣鷤鷥鷦鷨鷩鷫鷭鷯鷲鷳鷷鷸鷹鷺鷽鷿鸂鸇鸊鸋鸌鸏鸑鸕鸗鸘鸚鸛鸝鸞鹹鹺鹼鹽麗麥麨麩麪麬麯麲麳麷麼黃黌黲黴黶黷黽',
  '黿鼂鼉鼕鼴齊齋齏齒齔齕齗齘齙齜齟齠齡齣齦齩齪齬齭齮齯齰齲齴齶齷齼齾龎龐龑龓龔龕龜龭龯鿁鿓',
].join('');

export const FULLWIDTH_TO_ASCII_FROM: string = [
  '！＂＃＄％＆＇（）＊＋，－．／０１２３４５６７８９：；＜＝＞？＠ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺ［＼］＾＿｀ａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ｛｜｝～　',
].join('');

export const FULLWIDTH_TO_ASCII_TO: string = [
  '!"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~ ',
].join('');

export const PINYIN_DATA: string = `啊a/e 阿a/e 埃ai/zhi 挨ai 哎ai 唉ai 哀ai 皑ai 癌ai/yan 蔼ai 矮ai 艾ai/yi 碍ai 爱ai 隘ai/e 鞍an 氨an 安an 俺an/yan 按an 暗an 岸an 胺an/e 案an
肮ang/hang/gang 昂ang/yang 盎ang 凹ao/wa 敖ao 熬ao 翱ao 袄ao 傲ao 奥ao/yu/you 懊ao/yu 澳ao/yu 芭ba/pa 捌ba/bie 扒ba/pa/bai/bie 叭ba/pa 吧ba/pa 笆ba 八ba 疤ba 巴ba 拔ba/bo/bie/fa/bei 跋ba/bei 靶ba
把ba/pa 耙ba/pa 坝ba 霸ba/po 罢ba 爸ba 白bai/bo 柏bai/bo 百bai/bo/mo 摆bai 佰bai/mo 败bai 拜bai 稗bai 斑ban 班ban 搬ban/su 扳ban/pan 般ban/pan/bo 颁ban 板ban 版ban 扮ban/fen/huo 拌ban/pan
伴ban/pan 瓣ban 半ban/pan 办ban 绊ban 邦bang 帮bang 梆bang 榜bang/beng/pang/peng 膀bang/pang 绑bang 棒bang 磅bang/pang 蚌bang/beng/pi/feng 镑bang 傍bang/pang/beng/peng 谤bang 苞bao/pao/biao 胞bao/pao 包bao/pao/fu 褒bao 剥bo/bao/pu 薄bao/bo/bu 雹bao
保bao 堡bao/bu/pu 饱bao 宝bao 抱bao/pao/pou 报bao 暴bao/pu/bo 豹bao 鲍bao 爆bao/bo 杯bei 碑bei 悲bei 卑bei/bi/pi/ban 北bei 辈bei 背bei 贝bei 钡bei 倍bei/pei 狈bei 备bei 惫bei 焙bei
被bei/bi/pi 奔ben/fen 苯ben 本ben 笨ben 崩beng 绷beng 甭beng/qi 泵beng/pin/liu 蹦beng 迸beng 逼bi 鼻bi 比bi/pi 鄙bi 笔bi 彼bi 碧bi 蓖bi 蔽bi/bie/pie 毕bi 毙bi 毖bi 币bi/yin
庇bi/pi 痹bi 闭bi 敝bi 弊bi 必bi 辟pi/bi/mi 壁bi 臂bi/bei 避bi 陛bi 鞭bian 边bian 编bian 贬bian 扁bian/pian 便bian/pian 变bian 卞bian/pan 辨bian/ban/pian 辩bian 辫bian 遍bian 标biao
彪biao 膘biao/piao 表biao 鳖bie 憋bie 别bie 瘪bie 彬bin/ban 斌bin 濒bin 滨bin 宾bin 摈bin 兵bing 冰bing/ning 柄bing 丙bing 秉bing 饼bing 炳bing 病bing 并bing 玻bo 菠bo
播bo 拨bo 钵bo 波bo/bei/bi 博bo 勃bo 搏bo 铂bo 箔bo 伯bo/bai/mo/ba 帛bo 舶bo 脖bo 膊bo/po/lie 渤bo 泊po/bo 驳bo 捕bu 卜bo/bu/pu 哺bu/fu 补bu 埠bu 不bu/fou/fu 布bu
步bu 簿bu/bo 部bu/pou 怖bu 擦ca 猜cai 裁cai 材cai 才cai/zai 财cai 睬cai 踩cai/kui 采cai 彩cai 菜cai 蔡cai/sa/ca 餐can/sun 参can/cen/shen 蚕can/tian 残can 惭can 惨can 灿can 苍cang
舱cang 仓cang 沧cang 藏cang/zang 操cao 糙cao 槽cao/zao 曹cao 草cao/zao 厕ce/si 策ce 侧ce/ze/zhai 册ce/zha 测ce 层ceng 蹭ceng 插cha/zha 叉cha 茬cha/chi 茶cha 查cha/zha/chai 碴cha 搽cha 察cha/cui
岔cha 差cha/chai/ci/cuo/jie 诧cha 拆chai/che/chi/ca 柴chai/ci/zhai/zi 豺chai 搀chan 掺can/chan/shan 蝉chan 馋chan 谗chan 缠chan 铲chan 产chan 阐chan 颤chan/zhan 昌chang 猖chang 场chang 尝chang 常chang 长zhang/chang 偿chang 肠chang
厂chang/han/yan/an 敞chang/cheng/zheng 畅chang 唱chang 倡chang 超chao/tiao 抄chao/suo 钞chao 朝chao/zhao/zhu 嘲chao/zhao 潮chao 巢chao 吵chao/miao 炒chao 车che/ju 扯che 撤che 掣che 彻che 澈che 郴chen/lan 臣chen 辰chen 尘chen
晨chen 忱chen/dan 沉chen 陈chen 趁chen/zhen/nian 衬chen 撑cheng 称cheng/chen 城cheng 橙cheng/deng/chen 成cheng 呈cheng/kuang 乘cheng/sheng 程cheng 惩cheng 澄cheng/deng 诚cheng 承cheng/zheng 逞cheng/ying 骋cheng 秤cheng/ping 吃chi/qi 痴chi 持chi
匙shi/chi 池chi/tuo/che 迟chi 弛chi 驰chi 耻chi 齿chi 侈chi 尺chi/che 赤chi 翅chi 斥chi/che/zhe 炽chi 充chong 冲chong 虫chong/hui 崇chong 宠chong 抽chou 酬chou 畴chou 踌chou 稠chou/tiao/diao 愁chou/qiao/jiu
筹chou 仇chou/qiu/ju 绸chou 瞅chou 丑chou 臭chou/xiu 初chu 出chu 橱chu 厨chu 躇chu/chuo 锄chu 雏chu 滁chu 除chu/zhu/shu 楚chu 础chu 储chu 矗chu 搐chu 触chu 处chu 揣chuai/duo/zhui/tuan 川chuan
穿chuan/yuan 椽chuan 传chuan/zhuan 船chuan 喘chuan 串chuan/guan/quan 疮chuang 窗chuang/cong 幢chuang/zhuang 床chuang 闯chuang 创chuang 吹chui 炊chui 捶chui/duo 锤chui 垂chui/zhui 春chun 椿chun 醇chun 唇chun/zhen 淳chun/zhun 纯chun 蠢chun
戳chuo 绰chuo/chao 疵ci/zi/zhai/ji 茨ci 磁ci 雌ci 辞ci 慈ci 瓷ci 词ci 此ci 刺ci/qi 赐ci 次ci/zi 聪cong 葱cong/chuang 囱cong/chuang 匆cong 从cong/zong 丛cong 凑cou 粗cu 醋cu/zuo 簇cu/chuo/cou
促cu/chuo 蹿cuan 篡cuan 窜cuan 摧cui/zui/cuo 崔cui 催cui 脆cui 瘁cui 粹cui/sui 淬cui/zu 翠cui 村cun 存cun 寸cun 磋cuo 撮cuo/zuo/zui/zuan/chua 搓cuo/chai 措cuo/ze/ci 挫cuo/zuo 错cuo 搭da/ta 达da/ti/ta 答da
瘩da 打da 大da/dai/tai 呆dai/bao/ai 歹dai/e 傣dai 戴dai 带dai 殆dai 代dai 贷dai 袋dai 待dai 逮dai/di 怠dai/yi 耽dan 担dan/jie 丹dan 单dan/chan/shan 郸dan 掸dan/shan 胆dan/tan/da 旦dan 氮dan
但dan/tan/yan 惮dan 淡dan/yan/tan 诞dan 弹dan/tan 蛋dan 当dang 挡dang 党dang 荡dang 档dang 刀dao/diao 捣dao 蹈dao 倒dao 岛dao 祷dao 导dao 到dao 稻dao 悼dao 道dao 盗dao 德de
得de/dei 的de/di 蹬deng 灯deng/ding 登deng/de 等deng 瞪deng 凳deng 邓deng/shan 堤di/ti/shi/wei 低di 滴di 迪di 敌di/hua 笛di 狄di/ti 涤di 翟di/zhai 嫡di 抵di/zhi/qi 底di/de 地di/de 蒂di 第di
帝di 弟di/ti/tui 递di 缔di 颠dian 掂dian 滇dian/tian/zhen 碘dian 点dian 典dian/tian 靛dian 垫dian 电dian 佃dian/tian 甸dian/tian/sheng/ying 店dian 惦dian 奠dian/ting/ding/zheng/zun 淀dian 殿dian 碉diao 叼diao 雕diao 凋diao
刁diao 掉diao/nuo 吊diao 钓diao 调diao/tiao 跌die/tu 爹die 碟die/she 蝶die/tie 迭die/yi/da 谍die 叠die 丁ding/zheng 盯ding/cheng 叮ding 钉ding 顶ding 鼎ding/zhen 锭ding 定ding 订ding 丢diu 东dong 冬dong
董dong/zhong 懂dong 动dong 栋dong 侗dong/tong 恫dong/tong 冻dong 洞dong/tong 兜dou 抖dou 斗dou/zhu 陡dou 豆dou 逗dou/zhu/tou/qi 痘dou 都dou/du 督du 毒du/dai 犊du 独du 读du/dou 堵du/zhe 睹du 赌du
杜du/tu 镀du 肚du 度du/duo/zhai 渡du 妒du 端duan 短duan 锻duan 段duan 断duan 缎duan 堆dui/zui 兑dui/rui/duo 队dui 对dui 墩dun 吨dun/tun 蹲dun/zun/cun/cuan/qun 敦dun/dui/tuan/diao/dao/zhun/tun 顿dun/du 囤dun/tun 钝dun 盾dun/shun/yun
遁dun/qun/xun 掇duo/zhuo 哆duo/chi/zha/die 多duo 夺duo 垛duo 躲duo 朵duo 跺duo 舵duo 剁duo 惰duo/tuo 堕duo/hui 蛾e/yi 峨e 鹅e 俄e 额e 讹e 娥e 恶e/wu 厄e 扼e 遏e
鄂e 饿e 恩en 而er/neng 儿er/ren 耳er/reng 尔er 饵er 洱er 二er 贰er 发fa 罚fa 筏fa 伐fa 乏fa 阀fa 法fa 珐fa 藩fan 帆fan 番fan/pan/bo/po/pi 翻fan 樊fan
矾fan 钒fan 繁fan/po/pan 凡fan 烦fan 反fan 返fan 范fan 贩fan 犯fan 饭fan 泛fan/feng/fa 坊fang 芳fang 方fang/pang/wang/feng 肪fang 房fang/pang 防fang 妨fang 仿fang/pang 访fang 纺fang 放fang 菲fei
非fei 啡fei/pei/pai/bai 飞fei 肥fei/bi 匪fei/fen 诽fei 吠fei 肺fei/pei 废fei 沸fei/fu 费fei 芬fen 酚fen 吩fen/pen 氛fen 分fen 纷fen 坟fen 焚fen 汾fen/pen 粉fen 奋fen/kang 份fen/bin 忿fen
愤fen 粪fen 丰feng 封feng/bian 枫feng 蜂feng 峰feng 锋feng 风feng 疯feng 烽feng 逢feng/peng/pang 冯feng/ping 缝feng 讽feng 奉feng 凤feng 佛fu/fo/bo/bi 否fou/pi 夫fu 敷fu 肤fu 孵fu 扶fu/pu
拂fu/bi/pi/fei 辐fu 幅fu/bi 氟fu 符fu 伏fu 俘fu 服fu/bi/bo 浮fu 涪fu/pou 福fu 袱fu 弗fu 甫fu/pu 抚fu 辅fu 俯fu 釜fu 斧fu 脯pu/fu 腑fu 府fu 腐fu 赴fu
副fu/pi 覆fu 赋fu 复fu 傅fu 付fu 阜fu 父fu 腹fu 负fu 富fu 讣fu 附fu/bu 妇fu 缚fu 咐fu 噶ga/ge 嘎ga 该gai 改gai 概gai/gui/jie 钙gai 盖gai/ge 溉gai/xie
干gan/an 甘gan/han 杆gan 柑gan/qian 竿gan 肝gan 赶gan/qian 感gan/han 秆gan 敢gan 赣gan 冈gang 刚gang 钢gang 缸gang 肛gang 纲gang 岗gang 港gang/hong 杠gang/gong 篙gao 皋gao/hao/gu 高gao 膏gao
羔gao 糕gao 搞gao/qiao/kao 镐gao/hao 稿gao 告gao/ju/gu 哥ge 歌ge 搁ge 戈ge 鸽ge 胳ge/ga 疙ge/yi 割ge 革ge/ji 葛ge 格ge/luo/he 蛤ha/ge/e 阁ge 隔ge/rong/ji 铬ge 个ge/gan 各ge 给gei/ji
根gen 跟gen 耕geng 更geng 庚geng 羹geng/lang 埂geng 耿geng 梗geng 工gong 攻gong 功gong 恭gong 龚gong 供gong 躬gong 公gong 宫gong 弓gong 巩gong 汞gong 拱gong/ju 贡gong 共gong/hong
钩gou 勾gou 沟gou 苟gou 狗gou 垢gou 构gou 购gou 够gou 辜gu 菇gu 咕gu 箍gu 估gu 沽gu 孤gu 姑gu 鼓gu 古gu/ku 蛊gu 骨gu 谷gu/lu/yu 股gu 故gu
顾gu 固gu 雇gu/hu 刮gua 瓜gua 剐gua 寡gua 挂gua 褂gua 乖guai 拐guai 怪guai 棺guan 关guan 官guan 冠guan 观guan 管guan 馆guan 罐guan 惯guan 灌guan/huan 贯guan 光guang
广guang/yan/an 逛guang/kuang 瑰gui 规gui 圭gui 硅gui/he 归gui 龟gui/jun/qiu 闺gui 轨gui 鬼gui 诡gui 癸gui 桂gui 柜gui/ju 跪gui 贵gui 刽gui 辊gun 滚gun 棍gun/hun/ao 锅guo 郭guo 国guo
果guo/luo/guan 裹guo 过guo 哈ha/he/ta/sha 骸hai/gai 孩hai 海hai 氦hai 亥hai/jie 害hai/he 骇hai 酣han 憨han 邯han 韩han 含han 涵han 寒han 函han 喊han/kan/jian 罕han 翰han 撼han 捍han/xian/gan
旱han 憾han/dan 悍han 焊han 汗han/gan 汉han 夯hang/ben 杭hang/kang 航hang 壕hao 嚎hao 豪hao 毫hao 郝hao/shi 好hao 耗hao/mao 号hao/xiao 浩hao/gao/ge 呵he/ha/a/ke/huo 喝he/ye/kai 荷he 菏he/ge 核he/hu/gai/kai 禾he
和he/hu/huo 何he 合he/ge 盒he/an 貉hao/he/mo/ma 阂he 河he 涸he 赫he/shi 褐he 鹤he 贺he 嘿hei/mo/mu 黑hei 痕hen/gen 很hen 狠hen/yan/ken/hang 恨hen 哼heng/hng 亨heng/xiang/peng 横heng/guang/huang 衡heng 恒heng 轰hong
哄hong 烘hong 虹hong/jiang/gong 鸿hong 洪hong 宏hong 弘hong 红hong/gong 喉hou 侯hou 猴hou 吼hou 厚hou 候hou 后hou 呼hu/xiao/xu/he/xia 乎hu 忽hu 瑚hu 壶hu 葫hu 胡hu 蝴hu 狐hu
糊hu 湖hu 弧hu 虎hu 唬hu/xiao/guo/xia/hao 护hu 互hu 沪hu 户hu 花hua 哗hua 华hua 猾hua 滑hua/gu 画hua 划hua/guo/huai 化hua/huo 话hua 槐huai 徊huai/hui 怀huai/fu 淮huai 坏huai/pi/pei 欢huan
环huan 桓huan 还hai/huan/fu 缓huan 换huan 患huan 唤huan 痪huan/tuan 豢huan 焕huan 涣huan/hui 宦huan 幻huan 荒huang/kang 慌huang 黄huang 磺huang/kuang/gong 蝗huang 簧huang 皇huang/wang 凰huang 惶huang 煌huang 晃huang
幌huang 恍huang/guang 谎huang 灰hui 挥hui 辉hui 徽hui 恢hui 蛔hui 回hui 毁hui 悔hui 慧hui 卉hui 惠hui 晦hui 贿hui 秽hui 会hui/kuai 烩hui 汇hui 讳hui 诲hui 绘hui
荤hun/xun 昏hun 婚hun 魂hun 浑hun 混hun/gun/kun 豁huo/hua 活huo/guo 伙huo 火huo 获huo 或huo/yu 惑huo 霍huo/he/suo 货huo 祸huo 击ji 圾ji/jie 基ji 机ji/wei 畸ji/qi 稽ji/qi 积ji/zhi 箕ji
肌ji 饥ji 迹ji 激ji/jiao 讥ji 鸡ji 姬ji/yi 绩ji 缉ji/qi 吉ji 极ji 棘ji 辑ji 籍ji/jie 集ji 及ji 急ji 疾ji 汲ji 即ji 嫉ji 级ji 挤ji 几ji
脊ji 己ji/qi 蓟ji 技ji/qi 冀ji 季ji 伎ji/zhi/qi 祭ji/zhai 剂ji 悸ji 济ji 寄ji 寂ji 计ji 记ji 既ji/xi 忌ji 际ji 妓ji 继ji 纪ji 嘉jia 枷jia 夹jia/ga
佳jia 家jia/jie/gu 加jia 荚jia 颊jia 贾jia/gu 甲jia 钾jia 假jia/jie/xia/ge 稼jia 价jia/jie 架jia 驾jia 嫁jia 歼jian 监jian 坚jian 尖jian 笺jian 间jian 煎jian 兼jian 肩jian/xian 艰jian
奸jian/gan 缄jian 茧jian/chong 检jian 柬jian 碱jian/xian 硷jian 拣jian 捡jian 简jian 俭jian 剪jian 减jian 荐jian 槛kan/jian 鉴jian 践jian 贱jian 见jian/xian 键jian 箭jian 件jian/mou 健jian 舰jian
剑jian 饯jian 渐jian 溅jian 涧jian 建jian 僵jiang 姜jiang 将jiang/qiang 浆jiang 江jiang 疆jiang 蒋jiang 桨jiang 奖jiang 讲jiang 匠jiang 酱jiang 降jiang/xiang 蕉jiao/qiao 椒jiao 礁jiao 焦jiao/qiao 胶jiao/xiao
交jiao 郊jiao 浇jiao 骄jiao 娇jiao 嚼jue/jiao 搅jiao 铰jiao 矫jiao 侥jiao/yao 脚jiao/jue 狡jiao/xiao 角jiao/jue/lu/gu 饺jiao 缴jiao/zhuo 绞jiao 剿jiao/chao 教jiao 酵jiao 轿jiao 较jiao 叫jiao 窖jiao/zao 揭jie/qi/he
接jie/xie/sha/cha 皆jie 秸jie/ji 街jie 阶jie 截jie 劫jie 节jie 桔ju/jie/xie 杰jie 捷jie/qie/cha 睫jie/she 竭jie 洁jie/ji 结jie 解jie/xie 姐jie/ju/xu/zu 戒jie 藉ji/jie 芥jie/gai 界jie 借jie 介jie/ge 疥jie
诫jie 届jie 巾jin 筋jin/qian 斤jin 金jin 今jin 津jin 襟jin 紧jin 锦jin 仅jin/fu/nu 谨jin 进jin 靳jin 晋jin 禁jin 近jin 烬jin 浸jin/qin 尽jin 劲jin/jing 荆jing 兢jing
茎jing 睛jing 晶jing 鲸jing 京jing 惊jing/liang 精jing/qing 粳jing 经jing 井jing 警jing 景jing/ying 颈jing/geng 静jing 境jing 敬jing 镜jing 径jing 痉jing 靖jing 竟jing 竞jing 净jing/cheng 炯jiong
窘jiong 揪jiu 究jiu 纠jiu 玖jiu 韭jiu 久jiu 灸jiu 九jiu 酒jiu 厩jiu 救jiu 旧jiu 臼jiu 舅jiu 咎jiu/gao 就jiu 疚jiu 鞠ju/qu/qiong 拘ju/gou 狙ju 疽ju 居ju/ji 驹ju
菊ju 局ju 咀ju/zui 矩ju 举ju 沮ju/jian/zu 聚ju 拒ju 据ju 巨ju/qu 具ju 距ju 踞ju 锯ju 俱ju 句ju/gou/qu 惧ju 炬ju 剧ju 捐juan/yuan 鹃juan 娟juan 倦juan 眷juan
卷juan/quan/gun/jun 绢juan 撅jue/gui 攫jue 抉jue 掘jue/ku 倔jue 爵jue 觉jue/jiao 决jue 诀jue 绝jue 均jun/yun 菌jun 钧jun 军jun 君jun 峻jun 俊jun/shun/dun 竣jun 浚jun/xun/cun 郡jun 骏jun 喀ka/ke
咖ka/ga/jia 卡ka/qia 咯ge/ka/lo/luo 开kai 揩kai/jia 楷kai/jie 凯kai 慨kai 刊kan 堪kan/chen 勘kan 坎kan 砍kan 看kan 康kang 慷kang 糠kang 扛kang/gang 抗kang/gang 亢kang/gang/geng 炕kang/hang 考kao 拷kao 烤kao
靠kao 坷ke/jiong 苛ke/he 柯ke 棵ke/kuan 磕ke 颗ke 科ke 壳ke/qiao 咳ke/hai/gai 可ke/ge 渴ke/jie/kai/he 克ke 刻ke/kei 客ke/qia 课ke 肯ken 啃ken 垦ken/yin 恳ken 坑keng/kang 吭keng/hang 空kong 恐kong
孔kong 控kong/qiang 抠kou 口kou 扣kou 寇kou 枯ku/gu 哭ku 窟ku 苦ku/gu/hu 酷ku 库ku 裤ku 夸kua 垮kua 挎kua/ku/kou 跨kua/ku 胯kua 块kuai/yue 筷kuai 侩kuai 快kuai 宽kuan 款kuan/xin
匡kuang/wang 筐kuang 狂kuang/jue 框kuang 矿kuang 眶kuang 旷kuang 况kuang 亏kui/yu 盔kui 岿kui 窥kui 葵kui 奎kui 魁kui/kuai 傀gui/kui/kuai 馈kui 愧kui 溃kui/hui 坤kun 昆kun/hun 捆kun/hun 困kun 括kuo/gua
扩kuo 廓kuo 阔kuo 垃la 拉la 喇la 蜡la/qu/zha/ji 腊la/xi 辣la 啦la 莱lai 来lai 赖lai 蓝lan/la 婪lan 栏lan 拦lan 篮lan 阑lan 兰lan 澜lan 谰lan 揽lan 览lan
懒lan 缆lan 烂lan 滥lan 琅lang 榔lang 狼lang/hang 廊lang 郎lang 朗lang 浪lang 捞lao 劳lao 牢lao/lou 老lao 佬lao/liao 姥lao/mu 酪lao/luo/lu 烙lao/luo 涝lao 勒lei/le 乐le/yue 雷lei 镭lei
蕾lei 磊lei 累lei/lv/lie 儡lei 垒lei 擂lei 肋le/lei/jin 类lei 泪lei 棱leng/ling/cheng 楞leng 冷leng/ling 厘li/chan 梨li 犁li 黎li 篱li 狸li 离li/chi 漓li 理li 李li 里li 鲤li
礼li 莉li/chi 荔li 吏li 栗li/lie 丽li 厉li 励li 砾li 历li 利li 傈li 例li/lie 俐li 痢li 立li/wei 粒li 沥li 隶li/dai/yi/di 力li 璃li 哩li/mai/ying 俩lia/liang 联lian
莲lian 连lian 镰lian 廉lian 怜lian/ling 涟lian 帘lian/chen 敛lian 脸lian 链lian 恋lian 炼lian 练lian 粮liang 凉liang 梁liang 粱liang 良liang 两liang 辆liang 量liang 晾liang 亮liang 谅liang
撩liao/lao 聊liao/liu 僚liao/lao 疗liao 燎liao 寥liao 辽liao 潦lao/liao 了le/liao 撂liao 镣liao 廖liao 料liao 列lie/li 裂lie 烈lie 劣lie 猎lie/xi/que 琳lin 林lin 磷lin/ling 霖lin 临lin 邻lin
鳞lin 淋lin 凛lin 赁lin 吝lin 拎lin/ling 玲ling 菱ling 零ling/lian 龄ling 铃ling 伶ling 羚ling 凌ling 灵ling 陵ling 岭ling 领ling 另ling 令ling/lian 溜liu 琉liu 榴liu 硫liu/chu
馏liu 留liu 刘liu 瘤liu 流liu 柳liu 六liu/lu 龙long 聋long 咙long 笼long 窿long 隆long 垄long 拢long 陇long 楼lou 娄lou 搂lou 篓lou 漏lou 陋lou 芦lu/hu 卢lu
颅lu 庐lu 炉lu 掳lu 卤lu/xi 虏lu 鲁lu 麓lu 碌lu/liu/luo 露lu/lou 路lu/luo 赂lu 鹿lu/lv 潞lu 禄lu 录lu 陆lu/liu 戮lu 驴lv 吕lv 铝lv 侣lv 旅lv 履lv
屡lv 缕lv 虑lv/bi 氯lv 律lv 率lv/shuai/lve 滤lv 绿lv/lu 峦luan 挛luan 孪luan 滦luan 卵luan/kun 乱luan 掠lve 略lve 抡lun 轮lun 伦lun 仑lun 沦lun 纶lun/guan 论lun 萝luo
螺luo 罗luo 逻luo 锣luo 箩luo 骡luo 裸luo 落luo/la/lao 洛luo 骆luo 络luo/lao 妈ma 麻ma 玛ma 码ma 蚂ma 马ma 骂ma 嘛ma 吗ma 埋mai/man 买mai 麦mai 卖mai
迈mai 脉mai/mo 瞒man 馒man 蛮man 满man 蔓man/wan 曼man 慢man 漫man 谩man 芒mang/huang/wang 茫mang/huang 盲mang 氓mang/meng 忙mang 莽mang 猫mao/miao 茅mao 锚mao 毛mao 矛mao 铆mao 卯mao
茂mao 冒mao/mo 帽mao 貌mao/mo 贸mao 么me/yao/mo/ma 玫mei 枚mei 梅mei 酶mei 霉mei 煤mei 没mei/mo/me 眉mei 媒mei 镁mei 每mei 美mei 昧mei/wen/mo 寐mei 妹mei 媚mei 门men 闷men
们men 萌meng/ming 蒙meng 檬meng 盟meng/ming 锰meng 猛meng 梦meng 孟meng 眯mi 醚mi 靡mi/ma 糜mi/mei 迷mi 谜mi/mei 弥mi 米mi 秘mi/bi/bie 觅mi 泌mi/bi 蜜mi 密mi 幂mi 棉mian
眠mian/min 绵mian 冕mian 免mian/wen/wan 勉mian 娩mian/wan/wen 缅mian 面mian 苗miao 描miao/mao 瞄miao 藐miao/mo 秒miao 渺miao 庙miao 妙miao 蔑mie 灭mie 民min 抿min 皿min/ming 敏min 悯min 闽min
明ming/meng 螟ming 鸣ming 铭ming 名ming 命ming 谬miu 摸mo 摹mo 蘑mo 模mo/mu 膜mo 磨mo 摩mo/ma/mi 魔mo 抹mo/ma 末mo/me 莫mo/mu 墨mo/mei 默mo 沫mo 漠mo 寞mo 陌mo
谋mou 牟mou/mu/mao 某mou/mei 拇mu 牡mu 亩mu 姆mu 母mu/wu 墓mu 暮mu 幕mu/man 募mu/bo 慕mu 木mu 目mu 睦mu 牧mu 穆mu 拿na 哪na/ne/nuo/nai/nie/nei 呐na/ne/nuo 钠na 那na/nuo/nei/ne/nai 娜na/nuo
纳na 氖nai 乃nai/ai 奶nai 耐nai/neng 奈nai 南nan/na 男nan 难nan 囊nang 挠nao 脑nao 恼nao 闹nao 淖nao/zhao/zhuo/chuo 呢ne/ni 馁nei 内nei/na/rui 嫩nen 能neng/tai/nai/xiong 妮ni 霓ni 倪ni/nie 泥ni/nie/ning
尼ni 拟ni 你ni 匿ni/te 腻ni 逆ni 溺ni/ruo/niao 蔫nian/yan 拈nian/dian 年nian/ning 碾nian 撵nian 捻nian/nie 念nian 娘niang 酿niang 鸟niao/diao 尿niao/sui 捏nie 聂nie 孽nie 啮nie 镊nie 镍nie
涅nie 您nin 柠ning/chu/zhu 狞ning 凝ning 宁ning/zhu 拧ning 泞ning/zhu 牛niu 扭niu/chou/zhou 钮niu 纽niu 脓nong 浓nong 农nong 弄nong/long 奴nu 努nu 怒nu 女nv/ru 暖nuan/xuan 虐nve 疟nve/yao 挪nuo
懦nuo 糯nuo 诺nuo 哦o/e 欧ou 鸥ou 殴ou 藕ou 呕ou 偶ou 沤ou 啪pa 趴pa 爬pa 帕pa/mo 怕pa/bo 琶pa 拍pai/bo 排pai/bai 牌pai 徘pai 湃pai/ba 派pai/mai/bai/pa 攀pan
潘pan/bo/fan 盘pan 磐pan 盼pan/fen 畔pan 判pan 叛pan 乓pang 庞pang 旁pang/peng/beng/bang 耪pang 胖pang/pan 抛pao 咆pao 刨pao/bao 炮pao/bao 袍pao/bao 跑pao/bo 泡pao 呸pei 胚pei 培pei/pou/pi 裴pei/fei 赔pei
陪pei 配pei 佩pei 沛pei 喷pen 盆pen 砰peng/ping 抨peng/beng 烹peng 澎peng 彭peng/pang/bang 蓬peng 棚peng 硼peng 篷peng 膨peng 朋peng 鹏peng 捧peng/feng 碰peng 坯pi/huai 砒pi 霹pi 批pi
披pi 劈pi 琵pi 毗pi 啤pi 脾pi/pai/bi 疲pi 皮pi 匹pi 痞pi 僻pi 屁pi 譬pi 篇pian 偏pian 片pian/pan 骗pian 飘piao 漂piao/biao 瓢piao 票piao 撇pie/bie 瞥pie/bi 拼pin/bing
频pin 贫pin 品pin 聘pin/ping 乒ping 坪ping 苹ping/peng 萍ping 平ping/pian/bing/beng 凭ping 瓶ping 评ping 屏ping/bing 坡po 泼po 颇po 婆po 破po 魄po/bo/tuo 迫po/pai 粕po 剖pou/po 扑pu/pi 铺pu
仆pu 莆pu/fu 葡pu/bei 菩pu/bei/bo 蒲pu/bo 埔pu/bu 朴pu/piao/po 圃pu 普pu 浦pu 谱pu 曝pu/bao 瀑pu/bao/bo 期qi/ji 欺qi 栖qi/xi 戚qi/cu 妻qi 七qi 凄qi 漆qi/qie 柒qi 沏qi/qie 其qi/ji
棋qi/ji 奇qi/ji/ai/yi 歧qi 畦qi 崎qi/yi 脐qi 齐qi/ji 旗qi 祈qi/gui 祁qi/zhi 骑qi 起qi 岂qi/kai 乞qi 企qi 启qi 契qi/xie/qie/jie 砌qi/qie 器qi 气qi 迄qi 弃qi 汽qi/gai/yi 泣qi/li/se
讫qi 掐qia 恰qia 洽qia/he 牵qian 扦qian 钎qian 铅qian/yan 千qian 迁qian 签qian 仟qian 谦qian 乾qian/gan 黔qian 钱qian 钳qian 前qian/jian 潜qian 遣qian 浅qian/jian 谴qian 堑qian 嵌qian/han/kan
欠qian 歉qian 枪qiang 呛qiang 腔qiang/kong 羌qiang 墙qiang 蔷qiang 强qiang/jiang 抢qiang 橇qiao 锹qiao 敲qiao 悄qiao 桥qiao 瞧qiao 乔qiao 侨qiao 巧qiao 鞘qiao/shao 撬qiao 翘qiao 峭qiao 俏qiao/xiao
窍qiao 切qie/qi 茄jia/qie 且qie/ju/cu 怯qie 窃qie 钦qin 侵qin 亲qin/qing 秦qin 琴qin 勤qin/qi 芹qin 擒qin 禽qin 寝qin 沁qin 青qing/jing 轻qing 氢qing 倾qing 卿qing 清qing 擎qing
晴qing 氰qing 情qing 顷qing 请qing 庆qing 琼qiong 穷qiong 秋qiu 丘qiu 邱qiu 球qiu 求qiu 囚qiu 酋qiu 泅qiu/you 趋qu 区qu/ou 蛆qu/ju 曲qu 躯qu 屈qu/jue/que/ju 驱qu 渠qu/ju
取qu 娶qu/ju/shu 龋qu 趣qu/cu/cou/zou 去qu 圈quan/juan 颧quan 权quan 醛quan/chuo 泉quan 全quan 痊quan 拳quan 犬quan 券quan/xuan 劝quan 缺que/kui 炔gui/que/xue 瘸que 却que 鹊que 榷que 确que 雀que/qiao
裙qun 群qun 然ran 燃ran 冉ran/nan/dan 染ran 瓤rang 壤rang 攘rang/ning/xiang 嚷rang 让rang 饶rao 扰rao/you 绕rao 惹re/ruo 热re 壬ren 仁ren 人ren 忍ren 韧ren 任ren/lin 认ren 刃ren
妊ren 纫ren 扔reng 仍reng 日ri 戎rong/reng 茸rong 蓉rong 荣rong 融rong 熔rong 溶rong 容rong/yong 绒rong 冗rong 揉rou 柔rou 肉rou/ru 茹ru 蠕ru 儒ru 孺ru 如ru 辱ru
乳ru 汝ru 入ru 褥ru/nu 软ruan 阮ruan/yuan 蕊rui/juan 瑞rui 锐rui 闰run 润run 若ruo/re 弱ruo 撒sa 洒sa/xi/xian/sen/cui/xun 萨sa 腮sai 鳃sai 塞sai/se 赛sai 三san 叁san 伞san 散san
桑sang 嗓sang 丧sang 搔sao 骚sao 扫sao 嫂sao 瑟se 色se/shai 涩se 森sen 僧seng/ceng 莎sha/suo/sui 砂sha 杀sha 刹sha/cha 沙sha/suo 纱sha 傻sha 啥sha 煞sha 筛shai 晒shai 珊shan
苫shan/tian/chan 杉shan/sha 山shan 删shan 煽shan 衫shan 闪shan 陕shan 擅shan 赡shan 膳shan 善shan 汕shan/shuan 扇shan 缮shan 墒shang 伤shang 商shang 赏shang 晌shang 上shang 尚shang/chang 裳shang/chang 梢shao/xiao/sao
捎shao/xiao/qiao 稍shao 烧shao 芍shao/xiao/que/di 勺shao/shuo/zhuo/di 韶shao 少shao 哨shao/sao/xiao 邵shao 绍shao 奢she 赊she 蛇she/yi/tuo/chi 舌she/gua 舍she/shi 赦she/ce 摄she 射she/ye/yi 慑she 涉she/die 社she 设she 砷shen 申shen
呻shen 伸shen 身shen/juan 深shen 娠shen 绅shen 神shen 沈shen/chen/tan 审shen 婶shen 甚shen 肾shen 慎shen/zhen 渗shen 声sheng/qing 生sheng 甥sheng 牲sheng 升sheng 绳sheng 省sheng/xing/xian 盛sheng/cheng 剩sheng 胜sheng/xing/qing
圣sheng/ku 师shi 失shi/yi 狮shi 施shi/yi 湿shi 诗shi 尸shi 虱shi 十shi 石shi/dan 拾shi/she/jie 时shi 什shen/shi 食shi/si/yi 蚀shi 实shi 识shi/zhi 史shi 矢shi 使shi 屎shi/xi 驶shi 始shi
式shi/te 示shi/qi/zhi 士shi 世shi 柿shi 事shi/zi 拭shi 誓shi 逝shi 势shi 是shi/ti 嗜shi 噬shi 适shi/kuo 仕shi 侍shi 释shi 饰shi 氏shi/zhi/jing 市shi/fu 恃shi/zhi 室shi 视shi 试shi
收shou 手shou 首shou 守shou 寿shou 授shou 售shou/shu 受shou/dao 瘦shou 兽shou 蔬shu 枢shu 梳shu 殊shu 抒shu 输shu 叔shu 舒shu/yu 淑shu/chu 疏shu 书shu 赎shu 孰shu 熟shu/shou
薯shu 暑shu 曙shu 署shu 蜀shu 黍shu 鼠shu 属shu/zhu 术shu/zhu 述shu 树shu 束shu 戍shu 竖shu 墅shu/ye 庶shu/zhu/zhe 数shu/shuo 漱shu 恕shu 刷shua 耍shua 摔shuai 衰shuai/suo/cui 甩shuai
帅shuai 栓shuan/quan 拴shuan/quan 霜shuang 双shuang 爽shuang 谁shui/shei 水shui 睡shui 税shui/tuo/tui/tuan 吮shun 瞬shun 顺shun 舜shun 说shuo/shui/yue 硕shuo 朔shuo 烁shuo 斯si/shi 撕si/xi 嘶si 思si/sai 私si 司si/ci
丝si 死si 肆si/ti 寺si/shi 嗣si 四si 伺ci/si 似shi/si 饲si 巳si/yi 松song 耸song 怂song 颂song 送song 宋song 讼song 诵song 搜sou/xiao/shao 艘sou 擞sou 嗽sou/shuo/shu 苏su 酥su
俗su 素su 速su 粟su 僳su 塑su 溯su/shuo 宿su/xiu/qi 诉su 肃su 酸suan 蒜suan 算suan 虽sui 隋sui/duo/tuo 随sui 绥sui 髓sui 碎sui 岁sui 穗sui 遂sui 隧sui/zhui 祟sui
孙sun 损sun 笋sun 蓑suo/sui 梭suo/xun 唆suo/shua 缩suo/su 琐suo 索suo 锁suo 所suo 塌ta/da 他ta/tuo 它ta/tuo/yi 她ta/jie/chi 塔ta/da 獭ta 挞ta 蹋ta 踏ta 胎tai 苔tai 抬tai/chi 台tai/yi/si
泰tai 酞tai 太tai/ta 态tai 汰tai 坍tan 摊tan 贪tan 瘫tan 滩tan 坛tan 檀tan/shan 痰tan 潭tan/xun/yin/dan 谭tan 谈tan 坦tan 毯tan 袒tan/zhan 碳tan 探tan/xian 叹tan/yi/you 炭tan 汤tang/shang
塘tang 搪tang 堂tang 棠tang 膛tang 唐tang 糖tang 倘tang/chang 躺tang 淌tang/chang 趟tang/zheng/cheng 烫tang 掏tao 涛tao 滔tao 绦tao 萄tao 桃tao/tiao/zhao 逃tao 淘tao 陶tao/yao/dao 讨tao 套tao 特te
藤teng 腾teng 疼teng 誊teng 梯ti 剔ti 踢ti/die 锑ti 提ti/di/chi/shi 题ti 蹄ti/di 啼ti 体ti/ben/cui 替ti 嚏ti 惕ti 涕ti 剃ti 屉ti 天tian 添tian 填tian/chen/zhen 田tian 甜tian
恬tian 舔tian/tan 腆tian 挑tiao/tao/diao 条tiao 迢tiao 眺tiao 跳tiao/diao/tao 贴tie 铁tie 帖tie 厅ting 听ting/yin/yi 烃ting 汀ting/ding 廷ting 停ting 亭ting 庭ting 挺ting 艇ting 通tong 桐tong/dong 酮tong/dong/chong
瞳tong 同tong 铜tong 彤tong 童tong/zhong 桶tong 捅tong 筒tong/dong 统tong 痛tong 偷tou 投tou/dou 头tou 透tou/shu 凸tu 秃tu 突tu 图tu 徒tu 途tu 涂tu/chu/ye 屠tu 土tu/du/cha 吐tu
兔tu/chan 湍tuan/zhuan 团tuan/qiu 推tui 颓tui 腿tui 蜕tui/yue 褪tui/tun 退tui 吞tun/tian 屯tun/zhun 臀tun 拖tuo/chi 托tuo 脱tuo/tui 鸵tuo 陀tuo/duo 驮tuo/duo 驼tuo 椭tuo 妥tuo 拓tuo/ta/zhi 唾tuo 挖wa
哇wa/gui/hua 蛙wa/jue 洼wa/gui 娃wa/gui 瓦wa 袜wa/mo 歪wai 外wai 豌wan 弯wan 湾wan 玩wan 顽wan 丸wan 烷wan 完wan/kuan 碗wan 挽wan 晚wan 皖wan/huan 惋wan 宛wan/yuan/yun/yu 婉wan 万wan/mo
腕wan 汪wang/hong 王wang/yu 亡wang/wu 枉wang/kuang 网wang 往wang 旺wang 望wang 忘wang 妄wang 威wei 巍wei 微wei 危wei 韦wei 违wei 桅wei/gui 围wei 唯wei 惟wei 为wei 潍wei 维wei
苇wei 萎wei 委wei 伟wei 伪wei 尾wei/yi 纬wei 未wei 蔚wei/yu 味wei/mei 畏wei 胃wei 喂wei 魏wei 位wei/li 渭wei 谓wei 尉wei/yu/yun 慰wei 卫wei 瘟wen/wo/yun 温wen/yun 蚊wen 文wen
闻wen 纹wen 吻wen 稳wen 紊wen 问wen 嗡weng 翁weng 瓮weng 挝wo/zhua 蜗wo 涡wo/guo 窝wo 我wo 斡wo/guan 卧wo 握wo/ou 沃wo 巫wu 呜wu 钨wu 乌wu 污wu 诬wu
屋wu 无wu/mo 芜wu 梧wu/yu 吾wu/yu/ya 吴wu/tun 毋wu/mou 武wu 五wu 捂wu 午wu 舞wu 伍wu 侮wu 坞wu 戊wu 雾wu 晤wu 物wu 勿wu/mo 务wu 悟wu 误wu 昔xi/cuo
熙xi/yi 析xi/si 西xi 硒xi 矽xi 晰xi 嘻xi 吸xi 锡xi 牺xi 稀xi 息xi 希xi 悉xi 膝xi 夕xi/yi 惜xi 熄xi 烯xi 溪xi/qi 汐xi 犀xi 檄xi 袭xi
席xi 习xi 媳xi 喜xi/chi 铣xi/xian 洗xi/xian 系xi/ji 隙xi 戏xi/hu 细xi 瞎xia 虾xia/ha 匣xia 霞xia 辖xia 暇xia/jia 峡xia 侠xia 狭xia 下xia 厦sha/xia 夏xia/jia 吓xia/he/ha 掀xian/hen
锨xian 先xian 仙xian 鲜xian 纤xian/qian 咸xian/jian 贤xian 衔xian 舷xian 闲xian 涎xian/yan/dian 弦xian 嫌xian 显xian 险xian 现xian 献xian 县xian 腺xian 馅xian 羡xian/yan/yi 宪xian/xiong 陷xian 限xian/wen
线xian 相xiang 厢xiang 镶xiang 香xiang 箱xiang 襄xiang 湘xiang 乡xiang 翔xiang 祥xiang 详xiang 想xiang 响xiang 享xiang 项xiang 巷xiang/hang 橡xiang 像xiang 向xiang 象xiang 萧xiao 硝xiao/qiao 霄xiao
削xue/xiao/qiao/shao 哮xiao/xue 嚣xiao/ao 销xiao 消xiao 宵xiao 淆xiao 晓xiao 小xiao 孝xiao 校xiao/jiao/qiao 肖xiao 啸xiao 笑xiao 效xiao 楔xie 些xie/suo 歇xie/ya 蝎xie/he 鞋xie/wa 协xie 挟xie/jia 携xie 邪xie/ya/ye/xu/she
斜xie/xia/cha/ye 胁xie 谐xie 写xie 械xie 卸xie 蟹xie 懈xie 泄xie/yi 泻xie 谢xie 屑xie 薪xin 芯xin 锌xin 欣xin 辛xin 新xin 忻xin 心xin 信xin/shen 衅xin 星xing 腥xing
猩xing 惺xing 兴xing 刑xing 型xing 形xing 邢xing/geng 行xing/hang/heng 醒xing/cheng/jing 幸xing/nie 杏xing 性xing 姓xing/sheng 兄xiong/kuang 凶xiong 胸xiong 匈xiong 汹xiong 雄xiong 熊xiong 休xiu/xu 修xiu 羞xiu 朽xiu
嗅xiu 锈xiu 秀xiu 袖xiu 绣xiu 墟xu 戌xu/qu 需xu/nuo/ru/ruan 虚xu 嘘xu/shi 须xu 徐xu 许xu/hu 蓄xu 酗xu 叙xu 旭xu 序xu 畜chu/xu 恤xu 絮xu/chu/nv/na 婿xu 绪xu 续xu
轩xuan 喧xuan 宣xuan 悬xuan 旋xuan 玄xuan 选xuan 癣xuan 眩xuan/huan/juan 绚xuan 靴xue 薛xue 学xue 穴xue/jue 雪xue 血xue/xie 勋xun 熏xun 循xun 旬xun/jun 询xun 寻xun/xin 驯xun 巡xun/yan/shun
殉xun 汛xun 训xun 讯xun 逊xun 迅xun 压ya 押ya/xia/jia 鸦ya 鸭ya 呀ya/xia 丫ya 芽ya 牙ya 蚜ya 崖ya 衙ya/yu 涯ya 雅ya 哑ya 亚ya 讶ya 焉yan/yi 咽yan/ye/yuan
阉yan 烟yan/yin 淹yan 盐yan 严yan 研yan/xing 蜒yan/dan 岩yan 延yan 言yan/yin 颜yan 阎yan 炎yan/tan 沿yan 奄yan 掩yan 眼yan/wen 衍yan 演yan 艳yan 堰yan 燕yan 厌yan 砚yan
雁yan 唁yan 彦yan/pan 焰yan 宴yan 谚yan 验yan 殃yang 央yang/ying 鸯yang 秧yang 杨yang 扬yang 佯yang 疡yang 羊yang 洋yang/xiang 阳yang 氧yang 仰yang/ang 痒yang 养yang 样yang 漾yang
邀yao 腰yao 妖yao/jiao 瑶yao 摇yao 尧yao 遥yao 窑yao 谣yao 姚yao/tiao/tao 咬yao/jiao 舀yao 药yao 要yao 耀yao 椰ye 噎ye/yi/sha 耶ye/xie 爷ye 野ye/shu 冶ye 也ye/yi 页ye 掖ye
业ye 叶ye/xie 曳ye 腋ye 夜ye 液ye/shi 一yi 壹yi/yin 医yi 揖yi/ji 铱yi 依yi 伊yi 衣yi 颐yi 夷yi 遗yi/wei 移yi/chi 仪yi 胰yi 疑yi/ning 沂yi/yin 宜yi 姨yi
彝yi 椅yi 蚁yi 倚yi/ji 已yi/si 乙yi/jue 矣yi/xian 以yi/si 艺yi 抑yi 易yi 邑yi/e 屹yi/ge 亿yi 役yi 臆yi 逸yi 肄yi/si 疫yi 亦yi 裔yi 意yi 毅yi 忆yi
义yi 益yi 溢yi 诣yi 议yi 谊yi 译yi 异yi 翼yi 翌yi 绎yi 茵yin 荫yin 因yin 殷yin/yan 音yin 阴yin 姻yin 吟yin/jin 银yin 淫yin/yan/yao 寅yin 饮yin 尹yin/yun
引yin 隐yin 印yin/yi 英ying/yang 樱ying 婴ying 鹰ying 应ying 缨ying 莹ying 萤ying 营ying 荧ying 蝇ying 迎ying 赢ying 盈ying 影ying 颖ying 硬ying/geng 映ying/yang 哟yo 拥yong 佣yong
臃yong 痈yong 庸yong 雍yong 踊yong 蛹yong 咏yong 泳yong 涌yong/chong 永yong 恿yong/tong 勇yong 用yong 幽you 优you 悠you 忧you 尤you 由you/yao 邮you 铀you 犹you 油you 游you/liu
酉you 有you/wei 友you 右you 佑you 釉you 诱you 又you 幼you/yao 迂yu 淤yu 于yu/wei/xu 盂yu 榆yu 虞yu 愚yu 舆yu 余yu/tu/xu 俞yu/shu 逾yu/dou 鱼yu 愉yu/tou 渝yu 渔yu
隅yu 予yu/zhu 娱yu 雨yu 与yu 屿yu 禹yu 宇yu 语yu 羽yu/hu 玉yu 域yu 芋yu/xu 郁yu 吁xu/yu 遇yu/yong/ou 喻yu 峪yu 御yu/ya 愈yu 欲yu 狱yu 育yu/zhou/yo 誉yu
浴yu 寓yu 裕yu 预yu 豫yu/xie/shu 驭yu 鸳yuan 渊yuan 冤yuan 元yuan 垣yuan 袁yuan 原yuan 援yuan/huan 辕yuan 园yuan/wan 员yuan/yun 圆yuan 猿yuan 源yuan 缘yuan 远yuan 苑yuan/yu/yun 愿yuan
怨yuan/yun 院yuan 曰yue 约yue/yao 越yue/huo 跃yue 钥yao/yue 岳yue 粤yue 月yue/ru 悦yue 阅yue 耘yun 云yun 郧yun 匀yun/jun 陨yun 允yun/yuan 运yun 蕴yun 酝yun 晕yun 韵yun 孕yun
匝za 砸za 杂za/duo 栽zai 哉zai 灾zai 宰zai 载zai 再zai 在zai 咱zan/za 攒zan/cuan 暂zan 赞zan 赃zang 脏zang 葬zang 遭zao 糟zao 凿zao/zuo 藻zao 枣zao 早zao 澡zao/cao
蚤zao/zhao 躁zao 噪zao 造zao/cao 皂zao 灶zao 燥zao/sao 责ze 择ze/zhai 则ze 泽ze 贼zei 怎zen 增zeng/ceng 憎zeng 曾ceng/zeng 赠zeng 扎zha/za 喳zha/cha 渣zha 札zha/ya 轧ya/zha/ga 铡zha 闸zha
眨zha 栅zha/shan/ce 榨zha 咋za/ze/zha 乍zha/zuo 炸zha 诈zha 摘zhai 斋zhai 宅zhai/che/du 窄zhai 债zhai 寨zhai/se/qian 瞻zhan 毡zhan 詹zhan/dan 粘zhan/nian 沾zhan/tian/dian/chan 盏zhan 斩zhan 辗nian/zhan 崭zhan 展zhan 蘸zhan
栈zhan 占zhan/tie 战zhan 站zhan 湛zhan/chen/dan/tan/jin/yin/shen 绽zhan 樟zhang 章zhang 彰zhang 漳zhang 张zhang 掌zhang 涨zhang 杖zhang 丈zhang 帐zhang 账zhang 仗zhang 胀zhang 瘴zhang 障zhang 招zhao/qiao/shao 昭zhao 找zhao/hua
沼zhao 赵zhao 照zhao 罩zhao 兆zhao 肇zhao 召zhao/shao 遮zhe 折zhe/she/ti 哲zhe 蛰zhe 辙zhe 者zhe 锗zhe 蔗zhe 这zhe/zhei 浙zhe 珍zhen 斟zhen 真zhen 甄zhen/juan 砧zhen 臻zhen 贞zhen
针zhen 侦zhen 枕zhen/chen 疹zhen/chen 诊zhen 震zhen/shen 振zhen 镇zhen 阵zhen 蒸zheng 挣zheng 睁zheng 征zheng 狰zheng 争zheng 怔zheng 整zheng 拯zheng 正zheng 政zheng 帧zhen/zheng 症zheng 郑zheng 证zheng
芝zhi 枝zhi/qi 支zhi/qi 吱zhi/zi/qi 蜘zhi 知zhi 肢zhi/shi 脂zhi 汁zhi/xie/shi 之zhi/zhu 织zhi 职zhi 直zhi 植zhi 殖zhi/shi 执zhi 值zhi 侄zhi 址zhi 指zhi 止zhi 趾zhi 只zhi 旨zhi
纸zhi 志zhi 挚zhi 掷zhi 至zhi/die 致zhi/zhui 置zhi 帜zhi 峙zhi/shi 制zhi 智zhi 秩zhi 稚zhi 质zhi 炙zhi 痔zhi 滞zhi 治zhi/chi 窒zhi/die 中zhong 盅zhong/chong 忠zhong 钟zhong 衷zhong
终zhong 种zhong/chong 肿zhong 重zhong/chong/tong 仲zhong 众zhong/yin 舟zhou 周zhou 州zhou 洲zhou 诌zhou 粥zhou/yu 轴zhou 肘zhou 帚zhou 咒zhou 皱zhou 宙zhou 昼zhou 骤zhou 珠zhu 株zhu 蛛zhu 朱zhu/shu
猪zhu 诸zhu 诛zhu 逐zhu/di/zhou/tun 竹zhu 烛zhu/chong 煮zhu 拄zhu 瞩zhu 嘱zhu 主zhu 著zhu/zhuo/chu/zhao/zhe 柱zhu 助zhu/chu 蛀zhu 贮zhu 铸zhu 筑zhu 住zhu 注zhu/zhou 祝zhu/zhou/chu 驻zhu 抓zhua 爪zhao/zhua
拽zhuai/ye 专zhuan 砖zhuan 转zhuan/zhuai 撰zhuan/xuan/suan 赚zhuan/zuan 篆zhuan 桩zhuang 庄zhuang/peng 装zhuang 妆zhuang 撞zhuang 壮zhuang 状zhuang 椎chui/zhui 锥zhui 追zhui/dui/tui 赘zhui 坠zhui 缀zhui 谆zhun 准zhun 捉zhuo 拙zhuo
卓zhuo 桌zhuo 琢zuo/zhuo 茁zhuo/zhu 酌zhuo 啄zhuo/zhou 着zhe/zhao/zhuo 灼zhuo 浊zhuo 兹zi/ci 咨zi 资zi 姿zi 滋zi/ci/xuan 淄zi 孜zi 紫zi 仔zai/zi 籽zi 滓zi 子zi 自zi 渍zi 字zi
鬃zong 棕zong 踪zong 宗zong 综zong/zeng 总zong 纵zong 邹zou 走zou 奏zou/cou 揍zou/cou 租zu/ju 足zu/ju 卒zu/cu/cui 族zu/sou/cou/zou 祖zu/jie 诅zu 阻zu/zhu 组zu 钻zuan 纂zuan 嘴zui 醉zui 最zui/cuo
罪zui 尊zun 遵zun 昨zuo 左zuo 佐zuo 柞zha/zuo/ze 做zuo 作zuo 坐zuo 座zuo 亍chu 丌ji/qi 兀wu 丐gai 廿nian 卅sa 丕pi 亘gen/xuan/geng 丞cheng/sheng/zheng 鬲ge/li/e 孬nao 噩e 丨gun
禺yu 丿pie/yi 匕bi/pin 乇tuo/zhe 夭yao/wo/wai 爻yao/xiao 卮zhi 氐di/zhi 囟xin 胤yin 馗kui/qiu 毓yu 睾gao/hao 鼗tao 丶zhu 亟ji/qi 鼐nai 乜mie/nie 乩ji 亓qi 芈mi 孛bei/bo 啬se 嘏gu/jia
仄ze 厍she 厝cuo/ji 厣yan 厥jue 厮si 靥ye 赝yan 匚fang 叵po 匦gui 匮kui/gui 匾bian 赜ze 卦gua 卣you 刂dao 刈yi 刎wen 刭jing 刳ku/kou 刿gui 剀kai 剌la
剞ji 剡shan/yan 剜wan 蒯kuai 剽piao/biao 劂jue 劁qiao 劐huo/hua 劓yi 冂jiong 罔wang 亻ren 仃ding 仉zhang 仂le/li 仨sa 仡ge/yi/wu 仫mu 仞ren 伛yu 仳pi/bi 伢ya 佤wa 仵wu
伥chang 伧cang/chen 伉kang/gang 伫zhu 佞ning 佧ka 攸you 佚yi/die 佝gou/kou/ju 佟tong 佗tuo/yi 伲ni 伽ga/jia/qie 佶ji 佴er/nai 侑you 侉kua/hua/e/wu 侃kan 侏zhu/zhou 佾yi 佻tiao/diao/yao/dao/zhao 侪chai 佼jiao/xiao 侬nong
侔mou/mao 俦chou 俨yan 俪li 俅qiu 俚li 俣yu 俜ping 俑yong 俟qi/si 俸feng/beng 倩qian/qing 偌ruo/re 俳pai 倬zhuo 倏shu 倮luo 倭wo/wei 俾bi/bei/pi 倜ti/diao/zhou 倌guan 倥kong 倨ju 偾fen
偃yan 偕xie/jie 偈ji/jie/qi 偎wei 偬zong/cong 偻lou/lv 傥tang 傧bin 傩nuo 傺chi 僖xi 儆jing 僭jian/zen 僬jiao 僦jiu 僮tong/zhuang/chong 儇xuan 儋dan/shan 仝tong 氽tun/qiu 佘she 佥qian 俎zu 龠yue
汆cuan 籴di/za 兮xi 巽xun/zhuan 黉hong 馘guo/xu 冁chan 夔kui 勹bao 匍pu 訇hong/jun/heng 匐fu 凫fu 夙su 兕si 亠tou 兖yan 亳bo 衮gun 袤mao/mou 亵xie 脔luan/ji 裒pou/bao 禀bing
嬴ying 蠃luo/guo 羸lei/lian 冫bing 冱hu 冽lie 冼xian/sheng 凇song 冖mi 冢zhong 冥ming/mian 讠yan 讦jie 讧hong 讪shan 讴ou 讵ju 讷ne 诂gu 诃he 诋di 诏zhao 诎qu 诒yi
诓kuang 诔lei 诖gua 诘ji/jie 诙hui 诜shen 诟gou 诠quan 诤zheng 诨hun 诩xu 诮qiao 诰gao 诳kuang 诶ei 诹zou 诼zhuo 诿wei 谀yu 谂shen 谄chan 谇sui 谌chen 谏jian
谑xue 谒ye 谔e 谕yu 谖xuan 谙an 谛di 谘zi 谝pian 谟mo 谠dang 谡su 谥shi 谧mi 谪zhe 谫jian 谮zen 谯qiao 谲jue 谳yan 谵zhan 谶chen 卩jie 卺jin
阝fu 阢wu/wei 阡qian 阱jing 阪ban 阽dian/yan 阼zuo 陂bei/pi/bi/po 陉xing 陔gai 陟zhi/de 陧nie 陬zou/zhe 陲chui 陴pi/bi 隈wei 隍huang 隗kui/wei/gui 隰xi/xie 邗han 邛qiong 邝kuang 邙mang 邬wu
邡fang 邴bing 邳pi 邶bei 邺ye/qiu 邸di 邰tai 郏jia 郅zhi/ji 邾zhu 郐kuai 郄qie/xi 郇huan/xun 郓yun 郦li 郢ying/cheng 郜gao 郗xi/chi 郛fu 郫pi 郯tan 郾yan 鄄juan 鄢yan
鄞yin 鄣zhang 鄱po/pi/pan 鄯shan 鄹zou/ju 酃ling 酆feng 刍chu 奂huan 劢mai 劬qu 劭shao 劾he/kai 哿ge 勐meng 勖xu/mao 勰xie 叟sou/xiao 燮xie 矍jue 廴yin 凵qian/kan 凼dang 鬯chang
厶si/mou 弁bian/pan 畚ben 巯qiu 坌ben 垩e/sheng 垡fa 塾shu 墼ji 壅yong/weng 壑he/huo 圩wei/xu/yu 圬wu 圪ge/yi 圳zhen/quan/chou/huai 圹kuang 圮pi 圯yi 坜li 圻qi/yin 坂ban 坩gan 垅long 坫dian/zhen
垆lu 坼che 坻chi/di 坨tuo/yi 坭ni 坶mu/mei 坳ao/you 垭ya 垤die 垌dong/tong 垲kai 埏shan/yan 垧shang/jiong 垴nao 垓gai 垠yin/ken 埕cheng 埘shi 埚guo 埙xun 埒lie 垸yuan/huan 埴zhi 埯an/yan
埸yi 埤pi/bi/bei 埝nian/dian/nie 堋peng/beng/ping 堍tu 埽sao 埭dai 堀ku 堞die 堙yin 塄leng 堠hou 塥ge 塬yuan 墁man 墉yong 墚liang 墀chi 馨xin 鼙pi 懿yi 艹cao 艽jiao/qiu 艿nai/reng
芏du 芊qian 芨ji 芄wan 芎qiong/xiong 芑qi 芗xiang 芙fu 芫yan/yuan 芸yun 芾fei/fu 芰ji 苈li 苊e 苣ju/qu 芘pi/bi 芷zhi 芮rui/ruo 苋xian 苌chang 苁cong 芩qin/yin 芴wu/hu 芡qian
芪qi/chi 芟shan/wei 苄bian 苎zhu 芤kou 苡yi 茉mo 苷gan 苤pie/pi 茏long 茇ba/pei/fei 苜mu 苴ju/cha/zha/zu/jie/bao/xie 苒ran 苘qing 茌chi 苻fu/pu 苓ling/lian 茑niao 茚yin 茆mao 茔ying 茕qiong 苠min
苕shao/tiao 茜qian/xi 荑ti/yi 荛rao 荜bi 茈ci/zi/chai 莒ju 茼tong 茴hui 茱zhu 莛ting 荞qiao 茯fu 荏ren 荇xing 荃quan/chuo 荟hui 荀xun 茗ming 荠ji/qi 茭jiao/xiao/qiao 茺chong 茳jiang 荦luo
荥xing/ying 荨xun/qian 茛gen/jian 荩jin 荬mai 荪sun 荭hong 荮zhou 莰kan 荸bi 莳shi 莴wo 莠you/xiu 莪e 莓mei 莜you/diao/di 莅li 荼tu/cha/ye/shu 莶xian 莩fu/piao 荽sui/wei 莸you 荻di 莘shen/xin
莞guan/wan 莨lang/liang 莺ying 莼chun 菁jing 萁qi/ji 菥xi/si 菘song 堇jin/qin 萘nai 萋qi 菝ba 菽shu/jiao 菖chang 萜tie 萸yu 萑huan/zhui 萆bi/pi/bei/ba 菔fu 菟tu 萏dan 萃cui 菸yan/yu 菹ju/zu
菪dang 菅jian/guan 菀wan/yu/yun 萦ying 菰gu 菡han 葜qia 葑feng 葚ren/shen 葙xiang 葳wei 蒇chan 蒈kai 葺qi 蒉kui 葸xi 萼e 葆bao 葩pa 葶ting/ding 蒌lou 蒎pai 萱xuan 葭jia/xia
蓁zhen/qin 蓍shi 蓐ru 蓦mo 蒽en 蓓bei 蓊weng 蒿hao/gao 蒺ji 蓠li 蒡bang/pang 蒹jian 蒴shuo 蒗lang 蓥ying 蓣yu 蔌su 甍meng 蔸dou 蓰xi 蔹lian 蔟cu/cou/chuo 蔺lin 蕖qu
蔻kou 蓿xu/su 蓼liao/lu/lao/liu 蕙hui 蕈xun/tan 蕨jue 蕤rui 蕞zui/jue/zhuo 蕺ji/qie 瞢meng/mang 蕃fan/bo/pi 蕲qi 蕻hong 薤xie 薨hong 薇wei 薏yi 蕹weng/yong 薮sou 薜bi/bo/bai/pi 薅hao 薹tai 薷ru 薰xun
藓xian 藁gao 藜li 藿huo/he 蘧qu/ju 蘅heng 蘩fan 蘖nie/bo 蘼mi 廾gong 弈yi 夼kuang 奁lian 耷da/zhe 奕yi 奚xi 奘zang/zhuang 匏pao 尢you/wang 尥liao/niao 尬ga 尴gan 扌shou 扪men
抟tuan 抻chen/shen 拊fu/bu 拚pan/bian/fen/fan/pin 拗ao/niu/yu 拮jie/jia 挢jiao 拶za/zan 挹yi 捋lv/luo 捃jun 掭tian 揶ye 捱ai 捺na 掎ji/yi 掴guai/guo 捭bai/ba/bi 掬ju 掊pou/fu/pei 捩lie/li 掮qian 掼guan 揲die/she/ye
揸zha 揠ya 揿qin 揄yu/chou/you/shu/yao 揞an/yan/ye 揎xuan 摒bing 揆kui 掾yuan/chuan 摅shu 摁en 搋chuai/chi/yi 搛jian/lian 搠shuo 搌zhan 搦nuo 搡sang 摞luo 撄ying 摭zhi 撖han/qian 摺zhe/la/xie 撷xie 撸lu
撙zun 撺cuan 擀gan 擐huan/juan/xuan 擗pi/bo 擤xing 擢zhuo 攉huo/que 攥zuan 攮nang 弋yi 忒te/tui/tei 甙dai 弑shi 卟bu/ji 叱chi/hua/e 叽ji/jiao 叩kou 叨dao/tao 叻le/li 吒zha 吖ya/a 吆yao 呋fu
呒wu/m 呓yi 呔dai/tai 呖li 呃e/ai 吡bi/pi 呗bei/bai 呙guo 吣qin 吲yin/shen 咂za 咔ka/nong 呷ga/xia/jia 呱gu/gua 呤ling 咚dong 咛ning 咄duo 呶nao/na/nu 呦you 咝si 哐kuang/qiang 咭ji/xi/qia 哂shen
咴hui/hai 哒da 咧lie 咦yi/xi 哓xiao 哔bi 呲ci/zi 咣guang/gong 哕hui/yue 咻xiu/xu/xiao 咿yi 哌pai/gu 哙kuai 哚duo 哜ji 咩mie 咪mi/mie/mai 咤zha 哝nong 哏gen/hen/n 哞mou 唛ma/mai 哧chi/xia/he 唠lao
哽geng/ying/ng/n 唔wu/ng/m/n 哳zha 唢suo 唣zao 唏xi/xie 唑zuo/shi 唧ji/jie 唪feng/beng 啧ze 喏nuo/re 喵miao 啉lin/lan/len 啭zhuan 啁zhao/zhou/dao/tiao/diao 啕tao 唿hu 啐cui/zu/za/e/chuai 唼sha/qie 唷yo/yu 啖dan 啵bo 啶ding 啷lang
唳li 唰shua 啜chuai/chuo/zhuo 喋die/zha/qie 嗒da/ta 喃nan 喱li 喹kui 喈jie/xie 喁yong/yu 喟kui/huai 啾jiu 嗖sou/su 喑yin 啻chi/di 嗟jie/jue 喽lou 喾ku 喔o/wo/wu 喙hui/zhou 嗪qin 嗷ao 嗉su 嘟du
嗑ke/he/xia 嗫nie 嗬he 嗔chen/tian 嗦suo 嗝ge 嗄a/sha/xia 嗯n/ng 嗥hao 嗲die/dia 嗳ai 嗌ai/yi/wo 嗍suo/shuo 嗨hai/hei 嗵tong 嗤chi 辔pei 嘞lei/le 嘈cao 嘌piao 嘁qi/zu/za 嘤ying 嘣beng 嗾sou
嘀di/zhe 嘧mi 嘭peng 噘jue 嘹liao 噗pu 嘬chuai/zuo 噍jiao/jiu 噢o/yu/ao 噙qin 噜lu 噌ceng/cheng 噔deng 嚆hao 噤jin 噱jue/xue 噫yi/ai 噻sai 噼pi 嚅ru 嚓ca/cha 嚯huo/xue 囔nang 囗wei/guo
囝jian/nan/yue 囡nan/nie 囵lun 囫hu 囹ling 囿you 圄yu 圊qing 圉yu 圜huan/yuan 帏wei 帙zhi 帔pei/pi 帑tang/nu 帱chou/dao 帻ze 帼guo 帷wei 幄wo 幔man 幛zhang 幞fu 幡fan 岌ji
屺qi 岍qian 岐qi 岖qu 岈ya/xia 岘xian 岙ao 岑cen 岚lan 岜ba 岵hu 岢ke 岽dong 岬jia 岫xiu 岱dai 岣gou 峁mao 岷min 峄yi 峒dong/tong 峤jiao/qiao 峋xun 峥zheng
崂lao 崃lai 崧song 崦yan 崮gu 崤xiao/yao 崞guo 崆kong 崛jue/yu 嵘rong 崾yao 崴wai/wei 崽zai 嵬wei 嵛yu 嵯cuo/ci 嵝lou 嵫zi 嵋mei 嵊sheng/cheng 嵩song 嵴ji 嶂zhang 嶙lin
嶝deng 豳bin/ban 嶷yi/ni 巅dian 彳chi/fu 彷pang/fang 徂cu 徇xun 徉yang 後hou 徕lai 徙xi/si 徜chang 徨huang 徭yao 徵zheng/zhi/cheng 徼jiao/yao 衢qu 彡shan/xian 犭quan 犰qiu 犴an/han/jian 犷guang 犸ma
狃niu/nv 狁yun 狎xia 狍pao 狒fei 狨rong 狯kuai 狩shou 狲sun 狴bi 狷juan 猁li 狳yu 猃xian 狺yin 狻suan/xun/jun 猗yi/ji/e/wei 猓guo/luo 猡luo 猊ni 猞she 猝cu 猕mi 猢hu
猹cha 猥wei 猬wei 猸mei 猱nao 獐zhang 獍jing 獗jue 獠liao/lao 獬xie/ha/jie 獯xun 獾huan/quan 舛chuan 夥huo 飧sun 夤yin 夂zhi/zhong 饣shi 饧tang/xing 饨tun 饩xi 饪ren 饫yu 饬chi
饴yi 饷xiang 饽bo 馀yu 馄hun 馇cha/zha 馊sou 馍mo 馐xiu 馑jin 馓san 馔zhuan 馕nang 庀pi 庑wu 庋gui 庖pao 庥xiu 庠xiang 庹tuo 庵an/yan/e 庾yu 庳bi/pi 赓geng
廒ao 廑jin/qin 廛chan 廨xie 廪lin 膺ying 忄xin 忉dao 忖cun 忏chan/qian 怃wu 忮zhi/qi 怄ou 忡chong 忤wu 忾kai/qi 怅chang 怆chuang 忪song/zhong 忭bian 忸niu 怙hu/tie 怵chu/xu 怦peng
怛da/dan 怏yang 怍zuo/zha 怩ni 怫fu/fei/bei 怊chao 怿yi 怡yi 恸tong 恹yan 恻ce 恺kai 恂xun/shun 恪ke 恽yun 悖bei 悚song 悭qian 悝kui/li 悃kun 悒yi 悌ti 悛quan/xun 惬qie
悻xing 悱fei 惝chang/tang 惘wang 惆chou/qiu/dao 惚hu 悴cui 愠yun/wen 愦kui 愕e 愣leng 惴zhui/chuan/gua 愀qiao/qiu 愎bi 愫su 慊qian/qie/xian 慵yong 憬jing 憔qiao 憧chong/zhuang 憷chu 懔lin/lan 懵meng 忝tian
隳hui 闩shuan 闫yan 闱wei 闳hong 闵min 闶kang 闼ta 闾lv 阃kun 阄jiu 阆lang 阈yu 阊chang 阋xi 阌wen 阍hun 阏e/yan 阒qu 阕que 阖he 阗tian 阙que 阚han/kan
丬qiang 爿pan/qiang 戕qiang/zang 氵shui 汔qi 汜si 汊cha 沣feng 沅yuan 沐mu 沔mian 沌dun/zhuan/tun/chun 汨mi 汩gu/yu/hu 汴bian 汶wen/min/men 沆hang/kang 沩wei 泐le 泔gan/han 沭shu 泷long/shuang 泸lu 泱yang
泗si 沲tuo 泠ling 泖mao/liu 泺luo/po 泫xuan/juan 泮pan 沱tuo/duo/chi 泓hong 泯min/mian 泾jing 洹huan 洧wei 洌lie 浃jia 浈zhen 洇yin/yan/ye 洄hui 洙zhu 洎ji 洫xu/yi 浍hui/kuai 洮tao/yao/dao 洵xun/xuan
洚jiang/hong 浏liu 浒hu/xu 浔xun 洳ru 涑su/sou/shu 浯wu 涞lai 涠wei 浞zhuo 涓juan/yuan/xuan 涔cen/qian/zan 浜bang/bin 浠xi 浼mei 浣huan 渚zhu 淇qi 淅xi 淞song 渎du 涿zhuo 淠pi/pei 渑mian/sheng
淦gan/han 淝fei 淙cong/shuang 渖shen 涫guan 渌lu 涮shuan/shua 渫xie/die/zha/yi/qie 湮yan/yin 湎mian 湫jiao/qiu/jiu 溲sou/shao 湟huang/kuang 溆xu 湓pen 湔jian/zan/zhan/qian 渲xuan 渥wo/ou/wu 湄mei 滟yan 溱qin/zhen 溘ke/kai 滠she 漭mang
滢ying 溥pu/fu/bu/bo/po 溧li 溽ru 溻ta 溷hun 滗bi 溴xiu/chou 滏fu 溏tang 滂pang/peng 溟ming/mi 潢huang/guang 潆ying 潇xiao 漤lan 漕cao 滹hu 漯luo/ta/lei 漶huan 潋lian 潴zhu 漪yi 漉lu
漩xuan 澉gan/han 澍shu/zhu 澌si 潸shan 潲shao 潼tong/chong/zhong 潺chan 濑lai 濉sui 澧li 澹dan/tan/shan 澶chan/dan/zhan 濂lian/xian 濡ru/ruan/er/nuan/nuo 濮pu 濞bi/pi 濠hao 濯zhuo/shuo/zhao 瀚han 瀣xie 瀛ying 瀹yue/yao 瀵fen
灏hao 灞ba 宀mian 宄gui 宕dang 宓mi/fu 宥you 宸chen 甯ning 骞qian 搴qian 寤wu 寮liao 褰qian 寰huan/xian 蹇jian 謇jian 辶chuo 迓ya 迕wu 迥jiong 迮ze/zuo 迤yi/tuo 迩er
迦jia/xie 迳jing 迨dai 逅hou 逄pang/feng 逋bu 逦li 逑qiu 逍xiao 逖ti 逡qun/xun/suo 逵kui 逶wei 逭huan 逯lu/dai 遄chuan 遑huang 遒qiu 遐xia 遨ao 遘gou 遢ta 遛liu 暹xian
遴lin 遽ju/qu 邂xie 邈miao 邃sui 邋la/lie 彐ji 彗hui/sui 彖tuan/shi 彘zhi 尻kao 咫zhi 屐ji 屙e 孱can/chan/jian/zhan 屣xi 屦ju 羼chan 弪jing 弩nu 弭mi 艴fu/bo/pei 弼bi 鬻yu/zhou/ju
屮che/cao 妁shuo/yue 妃fei/pei 妍yan 妩wu 妪yu 妣bi 妗jin/xian 姊zi 妫gui 妞niu/hao 妤yu 姒si 妲da 妯zhou/chou 姗shan 妾qie 娅ya 娆rao 姝shu 娈luan 姣jiao/xiao 姘pin 姹cha
娌li 娉ping/pin 娲wa 娴xian 娑suo 娣di 娓wei 婀e 婧jing 婊biao 婕jie/qie 娼chang 婢bi 婵chan 胬nu/nv 媪ao/yun/wo 媛yuan 婷ting 婺wu/mou/mu 媾gou 嫫mo 媲pi/bi 嫒ai 嫔pin
媸chi 嫠li 嫣yan 嫱qiang 嫖piao/biao 嫦chang 嫘lei 嫜zhang 嬉xi 嬗shan/chan 嬖bi 嬲niao 嬷ma/mo 孀shuang 尕ga 尜ga 孚fu 孥nu 孳zi 孑jie 孓jue 孢bao 驵zang 驷si
驸fu 驺zou 驿yi 驽nu 骀dai/tai 骁xiao 骅hua 骈pian 骊li 骐qi 骒ke 骓zhui 骖can 骘zhi 骛wu 骜ao 骝liu 骟shan 骠biao/piao 骢cong 骣chan 骥ji 骧xiang 纟si
纡yu 纣zhou 纥ge/he 纨wan 纩kuang 纭yun 纰pi 纾shu 绀gan 绁xie 绂fu 绉zhou 绋fu 绌chu 绐dai 绔ku 绗hang 绛jiang 绠geng 绡xiao 绨ti 绫ling 绮qi 绯fei
绱shang 绲gun 缍duo 绶shou 绺liu 绻quan 绾wan 缁zi 缂ke 缃xiang 缇ti 缈miao 缋hui 缌si 缏bian/pian 缑gou 缒zhui 缗min 缙jin 缜zhen 缛ru 缟gao 缡li 缢yi
缣jian 缤bin 缥piao 缦man 缧lei 缪mou/miao/miu 缫sao 缬xie 缭liao 缯zeng 缰jiang 缱qian 缲qiao/sao 缳huan 缵zuan 幺yao/mi 畿ji 巛chuan/shun 甾zai/zi 邕yong 玎ding 玑ji 玮wei 玢bin/fen
玟wen/min 珏jue 珂ke 珑long 玷dian 玳dai 珀po 珉min 珈jia 珥er 珙gong 顼xu 琊ya 珩hang/heng 珧yao 珞luo/li 玺xi 珲hui/hun 琏lian 琪qi 瑛ying 琦qi 琥hu 琨kun
琰yan 琮cong 琬wan 琛chen 琚ju 瑁mao 瑜yu 瑗yuan/huan 瑕xia 瑙nao 瑷ai 瑭tang 瑾jin 璜huang 璎ying 璀cui 璁cong 璇xuan 璋zhang 璞pu 璨can 璩qu 璐lu 璧bi
瓒zan 璺wen 韪wei 韫yun 韬tao 杌wu/wo 杓biao/shao/shuo/di/zhuo 杞qi 杈cha 杩ma 枥li 枇pi/bi 杪miao 杳yao 枘rui/nen 枧jian 杵chu 枨cheng 枞cong/zong 枭xiao 枋fang/bing 杷pa/ba 杼zhu/shu 柰nai
栉zhi 柘zhe 栊long 柩jiu 枰ping 栌lu 柙xia/jia 枵xiao 柚you/zhou 枳zhi 柝tuo 栀zhi 柃ling 枸gou/ju/qu 柢di/chi 栎li/yue 柁duo/tuo 柽cheng/jue 栲kao 栳lao 桠ya 桡rao 桎zhi 桢zhen
桄guang 桤qi 梃ting 栝gua/tian/kuo 桕jiu 桦hua 桁heng/hang 桧gui/hui 桀jie 栾luan 桊juan/quan 桉an 栩xu/yu 梵fan 梏gu/jue 桴fu 桷jue 梓zi 桫suo 棂ling 楮chu/zhu 棼fen 椟du 椠qian
棹zhao/zhuo 椤luo 棰chui/duo 椋liang 椁guo 楗jian 棣di/ti/dai 椐ju 楱zou/cou 椹shen/zhen 楠nan 楂zha/cha 楝lian 榄lan 楫ji 榀pin 榘ju 楸qiu 椴duan 槌chui/zhui/dui 榇chen 榈lv 槎cha 榉ju
楦xuan 楣mei 楹ying 榛zhen 榧fei 榻ta 榫sun 榭xie 槔gao 榱cui 槁gao/kao 槊shuo 槟bin/bing 榕rong 槠zhu 榍xie 槿jin/qin 樯qiang 槭qi/cu/zu/se 樗chu 樘tang/cheng 橥zhu 槲hu 橄gan
樾yue 檠qing/jing 橐tuo/du/luo 橛jue 樵qiao 檎qin 橹lu 樽zun 樨xi 橘ju 橼yuan 檑lei 檐yan/dan 檩lin 檗bo/bi 檫cha/sa 猷you 獒ao 殁mo/wen 殂cu 殇shang 殄tian 殒yun 殓lian
殍piao/bi 殚dan 殛ji 殡bin 殪yi 轫ren 轭e 轱gu 轲ke 轳lu 轵zhi 轶yi 轸zhen 轷hu 轹li 轺yao 轼shi 轾zhi 辁quan 辂lu 辄zhe 辇nian 辋wang 辍chuo
辎zi 辏cou 辘lu 辚lin 軎wei 戋jian 戗qiang 戛jia/ga 戟ji 戢ji 戡kan/zhen 戥deng 戤gai 戬jian 臧zang/cang 瓯ou 瓴ling 瓿bu/pou 甏beng 甑zeng 甓pi 攴pu 旮ga/xu 旯la
旰gan/han 昊hao 昙tan/yu 杲gao 昃ze 昕xin/xuan 昀yun 炅jiong/gui 曷he/e 昝zan 昴mao 昱yu 昶chang 昵ni/zhi 耆qi/zhi/shi 晟cheng/sheng/jing 晔ye 晁chao/zhao 晏yan 晖hui 晡bu 晗han 晷gui 暄xuan
暌kui 暧ai/nuan 暝ming 暾tun 曛xun 曜yao 曦xi 曩nang 贲ben/bi 贳shi 贶kuang 贻yi 贽zhi 赀zi 赅gai 赆jin 赈zhen 赉lai 赇qiu 赍ji 赕dan 赙fu 觇chan 觊ji
觋xi 觌di 觎yu 觏gou 觐jin 觑qu 牮jian 犟jiang 牝pin 牦mao 牯gu 牾wu 牿gu 犄ji/yi 犋ju 犍jian/qian 犏pian 犒kao 挈qie/qi/jia/qia/shi 挲sa/suo/sha 掰bai 搿ge 擘bai/bo 耄mao
毪mu 毳cui/qiao/xia 毽jian 毵san 毹shu/yu 氅chang 氇lu 氆pu 氍qu 氕pie 氘dao 氙xian 氚chuan 氡dong 氩ya 氤yin/yan 氪ke 氲yun 攵pu 敕chi/sou 敫jiao/qiao 牍du 牒die 牖you
爰yuan 虢guo 刖yue 肟wo 肜rong/chen 肓huang 肼jing 朊ruan/wan 肽tai 肱gong 肫zhun/chun/tun/zhuo 肭na/nu 肴yao 肷qian/xu 胧long 胨dong 胩ka 胪lu 胛jia 胂shen/chen 胄zhou 胙zuo 胍gua/gu/hu 胗zhen/zhun
朐qu/xu/chun 胝zhi/chi/di 胫jing 胱guang 胴dong 胭yan 脍kuai 脎sa 胲hai/gai 胼pian 朕zhen 脒mi 豚tun/dun 脶luo 脞cuo/qie 脬pao 脘wan/huan 脲niao 腈jing 腌yan/a/ang 腓fei 腴yu 腙zong 腚ding
腱jian/qian 腠cou 腩nan 腼mian 腽wa 腭e 腧shu/yu 塍cheng 媵ying/sheng 膈ge 膂lv 膑bin 滕teng 膣zhi 膪chuai/zha/zhai 臌gu 朦meng/mang 臊sao 膻shan/dan 臁lian 膦lin/lian 欤yu 欷xi 欹yi/qi
歃sha/xia 歆xin 歙she/xi/xie 飑biao 飒sa 飓ju 飕sou 飙biao 飚biao 殳shu 彀gou/kou 毂gu 觳hu/que/jue 斐fei 齑ji 斓lan 於yu/wu 旆pei 旄mao/wu 旃zhan 旌jing 旎ni 旒liu 旖yi
炀yang 炜wei 炖dun/tun 炝qiang 炻shi 烀hu 炷zhu 炫xuan 炱tai 烨ye 烊yang 焐wu 焓han 焖men 焯chao/zhuo/chuo 焱yan/yi 煳hu 煜yu 煨wei/yu 煅duan 煲bao 煊xuan 煸bian 煺tui
熘liu 熳man 熵shang 熨yun/yu/wei 熠yi 燠yu/ao 燔fan/fen 燧sui 燹xian/bing 爝jue/jiao 爨cuan 灬biao/huo 焘dao/tao 煦xu/xiu 熹xi 戾li 戽hu 扃jiong 扈hu 扉fei 礻shi 祀si 祆xian 祉zhi
祛qu 祜hu 祓fu/fei 祚zuo 祢mi/ni 祗zhi 祠ci/si 祯zhen 祧tiao 祺qi 禅chan/shan 禊xi 禚zhuo 禧xi 禳rang 忑te/dao 忐tan/keng 怼dui 恝jia/qi 恚hui 恧nv 恁nen/ren/nin 恙yang 恣zi
悫que 愆qian 愍min/fen 慝te/ni 憩qi 憝dui 懋mao 懑men 戆gang/zhuang 肀yu 聿yu 沓da/ta 泶xue 淼miao 矶ji 矸gan/han 砀dang 砉huo/hua/xu 砗che 砘dun 砑ya 斫zhuo/chuo 砭bian 砜feng
砝fa/jie/ge 砹ai 砺li 砻long 砟zha/zuo 砼tong 砥di/zhi 砬la/li 砣tuo 砩fu/fei 硎xing/keng 硭mang 硖xia 硗qiao 砦zhai 硐dong/tong/liu 硇nao 硌ge/luo/li 硪wo/e/yi 碛qi 碓dui 碚bei 碇ding 碜chen
碡du/zhou 碣jie/ke/ya 碲di 碹xuan 碥bian 磔zhe 磙gun 磉sang 磬qing 磲qu 礅dun 磴deng 礓jiang 礤ca 礞meng 礴bo 龛kan 黹zhi/xian 黻fu 黼fu 盱xu 眄mian 眍kou 盹dun/zhun
眇miao 眈dan/chen 眚sheng 眢yuan 眙yi/chi 眭sui/hui/xie/wei 眦zi 眵chi 眸mou 睐lai 睑jian 睇di/ti 睃suo/jun/juan 睚ya 睨ni 睢sui/hui/wei 睥pi 睿rui 瞍sou 睽kui/ji 瞀mao/wu 瞌ke 瞑ming/meng/mian 瞟piao
瞠cheng/zheng 瞰kan 瞵lin/lian 瞽gu 町ting/ding/zheng/tian 畀bi 畎quan 畋tian 畈fan 畛zhen 畲she 畹wan/yuan 疃tuan 罘fu 罡gang 罟gu 詈li 罨yan 罴pi 罱lan/nan 罹li 羁ji 罾zeng 盍he/ke
盥guan 蠲juan 钅jin 钆ga 钇yi 钋po 钊zhao 钌liao 钍tu 钏chuan 钐shan 钔men 钗chai 钕nv 钚bu 钛tai 钜ju 钣ban 钤qian 钫fang 钪kang 钭tou/dou 钬huo 钯ba/pa
钰yu 钲zheng 钴gu 钶ke 钷po 钸bu 钹bo 钺yue 钼mu 钽tan 钿dian/tian 铄shuo 铈shi 铉xuan 铊ta/tuo 铋bi 铌ni 铍pi 铎duo 铐kao 铑lao 铒er 铕you 铖cheng
铗jia 铙nao 铘ye 铛dang/cheng 铞diao 铟yin 铠kai 铢zhu 铤ding/ting 铥diu 铧hua 铨quan 铪ha 铩sha 铫diao/yao 铮zheng 铯se 铳chong 铴tang 铵an 铷ru 铹lao 铼lai 铽te
铿keng 锃zeng 锂li 锆gao 锇e 锉cuo 锊lve 锍liu 锎kai 锏jian 锒lang 锓qin 锔ju 锕a 锖qiang 锘nuo 锛ben 锝de 锞ke 锟kun 锢gu 锪huo 锫pei 锩juan
锬tan/xian 锱zi 锲qie 锴kai 锶si 锷e 锸cha 锼sou 锾huan 锿ai 镂lou 锵qiang 镄fei 镅mei 镆mo 镉ge 镌juan 镎na 镏liu 镒yi 镓jia 镔bin 镖biao 镗tang
镘man 镙luo 镛yong 镞zu 镟xuan 镝di 镡chan/tan/xin 镢jue 镤pu 镥lu 镦dui/dun 镧lan 镨pu 镩cuan 镪qiang 镫deng 镬huo 镯zhuo 镱yi 镲cha 镳biao 锺zhong 矧shen 矬cuo
雉zhi/kai/yi/si 秕bi 秭zi 秣mo 秫shu 稆lv 嵇ji/xi 稃fu 稂lang 稞ke/hua 稔ren 稹zhen/bian 稷ji/ze 穑se 黏nian 馥fu/bi 穰rang/reng 皈gui 皎jiao 皓hao/hui 皙xi 皤po/pan 瓞die 瓠hu/huo/gu
甬yong/dong 鸠jiu 鸢yuan 鸨bao 鸩zhen 鸪gu 鸫dong 鸬lu 鸲qu 鸱chi 鸶si 鸸er 鸷zhi 鸹gua 鸺xiu 鸾luan 鹁bo 鹂li 鹄gu/hu 鹆yu 鹇xian 鹈ti 鹉wu 鹋miao
鹌an 鹎bei 鹑chun 鹕hu 鹗e 鹚ci 鹛mei 鹜wu 鹞yao 鹣jian 鹦ying 鹧zhe 鹨liu 鹩liao 鹪jiao 鹫jiu 鹬yu 鹱hu 鹭lu 鹳guan 疒ne 疔ding/ne 疖jie 疠li
疝shan 疬li 疣you 疳gan 疴ke/e/qia 疸dan/da 痄zha 疱pao 疰zhu 痃xuan 痂jia 痖ya 痍yi 痣zhi 痨lao 痦wu/pi 痤cuo 痫xian 痧sha 瘃zhu 痱fei 痼gu 痿wei 瘐yu
瘀yu 瘅dan 瘌la 瘗yi 瘊hou 瘥chai/cuo 瘘lou 瘕jia/xia 瘙sao 瘛chi 瘼mo 瘢ban 瘠ji 癀huang 瘭biao 瘰luo 瘿ying 瘵zhai/ji 癃long 瘾yin 瘳chou/lu 癍ban 癞lai 癔yi
癜dian 癖pi 癫dian 癯qu 翊yi 竦song 穸xi 穹qiong/kong 窀zhun/tun 窆bian 窈yao 窕tiao 窦dou 窠ke 窬yu/dou 窨xun/yin 窭ju 窳yu 衤yi 衩cha 衲na 衽ren 衿jin/qin 袂mei/yi
袢pan/fan 裆dang 袷jia/qia/jie 袼ge/luo 裉ken 裢lian/shao 裎cheng 裣lian 裥jian 裱biao 褚chu/zhe/zhu 裼ti/xi 裨bi/pi 裾ju 裰duo 褡da 褙bei 褓bao 褛lv 褊bian/pian 褴lan 褫chi 褶zhe/die/xi 襁qiang
襦ru 襻pan 疋pi/shu/ya 胥xu 皲jun 皴cun 矜jin/qin/guan 耒lei 耔zi 耖chao 耜si 耠huo 耢lao 耥tang 耦ou 耧lou 耩jiang 耨nou 耱mo 耋die 耵ding 聃dan 聆ling 聍ning
聒gua/guo 聩kui 聱ao/you 覃tan/qin/yan 顸han 颀qi 颃hang 颉jie/xie 颌he/ge 颍ying 颏ke 颔han 颚e 颛zhuan 颞nie 颟man 颡sang 颢hao 颥ru 颦pin 虍hu 虔qian 虬qiu 虮ji
虿chai 虺hui 虼ge 虻meng 蚨fu 蚍pi 蚋rui 蚬xian 蚝hao/ci 蚧jie 蚣gong/zhong 蚪dou 蚓yin 蚩chi 蚶han 蛄gu 蚵he/ke 蛎li 蚰you/zhu 蚺ran/tian 蚱zha 蚯qiu 蛉ling 蛏cheng
蚴you/niu 蛩qiong/gong 蛱jia 蛲nao 蛭zhi 蛳si 蛐qu 蜓ting/dian 蛞kuo/she 蛴qi 蛟jiao 蛘yang 蛑mou/mao 蜃shen 蜇zhe 蛸shao/xiao 蜈wu 蜊li 蜍chu/yu 蜉fu 蜣qiang 蜻qing/jing 蜞qi 蜥xi
蜮yu/guo 蜚fei/pei/bei 蜾guo/luo 蝈guo 蜴yi/xi 蜱pi/miao 蜩tiao/diao 蜷quan/juan 蜿wan 螂lang 蜢meng 蝽chun 蝾rong 蝻nan 蝠fu 蝰kui 蝌ke 蝮fu 螋sou 蝓yu 蝣you 蝼lou 蝤qiu/you/jiu 蝙bian/pian
蝥mao/wu 螓qin 螯ao 螨man 蟒mang/meng 蟆ma/mo 螈yuan 螅xi/ci 螭chi 螗tang 螃pang/bang 螫shi/zhe 蟥huang 螬cao 螵piao 螳tang 蟋xi 蟓xiang 螽zhong 蟑zhang 蟀shuai 蟊mao/meng 蟛peng 蟪hui
蟠pan/fan 蟮shan 蠖huo/yue 蠓meng 蟾chan 蠊lian 蠛mie 蠡li/luo 蠹du 蠼qu/jue 缶fou 罂ying 罄qing 罅xia 舐shi 竺zhu/du 竽yu 笈ji 笃du 笄ji 笕jian 笊zhao 笫zi 笏hu/wen/wu
筇qiong 笸po 笪da 笙sheng 笮ze/zuo/zha 笱gou 笠li 笥si 笤tiao/shao 笳jia 笾bian 笞chi 筘kou 筚bi 筅xian 筵yan 筌quan 筝zheng 筠yun/jun 筮shi 筻gang 筢pa 筲shao 筱xiao
箐qing/jing/qiang 箦ze 箧qie 箸zhu/zhuo 箬ruo/na 箝qian 箨tuo 箅bi 箪dan 箜kong 箢yuan/wan 箫xiao 箴zhen/jian 篑kui 篁huang 篌hou 篝gou 篚fei 篥li 篦bi/pi 篪chi 簌su 篾mie 篼dou
簏lu 簖duan 簋gui 簟dian 簪zan 簦deng 簸bo 籁lai 籀zhou 臾yu/yong/kui 舁yu 舂chong/chuang/zhong 舄xi/que/tuo 臬nie 衄nv 舡chuan/xiang 舢shan 舣yi 舭bi 舯zhong 舨ban 舫fang 舸ge 舻lu
舳zhu/zhou 舴ze 舾xi 艄shao 艉wei 艋meng 艏shou 艚cao 艟chong/zhuang/tong 艨meng 衾qin 袅niao 袈jia 裘qiu 裟sha 襞bi 羝di 羟qiang 羧suo/zui 羯jie 羰tang 羲xi 籼xian 敉mi
粑ba 粝li 粜tiao 粞xi 粢zi/ci/ji 粲can 粼lin 粽zong 糁san/shen 糇hou 糌zan 糍ci 糈xu 糅rou 糗qiu 糨jiang 艮gen/hen 暨ji/jie 羿yi 翎ling 翕xi 翥zhu 翡fei 翦jian
翩pian 翮he/li 翳yi 糸mi/si 絷zhi 綦qi 綮qi/qing 繇yao/you/zhou 纛dao/du 麸fu 麴qu 赳jiu 趄ju/qie 趔lie 趑zi/ci 趱zan 赧nan 赭zhe 豇jiang 豉shi/chi 酊ding 酐gan/hang 酎zhou 酏yi
酤gu 酢cu/zuo 酡tuo/duo 酰xian 酩ming 酯zhi 酽yan 酾shai/shi 酲cheng 酴tu 酹lei 醌kun 醅pei 醐hu 醍ti 醑xu 醢hai 醣tang 醪lao 醭bu 醮jiao/qiao/zhan 醯xi 醵ju 醴li
醺xun 豕shi 鹾cuo 趸dun 跫qiong/qiang 踅xue/chi 蹙cu 蹩bie 趵bao/bo/zhuo/chuo/pao 趿ta/sa/qi 趼jian/yan 趺fu 跄qiang 跖zhi 跗fu 跚shan 跞li/luo 跎tuo 跏jia 跛bo/bi/po 跆tai 跬kui/xie 跷qiao 跸bi
跣xian/sun 跹xian 跻ji 跤jiao/qiao 踉liang/lang 跽ji 踔chuo/diao/zhuo/tiao 踝huai 踟chi 踬zhi 踮dian 踣bo/pou 踯zhi 踺jian 蹀die 踹chuai/shuan/duan/chuan 踵zhong 踽ju 踱duo/chuo 蹉cuo 蹁pian 蹂rou 蹑nie 蹒pan
蹊qi/xi 蹰chu 蹶jue/gui 蹼pu 蹯fan 蹴cu/zu/jiu 躅zhu/zhuo 躏lin 躔chan/zhan 躐lie 躜zuan 躞xie 豸zhi/zhai 貂diao 貊mo/ma 貅xiu 貘mo 貔pi 斛hu 觖jue/kui/gui 觞shang 觚gu 觜zi/zui 觥gong
觫su 觯zhi 訾zi 謦qing 靓jing/liang 雩yu/xu 雳li 雯wen 霆ting 霁ji 霈pei 霏fei 霎sha 霪yin 霭ai 霰xian/san 霾mai/li 龀chen 龃ju 龅bao 龆tiao 龇zi 龈ken/yin 龉yu
龊chuo 龌wo 黾min/mian/meng 鼋yuan 鼍tuo 隹zhui/cui/wei 隼sun 隽juan/jun 雎ju 雒luo 瞿qu/ju/ji 雠chou 銎qiong 銮luan 鋈wu 錾zan 鍪mou 鏊ao 鎏liu 鐾bei 鑫xin/xun 鱿you 鲂fang 鲅ba/bo
鲆ping 鲇nian 鲈lu 稣su 鲋fu 鲎hou 鲐tai 鲑gui/xie 鲒jie 鲔wei 鲕er 鲚ji 鲛jiao 鲞xiang 鲟xun 鲠geng 鲡li 鲢lian 鲣jian 鲥shi 鲦tiao 鲧gun 鲨sha 鲩huan
鲫ji 鲭qing/zheng 鲮ling 鲰zou 鲱fei 鲲kun 鲳chang 鲴gu 鲵ni 鲶nian 鲷diao 鲺shi 鲻zi 鲼fen 鲽die 鳄e 鳅qiu 鳆fu 鳇huang 鳊bian 鳋sao 鳌ao 鳍qi 鳎ta
鳏guan 鳐yao 鳓le 鳔biao 鳕xue 鳗man 鳘min 鳙yong 鳜gui 鳝shan 鳟zun 鳢li 靼da 鞅yang 鞑da 鞒qiao 鞔man/men 鞯jian 鞫ju/qu 鞣rou 鞲gou 鞴bei/fu/bu/bai 骱jie/jia/xie 骰tou/gu
骷ku 鹘gu/hu 骶di 骺hou 骼ge 髁ke/kua 髀bi 髅lou 髂qia/ge 髋kuan 髌bin 髑du 魅mei 魃ba 魇yan 魉liang 魈xiao 魍wang 魑chi 飨xiang 餍yan 餮tie 饕tao 饔yong
髟biao/piao/shan 髡kun 髦mao 髯ran 髫tiao 髻ji/jie 髭zi 髹xiu 鬈quan 鬏jiu 鬓bin 鬟huan 鬣lie 麽mo/ma/me 麾hui 縻mi 麂ji 麇jun/qun 麈zhu 麋mi 麒qi 鏖ao/biao 麝she 麟lin
黛dai 黜chu 黝you/yi 黠xia 黟yi 黢qu 黩du 黧li/lai 黥qing 黪can 黯an 鼢fen 鼬you 鼯wu 鼹yan 鼷xi 鼽qiu 鼾han 齄zha`;
