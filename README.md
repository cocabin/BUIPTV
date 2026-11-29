<p align="center">
  <img src="docs/banner.svg" alt="Bu IPTV: a light IPTV player for LG webOS, Android TV and Windows" width="100%">
</p>

<p align="center">
  <b>English</b> · <a href="#türkçe">Türkçe</a> · <a href="#legal-notice">Legal notice / Yasal uyarı</a>
</p>

<p align="center">
  <img src="docs/screenshots/home.png" alt="Home screen" width="49%">
  <img src="docs/screenshots/movies.png" alt="Films, sorted by rating" width="49%">
</p>
<p align="center">
  <img src="docs/screenshots/live.png" alt="Live TV with the channel list" width="49%">
  <img src="docs/screenshots/series.png" alt="A series with seasons and episodes" width="49%">
</p>
<p align="center"><sub>Screenshots use made-up demo titles and drawn posters.</sub></p>

Bu IPTV plays **your own** Xtream Codes or M3U subscription on a TV, a TV box or a PC, and is built to be used with a remote.
It does **not** come with any channels or content.

## ⬇️ Download

| | Platform | File | How |
|:-:|---|---|---|
| 🪟 | **Windows 10/11** (64-bit) | [BUIPTV-1.0.0-windows-x64.zip](https://github.com/cocabin/BUIPTV/releases/latest/download/BUIPTV-1.0.0-windows-x64.zip) | Unzip anywhere, run `BUIPTV.exe`. Nothing to install. |
| 🤖 | **Android TV** (7.0+) | [BUIPTV-1.0.0-android.apk](https://github.com/cocabin/BUIPTV/releases/latest/download/BUIPTV-1.0.0-android.apk) | `adb install BUIPTV-1.0.0-android.apk`, or open it with a file manager. |
| 📺 | **LG webOS** (4.x+) | [BUIPTV-1.0.0-webos.ipk](https://github.com/cocabin/BUIPTV/releases/latest/download/BUIPTV-1.0.0-webos.ipk) | Developer Mode (`ares-install`) or a rooted TV with [Homebrew Channel](https://github.com/webosbrew/webos-homebrew-channel). |

All versions: [Releases](https://github.com/cocabin/BUIPTV/releases)

## ✨ Features

<table>
<tr>
<td width="50%" valign="top">

**📺 Watch**
- Live TV, films and series with logo and poster grids
- Channel list next to the player menu, ▲ ▼ / CH± zapping
- Resume series episodes where you stopped
- Picture shape: auto, 16:9, 4:3, fill

**🔎 Find**
- Search that ignores accents (`turkce` finds `Türkçe`)
- Recently watched and recently added
- Sort a category: newest, top rated, year, A–Z

</td>
<td width="50%" valign="top">

**🗣️ Language**
- Preferred language: its dub, else English audio, and subtitles in it, chosen for you
- Embedded MKV/MP4 subtitles with real language names
- "Find a version in my language" among other copies of a film
- Subtitle size, colour, position, background, timing
- Fixes Turkish subtitles saved with the wrong encoding (ý þ ð → ı ş ğ)

**👤 You**
- Several profiles, each with its own history
- Adult content hidden by default
- Turkish and English interface

</td>
</tr>
</table>

**M3U links:** an Xtream panel's M3U link (`get.php?username=…`) is opened through the panel's API, so films and series come with covers and seasons. Other M3U lists are split into live, films and series by their links.

## 🎮 Controls

| | TV remote | Windows keyboard | Mouse (Windows, LG Magic Remote) |
|---|---|---|---|
| Move | ◀ ▶ ▲ ▼ | Arrow keys | Wheel scrolls lists |
| Open / OK | OK | Enter | Click |
| Back | Back | Esc or Backspace | Right click |
| Options, profiles | Red key, or hold OK (Android) | F1, or hold Enter | |
| Audio / Subtitles | Green / Yellow, or hold OK | F2 / F3 | Menu buttons |
| Restart | Blue | F4 | |
| Play / pause | ▶❚❚ | Space | Click the picture, then **Pause** |
| Seek | ◀ ▶ 10 s, ▲ ▼ 1 min | Arrow keys | Click or drag the progress bar |
| Page / channel | CH+ / CH− | Page Up / Page Down | |
| Full screen | | F11 | |

## 🔒 Privacy

Provider details, profiles and watch history stay **on your device only**. The app collects nothing and sends nothing anywhere:
no ads, no analytics, no tracking. It talks only to the provider you enter and to the image addresses that provider returns.

<details>
<summary><b>🛠️ Build from source</b></summary>

| Folder | What it is |
|---|---|
| `app/` | The app itself (HTML/CSS/JavaScript, ES2015 for the old webOS browser). Used as is on webOS, copied into the Android and Windows builds. |
| `android/` | Android TV shell: a transparent WebView over Media3 ExoPlayer. |
| `windows/` | Windows shell: a transparent WebView2 over [mpv](https://mpv.io) (C#, .NET 8). |
| `tools/` | `deploy.py` (builds the webOS package and installs it over SSH), icon generators. |
| `tests/` | Unit tests and a fake Xtream server for trying the app without a provider. |

**LG webOS**
```sh
python tools/deploy.py build                                   # -> dist/tv.iptv.lite_<version>_all.ipk
python tools/deploy.py install --host <tv-ip> --key ~/.ssh/<your-key>
```

**Android TV** (JDK 17, Android SDK 34)
```sh
cd android
./gradlew assembleRelease          # Windows: gradlew.bat assembleRelease
```
The release build is signed with the debug key; use your own keystore before publishing an APK.
The app also returns a TV box to its home screen after standby (`HomeOnWake`); remove its `<service>` and `<receiver>`
from `AndroidManifest.xml` if you do not want that.

**Windows** (.NET 8 SDK)
```powershell
cd windows
.\get-mpv.ps1      # downloads mpv.exe into windows\mpv (not in git)
.\package.ps1      # -> dist\BUIPTV-Windows-<version>.zip
```

**Tests**
```sh
node tests/test_m3u.js && node tests/test_mkv.js && node tests/test_subs.js && node tests/test_i18n.js
python tests/fake_xtream.py          # http://localhost:8765, user test, password test (--demo: the screenshot data)
```
</details>

---

<h2 id="türkçe">🇹🇷 Türkçe</h2>

Bu IPTV, **kendi** Xtream Codes ya da M3U aboneliğini televizyonda, TV kutusunda veya bilgisayarda oynatır; kumandayla
kullanılmak üzere yapıldı. **Hiçbir kanal ya da içerikle birlikte gelmez.**

### ⬇️ İndir

| | Platform | Dosya | Nasıl |
|:-:|---|---|---|
| 🪟 | **Windows 10/11** (64 bit) | [BUIPTV-1.0.0-windows-x64.zip](https://github.com/cocabin/BUIPTV/releases/latest/download/BUIPTV-1.0.0-windows-x64.zip) | İstediğin yere aç, `BUIPTV.exe`'yi çalıştır. Kurulum yok. |
| 🤖 | **Android TV** (7.0+) | [BUIPTV-1.0.0-android.apk](https://github.com/cocabin/BUIPTV/releases/latest/download/BUIPTV-1.0.0-android.apk) | `adb install BUIPTV-1.0.0-android.apk` ya da bir dosya yöneticisiyle aç. |
| 📺 | **LG webOS** (4.x+) | [BUIPTV-1.0.0-webos.ipk](https://github.com/cocabin/BUIPTV/releases/latest/download/BUIPTV-1.0.0-webos.ipk) | Geliştirici Modu (`ares-install`) ya da [Homebrew Channel](https://github.com/webosbrew/webos-homebrew-channel) ile root'lanmış TV. |

### ✨ Özellikler

<table>
<tr>
<td width="50%" valign="top">

**📺 İzle**
- Logolu ve afişli Canlı TV, film ve dizi listeleri
- Oynatıcı menüsünün yanında kanal listesi, ▲ ▼ / CH± ile kanal değiştirme
- Dizilerde kaldığın yerden devam
- Görüntü oranı: otomatik, 16:9, 4:3, doldur

**🔎 Bul**
- Türkçe karakter duyarsız arama (`turkce` yazınca `Türkçe` bulunur)
- Son izlenenler ve yeni eklenenler
- Kategoride sıralama: yeni eklenenler, yüksek puan, yıl, A–Z

</td>
<td width="50%" valign="top">

**🗣️ Dil**
- Tercih edilen dil: o dilde dublaj, yoksa İngilizce ses; o dilde altyazı otomatik
- MKV/MP4 içindeki altyazılar gerçek dil adlarıyla
- "Türkçe sürüm ara": aynı filmin diğer kopyalarında Türkçe ses/altyazı arar
- Altyazı boyutu, rengi, konumu, arka planı, zamanlaması
- Yanlış kodlamayla kaydedilmiş Türkçe altyazıları düzeltir (ý þ ð → ı ş ğ)

**👤 Sen**
- Birden fazla profil, her birinin kendi geçmişi
- Yetişkin içerik varsayılan olarak gizli
- Türkçe ve İngilizce arayüz

</td>
</tr>
</table>

**M3U linkleri:** Xtream panellerinin M3U linki (`get.php?username=…`) panelin API'si üzerinden açılır; filmler ve diziler
kapak ve sezonlarıyla gelir. Diğer M3U listeleri linklerine göre canlı, film ve dizi olarak ayrılır.

### 🎮 Tuşlar

| | TV kumandası | Windows klavye | Fare (Windows, LG Magic Remote) |
|---|---|---|---|
| Gezin | ◀ ▶ ▲ ▼ | Ok tuşları | Tekerlek listeleri kaydırır |
| Aç / OK | OK | Enter | Tıkla |
| Geri | Geri | Esc ya da Backspace | Sağ tık |
| Seçenekler, profiller | Kırmızı tuş ya da OK basılı (Android) | F1 ya da Enter basılı | |
| Ses / Altyazı | Yeşil / Sarı ya da OK basılı | F2 / F3 | Menü düğmeleri |
| Baştan başla | Mavi | F4 | |
| Oynat / duraklat | ▶❚❚ | Boşluk | Görüntüye tıkla, sonra **Durdur** |
| İleri / geri sar | ◀ ▶ 10 sn, ▲ ▼ 1 dk | Ok tuşları | İlerleme çubuğuna tıkla ya da sürükle |
| Sayfa / kanal | CH+ / CH− | Page Up / Page Down | |
| Tam ekran | | F11 | |

### 🔒 Gizlilik

Sağlayıcı bilgilerin, profillerin ve izleme geçmişin **yalnızca kendi cihazında** saklanır. Uygulama hiçbir veri toplamaz
ve hiçbir yere göndermez: reklam, analiz ya da takip yok. Yalnızca senin girdiğin sağlayıcıya ve o sağlayıcının verdiği
resim adreslerine bağlanır.

<details>
<summary><b>🛠️ Kaynaktan derleme</b></summary>

Klasörler, komutlar ve testler İngilizce bölümdeki **Build from source** ile aynıdır:
`app/` uygulamanın kendisi, `android/` Android TV kabuğu (Media3 ExoPlayer), `windows/` Windows kabuğu (WebView2 + mpv),
`tools/deploy.py` webOS paketini derler ve kurar, `tests/` birim testleri ve sahte Xtream sunucusu.
</details>

---

<h2 id="legal-notice">⚖️ Legal notice / Yasal uyarı</h2>

<details open>
<summary><b>English</b></summary>

- Bu IPTV is **only a media player**. It does not provide, host, sell or link to any channels, films, series or other
  content, and it ships no content lists or provider addresses.
- You alone are responsible for the provider you add and for watching content legally, in line with copyright and the
  laws of your country. **Do not use Bu IPTV to access unlicensed or pirated streams.** The developers do not support,
  encourage or condone copyright infringement.
- LG, webOS, Android, Android TV, Google, Windows, Microsoft, Netflix, YouTube, Xtream Codes and other names are trademarks
  of their owners. Bu IPTV is an independent project, **not affiliated with, sponsored or endorsed by** any of them.
- Installing developer apps or rooting a TV may void its warranty; you do so at your own risk.
- The software is provided under the [GNU GPL v3](LICENSE), **"as is", without warranty of any kind**. The authors are
  not liable for any damage arising from its use.
- Third-party software: [AndroidX Media3](https://github.com/androidx/media) (Apache-2.0), [mpv](https://mpv.io)
  (GPL-2.0+, in the Windows package), Microsoft Edge WebView2 SDK (BSD-3-Clause), .NET runtime (MIT). See [NOTICE](NOTICE).
</details>

<details>
<summary><b>Türkçe</b></summary>

- Bu IPTV **yalnızca bir medya oynatıcıdır.** Hiçbir kanal, film, dizi ya da başka bir içerik sağlamaz, barındırmaz,
  satmaz veya bunlara bağlantı vermez; içinde içerik listesi ya da sağlayıcı adresi yoktur.
- Eklediğin sağlayıcının ve izlediğin içeriğin yasal olmasından, telif haklarına ve bulunduğun ülkenin yasalarına uygun
  kullanılmasından **yalnızca sen sorumlusun.** **Bu IPTV'yi lisanssız ya da korsan yayınlara erişmek için kullanma.**
  Geliştiriciler telif hakkı ihlalini desteklemez ve teşvik etmez.
- LG, webOS, Android, Android TV, Google, Windows, Microsoft, Netflix, YouTube, Xtream Codes ve diğer adlar sahiplerinin
  ticari markalarıdır. Bu IPTV bağımsız bir projedir; bu şirketlerin hiçbiriyle **bağlantılı değildir, onlar tarafından
  desteklenmez ya da onaylanmaz.**
- Geliştirici uygulaması kurmak ya da televizyonu root'lamak garantiyi geçersiz kılabilir; sorumluluk sana aittir.
- Yazılım [GNU GPL v3](LICENSE) lisansıyla **"olduğu gibi", hiçbir garanti verilmeden** sunulur. Kullanımından doğacak
  hiçbir zarardan geliştiriciler sorumlu tutulamaz.
- Üçüncü taraf yazılımlar için [NOTICE](NOTICE) dosyasına bak.
</details>

## 📄 License / Lisans

Copyright (C) 2026 Bu IPTV contributors. Free software under the [GNU General Public License v3](LICENSE).

If you distribute Bu IPTV or anything built from it, you must share the full source under the same licence and, under
an additional term (GPL section 7(b), see [NOTICE](NOTICE)), keep this line in the app's About screen and your README:

> Based on Bu IPTV, by the Bu IPTV contributors.

Bu IPTV'yi ya da ondan türettiğin bir uygulamayı dağıtırsan kaynak kodunun tamamını aynı lisansla paylaşmalı ve yukarıdaki
satırı uygulamanın Hakkında ekranında ve README dosyasında korumalısın.
