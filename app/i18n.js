/* Bu IPTV interface text. T('key', a, b) fills {0}, {1}. Strings marked html are our own fixed markup.
 * The language comes from the app settings, else the TV's language (Turkish TV -> Turkish, others -> English). */
(function (root) {
  'use strict';
  var STR = {
    tr: {
      live: 'Canlı TV', movie: 'Filmler', series: 'Diziler', refresh: 'Yenile', settings: 'Ayarlar',
      search: 'Ara', recent: 'Son izlenenler', newest: 'Yeni eklenenler', empty: 'Boş', emptyCat: 'Bu kategoride içerik yok',
      searchHint: 'Aramak için OK\'a bas ve en az 2 harf yaz', noResult: 'Sonuç bulunamadı', noRecent: 'Henüz bir şey izlemedin',
      sortDef: 'Varsayılan', sortAdded: 'Yeni eklenenler', sortRating: 'Yüksek puan', sortYear: 'Yıl', sortAz: 'A–Z',
      noNew: 'Son 7 günde eklenen içerik yok', noNewYear: '{0} yapımı içerik yok', typeToSearch: 'Aramak için yaz…', searchLabel: 'Arama: {0}',
      exitAgain: 'Çıkmak için tekrar Geri\'ye bas',
      // login / profiles
      server: 'Sunucu (http://adres:port)', user: 'Kullanıcı adı', pass: 'Şifre', m3uUrl: 'M3U adresi (http://...)',
      profileName: 'Profil adı (örn. Ev)', save: 'Kaydet', del: 'Profili sil', fillAll: 'Lütfen tüm alanları doldur',
      profiles: 'Profiller', newProfile: '+ Yeni profil', active: 'aktif', profileN: 'Profil {0}', deleted: 'Profil silindi',
      delAgain: 'Silmek için tekrar bas', editProfile: 'Profili düzenle', addProfile: 'Yeni profil', switched: '{0} açıldı',
      // server errors
      srvError: 'Sunucu hatası ({0})', srvBad: 'Sunucu geçersiz yanıt verdi', srvDown: 'Sunucuya bağlanılamadı',
      srvSlow: 'Sunucu yanıt vermedi', badLogin: 'Kullanıcı adı veya şifre kabul edilmedi', accState: 'Hesap durumu: {0}',
      notM3u: 'Bu adres bir M3U listesi değil', noChannels: 'Listede kanal yok', seasonN: '{0}. Sezon', episode: 'Bölüm',
      noEpisodes: 'Bu dizide bölüm bulunamadı', cantPlay: 'Yayın açılamadı',
      // hints (html)
      hintHome: '◀ ▶ seç · ▲ yenile · ayarlar · OK aç · <i class="key k-red"></i>profiller · Geri: çık',
      hintBrowse: 'OK aç · CH+/CH− sayfa · Geri: geri', hintSeries: '◀ ▶ sezon · ▲ ▼ bölüm · OK oynat · Geri: geri',
      hintOsd: '◀ ▶ 10 sn · ▲ ▼ 1 dk · OK menü · <i class="key k-blue"></i>baştan',
      hintOsd2: '<i class="key k-green"></i>ses · <i class="key k-yellow"></i>altyazı',
      hintSettings: '◀ ▶ ▲ ▼ seç · OK değiştir · Geri: geri', hintLogin: '▲ ▼ seç · OK yaz/onayla · Geri: geri',
      // Android TV (remotes often have no colour keys: holding OK opens a menu)
      hintHomeA: '◀ ▶ seç · ▲ yenile · ayarlar · OK aç · OK basılı: profiller · Geri: çık',
      hintOsdA: '◀ ▶ 10 sn · ▲ ▼ 1 dk · OK menü', hintOsd2A: '',
      // Windows (keyboard and mouse): F1-F4 are the colour keys
      hintHomeW: '◀ ▶ seç · ▲ yenile · ayarlar · Enter aç · F1 / Enter basılı: profiller · Esc: çık',
      hintBrowseW: 'Enter aç · PgUp/PgDn sayfa · Esc / sağ tık: geri', hintSeriesW: '◀ ▶ sezon · ▲ ▼ bölüm · Enter oynat · Esc: geri',
      hintOsdW: '◀ ▶ 10 sn · ▲ ▼ 1 dk · Enter menü · Boşluk duraklat · F4 baştan', hintOsd2W: 'F2 ses · F3 altyazı · Enter basılı: seçenekler',
      hintSettingsW: '◀ ▶ ▲ ▼ seç · Enter değiştir · Esc: geri', hintLoginW: '▲ ▼ seç · Enter yaz/onayla · Esc: geri',
      searchHintW: 'Aramak için Enter\'a bas ve en az 2 harf yaz', exitAgainW: 'Çıkmak için tekrar Esc\'ye bas',
      clearAgainW: 'Silmek için tekrar Enter\'a bas', resumeFromW: 'Kaldığın yerden: {0} · Baştan başlamak için F4',
      resumeFromA: 'Kaldığın yerden: {0} · Baştan için OK → Baştan başla', options: 'Seçenekler', fromStart: 'Baştan başla',
      play: 'Oynat', pause: 'Durdur', findLangShort: '{0} sürüm ara',
      aspectN: 'Görüntü: {0}', aspAuto: 'Otomatik', asp169: '16:9', asp43: '4:3', aspFill: 'Doldur',
      // player
      resumeFrom: 'Kaldığın yerden: {0} · Baştan başlamak için <i class="key k-blue"></i>',
      noHls: 'Sağlayıcı bu içeriğin altyazılı (HLS) sürümünü vermiyor', hlsOpening: 'Altyazılı sürüm açılıyor. Açılınca altyazı için tekrar bas: ',
      audio: 'Ses', subtitle: 'Altyazı', noOtherAudio: 'Bu yayında seçilecek başka ses yok', trackN: 'İz {0}',
      subOff: 'Kapalı', subDefault: 'Altyazı (varsayılan)', subN: 'Altyazı {0}', fromProvider: '{0}  (sağlayıcıdan indir)',
      findLang: '{0} sürüm ara (aynı filmin diğer kopyaları)', tryHls: 'Altyazılı sürümü dene (HLS)', subSettings: 'Altyazı ayarları…',
      tracksN: '{0} iz', noSubService: 'Altyazı servisi hazır değil', subErr: 'Altyazı: {0}', noSuchSub: 'Bu altyazı yok',
      subDlFail: 'Altyazı indirilemedi', subDlFailN: 'Altyazı indirilemedi ({0})', subFormat: 'Bu altyazı biçimi desteklenmiyor',
      subNoTimes: 'Altyazıda zaman damgası bulunamadı', forced: 'zorunlu', unknownLang: 'Bilinmiyor',
      noCopies: 'Bu filmin başka kopyası bulunamadı', copies: 'Diğer kopyalar · {0} {1}', unreadable: 'okunamadı',
      dubSub: '{0} dublaj + altyazı', dub: '{0} dublaj', sub: '{0} altyazı', none: '{0} yok',
      // subtitle look
      stSize: 'Boyut', stColor: 'Renk', stPos: 'Konum', stBg: 'Arka plan', stSync: 'Zamanlama', stAuto: 'Otomatik aç', sec: 'sn',
      sizes: ['Çok küçük', 'Küçük', 'Normal', 'Büyük', 'Çok büyük'], colors: ['Beyaz', 'Gri', 'Sarı', 'Yeşil', 'Mavi', 'Kırmızı'],
      positions: ['En alt', 'Alt', 'Normal', 'Biraz yukarı', 'Yukarı', 'Daha yukarı', 'En üst'],
      bgs: ['Varsayılan', 'Yarı saydam', 'Siyah'], offOn: ['Kapalı', 'Açık'],
      // settings
      sRefresh: 'Yenile', sRefreshD: 'Bütün listeleri yeniden yükle', sNew: 'Yeni ne var?', sNewD: 'Yeni eklenenleri tara',
      sProfiles: 'Profiller', sContent: 'Tercih edilen dil', sContentD: 'Ses ve altyazı bu dilde seçilir', sUi: 'Arayüz dili',
      sSubs: 'Altyazı görünümü', sAdult: 'Yetişkin içeriği', sAdultOn: 'Gizli', sAdultOff: 'Görünür', sClear: 'Verileri temizle',
      sClearD: 'Son izlenenler ve kaldığın yerler', sAbout: 'Hakkında', cleared: 'Son izlenenler ve kaldığın yerler silindi',
      clearAgain: 'Silmek için tekrar OK\'a bas', refreshed: 'Listeler yenilendi', scanning: 'Sağlayıcı taranıyor…',
      newSince: 'Son kontrolden beri yeni', newCount: '{0}: {1} yeni', nothingNew: 'Son kontrolden beri yeni bir şey yok',
      firstScan: 'İlk tarama: son 7 gün', aboutText: 'Bu IPTV {0} · Profil: {1}', noM3uNew: 'M3U listelerinde eklenme tarihi yok',
      adultHidden: 'Yetişkin içeriği gizlendi', adultShown: 'Yetişkin içeriği görünür',
      aboutClose: 'Kapatmak için herhangi bir tuşa bas',
      legal1: 'Bu IPTV yalnızca bir oynatıcıdır. Hiçbir kanal, film, dizi ya da başka bir içerik sağlamaz, barındırmaz, satmaz ve içerik listesi içermez.',
      legal2: 'Uygulamaya eklediğin sağlayıcının ve izlediğin içeriğin yasal olmasından, telif haklarına ve bulunduğun ülkenin yasalarına uygun kullanılmasından yalnızca sen sorumlusun. Lisanssız yayınları izlemek için kullanma.',
      legal3: 'Gizlilik: Sağlayıcı bilgilerin, profillerin ve izleme geçmişin yalnızca bu cihazda saklanır. Uygulama kişisel veri toplamaz, kimseye göndermez; reklam, analiz ya da takip içermez. Ağ istekleri yalnızca senin girdiğin sağlayıcıya ve onun verdiği resim adreslerine gider.',
      legal4: 'LG, webOS, Android, Google, Netflix, YouTube ve diğer adlar sahiplerinin markalarıdır. Bu IPTV bu şirketlerle bağlantılı değildir ve onlar tarafından onaylanmamıştır.',
      legal5: 'Yazılım GNU GPL v3 lisansıyla, olduğu gibi ve hiçbir garanti verilmeden sunulur; kullanımdan doğacak hiçbir zarardan geliştiriciler sorumlu tutulamaz. Bu kodu dağıtan herkes kaynak kodunu aynı lisansla paylaşmalı ve bu ekranda şu satırı korumalıdır: Based on Bu IPTV, by the Bu IPTV contributors.'
    },
    en: {
      live: 'Live TV', movie: 'Movies', series: 'Series', refresh: 'Refresh', settings: 'Settings',
      search: 'Search', recent: 'Recently watched', newest: 'Recently added', empty: 'Empty', emptyCat: 'Nothing in this category',
      searchHint: 'Press OK and type at least 2 letters', noResult: 'No results', noRecent: 'Nothing watched yet',
      sortDef: 'Default', sortAdded: 'Newest', sortRating: 'Top rated', sortYear: 'Year', sortAz: 'A–Z',
      noNew: 'Nothing added in the last 7 days', noNewYear: 'Nothing made in {0}', typeToSearch: 'Type to search…', searchLabel: 'Search: {0}',
      exitAgain: 'Press Back again to exit',
      server: 'Server (http://host:port)', user: 'Username', pass: 'Password', m3uUrl: 'M3U address (http://...)',
      profileName: 'Profile name (e.g. Home)', save: 'Save', del: 'Delete profile', fillAll: 'Please fill in all fields',
      profiles: 'Profiles', newProfile: '+ New profile', active: 'active', profileN: 'Profile {0}', deleted: 'Profile deleted',
      delAgain: 'Press again to delete', editProfile: 'Edit profile', addProfile: 'New profile', switched: '{0} opened',
      srvError: 'Server error ({0})', srvBad: 'The server sent an invalid reply', srvDown: 'Could not reach the server',
      srvSlow: 'The server did not answer', badLogin: 'Username or password was not accepted', accState: 'Account status: {0}',
      notM3u: 'This address is not an M3U list', noChannels: 'The list has no channels', seasonN: 'Season {0}', episode: 'Episode',
      noEpisodes: 'No episodes found in this series', cantPlay: 'Could not play this stream',
      hintHome: '◀ ▶ select · ▲ refresh · settings · OK open · <i class="key k-red"></i>profiles · Back: exit',
      hintBrowse: 'OK open · CH+/CH− page · Back: back', hintSeries: '◀ ▶ season · ▲ ▼ episode · OK play · Back: back',
      hintOsd: '◀ ▶ 10 s · ▲ ▼ 1 min · OK menu · <i class="key k-blue"></i>restart',
      hintOsd2: '<i class="key k-green"></i>audio · <i class="key k-yellow"></i>subtitles',
      hintSettings: '◀ ▶ ▲ ▼ select · OK change · Back: back', hintLogin: '▲ ▼ select · OK type/confirm · Back: back',
      hintHomeA: '◀ ▶ select · ▲ refresh · settings · OK open · hold OK: profiles · Back: exit',
      hintOsdA: '◀ ▶ 10 s · ▲ ▼ 1 min · OK menu', hintOsd2A: '',
      // Windows (keyboard and mouse): F1-F4 are the colour keys
      hintHomeW: '◀ ▶ select · ▲ refresh · settings · Enter open · F1 / hold Enter: profiles · Esc: exit',
      hintBrowseW: 'Enter open · PgUp/PgDn page · Esc / right click: back', hintSeriesW: '◀ ▶ season · ▲ ▼ episode · Enter play · Esc: back',
      hintOsdW: '◀ ▶ 10 s · ▲ ▼ 1 min · Enter menu · Space pause · F4 restart', hintOsd2W: 'F2 audio · F3 subtitles · hold Enter: options',
      hintSettingsW: '◀ ▶ ▲ ▼ select · Enter change · Esc: back', hintLoginW: '▲ ▼ select · Enter type/confirm · Esc: back',
      searchHintW: 'Press Enter and type at least 2 letters', exitAgainW: 'Press Esc again to exit',
      clearAgainW: 'Press Enter again to clear', resumeFromW: 'Resumed at {0} · To start over press F4',
      resumeFromA: 'Resumed at {0} · To start over: OK → Start over', options: 'Options', fromStart: 'Start over',
      play: 'Play', pause: 'Pause', findLangShort: 'Find {0} version',
      aspectN: 'Picture: {0}', aspAuto: 'Auto', asp169: '16:9', asp43: '4:3', aspFill: 'Fill',
      resumeFrom: 'Resumed at {0} · To start over press <i class="key k-blue"></i>',
      noHls: 'The provider has no subtitled (HLS) version of this', hlsOpening: 'Opening the subtitled version. When it plays, press again: ',
      audio: 'Audio', subtitle: 'Subtitles', noOtherAudio: 'No other audio track in this stream', trackN: 'Track {0}',
      subOff: 'Off', subDefault: 'Subtitles (default)', subN: 'Subtitle {0}', fromProvider: '{0}  (download from provider)',
      findLang: 'Find a {0} version (other copies of this film)', tryHls: 'Try the subtitled version (HLS)', subSettings: 'Subtitle look…',
      tracksN: '{0} tracks', noSubService: 'Subtitle service is not ready', subErr: 'Subtitles: {0}', noSuchSub: 'No such subtitle',
      subDlFail: 'Could not download the subtitle', subDlFailN: 'Could not download the subtitle ({0})', subFormat: 'This subtitle format is not supported',
      subNoTimes: 'No timestamps found in the subtitle', forced: 'forced', unknownLang: 'Unknown',
      noCopies: 'No other copy of this film was found', copies: 'Other copies · {0} {1}', unreadable: 'unreadable',
      dubSub: '{0} audio + subtitles', dub: '{0} audio', sub: '{0} subtitles', none: 'no {0}',
      stSize: 'Size', stColor: 'Colour', stPos: 'Position', stBg: 'Background', stSync: 'Timing', stAuto: 'Turn on automatically', sec: 's',
      sizes: ['Very small', 'Small', 'Normal', 'Large', 'Very large'], colors: ['White', 'Grey', 'Yellow', 'Green', 'Blue', 'Red'],
      positions: ['Lowest', 'Low', 'Normal', 'A bit higher', 'Higher', 'Even higher', 'Top'],
      bgs: ['Default', 'Semi-transparent', 'Black'], offOn: ['Off', 'On'],
      sRefresh: 'Refresh', sRefreshD: 'Reload every list', sNew: 'What\'s new?', sNewD: 'Scan for newly added',
      sProfiles: 'Profiles', sContent: 'Preferred language', sContentD: 'Audio and subtitles picked in it', sUi: 'Interface language',
      sSubs: 'Subtitle look', sAdult: 'Adult content', sAdultOn: 'Hidden', sAdultOff: 'Visible', sClear: 'Clear data',
      sClearD: 'Recently watched and resume points', sAbout: 'About', cleared: 'Recently watched and resume points cleared',
      clearAgain: 'Press OK again to clear', refreshed: 'Lists refreshed', scanning: 'Scanning the provider…',
      newSince: 'New since the last check', newCount: '{0}: {1} new', nothingNew: 'Nothing new since the last check',
      firstScan: 'First scan: last 7 days', aboutText: 'Bu IPTV {0} · Profile: {1}', noM3uNew: 'M3U lists carry no added dates',
      adultHidden: 'Adult content hidden', adultShown: 'Adult content visible',
      aboutClose: 'Press any key to close',
      legal1: 'Bu IPTV is only a player. It does not provide, host or sell any channels, films, series or other content, and it ships no content lists.',
      legal2: 'You alone are responsible for the provider you add and for watching content legally, in line with copyright and the laws of your country. Do not use it to watch unlicensed streams.',
      legal3: 'Privacy: your provider details, profiles and watch history are stored only on this device. The app collects no personal data and sends it to no one; it has no ads, analytics or tracking. Network requests go only to the provider you enter and the image addresses it gives.',
      legal4: 'LG, webOS, Android, Google, Netflix, YouTube and other names are trademarks of their owners. Bu IPTV is not affiliated with or endorsed by these companies.',
      legal5: 'The software is provided under the GNU GPL v3, as is, without any warranty; the developers are not liable for any damage arising from its use. Anyone who distributes this code must share its source under the same licence and keep this line on this screen: Based on Bu IPTV, by the Bu IPTV contributors.'
    }
  };
  var lang = 'tr';
  function setLang(l) { lang = STR[l] ? l : 'en'; }
  function T(key) {
    var d = root.AndroidPlayer ? (root.AndroidPlayer.desktop ? ['W', 'A'] : ['A']) : []; // device wording: Windows, Android
    for (var i = 0; i < d.length; i++) if (STR[lang][key + d[i]] != null || STR.tr[key + d[i]] != null) { key += d[i]; break; }
    var s = STR[lang][key];
    if (s == null) s = STR.tr[key];
    if (s == null) return key;
    if (typeof s !== 'string') return s;
    var args = arguments;
    return s.replace(/\{(\d)\}/g, function (m, i) { return args[+i + 1] == null ? '' : args[+i + 1]; });
  }
  function tvLang() { return /^tr/i.test((root.navigator && navigator.language) || '') ? 'tr' : 'en'; }
  if (typeof module !== 'undefined' && module.exports) module.exports = { STR: STR, T: T, setLang: setLang };
  root.T = T; root.setLang = setLang; root.tvLang = tvLang; root.I18N_LANGS = ['tr', 'en'];
}(typeof window !== 'undefined' ? window : this));
