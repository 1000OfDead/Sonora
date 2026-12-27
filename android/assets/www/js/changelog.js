/**
 * Sonora Offline Music Player — История версий (Changelog)
 * Все изменения из версий отображаются во вкладке «Настройки → Версии».
 */
window.SONORA_APP_VERSION = "2.0.8-rs";
window.SONORA_BUILD_NUMBER = 308;
window.SONORA_REAL_BUILD_COUNT = 9;
window.SONORA_RELEASE_DATE = "27.12.2026";

window.SONORA_CHANGELOG = [
  {
    version: "2.0.8-rs",
    code: 308,
    date: "27 декабря 2026",
    tag: "Sonora Rust",
    tagType: "current",
    title: "Выравнивание плашки «Итоги месяца и года» во вкладке «Плейлисты»",
    titleEn: "Aligned Month & Year Recap Card Position in Playlists Tab",
    summary:
      "Кнопка «Итоги месяца и года» во вкладке «Плейлисты» поднята выше в единую сетку «Умные подборки» с ровным отступом до заголовка «Мои плейлисты» и кнопки «+ Создать».",
    summaryEn:
      "Raised the Month & Year Recap card in the Playlists tab into the Smart Collections grid with balanced spacing above My Playlists and the + Create button.",
    changes: [
      {
        type: "fixed",
        label: "Позиция кнопки «Итоги месяца и года»",
        text: "Убран лишний зазор под карточками «Любимые треки» / «Часто прослушиваемые» и добавлен отступ снизу перед блоком «Мои плейлисты».",
        labelEn: "Month & Year Recap Button Spacing",
        textEn: "Tightened top spacing under Smart Collections cards to 10px and added clean bottom margin above My Playlists."
      }
    ]
  },
  {
    version: "2.0.7-rs",
    code: 307,
    date: "27 декабря 2026",
    tag: "Релиз",
    tagType: "added",
    title: "Звуковая капсула Sonora: Итоги месяца и года, авто-цвет и открытки PNG",
    titleEn: "Sonora Sound Capsule: Month & Year Recap, Auto + Editable Color & PNG Cards",
    summary:
      "Добавлены фирменные «Итоги месяца и года» в оригинальном стиле Sonora: помесячный и годовой учёт прослушиваний (с синхронизацией в резервных копиях Sonora ↔ SonoraRust), верхняя плашка в конце каждого месяца, автоматический подбор цвета по обложке трека №1 с ручной палитрой и генератор открыток 1080×1920 PNG.",
    summaryEn:
      "Added Sonora's original Month & Year Sound Capsule recap with monthly/yearly playback buckets (synced across Sonora ↔ SonoraRust backups), an automatic end-of-month top banner, automatic #1 cover color extraction with manual color customization, and 1080×1920 PNG poster export.",
    changes: [
      {
        type: "added",
        label: "Итоги месяца и года (Звуковая капсула Sonora)",
        text: "Три фирменных экрана в стиле Sonora: Сводка с виниловым акцентом и музыкальным почерком, Топ-10 треков (по запускам и по времени) и Топ-10 исполнителей с долями в процентах, плюс сохранение Топ-25 в плейлист.",
        labelEn: "Month & Year Sound Capsule",
        textEn: "Three original Sonora screens: Vinyl Spotlight & Bento Overview with listener archetype, Top-10 Tracks, and Top-10 Artists with percentage shares, plus 1-tap Top-25 playlist creation."
      },
      {
        type: "added",
        label: "Плашка итогов сверху экрана в конце каждого месяца",
        text: "В последние дни каждого месяца (и первые 3 дня нового месяца) вверху экрана появляется компактная плашка готовых итогов для перехода в полную капсулу одним нажатием.",
        labelEn: "End-of-Month Top Screen Banner",
        textEn: "Automatically displays a sleek top-of-screen banner at the end of every month to open the full recap in one tap."
      },
      {
        type: "added",
        label: "Автоматический и редактируемый цвет + открытка PNG",
        text: "Акцентный цвет капсулы подбирается сам из обложки главного трека и свободно редактируется через палитру и пипетку; кнопка «Открытка PNG» сохраняет карточку 1080×1920 в галерею Pictures/Sonora.",
        labelEn: "Auto + Editable Color Studio & 1080×1920 PNG Poster",
        textEn: "Automatically extracts vibrant accent colors from your #1 cover art with live manual color editing and exports crisp 1080×1920 PNG story posters to Pictures/Sonora."
      }
    ]
  },
  {
    version: "2.0.6-rs",
    code: 306,
    date: "25 декабря 2026",
    tag: "Фикс",
    tagType: "fixed",
    title: "Актуализация дат выпуска обновлений в журнале версий (с v1.9.53)",
    titleEn: "Corrected Release Dates Across Version History (Since v1.9.53)",
    summary:
      "Исправлены даты создания и публикации всех обновлений начиная с версии 1.9.53 (24 и 25 декабря 2026) и дата актуальной сборки.",
    summaryEn:
      "Corrected release creation dates across the version history starting from v1.9.53 (December 24–25, 2026) and updated the build release date.",
    changes: [
      {
        type: "fixed",
        label: "Точные даты релизов v1.9.53+ и линейки v2.0.x-rs",
        text: "Для всех сборок начиная с 1.9.53 выставлены фактические даты создания (24 декабря 2026 и 25 декабря 2026).",
        labelEn: "Accurate Release Dates for v1.9.53+ and v2.0.x-rs",
        textEn: "Restored exact December 24–25, 2026 creation dates for all entries starting from v1.9.53."
      }
    ]
  },
  {
    version: "2.0.5-rs",
    code: 305,
    date: "25 декабря 2026",
    tag: "Фикс",
    tagType: "fixed",
    title: "Исправление карточек «Запущенные очереди» и защита интерфейса от сдвига влево",
    titleEn: "Launched Queues Card Clamping & Horizontal Scroll Lock",
    summary:
      "Длинные названия и описания треков в окне «Запущенные очереди» теперь строго обрезаются многоточием по размеру плашек без выхода за края, а модальные окна и списки полностью защищены от горизонтального сдвига влево.",
    summaryEn:
      "Clamped queue card titles and track descriptions strictly within card bounds with ellipsis in Launched Queues, and locked modals and scroll containers against horizontal drift.",
    changes: [
      {
        type: "fixed",
        label: "Компактные плашки в «Запущенные очереди» без вылезания текста",
        text: "Исправлены стили .qsc-meta, .qsc-thumb, .qsc-title-row, .qsc-sub и кнопки «Треки» — даже очень длинные названия треков аккуратно сокращаются с троеточием ровно внутри плашки.",
        labelEn: "Strict Ellipsis Clamping Inside Queue Cards",
        textEn: "Fixed flex sizing on .qsc-meta, .qsc-thumb, .qsc-title-row, .qsc-sub, and action buttons so long track titles truncate cleanly inside each card."
      },
      {
        type: "fixed",
        label: "Блокировка случайного горизонтального перетаскивания интерфейса",
        text: "Для модальных окон (.modal-scroll-inner), плашек очередей, карточек и вкладок закреплён запрет горизонтальной прокрутки (overflow-x: hidden, touch-action: pan-y).",
        labelEn: "Eliminated Accidental Horizontal UI Panning",
        textEn: "Added strict horizontal overflow & pan-y locks across modals, queue panels, and tab containers."
      }
    ]
  },
  {
    version: "2.0.4-rs",
    code: 304,
    date: "25 декабря 2026",
    tag: "Фикс",
    tagType: "fixed",
    title: "Исправление зависания при запуске после миграции настроек OTA",
    titleEn: "Startup Freeze Fix in OTA Preferences Migration",
    summary:
      "Устранён сбой инициализации интерфейса при старте SonoraRust (вызов несуществующей обёртки saveJson при первичной записи флага автообновления в localStorage).",
    summaryEn:
      "Fixed startup UI freeze in SonoraRust caused by an undefined saveJson call during initial OTA preference migration.",
    changes: [
      {
        type: "fixed",
        label: "Мгновенный запуск интерфейса без зависания",
        text: "Запись настроек миграции OTA переведена напрямую на безопасный вызов localStorage.setItem, проверена полная загрузка всех вкладок и модуля автообновления.",
        labelEn: "Clean Startup Initialization",
        textEn: "Switched OTA migration persistence to safe localStorage.setItem and verified full runtime boot across all tabs."
      }
    ]
  },
  {
    version: "2.0.3-rs",
    code: 303,
    date: "25 декабря 2026",
    tag: "OTA",
    tagType: "major",
    title: "Полноценное внутриприложенческое скачивание и установка обновлений (OTA) как в стандартной Sonora",
    titleEn: "Full In-App OTA Update Downloading & Self-Installation Like Mainline Sonora",
    summary:
      "Модуль автообновления SonoraRust переведён на ту же безотказную каскадную архитектуру GitHub Releases (github.com/1000OfDead/Sonora), что и в классической версии: автоматическая проверка при запуске, прямое скачивание APK с полосой прогресса, проверка SHA-256 и пакета com.sonora.rust и запуск системного установщика Android без зависимости от raw.githubusercontent.com.",
    summaryEn:
      "Upgraded SonoraRust's in-app OTA updater to use the same resilient GitHub Releases cascade as mainline Sonora: automatic startup check, direct streaming APK download with live progress, SHA-256 & com.sonora.rust package verification, and 1-tap Android installer launch without relying on raw.githubusercontent.com.",
    changes: [
      {
        type: "new",
        label: "Прямая докачка обновлений через GitHub Releases без лимитов и блокировок",
        text: "Проверка обновлений в AppUpdateManager теперь сначала запрашивает выделенный релизный манифест rust-latest и Latest напрямую с github.com (0 лимитов API и устойчивость к блокировкам raw.githubusercontent.com), затем резервные ветки и GitHub API, скачивает свежий SonoraRust APK с живым прогрессом и запускает системное обновление в 1 нажатие.",
        labelEn: "Resilient 4-Tier GitHub Releases OTA Cascade",
        textEn: "Checks rust-latest & Latest release assets directly on github.com first (zero API rate limits), streams the APK with SHA-256 verification, and launches Android PackageInstaller."
      }
    ]
  },
  {
    version: "2.0.2-rs",
    code: 302,
    date: "24 декабря 2026",
    tag: "Релиз",
    tagType: "major",
    title: "Публикация SonoraRust в GitHub + Универсальный экспорт и импорт (треки, иконки для треков без обложек, статистика и настройки)",
    titleEn: "GitHub Publication + Universal Export & Import (Tracks, Missing Covers Pack, Stats & Settings)",
    summary:
      "В «Настройки → Файлы» добавлена потоковая система переноса данных между обычной Sonora и SonoraRust: перенос времени прослушивания, избранного, плейлистов и настроек (авто-адаптация 5↔10 полос эквалайзера), подстановка иконок только тем трекам, у которых в SonoraRust ещё нет обложек, сохранение всех обложек просто картинками (.zip) и включение самих аудиофайлов по желанию.",
    summaryEn:
      "Added streaming cross-edition export & import in Settings → Files: transfer listen time, favorites, playlists & settings (5↔10 band EQ adaptation), fill covers strictly for tracks missing artwork on SonoraRust, save standalone cover image ZIPs, and optionally bundle audio tracks.",
    changes: [
      {
        type: "new",
        label: "Быстрый перенос на SonoraRust без повторного копирования музыки",
        text: "Если ваши треки уже лежат на телефоне, достаточно сохранить лёгкий пакет переноса (.zip без аудиофайлов) в обычной Sonora и импортировать его в SonoraRust — плеер сам сопоставит треки по имени файла, названию и исполнителю и перенесёт время прослушивания, счётчики, избранное, плейлисты, тексты песен и настройки (или при желании перенесёт и сами аудиофайлы).",
        labelEn: "Instant Migration to SonoraRust Without Duplicating Music",
        textEn: "Migrate listen time, play counts, favorites, playlists, lyrics, and settings from Sonora to SonoraRust by matching existing tracks on device (or optionally bundle audio files too)."
      },
      {
        type: "new",
        label: "Пакет обложек для треков без обложек + архив иконок картинками (.zip)",
        text: "Поддержаны оба сценария работы с иконками: сохранение всех обложек в виде чистых JPEG/PNG картинок («Исполнитель - Трек.jpg») просто на память и умный импорт обложек только для тех треков на SonoraRust, у которых ещё нет своей обложки.",
        labelEn: "Missing-Covers-Only Smart Import & Standalone Cover ZIP",
        textEn: "Save all covers as clean standalone images (.zip) or import a cover-pack strictly onto tracks in SonoraRust that do not yet have artwork."
      },
      {
        type: "new",
        label: "Собственный канал OTA-обновлений SonoraRust на GitHub (ветка rust)",
        text: "SonoraRust проверяет обновления по отдельному манифесту ветки rust на GitHub (1000OfDead/Sonora), не пересекаясь с обычной версией Sonora.",
        labelEn: "Dedicated GitHub OTA Update Channel (rust branch)",
        textEn: "SonoraRust checks updates via its dedicated rust-branch manifest on GitHub without colliding with mainline Sonora."
      }
    ]
  },
  {
    version: "2.0.1-rs",
    code: 301,
    date: "24 декабря 2026",
    tag: "Фикс звука",
    tagType: "fixed",
    title: "Исправление воспроизведения всех локальных треков в Rust-движке (дублирование файловых дескрипторов и WAV/PCM)",
    titleEn: "Fix Playback of All Local Tracks in Rust Engine (FD Duplication & Raw WAV/PCM)",
    summary:
      "Исправлено закрытие файлового дескриптора до старта фонового потока декодера MediaExtractor (теперь HybridRustPlayer синхронно дублирует дескриптор через ParcelFileDescriptor.dup), добавлено прямое декодирование несжатых WAV (audio/raw) и предварительный прогрев первого кадра с бесшовным резервом MediaPlayer.",
    summaryEn:
      "Fixed FileDescriptor closing before async MediaExtractor start via synchronous ParcelFileDescriptor.dup(fd), added direct raw WAV PCM extraction, and first-frame pre-roll with seamless MediaPlayer fallback.",
    changes: [
      {
        type: "fix",
        label: "Синхронное дублирование файловых дескрипторов (ParcelFileDescriptor.dup)",
        text: "Исправлена причина, по которой треки не стартовали в 2.0.0-rs: системный загрузчик закрывал исходный дескриптор контента сразу после setDataSource, ещё до запуска асинхронного потока декодирования Rust PCM. Теперь HybridRustPlayer мгновенно клонирует дескриптор ядра и удерживает его открытым на всё время проигрывания.",
        labelEn: "Synchronous FileDescriptor Duplication",
        textEn: "HybridRustPlayer now immediately duplicates incoming FileDescriptors via ParcelFileDescriptor.dup(fd) inside setDataSource so async MediaExtractor decoding never hits a closed descriptor."
      },
      {
        type: "imp",
        label: "Нативное воспроизведение WAV (audio/raw) и всех форматов 8/16/24/32-bit/Float PCM",
        text: "Несжатые WAV-файлы теперь идут в Rust Studio DSP напрямую из MediaExtractor без вызова аппаратного декодера, а для сжатых треков добавлен прогрев первого кадра и бережная работа со скоростью AudioTrack 1.0x.",
        labelEn: "Direct WAV (audio/raw) & Full 8/16/24/32-bit/Float PCM Support",
        textEn: "Uncompressed WAV tracks stream directly from MediaExtractor through Rust Studio DSP, with first-frame pre-roll and clean 1.0x AudioTrack handling."
      }
    ]
  },
  {
    version: "2.0.0-rs",
    code: 300,
    date: "24 декабря 2026",
    tag: "Ядро Rust",
    tagType: "major",
    title: "Нативное аудио-ядро на Rust (Zero-Bloat Studio DSP, 1024-pt FFT и 64 КБ потоковый теггер)",
    titleEn: "Native Rust Audio Core (Zero-Bloat Studio DSP, 1024-pt FFT & 64 KB Streaming Tagger)",
    summary:
      "Гибридная архитектура SonoraRust: весь тяжёлый звуковой тракт, спектральный анализатор, потоковая запись обложек/тегов и поисковый индекс переписаны на чистом Rust без сторонних крейтов (~18 КБ ОЗУ ядра, 64 КБ буфер записи файлов и лёгкий APK ~4 МБ).",
    summaryEn:
      "Hybrid SonoraRust architecture: the audio DSP pipeline, FFT spectrum analyzer, streaming cover/tag writer, and search index run in pure zero-dependency Rust (~18 KB static DSP state, 64 KB file streaming chunk, ~4 MB APK).",
    changes: [
      {
        type: "new",
        label: "10-полосный Студийный Rust DSP (64-bit Biquad + Exciter + Widener + Limiter)",
        text: "Нативный декодер MediaCodec подаёт PCM-поток напрямую в Rust-ядро libsonora_rs.so: 10 студийных октавных полос (31 Гц – 16 кГц), предусилитель Preamp (-12..+12 дБ), генератор чётных/нечётных суб-гармоник баса, расширение стерео-сцены M/S (50–200%), кроссфид Бауэра для наушников и мягкий лимитер Pade-tanh без хрипа.",
        labelEn: "10-Band Rust Studio DSP (64-bit Biquad + Exciter + Widener + Limiter)",
        textEn: "Hardware MediaCodec feeds decoded PCM directly through libsonora_rs.so with 10 studio bands, preamp, harmonic sub-bass exciter, M/S stereo width, Bauer headphone crossfeed, and Pade-tanh soft limiter."
      },
      {
        type: "new",
        label: "Настоящий 1024-точечный FFT-спектр без разрешения на микрофон",
        text: "Спектральный анализатор в реальном времени вычисляет 1024-точечное БПФ (окно Ханна + логарифмические полосы Барка) прямо из PCM-буфера Rust без запроса RECORD_AUDIO и без аллокаций памяти.",
        labelEn: "Real-Time 1024-Point FFT Spectrum Without Microphone Permission",
        textEn: "Computes real 1024-point Hann-windowed Radix-2 FFT directly on the Rust PCM stream without needing Android RECORD_AUDIO permissions."
      },
      {
        type: "imp",
        label: "Потоковая запись обложек и тегов в MP3/FLAC/WAV с буфером всего 64 КБ",
        text: "Замена обложек и метаданных выполняется потоковым движком на Rust порциями по 64 КБ прямо между файловыми дескрипторами — даже при пакетной обработке тяжёлых FLAC-альбомов память приложения не растёт и исключены ошибки OutOfMemory.",
        labelEn: "64 KB Streaming MP3/FLAC/WAV Tag & Cover Rewriter",
        textEn: "Streams audio payloads in fixed 64 KB chunks between file descriptors so even huge FLAC tracks never load into JVM heap."
      },
      {
        type: "imp",
        label: "Аренный UTF-8 поисковый индекс без нагрузки на сборщик мусора",
        text: "Все названия, исполнители, альбомы и папки индексируются в едином непрерывном буфере Rust с мгновенным регистронезависимым поиском по кириллице и латинице.",
        labelEn: "Contiguous UTF-8 Arena Search Index",
        textEn: "Stores library metadata in a single contiguous UTF-8 arena buffer for fast Cyrillic + Latin multi-token search with zero GC churn."
      }
    ]
  },
  {
    version: "1.9.56",
    code: 246,
    date: "24 декабря 2026",
    tag: "База UI",
    tagType: "major",
    title: "Защита от случайного быстрого касания диска и просмотр простой обложки по нажатию",
    titleEn: "Quick-Tap Disc Protection & Tap-to-View Simple Cover Showcase",
    summary:
      "Быстрое случайное касание CD или винила больше не прерывает воспроизведение и не дёргает вращение диска (захват срабатывает только при удержании или начале прокрутки), а одиночное нажатие на обычную обложку в плеере открывает её в полноразмерном окне просмотра.",
    summaryEn:
      "Accidental quick taps on CD or vinyl discs no longer interrupt playback or hitch disc rotation (hold engages smoothly on sustained press or immediate drag), and tapping a standard rounded cover in the player opens it in full-size showcase view.",
    changes: [
      {
        type: "fix",
        label: "Отсутствие остановки при быстром случайном касании CD или винила",
        text: "Если случайно быстро коснуться вращающегося CD или винилового диска (без удержания и без прокрутки), музыка и вращение пластинки продолжаются абсолютно бесшовно без микропаузы и рывка. При намеренном удержании пальца (~0.18 с) или начале вращения захват диска срабатывает мгновенно.",
        labelEn: "Zero Interruption on Accidental Quick Disc Tap",
        textEn: "Quickly brushing or tapping a spinning CD/vinyl disc without holding or dragging no longer pauses playback or stops the platter; intentional holds (~185 ms) and immediate drag-spins still engage seamlessly."
      },
      {
        type: "new",
        label: "Полноразмерный просмотр простой обложки по нажатию в плеере",
        text: "При нажатии на простую (скруглённую) обложку в плеере открывается крупное окно показа обложки в полном разрешении с названием трека, исполнителем, разрешением кадра и быстрой кнопкой сохранения в Галерею (долгое нажатие по-прежнему открывает смену обложки).",
        labelEn: "Tap Simple Cover to Open Full-Size Cover Viewer",
        textEn: "Tapping the standard rounded cover in the player opens the full-resolution cover viewer with track metadata, image dimensions, and one-tap save to Gallery (long-press still opens cover replacement)."
      }
    ]
  },
  {
    version: "1.9.55",
    code: 245,
    date: "24 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "prev",
    title: "Точное удержание и вращение CD/винила без свайпа вкладок и квадратного артефакта",
    titleEn: "Exact CD & Vinyl Hold-to-Stop, Cover Swipe Isolation & Clean Circular Disc Rendering",
    summary:
      "Зона обложки полностью исключена из горизонтального свайпа между разделами, удержание пальца на CD или виниле мгновенно и намертво останавливает диск без проскальзывания, а при вращении устранён прямоугольный артефакт вокруг и в центре диска.",
    summaryEn:
      "Touches inside the player cover zone no longer trigger horizontal tab swiping, holding a finger on a CD or vinyl disc freezes it completely still without drifting, and square compositor artifacts during disc rotation are completely eliminated.",
    changes: [
      {
        type: "fix",
        label: "Изоляция зоны обложки от свайпа между разделами",
        text: "Касания и жесты внутри зоны обложки плеера (`#artwork-stage` / `#artwork-disc-shell`) больше не запускают перелистывание нижних вкладок, позволяя свободно крутить CD и виниловые пластинки в любую сторону.",
        labelEn: "Cover Zone Excluded from Section Swipe",
        textEn: "Touches starting inside the player cover area no longer trigger horizontal swipe navigation between tabs, allowing unrestricted bidirectional CD and vinyl spinning."
      },
      {
        type: "fix",
        label: "Полная фиксация CD и винила при удержании пальцем",
        text: "Устранены перехват жестов WebView (`pointercancel`), микродрожь тачскрина и остаточная инерция после остановки пальца — пока палец удерживается на диске без движения, пластинка стоит абсолютно неподвижно и не уезжает дальше.",
        labelEn: "Dead-Stop Platter Hold Under Stationary Finger",
        textEn: "Prevented WebView gesture cancellation, filtered capacitive touch micro-jitter, and decayed velocity during stationary holds so CD/vinyl discs remain completely motionless under a held finger."
      },
      {
        type: "fix",
        label: "Чистый круглый рендер CD и винила без квадратного фона при вращении",
        text: "Исправлена радиальная маска `closest-side`, убраны прямоугольные GPU-буферы `backdrop-filter` / `mix-blend-mode` и внешняя вращающаяся тень перенесена на неподвижную круглую подложку — при прокрутке диска больше никогда не проявляется вырезанный квадрат.",
        labelEn: "Zero Square Cutout Artifacts While Rotating Discs",
        textEn: "Switched radial masks to `closest-side`, applied hardware `clip-path: circle(50%)`, removed rectangular `backdrop-filter`/`mix-blend-mode` offscreen quads, and moved the outer drop-shadow to a stationary circular underlay."
      }
    ]
  },
  {
    version: "1.9.54",
    code: 244,
    date: "24 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "prev",
    title: "Увеличенный предпросмотр обложки по зажатию в поиске перед выбором",
    titleEn: "Hold-to-Enlarge HD Cover Preview in Search Before Choosing",
    summary:
      "При зажатии любой иконки обложки в поиске («Обложка и теги → Найти в сети», а также в онлайн-поиске треков) открывается крупный HD-предпросмотр с точным разрешением, перелистыванием вариантов и кнопками «✓ Выбрать» и «✂ Кадр».",
    summaryEn:
      "Holding down any cover thumbnail in search ('Cover & Tags → Search Web' and online track search) opens a large full-resolution HD preview showing pixel dimensions, swipeable navigation between results, and instant 'Choose' / 'Crop' actions.",
    changes: [
      {
        type: "new",
        label: "Крупный HD-предпросмотр обложки при зажатии иконки в поиске",
        text: "Зажмите любую миниатюру в сетке «Найти в сети» (или иконку трека в онлайн-поиске), чтобы рассмотреть обложку в полном размере с отображением источника и точного разрешения (например, `1000×1000`), перелистнуть соседние варианты свайпом или стрелками `‹` / `›` и сразу нажать «✓ Выбрать» или «✂ Кадр».",
        labelEn: "Hold-to-Zoom Full-Resolution Cover Preview",
        textEn: "Hold down any cover thumbnail in 'Search Web' (or track cover in online search) to inspect it large in full HD with live pixel dimensions, swipe across adjacent results, and tap 'Choose' or 'Crop' directly."
      }
    ]
  },
  {
    version: "1.9.53",
    code: 243,
    date: "24 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "prev",
    title: "Прямое вшивание обложек и тегов внутрь аудиофайлов без хранения в памяти приложения",
    titleEn: "Direct Cover & Tag Embedding Inside Audio Files Without App Storage Bloat",
    summary:
      "Выбранные из галереи, найденные онлайн и восстановленные обложки, а также отредактированные теги (название, исполнитель, альбом) теперь вшиваются напрямую внутрь самих аудиофайлов (MP3, M4A/MP4, FLAC, OGG Vorbis, OPUS, WAV) и не занимают память приложения.",
    summaryEn:
      "Covers picked from gallery, found online, or restored, along with edited tags (title, artist, album), are now embedded directly inside the audio track files themselves (MP3, M4A/MP4, FLAC, OGG Vorbis, OPUS, WAV) without storing separate image files in private app storage.",
    changes: [
      {
        type: "new",
        label: "Прямое вшивание обложек и тегов в контейнеры MP3, M4A/MP4, FLAC, OGG/OPUS и WAV",
        text: "При сохранении изменений в окне «Обложка и теги» и при быстрой смене обложки изображение и метаданные записываются напрямую в аудиофайл (`ID3v2.3 APIC`, `MP4 ilst/covr` со сдвигом `stco/co64`, `FLAC METADATA_BLOCK_PICTURE`, `Ogg/Opus METADATA_BLOCK_PICTURE`, `WAV id3 `). Обложка остаётся внутри трека при копировании и отправке файла.",
        labelEn: "Direct Binary Cover & Tag Embedding Across MP3, M4A/MP4, FLAC, OGG/OPUS & WAV",
        textEn: "Saving in Cover & Tags or changing a track cover writes artwork and metadata directly into the audio container (`ID3v2.3 APIC`, `MP4 ilst/covr`, `FLAC/Ogg/Opus METADATA_BLOCK_PICTURE`, `WAV id3 `) so covers travel with the file everywhere."
      },
      {
        type: "perf",
        label: "Ноль лишних файлов в памяти приложения + автоперенос старых обложек",
        text: "Скачанные и выбранные обложки треков больше не сохраняются отдельными `.jpg`-файлами во внутреннем хранилище Sonora (`files/covers/`), а ранее сохранённые пользовательские обложки доступных треков автоматически переносятся внутрь самих аудиофайлов с очисткой кэша.",
        labelEn: "Zero Private Storage Cover Bloat & Automatic Legacy Cover Migration",
        textEn: "Downloaded and selected track covers no longer create separate `.jpg` files in Sonora's private storage, and legacy custom covers on writable tracks are automatically embedded into the audio files and cleaned up."
      },
      {
        type: "fix",
        label: "Безопасная перезапись активного трека и поддержка Android Scoped Storage",
        text: "Если редактируется прямо сейчас играющий трек, движок аккуратно переоткрывает обновлённый файл с той же миллисекунды воспроизведения, а для внешних системных треков поддерживается стандартный системный запрос разрешения на запись Android 10–14.",
        labelEn: "Seamless Active-Track Rewrite & Android 10–14 Write Consent",
        textEn: "Editing the currently playing track seamlessly reloads at the exact playback position, and external MediaStore files prompt Android's standard write consent sheet when needed."
      }
    ]
  },
  {
    version: "1.9.52",
    code: 242,
    date: "24 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "prev",
    title: "Онлайн-поиск обложек треков, чистое окно тегов и перелистывание разделов свайпом",
    titleEn: "Online Track Cover Search, Clean Tags Modal & Swipe Section Navigation",
    summary:
      "В окне «Обложка и теги» добавлен мгновенный поиск HD-обложек из интернета по 6 музыкальным базам и по прямой ссылке, убрана дублирующая зелёная галочка сверху и повторы слова «обложку» на кнопках, а также включено по умолчанию плавное перелистывание между разделами приложения свайпом.",
    summaryEn:
      "Added instant multi-source HD online cover search (iTunes HD, Deezer HD, YT Music, SoundCloud, Bandcamp, Hitmotop & direct URLs) inside Cover & Tags, cleaned up repetitive cover button labels and removed the duplicate top checkmark button, and added default-enabled horizontal swipe navigation between sections.",
    changes: [
      {
        type: "new",
        label: "Поиск обложки и иконки трека в интернете («Найти в сети»)",
        text: "Прямо в окне «Обложка и теги» (а также из редактора обрезки) можно в один тап найти квадратные HD-обложки по исполнителю и названию из iTunes HD (600×600), Deezer HD (1000×1000), YT Music, SoundCloud, Bandcamp, Hitmotop или вставить прямую HTTPS-ссылку с возможностью ручного кадрирования.",
        labelEn: "Multi-Source Online Track Cover & Icon Search ('Search Web')",
        textEn: "Search square HD covers directly inside Cover & Tags across iTunes HD (600×600), Deezer HD (1000×1000), YT Music, SoundCloud, Bandcamp, Hitmotop, or direct HTTPS image URLs with optional square crop."
      },
      {
        type: "ui",
        label: "Лаконичные кнопки без повторов и чистая шапка «Обложка и теги»",
        text: "Убрана лишняя круглая зелёная галочка в правом верхнем углу окна «Обложка и теги» (внизу уже есть «✓ Сохранить изменения»), а перегруженные надписи заменены на аккуратные кнопки «Из галереи», «Найти в сети», «Скачать» и «Сбросить».",
        labelEn: "Clean Cover & Tags Header and Concise Action Buttons",
        textEn: "Removed the redundant top-right green checkmark circle in Cover & Tags and replaced repetitive button labels with clean 'From Gallery', 'Search Web', 'Download', and 'Reset' actions."
      },
      {
        type: "new",
        label: "Перелистывание между разделами свайпом (включено по умолчанию)",
        text: "Горизонтальный жест пальцем влево и вправо плавно переключает нижние разделы («Медиатека ↔ Плеер ↔ Скачать ↔ Плейлисты ↔ Настройки»), не мешая ползункам, винилу/CD и горизонтальным лентам. Опцию можно переключить в «Настройки → Темы».",
        labelEn: "Horizontal Swipe Navigation Between Sections (Enabled by Default)",
        textEn: "Swipe left or right across any section to smoothly switch bottom navigation tabs without interfering with sliders, turntable scrubbers, or horizontal chip strips; configurable in Settings → Themes."
      }
    ]
  },
  {
    version: "1.9.51",
    code: 241,
    date: "21 декабря 2026",
    tag: "Улучшение",
    tagType: "improve",
    title: "Устранение обрывов концовки треков (полная доигровка аудио-буфера и PCM-тракт)",
    titleEn: "Eliminated End-of-Track Cutoffs (Full Audio/Bluetooth Tail Drain & Clean PCM Path)",
    summary:
      "Полностью устранено обрезание последних долей секунды в конце треков: добавлена доигровка аппаратного буфера AudioFlinger и Bluetooth A2DP перед сбросом MediaPlayer, единая PCM аудио-сессия без усечения концовок аппаратным DSP Offload, прямое чтение через FileDescriptor и докачка обрывов соединения по HTTP Range.",
    summaryEn:
      "Eliminated abrupt end-of-track cutoffs by draining the full AudioFlinger & Bluetooth A2DP hardware tail buffer before MediaPlayer reset/seek, routing through a persistent software PCM audio session instead of vendor compressed DSP Offload, opening local files via direct FileDescriptor, and adding HTTP Range auto-resume on downloads.",
    changes: [
      {
        type: "fix",
        label: "Полная доигровка концовки трека в AudioFlinger и Bluetooth A2DP (420–780 мс)",
        text: "Исправлен преждевременный вызов mediaPlayer.reset() / seekTo(0) в момент срабатывания OnCompletionListener, который сбрасывал ещё звучащий хвост аудио в буфере динамика и беспроводных наушников. Теперь плеер даёт аппаратному тракту полностью доиграть последнюю ноту и затухание.",
        labelEn: "Full Hardware & Bluetooth A2DP Tail-Buffer Drain (420–780ms)",
        textEn: "Fixed premature mediaPlayer.reset() / seekTo(0) inside OnCompletionListener that flushed the last 0.4–0.8s of audio still buffered in AudioFlinger and Bluetooth A2DP earbuds."
      },
      {
        type: "fix",
        label: "Единая PCM аудио-сессия без усечения VBR MP3/M4A аппаратным DSP Offload",
        text: "Выделен постоянный идентификатор аудио-сессии на весь цикл работы сервиса с предварительной привязкой звукового тракта до prepareAsync(), что переводит декодирование в точный программный PCM без обрезки концовок VBR MP3/M4A на чипсетах Qualcomm / MediaTek и без щелчков пересоздания эквалайзера между треками.",
        labelEn: "Persistent Software PCM Session Without Vendor DSP Offload Truncation",
        textEn: "Pre-bound a persistent audioSessionId before prepareAsync() so MediaPlayer uses sample-accurate software MediaCodec PCM instead of buggy hardware compressed DSP Offload, eliminating VBR MP3/M4A tail truncation and inter-track DSP clicks."
      },
      {
        type: "improved",
        label: "Прямой FileDescriptor и докачка концовки скачиваемых треков по HTTP Range",
        text: "Локальные треки открываются напрямую через файловый дескриптор ядра, в скачиваемых fMP4 убрана предварительная обрезка длительности до ремультиплексирования, а при сетевых сбоях в конце скачивания включена автоматическая докачка с оборванного байта (Range).",
        labelEn: "Direct Kernel FileDescriptor & HTTP Range Download Tail Resume",
        textEn: "Opened local tracks via direct kernel FileDescriptor, removed pre-remux duration capping on fMP4 downloads, and added automatic HTTP Range byte-resume if a download connection drops near EOF."
      }
    ]
  },
  {
    version: "1.9.50",
    code: 240,
    date: "21 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "prev",
    title: "Исправление нажатия на плашку наушников (HyperOS) и круглой кнопки виджета",
    titleEn: "Headphone Pill Crash Fix (HyperOS MediaRouter2) & Full Round Widget Play Button",
    summary:
      "Устранён системный сбой Xiaomi HyperOS («owner.viewModelStore must not be null») при нажатии на плашку наушников в плеере за счёт перехода со старого SettingsPanelActivity на нативный MediaRouter2.showSystemOutputSwitcher(), а в домашнем виджете 3×1 / 4×1 / 4×2 полностью убрана обрезка круглой кнопки Play/Pause сверху и снизу.",
    summaryEn:
      "Fixed the Xiaomi HyperOS SettingsPanelActivity crash ('owner.viewModelStore must not be null') when tapping the player headphone pill by switching to Android 14+ MediaRouter2.showSystemOutputSwitcher(), and eliminated top/bottom clipping on the round Play/Pause button in the 3×1 / 4×1 / 4×2 home screen widget.",
    changes: [
      {
        type: "fix",
        label: "Нажатие на плашку наушников без сбоя системных Настроек Xiaomi HyperOS",
        text: "Удалён устаревший вызов com.android.settings.panel.action.MEDIA_OUTPUT (вызывавший падение SettingsPanelActivity на MIUI / HyperOS). Теперь используется официальный системный переключатель Android 14+ MediaRouter2.showSystemOutputSwitcher() с безопасным резервом через плавающую панель громкости и вывода STREAM_MUSIC, а долгое нажатие на плашку открывает карточку «Наушники и Bluetooth-аудио».",
        labelEn: "Crash-Free Headphone Pill Output Switcher on Xiaomi HyperOS",
        textEn: "Removed legacy com.android.settings.panel.action.MEDIA_OUTPUT (which crashed Xiaomi HyperOS SettingsPanelActivity) in favor of Android 14+ MediaRouter2.showSystemOutputSwitcher() with safe STREAM_MUSIC HUD fallback; long-pressing the pill opens the Headphones & Bluetooth card."
      },
      {
        type: "fix",
        label: "Идеально ровная круглая кнопка Play/Pause в виджете рабочего стола",
        text: "Сбалансирована вертикальная геометрия макетов виджета 3×1 и 4×1 (фиксированная высота нижнего ряда, независимые от системного масштаба шрифта размеры текста в dp и отключение clipChildren / clipToPadding), благодаря чему круглая кнопка Play/Pause больше не подрезается сверху и снизу на лаунчере Xiaomi.",
        labelEn: "Unclipped Circular Play/Pause Button in Home Screen Widget",
        textEn: "Rebalanced vertical heights in 3×1 and 4×1 widget layouts (explicit bottom-row height, fontScale-proof dp typography, and clipChildren/clipToPadding=false) so the circular Play/Pause button is never clipped at top or bottom."
      }
    ]
  },
  {
    version: "1.9.49",
    code: 239,
    date: "20 декабря 2026",
    tag: "Стабильная",
    tagType: "stable",
    title: "Полный стек Bluetooth AVRCP 1.6 + MediaBrowserService для A9 Pro ANC и смарт-кейсов",
    titleEn: "Full Bluetooth AVRCP 1.6 + MediaBrowserService Stack for A9 Pro ANC & Smart Cases",
    summary:
      "Реализована полная системная архитектура уровня Musicolet для беспроводных наушников A9 Pro ANC и зарядных смарт-кейсов с экраном: экспорт MediaBrowserService, синхронизация очереди Queue + ActiveQueueItemId для AVRCP 1.4–1.6, захват системной медиа-сессии через беззвучный 30-мс PCM-импульс, устранение рассинхрона PlaybackState на Bluetooth A2DP, поддержка scancode 164 / ACTION_UP и живой монитор сигналов гарнитуры в «Настройки → Звук».",
    summaryEn:
      "Implemented a full Musicolet-grade Bluetooth architecture for A9 Pro ANC wireless earbuds and LCD smart charging cases: exported MediaBrowserService, synced MediaSession Queue + ActiveQueueItemId for AVRCP 1.4–1.6, 30ms zero-PCM AudioPlayerStateMonitor session claim, Bluetooth A2DP PlaybackState race fix, AVRCP.kl scancode 164 & orphan ACTION_UP support, and live headset signal monitor in 'Settings → Sound'.",
    changes: [
      {
        type: "fix",
        label: "MediaBrowserService + синхронизация очереди AVRCP 1.4–1.6 (наушники и экран кейса A9 Pro ANC)",
        text: "MusicService переведён на системный MediaBrowserService с публикацией связанной очереди MediaSession.QueueItem и ActiveQueueItemId, благодаря чему Bluetooth-стек Android / Xiaomi HyperOS (MediaPlayerList / isMetadataSynced) регистрирует Sonora как полноправный адресуемый Bluetooth-плеер наравне с Musicolet.",
        labelEn: "MediaBrowserService + AVRCP 1.4–1.6 Queue Sync (A9 Pro ANC Buds & Smart Case)",
        textEn: "Upgraded MusicService to MediaBrowserService with synced MediaSession.QueueItem and ActiveQueueItemId so Android / Xiaomi HyperOS Bluetooth MediaPlayerList registers Sonora as a full addressable/browsable Bluetooth player."
      },
      {
        type: "fix",
        label: "Устранение рассинхрона PlaybackState при старте Bluetooth A2DP и умный Toggle PLAY/PAUSE",
        text: "Исправлена гонка при пробуждении Bluetooth A2DP, из-за которой PlaybackState оставался в STATE_PAUSED во время игры музыки, а команды системного диспетчера («android») игнорировались. Добавлен беззвучный 30-мс PCM-захват AudioPlayerStateMonitor, поддержка scancode 164 (AVRCP.kl) и одиночных импульсов ACTION_UP.",
        labelEn: "Bluetooth A2DP PlaybackState Sync & Smart PLAY/PAUSE Toggle",
        textEn: "Fixed the Bluetooth A2DP startup race that left PlaybackState stuck on STATE_PAUSED and ignored system-dispatched ('android') PLAY/PAUSE commands; added 30ms silent PCM AudioPlayerStateMonitor session claim, AVRCP.kl scancode 164 mapping, and orphan ACTION_UP handling."
      },
      {
        type: "new",
        label: "Живой индикатор отклика кнопок наушников и кейса в «Настройки → Звук»",
        text: "В карточке «Наушники и Bluetooth-аудио» добавлен индикатор входящих сигналов гарнитуры/кейса в реальном времени и быстрая кнопка перехода к системным разрешениям и автозапуску Sonora для Xiaomi HyperOS.",
        labelEn: "Live Earbud & Smart Case Signal Monitor in 'Settings → Sound'",
        textEn: "Added a real-time incoming headset/case signal monitor and a one-tap Xiaomi HyperOS permissions & autostart shortcut inside 'Headphones & Bluetooth Audio'."
      }
    ]
  },
  {
    version: "1.9.48",
    code: 238,
    date: "20 декабря 2026",
    tag: "Стабильная",
    tagType: "stable",
    title: "Исправление жестов TWS Bluetooth-наушников и красная плашка наушников",
    titleEn: "TWS Wireless Headphone Gestures Fix & Crimson Headphone Pill",
    summary:
      "Исправлена работа сенсорных жестов беспроводных наушников (A9 pro ANC, TWS, Bluetooth AVRCP) на Xiaomi HyperOS и Android 12–15 (1× / 2× / 3× и прямое переключение треков), а плашка активных наушников на экране плеера перенесена вплотную к «SONORA OFFLINE» и оформлена в едином красном стиле.",
    summaryEn:
      "Fixed wireless TWS earbud gestures (A9 pro ANC, Bluetooth AVRCP) on Xiaomi HyperOS and Android 12–15 (1× / 2× / 3× & direct track skips), and moved the active headphone pill right next to 'SONORA OFFLINE' in matching crimson styling.",
    changes: [
      {
        type: "fix",
        label: "Надёжные жесты беспроводных наушников (Bluetooth AVRCP / TWS)",
        text: "Добавлена привязка MediaController к окну приложения, перехват аппаратных медиа-клавиш до WebView, флаги AVRCP и единый детектор 1× / 2× / 3× касаний для импульсов PLAY / PAUSE / PLAY_PAUSE / HEADSETHOOK и прямых команд Bluetooth.",
        labelEn: "Reliable Wireless TWS Gestures (Bluetooth AVRCP)",
        textEn: "Bound Activity MediaController, intercepted hardware media keys before WebView, enabled AVRCP session flags, and unified 1× / 2× / 3× multi-tap detection across PLAY / PAUSE / PLAY_PAUSE / HEADSETHOOK and direct Bluetooth controller events."
      },
      {
        type: "improved",
        label: "Перенос и красное оформление плашки наушников на экране плеера",
        text: "Плашка подключённых наушников перемещена влево рядом с капсулой «SONORA OFFLINE» и оформлена в едином тёмно-рубиновом цвете со светящейся красной векторной иконкой наушников.",
        labelEn: "Repositioned Crimson Headphone Pill Next to 'SONORA OFFLINE'",
        textEn: "Moved the connected headphone pill right beside 'SONORA OFFLINE' on the left with matching dark-crimson glass border and glowing red vector headphone icon."
      }
    ]
  },
  {
    version: "1.9.47",
    code: 237,
    date: "17 декабря 2026",
    tag: "Стабильная",
    tagType: "stable",
    title: "Коннект с проводными и беспроводными Bluetooth-наушниками",
    titleEn: "Wired & Wireless Bluetooth Headphone Integration",
    summary:
      "Полноценная нативная интеграция с проводными (3.5 мм / USB-C) и беспроводными (Bluetooth A2DP / TWS / LE Audio) наушниками: живой статус и имя наушников, системный выбор вывода звука, управление кнопками гарнитуры (1× / 2× / 3× даже при выключенном экране), автопауза при отключении и опциональный автозапуск при подключении.",
    summaryEn:
      "Full native integration with wired (3.5mm / USB-C) and wireless (Bluetooth A2DP / TWS / LE Audio) headphones: live output status & device name, system audio output switcher, hardware/TWS media buttons (1× / 2× / 3× even with screen off), auto-pause on disconnect, and optional auto-resume on connect.",
    changes: [
      {
        type: "new",
        label: "Карточка «Наушники и Bluetooth-аудио» в «Настройки → Звук»",
        text: "Отображает активный вывод звука (Динамик, Проводные 3.5 мм / USB-C или точное имя Bluetooth-наушников), статус обоих каналов и быстрые кнопки «Устройство вывода» (системная шторка Android поверх плеера) и «Настройки Bluetooth».",
        labelEn: "'Headphones & Bluetooth Audio' Card in 'Settings → Sound'",
        textEn: "Shows active audio route (Speaker, Wired 3.5mm / USB-C, or connected Bluetooth headphone name), status badges, and one-tap buttons for Android's System Output Switcher and Bluetooth Settings."
      },
      {
        type: "new",
        label: "Кнопки/сенсоры гарнитуры (1× / 2× / 3×) и работа при заблокированном экране",
        text: "Добавлен нативный MediaButtonIntentReceiver и обработчик жестов гарнитуры: 1 нажатие — Пауза/Пуск, 2 нажатия — Следующий трек, 3 нажатия — Предыдущий трек, плюс мгновенные команды Bluetooth AVRCP.",
        labelEn: "Headset Buttons & TWS Touch Gestures (1× / 2× / 3×) with Screen Off",
        textEn: "Added native MediaButtonIntentReceiver and multi-click handler: 1× Play/Pause, 2× Next Track, 3× Previous Track, plus zero-latency Bluetooth AVRCP commands."
      },
      {
        type: "improved",
        label: "Автопауза при отключении и автозапуск по желанию",
        text: "При отключении наушников трек мгновенно встаёт на паузу без утечки звука в динамик, а в настройках можно по желанию включить плавный автозапуск музыки при подключении наушников.",
        labelEn: "Instant Auto-Pause & Optional Soft-Fade Auto-Resume",
        textEn: "Unplugging wired headphones or disconnecting Bluetooth pauses immediately before speaker routing, while auto-resume on headphone connect can be toggled on in Settings."
      }
    ]
  },
  {
    version: "1.9.46",
    code: 236,
    date: "17 декабря 2026",
    tag: "Стабильный",
    tagType: "stable",
    title: "Белый и чёрный списки папок в разделе «Файлы»",
    titleEn: "Folder Whitelist & Blacklist Filter in 'Files'",
    summary:
      "В «Настройки → Файлы» добавлено гибкое управление папками для прослушивания: режим «Все папки» (без списков), «Чёрный список» (вычёркивает треки из выбранных папок) и «Белый список» (показывает треки только из отмеченных папок).",
    summaryEn:
      "Added listening folder lists in 'Settings → Files': 'All Folders' (no filter), 'Blacklist' (excludes tracks from chosen folders), and 'Whitelist' (shows tracks strictly from chosen folders).",
    changes: [
      {
        type: "new",
        label: "Белый список, Чёрный список и режим «Все папки»",
        text: "В разделе «Файлы» можно исключить ненужные папки через «Чёрный список» (например, голосовые или уведомления), оставить только любимые каталоги через «Белый список» или переключиться на «Все папки» с сохранением обоих списков.",
        labelEn: "Folder Whitelist, Blacklist & 'All Folders' Mode",
        textEn: "Exclude unwanted folders via Blacklist, keep only selected music directories via Whitelist, or switch to All Folders without losing your saved lists."
      }
    ]
  },
  {
    version: "1.9.45",
    code: 235,
    date: "17 декабря 2026",
    tag: "Стабильный",
    tagType: "stable",
    title: "Смена иконки приложения Sonora («Классика» + 3 новых варианта)",
    titleEn: "Switchable Sonora App Icons ('Classic' + 3 New Variants)",
    summary:
      "В раздел «Настройки → Темы → Обложка приложения» добавлены все 4 фирменные иконки Sonora: «Классика» и 3 новых варианта («Алая роза», «Изумруд», «Золото») с нативной сменой ярлыка на рабочем столе Android.",
    summaryEn:
      "Added all 4 signature Sonora app icons in 'Settings → Themes → App Cover': 'Classic' plus 3 new colorways ('Scarlet Rose', 'Emerald', 'Gold') with native Android home-screen icon switching.",
    changes: [
      {
        type: "new",
        label: "4 переключаемые иконки приложения («Классика» + 3 новых)",
        text: "Текущая фирменная иконка обозначена как «Классика», а рядом добавлены «Алая роза», «Изумруд» и «Золото» в едином минималистичном стиле — выбор сразу обновляет иконку на рабочем столе Android и логотипы внутри плеера.",
        labelEn: "4 Switchable App Icons ('Classic' + 3 New)",
        textEn: "Labeled the default emblem 'Classic' and added 'Scarlet Rose', 'Emerald', and 'Gold' — tapping any slot updates both the Android launcher icon and in-app Sonora logos."
      }
    ]
  },
  {
    version: "1.9.44",
    code: 234,
    date: "17 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "prev",
    title: "Облегчение сборки и иконки в классическом стиле Sonora",
    titleEn: "Streamlined Build & Classic-Style Sonora Icons",
    summary:
      "Удалена экспериментальная секретная комната для сохранения чистоты и компактности плеера, а блок выбора обложки приложения оформлен в фирменном минималистичном стиле классической иконки Sonora.",
    summaryEn:
      "Removed the experimental secret room to keep the player clean and lightweight, and styled the app icon previews in the signature minimalist Sonora design.",
    changes: [
      {
        type: "fix",
        label: "Удалена экспериментальная комната из Настроек",
        text: "По итогам теста полностью вырезан модуль секретной комнаты и связанные с ним стили — сборка стала легче и чище.",
        labelEn: "Removed Experimental Room Module",
        textEn: "Completely removed the experimental room module and its styles for a cleaner, lighter APK."
      },
      {
        type: "design",
        label: "Фирменный стиль классической иконки Sonora",
        text: "Окно выбора обложки приложения в разделе «Темы» приведено к единому минималистичному стилю классической эмблемы Sonora с концентрическими звуковыми дугами.",
        labelEn: "Classic Sonora Emblem Icon Style",
        textEn: "Unified the App Icon preview slots in Themes around the signature minimalist Sonora concentric-arc emblem."
      }
    ]
  },
  {
    version: "1.9.43",
    code: 233,
    date: "17 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "prev",
    title: "Жесты мини-плеера, быстрые кнопки загрузки в плейлистах и обновлённый виджет",
    titleEn: "Mini-Player Gestures, Quick Playlist Row Downloads & Updated Widget",
    summary:
      "Добавлены свайп-жесты мини-плеера (вниз — остановка, влево/вправо — переключение треков), индивидуальная загрузка треков внутри плейлистов по поиску, сгруппированные кнопки ♥ / 🔀 / 🔁 на виджете (3×1, 4×1, 4×2) и точный подсчёт реальных сборок.",
    summaryEn:
      "Added mini-player gestures (pull down to stop, swipe left/right to skip), per-track download buttons in playlist search results, grouped ♥ / 🔀 / 🔁 widget buttons across 3×1 / 4×1 / 4×2, and accurate real build count.",
    changes: [
      {
        type: "new",
        label: "Жесты плавающего мини-плеера над вкладками",
        text: "Потяните мини-плеер вниз для полной остановки воспроизведения; свайп справа налево переключает на следующий трек, слева направо — возвращает предыдущий.",
        labelEn: "Floating Mini-Player Swipe Gestures",
        textEn: "Pull the mini-player down to stop playback completely; swipe right-to-left for next track or left-to-right for previous track."
      },
      {
        type: "new",
        label: "Быстрая загрузка отдельных треков в плейлистах по поиску",
        text: "У каждого трека внутри найденного плейлиста или альбома появилась отдельная кнопка «⬇» для мгновенного скачивания знакомой песни в один тап, а также возвращены информационные плашки о необходимости VPN в РФ.",
        labelEn: "One-Tap Track Download Inside Searched Playlists",
        textEn: "Added individual '⬇' download buttons on every playlist/album row for instant single-track saving, and restored informational VPN availability badges."
      },
      {
        type: "design",
        label: "Обновлённый виджет (3×1 • 4×1 • 4×2) и раздел «Темы»",
        text: "На виджете кнопки «Избранное», «Перемешать» и «Повтор» собраны слева, а управление треками сдвинуто правее; в «Темах» поменяны местами «Вид обложки» и «Режим для дальтоников», добавлен блок «Обложка приложения», убран дубль языка, а плашка о багах оставлена только в «Версиях».",
        labelEn: "Refined Home Widget & Themes Layout",
        textEn: "Grouped Favorite, Shuffle, and Repeat on the left of 3×1 / 4×1 / 4×2 widgets; swapped Cover Style and Colorblind Mode, added App Cover section, removed duplicate language card, and kept the beta notice strictly in Versions."
      }
    ]
  },
  {
    version: "1.9.42",
    code: 232,
    date: "16 декабря 2026",
    tag: "Стабильный релиз",
    tagType: "stable",
    title: "Предпрослушивание и загрузка из плейлистов YouTube Music без входа в аккаунт",
    titleEn: "Zero-Login YouTube Music Playlist Preview & Playback Fix",
    summary:
      "Исправлена ошибка «Войдите в аккаунт», возникавшая при предпрослушивании треков из плейлистов и альбомов YouTube Music: обновлена гостевая сессия WEB_REMIX (без устаревшего sw.js_data), добавлено декодирование X-Goog-Visitor-Id и резервный Умный мост.",
    summaryEn:
      "Fixed the 'Sign in' prompt when previewing tracks inside YouTube Music playlists and albums via clean WEB_REMIX guest visitor sessions, URL-decoded X-Goog-Visitor-Id headers, VisionOS/VR cascade, and Smart Bridge fallback.",
    changes: [
      {
        type: "fix",
        label: "Мгновенное предпрослушивание из плейлистов YouTube Music без аккаунта",
        text: "Устранён сбой устаревшего гостевого токена sw.js_data (HTTP 400) при открытии плейлистов YouTube Music, исправлена передача X-Goog-Visitor-Id для полных потоков VisionOS / VR и добавлен автоматический резервный Умный мост.",
        labelEn: "Zero-Login YouTube Music Playlist Previews",
        textEn: "Replaced deprecated sw.js_data visitor tokens (HTTP 400) on playlist browse, fixed URL-decoded X-Goog-Visitor-Id headers for full-length VisionOS / VR streams, and added automatic Smart Bridge fallback."
      }
    ]
  },
  {
    version: "1.9.41",
    code: 231,
    date: "15 декабря 2026",
    tag: "Стабильный релиз",
    tagType: "stable",
    title: "Скачивание обложек треков в Галерею и обновлённое окно «Обложка и теги»",
    titleEn: "Save Track Covers to Gallery & Updated 'Cover & Tags' Dialog",
    summary:
      "В окне «Обложка и теги» (и в меню трека) появилась кнопка «Скачать обложку», сохраняющая обложку трека в полном оригинальном качестве прямо в Галерею смартфона (альбом Pictures/Sonora), а превью обложки увеличено под высоту трёх кнопок.",
    summaryEn:
      "Added a 'Download Cover' button in 'Cover & Tags' (and the track menu) to save full-resolution track artwork directly to the phone's Gallery (Pictures/Sonora), alongside a larger square cover preview.",
    changes: [
      {
        type: "feature",
        label: "Кнопка «Скачать обложку» без потери качества",
        text: "Извлекает оригинальное изображение из тегов аудиофайла (ID3/FLAC/M4A), пользовательской обложки или кэша и сохраняет напрямую в Галерею Android (Pictures/Sonora) с именем «Исполнитель - Название (Cover)».",
        labelEn: "Lossless 'Download Cover' Action",
        textEn: "Extracts original full-resolution artwork from audio tags (ID3/FLAC/M4A) or custom covers and saves it directly to Android Gallery (Pictures/Sonora)."
      },
      {
        type: "ui",
        label: "Увеличенное превью в окне «Обложка и теги»",
        text: "Квадратное превью обложки слева увеличено в 2 раза и выровнено по высоте с тремя кнопками («Выбрать обложку», «Сбросить обложку», «Скачать обложку»).",
        labelEn: "Larger Cover Preview in 'Cover & Tags'",
        textEn: "Doubled the square cover preview size on the left, aligned seamlessly with Choose Cover, Reset Cover, and Download Cover."
      }
    ]
  },
  {
    version: "1.9.40",
    code: 230,
    date: "14 декабря 2026",
    tag: "Стабильный релиз",
    tagType: "stable",
    title: "Режим цветокоррекции для дальтоников (Протанопия, Дейтеранопия, Тританопия, Высокий контраст)",
    titleEn: "Colorblind Accessibility Mode (Protanopia, Deuteranopia, Tritanopia, High Contrast)",
    summary:
      "В раздел «Настройки → Темы» добавлен полноценный блок адаптации цветовосприятия: 4 режима компенсации оттенков интерфейса, статусов и виджета рабочего стола Android плюс отдельный переключатель коррекции обложек и фоновых картинок.",
    summaryEn:
      "Added a full Colorblind Accessibility card in Settings -> Themes with 4 color-vision modes for UI accents, semantic statuses, and the Android home-screen widget, plus a separate toggle for album covers and wallpapers.",
    changes: [
      {
        type: "feature",
        label: "4 режима адаптации цветовосприятия + тестовая шкала",
        text: "Поддержка режимов Протанопия (красный спектр), Дейтеранопия (зелёный спектр), Тританопия (сине-жёлтый спектр) и Высокий контраст с наглядными тестовыми плашками и полной синхронизацией с виджетом Android.",
        labelEn: "4 Color-Vision Modes + Live Test Strip",
        textEn: "Added Protanopia, Deuteranopia, Tritanopia, and High Contrast modes with a live semantic preview strip and full real-time sync with the Android home-screen widget."
      },
      {
        type: "feature",
        label: "Отдельный переключатель «Корректировать обложки и фоны»",
        text: "По желанию пользователя LMS-матрица цветокоррекции применяется также к обложкам треков, фоновым обоям и фотографии на виджете либо оставляет картинки в оригинальных цветах.",
        labelEn: "Optional 'Recolor Covers & Wallpapers' Toggle",
        textEn: "Users can choose whether the LMS color-vision matrix also recolors album covers, wallpapers, and widget photos or leaves photography untouched."
      }
    ]
  },
  {
    version: "1.9.39",
    code: 229,
    date: "14 декабря 2026",
    tag: "Стабильный релиз",
    tagType: "stable",
    title: "Лицензия GNU GPL v3.0, правовой дисклеймер-спойлер и нейтральные сетевые формулировки",
    titleEn: "GNU GPL v3.0 License, Collapsible Legal Disclaimer & Neutral Network Wording",
    summary:
      "Проект официально оформлен под свободной лицензией GNU GPL v3.0 с сохранением авторства Lord of damn (1000OfDead) и отказом от ответственности (AS IS). Добавлены свёрнутая правовая сноска во вкладке «Скачать», блок лицензии в «О нас» и нейтральные формулировки доступности каталогов.",
    summaryEn:
      "Officially licensed Sonora under GNU GPL v3.0 preserving Lord of damn (1000OfDead) authorship and full AS-IS liability disclaimer, added a collapsible legal notice in the Download tab and About modal, and neutralized network availability hints.",
    changes: [
      {
        type: "feature",
        label: "Открытая лицензия GNU GPL v3.0 и правовая сноска (Disclaimer)",
        text: "Подготовлены файлы LICENSE (GNU GPL v3.0) и README.md со спойлерами отказа от ответственности, а также добавлена компактная раскрывающаяся правовая сноска во вкладке «Скачать» и карточка лицензии в разделе «О нас».",
        labelEn: "GNU GPL v3.0 License & In-App Legal Notice",
        textEn: "Added official GNU GPL v3.0 LICENSE, README.md with collapsible legal/fork disclaimers, a compact expandable legal notice in the Download tab, and a license card in About Us."
      },
      {
        type: "improve",
        label: "Нейтральные технические формулировки в сетевом модуле",
        text: "Все подсказки и уведомления о доступности внешних каталогов приведены к нейтральному техническому виду без упоминания сторонних сетевых утилит.",
        labelEn: "Neutral Technical Network Wording",
        textEn: "Updated all external catalog availability hints and status messages to neutral technical wording."
      }
    ]
  },
  {
    version: "1.9.38",
    code: 228,
    date: "14 декабря 2026",
    tag: "Стабильный релиз",
    tagType: "stable",
    title: "Хотфикс синхронизации пользовательского фото с нативным виджетом Android",
    titleEn: "Hotfix: Native Android Widget Custom Photo Sync",
    summary:
      "Исправлено сохранение пути к пользовательской картинке (wallpaperUrl, dimPct, accent4Hex) в нативном мосту MainActivity.syncWidgetTheme и декодирование ARGB_8888 в SonoraWidgetProvider, чтобы любые свои фото мгновенно применялись на виджете рабочего стола.",
    summaryEn:
      "Fixed wallpaperUrl, dimPct, and accent4Hex persistence inside MainActivity.syncWidgetTheme and ARGB_8888 decoding in SonoraWidgetProvider so any custom user photo immediately renders on the Android home-screen widget.",
    changes: [
      {
        type: "fix",
        label: "Нативная синхронизация своего фото на виджете рабочего стола",
        text: "Устранена ошибка в MainActivity.syncWidgetTheme, из-за которой путь к загруженному фото (custom_art/cover_*.jpg) не записывался в SharedPreferences виджета.",
        labelEn: "Native Custom Photo Sync on Home-Screen Widget",
        textEn: "Fixed MainActivity.syncWidgetTheme so custom_art/cover_*.jpg wallpaper paths, dimming, and 4th accent color are synchronously committed to widget SharedPreferences and refreshed on the UI thread."
      }
    ]
  },
  {
    version: "1.9.37",
    code: 227,
    date: "14 декабря 2026",
    tag: "Стабильный релиз",
    tagType: "stable",
    title: "Пользовательские фоны на виджете рабочего стола Android + сохранение своих пресетов тем",
    titleEn: "Custom Wallpapers on Android Home-Screen Widget + Saved Custom Theme Presets",
    summary:
      "Исправлено отображение пользовательских фоновых картинок и новых обоев тем на виджете рабочего стола Android (3×1, 4×1, 4×2) с поддержкой до 4 цветов, а в разделе «Своя тема» появился блок «Мои пресеты» для сохранения собственных сочетаний (как только цветов, так и цветов с картинкой).",
    summaryEn:
      "Fixed custom user wallpapers and new theme backgrounds on the Android home-screen widget (3×1, 4×1, 4×2) with up to 4 accent colors, and added 'My Presets' in Custom Theme to save both colors-only and colors-with-wallpaper presets.",
    changes: [
      {
        type: "fix",
        label: "Свои картинки и новые обои на виджете рабочего стола Android",
        text: "Нативный виджет Sonora (3×1, 4×1, 4×2) теперь загружает любые загруженные пользователем фоновые фото из памяти приложения, а также обои Starlight Galaxy, Green Room и Pearl Stars с учётом затемнения и до 4 цветов.",
        labelEn: "Custom Photos & New Wallpapers on Android Home-Screen Widget",
        textEn: "The native Android widget (3×1, 4×1, 4×2) now renders any user-uploaded wallpaper photo as well as Starlight Galaxy, Green Room, and Pearl Stars backgrounds with dimming and up to 4 gradient colors."
      },
      {
        type: "feature",
        label: "Раздел «Мои пресеты» в конструкторе «Своя тема»",
        text: "Сохраняйте неограниченное число собственных пресетов — как просто набор из 1–4 цветов без фона, так и цвета вместе с выбранной картинкой — переключайтесь между ними в 1 нажатие и обновляйте активный пресет кнопкой ↻.",
        labelEn: "'My Presets' in Custom Theme Studio",
        textEn: "Save unlimited custom presets — either 1–4 colors only or colors paired with a wallpaper — switch between them in 1 tap, and overwrite an active preset anytime via ↻."
      }
    ]
  },
  {
    version: "1.9.36",
    code: 226,
    date: "14 декабря 2026",
    tag: "Стабильный релиз",
    tagType: "stable",
    title: "Трёхцветная тема Pearl Stars (перламутровые звёзды), очистка обоев и тем, полное удаление демо-треков",
    titleEn: "3-Color Pearl Stars Theme, Curated Wallpapers & Themes Cleanup, Full Demo Tracks Removal",
    summary:
      "Добавлена новая трёхцветная тема Pearl Stars с перламутровыми звёздами на бархате кобальта, убрана дублирующая тема Velvet Nebula и 3 лишние картинки из галереи встроенных обоев, а все встроенные демо-треки полностью удалены из приложения (размер APK уменьшен почти в 3 раза).",
    summaryEn:
      "Added the new 3-color Pearl Stars theme with iridescent mother-of-pearl stars on royal cobalt velvet, removed the duplicate Velvet Nebula theme and 3 unneeded built-in wallpapers, and completely removed all bundled demo tracks (reducing APK size nearly 3x).",
    changes: [
      {
        type: "design",
        label: "Новая 3-цветная тема Pearl Stars (Перламутровые звёзды)",
        text: "Создана атмосферная тема в 3 цветах (опал #E879F9, королевский сапфир #60A5FA, персиковый перламутр #FDBA74) с вертикальным макро-фоном перламутровых звёздочек на синем бархате.",
        labelEn: "New 3-Color Theme: Pearl Stars",
        textEn: "Created a new 3-color theme (opal #E879F9, royal sapphire #60A5FA, pearlescent peach #FDBA74) with a vertical macro wallpaper of iridescent stars on deep cobalt velvet."
      },
      {
        type: "improve",
        label: "Очистка встроенных обоев и удаление дубликата Velvet Nebula",
        text: "Удалена тема Velvet Nebula (дублирующая Sunset Vapor) и убраны 3 лишних фона из встроенной коллекции в разделе «Своя тема».",
        labelEn: "Curated Built-in Wallpapers & Removed Duplicate Velvet Nebula",
        textEn: "Removed the Velvet Nebula theme (duplicate of Sunset Vapor) and cleaned up 3 unneeded images from the built-in wallpapers gallery."
      },
      {
        type: "improve",
        label: "Полное удаление всех встроенных демо-треков",
        text: "Все демонстрационные треки и их семплы убраны из медиатеки, избранного, стартовых плейлистов и ресурсов APK — в плеере отображается только ваша музыка.",
        labelEn: "Complete Removal of Bundled Demo Tracks",
        textEn: "Removed all demo tracks and audio samples from the library, favorites, starter playlists, and APK assets — Sonora now shows exclusively your own music."
      }
    ]
  },
  {
    version: "1.9.35",
    code: 225,
    date: "13 декабря 2026",
    tag: "Стабильный релиз",
    tagType: "stable",
    title: "Конструктор «Своя тема» (до 4 цветов + свои фоны), темы Starlight Galaxy и Green Room, точные даты релизов",
    titleEn: "Custom Theme Studio (Up to 4 Colors + Custom Wallpapers), Starlight Galaxy & Green Room Themes, Accurate Release Dates",
    summary:
      "Открыта 3-я вкладка «Своя тема» с настройкой от 1 до 4 цветов, загрузкой собственных фоновых картинок с сохранением истории и коллекцией из 8 встроенных обоев. Добавлены трёхцветные темы Starlight Galaxy и Green Room (в стиле Deltarune), а также исправлены даты выхода всех прошлых версий.",
    summaryEn:
      "Unlocked the 3rd 'Custom Theme' tab with 1–4 customizable colors, persistent user wallpaper gallery, and 8 built-in wallpapers. Added the 3-color Starlight Galaxy and Deltarune-inspired Green Room themes, and restored accurate chronological release dates across all past versions.",
    changes: [
      {
        type: "feature",
        label: "3-я вкладка «Своя тема»: до 4 своих цветов и галерея своих фонов",
        text: "Выбирайте от 1 до 4 акцентных цветов (или подбирайте палитру с картинки в 1 тап), настраивайте подложку (Тёмное стекло, AMOLED, Светлая) и загружайте собственные фоновые фото — все добавленные вами картинки сохраняются в галерее при переключении.",
        labelEn: "3rd Tab 'Custom Theme': Up to 4 Colors & Persistent User Wallpaper Gallery",
        textEn: "Customize 1 to 4 accent colors (or auto-extract a 4-color palette from any wallpaper), choose Dark Glass / AMOLED / Light surfaces, and upload custom wallpapers — previously uploaded photos stay saved in your gallery when switching."
      },
      {
        type: "design",
        label: "Новые трёхцветные темы: Starlight Galaxy и Green Room",
        text: "Добавлены космическая тема Starlight Galaxy с соснами под Млечным путём и уютная изумрудно-пиксельная тема Green Room по мотивам Deltarune, а все космические и изумрудные обои доступны в разделе «Своя тема».",
        labelEn: "New 3-Color Themes: Starlight Galaxy & Green Room",
        textEn: "Added the cosmic Starlight Galaxy theme and the cozy Deltarune-inspired emerald Green Room theme, with all cosmic and Green Room wallpapers available in Custom Theme."
      },
      {
        type: "fix",
        label: "Точные хронологические даты во вкладке «Версии»",
        text: "Исправлены ошибочные даты «6 декабря 2026» у прошлых сборок: синхронизированы реальные даты публикации GitHub Releases (v1.9.20+) и восстановлена хронология всех ранних версий.",
        labelEn: "Accurate Chronological Dates in 'Versions'",
        textEn: "Fixed erroneous 'December 6, 2026' timestamps across past builds using real GitHub Release dates (v1.9.20+) and restored full chronological history for earlier versions."
      }
    ]
  },
  {
    version: "1.9.34",
    code: 224,
    date: "13 декабря 2026",
    tag: "Стабильный релиз",
    tagType: "stable",
    title: "Большие плейлисты и альбомы 100+ треков без лимитов (Spotify, YouTube Music, ЯМ, SoundCloud)",
    titleEn: "100+ Track Large Playlists & Albums Without Limits (Spotify, YouTube Music, YM, SoundCloud)",
    summary:
      "Снято ограничение в 100 треков для больших плейлистов и альбомов Spotify (без входа в аккаунт), YouTube Music, Яндекс Музыки и SoundCloud: реальное число треков (например, 500 или 1000+) отображается сразу, а диапазоны 1–100, 101–200, 201–300… переключаются и догружаются в один тап.",
    summaryEn:
      "Removed the 100-track limit on large playlists and albums across Spotify (zero login), YouTube Music, Yandex Music, and SoundCloud: the real total track count (e.g. 500 or 1000+) is shown immediately with 1–100, 101–200, 201–300… range tabs and one-tap batch loading.",
    changes: [
      {
        type: "feature",
        label: "Полные плейлисты и альбомы Spotify 100+ треков без входа",
        text: "Гостевой сессионный токен Spotify Embed + spclient позволяет сразу видеть точное число треков (например, 500) и подгружать любые страницы метаданных и обложек 640×640 HD за доли секунды.",
        labelEn: "Full 100+ Track Spotify Playlists & Albums (Zero Login)",
        textEn: "Anonymous Spotify Embed session token + spclient reveals the true total track count (e.g. 500) immediately and fetches any 100-track page with 640×640 HD covers in sub-second batches."
      },
      {
        type: "feature",
        label: "Удобные диапазоны 1–100, 101–200…, «+100 тр.», «Все» и фильтр «Новые»",
        text: "Переключайтесь между сотнями треков без зависания интерфейса на телефоне, догружайте следующую сотню («+100 тр.») или весь список целиком, выбирайте отдельный диапазон или только ещё не скачанные треки («Новые»).",
        labelEn: "Smooth 1–100 / 101–200 Range Tabs, '+100', 'Load All' & 'Only New'",
        textEn: "Switch across 100-track pages with zero UI lag on mobile, load the next 100 or all tracks at once, and select an individual range or only unsaved tracks ('Only new')."
      },
      {
        type: "improve",
        label: "Пагинация больших коллекций YouTube Music, Яндекс Музыки и SoundCloud",
        text: "Добавлена поэтапная догрузка страниц по 100 треков для длинных плейлистов YouTube Music (InnerTube continuation), Яндекс Музыки и SoundCloud.",
        labelEn: "Large Collection Pagination for YouTube Music, Yandex Music & SoundCloud",
        textEn: "Added on-demand 100-track page loading for large playlists on YouTube Music (InnerTube continuations), Yandex Music, and SoundCloud."
      }
    ]
  },
  {
    version: "1.9.33",
    code: 223,
    date: "13 декабря 2026",
    tag: "Стабильный релиз",
    tagType: "stable",
    title: "Компактная единая строка вкладок и сортировки в Медиатеке + поджатая размытая шапка",
    titleEn: "Compact Single-Row Library Tabs & Sort Button + Trimmed Blurred Header",
    summary:
      "Переключатель «Все треки | Папки | Исполнители» и кнопка сортировки объединены в одну компактную строку под поиском и кнопкой «Импорт», а размытая подложка шапки уменьшена строго по границе элементов интерфейса.",
    summaryEn:
      "Combined the 'All Tracks | Folders | Artists' tabs and the Sort button into a single aligned row beneath Search and 'Import', and trimmed the blurred header backdrop tightly to the controls.",
    changes: [
      {
        type: "design",
        label: "Вкладки Медиатеки слева, кнопка сортировки справа в один ряд",
        text: "Сегментированная панель «Все треки | Папки | Исполнители» перенесена влево прямо под строку поиска, а компактная кнопка выбора сортировки размещена справа на одной оси с кнопкой «Импорт».",
        labelEn: "Single-Row Library Tabs & Sort Alignment",
        textEn: "Placed 'All Tracks | Folders | Artists' on the left under the search box and aligned the compact Sort picker button on the right directly beneath 'Import'."
      },
      {
        type: "improve",
        label: "Компактное размытое поле шапки строго по размеру интерфейса",
        text: "Убрана лишняя высота и нижний выступ размытия у верхней шапки Медиатеки на живописных темах — больше места на экране под список треков.",
        labelEn: "Trimmed Blurred Header Backdrop",
        textEn: "Reduced Library header height and removed trailing blur overhang on illustrated themes so the backdrop hugs the controls cleanly and shows more tracks."
      }
    ]
  },
  {
    version: "1.9.32",
    code: 222,
    date: "13 декабря 2026",
    tag: "Стабильный релиз",
    tagType: "stable",
    title: "Скачивание со Spotify (треки, альбомы, плейлисты) и полный перевод EN-режима",
    titleEn: "Spotify Track, Album & Playlist Downloader + Complete EN Localization",
    summary:
      "Добавлена загрузка треков, альбомов, плейлистов и подборок артистов из Spotify без входа в аккаунт, устранены русские надписи в английском интерфейсе и обновлены даты актуальных релизов (13 декабря 2026).",
    summaryEn:
      "Added zero-login downloading for Spotify tracks, albums, playlists, and artist top tracks, eliminated remaining Russian strings in English mode, and updated current release dates to December 13, 2026.",
    changes: [
      {
        type: "feature",
        label: "Скачивание со Spotify (треки, плейлисты и альбомы)",
        text: "Вставьте любую ссылку open.spotify.com, spotify.link или spotify:track:... (или нажмите чип «🟢 Spotify» во вкладке «Скачать»): Sonora извлечёт метаданные и обложку 640×640 HD и скачает полные треки через Умный мост с автосборкой плейлиста.",
        labelEn: "Spotify Track, Album & Playlist Downloading",
        textEn: "Paste any open.spotify.com, spotify.link, or spotify:track:... link (or tap the '🟢 Spotify' chip in Downloads): Sonora fetches 640×640 HD cover art & metadata and downloads full tracks via Smart Bridge with automatic playlist assembly."
      },
      {
        type: "fix",
        label: "Полная локализация английского интерфейса (EN)",
        text: "Переведены плашка «Локально ✂» → «Local ✂», заголовки подборок («Подборка» → «Featured»), счётчики прослушиваний («просл.» → «plays»), размеры файлов («~4.4 МБ» → «~4.4 MB») и стартовые поля студии «Из видео».",
        labelEn: "Complete English (EN) Mode Polish",
        textEn: "Localized the 'Local ✂' badge, 'Featured' feed headers, play counts ('plays'), file size units ('~4.4 MB'), and default metadata fields in the 'From Video' studio."
      },
      {
        type: "fix",
        label: "Актуальные даты релизов (13 декабря 2026)",
        text: "Исправлены даты сегодняшних релизов в истории версий (13 декабря 2026 / December 13, 2026).",
        labelEn: "Accurate Release Dates (December 13, 2026)",
        textEn: "Updated release dates in the version history to December 13, 2026."
      }
    ]
  },
  {
    version: "1.9.31",
    code: 221,
    date: "13 декабря 2026",
    tag: "Стабильный релиз",
    tagType: "stable",
    title: "Кнопка «Импорт» рядом с поиском, единое меню сортировки и улучшенный поиск треков",
    titleEn: "Quick Import Shortcut, Unified Sort Menu & Improved Local Track Discovery",
    summary:
      "В строке поиска Медиатеки добавлена кнопка «Импорт» для быстрого перехода к сканированию памяти, вся сортировка объединена в одну кнопку выбора, а сканер памяти Android теперь находит даже треки без прописанной длительности из Telegram и браузеров.",
    summaryEn:
      "Added an 'Import' shortcut button next to the Library search bar, unified all library sorting into a single choice menu button, and enhanced Android storage scanning to discover zero-duration Telegram/browser tracks and guide permission recovery.",
    changes: [
      {
        type: "feature",
        label: "Быстрая кнопка «Импорт» справа от поиска",
        text: "Нажатие на кнопку «Импорт» справа от строки поиска в Медиатеке мгновенно открывает Настройки → Файлы прямо на карточке «Импорт музыки и папок» с подсветкой кнопки сканирования.",
        labelEn: "Quick 'Import' Shortcut Next to Search",
        textEn: "Tapping the 'Import' button on the right side of the Library search bar jumps directly to Settings → Files right at the 'Music & Folder Import' card."
      },
      {
        type: "improve",
        label: "Единая кнопка выбора сортировки",
        text: "Три отдельные кнопки сортировки объединены в одну компактную кнопку «Сортировка», открывающую удобное окно со всеми 6 вариантами порядка треков, папок и исполнителей.",
        labelEn: "Unified Sort Selector Button",
        textEn: "Merged the 3 separate sort buttons into a single compact 'Sort' button that opens a clear 6-option sort picker modal."
      },
      {
        type: "fix",
        label: "Улучшенное обнаружение локальных треков Android",
        text: "Сканер MediaStore теперь подхватывает аудиофайлы с пустой длительностью в базе Android (скачанные из Telegram, браузеров, VBR MP3, OGG/OPUS), индексирует папки Music/Download/Telegram Audio, поддерживает SD-карты и помогает включить доступ к аудио в системных настройках при блокировке разрешения.",
        labelEn: "Hardened Android Local Track Discovery",
        textEn: "MediaStore scanner now captures audio files with null/zero indexed duration (Telegram, browser downloads, VBR MP3, OGG/OPUS), triggers indexing on Music/Download/Telegram Audio folders, reads external SD volumes, and offers 1-tap Android permission settings recovery."
      }
    ]
  },
  {
    version: "1.9.30",
    code: 220,
    date: "13 декабря 2026",
    tag: "Стабильный релиз",
    tagType: "stable",
    title: "Свободная прокрутка вкладки «Скачать» при открытом окне плейлиста",
    titleEn: "Smooth Downloads Tab Scrolling with Open Playlist Card",
    summary:
      "Исправлена блокировка вертикальной прокрутки во вкладке «Скачать» при открытии карточки плейлиста или альбома по ссылке.",
    summaryEn:
      "Fixed vertical scrolling getting blocked in the Downloads tab when opening a playlist or album link card.",
    changes: [
      {
        type: "fix",
        label: "Единая прокрутка вкладки «Скачать» без фиксации шапкой",
        text: "Карточка ссылки и плейлиста перенесена из фиксированной шапки в основную прокручиваемую область (#downloads-scroll-body) и избавлена от вложенного перехвата скролла, а главная кнопка «⬇ Скачать плейлист» поднята наверх над списком треков.",
        labelEn: "Unified Downloads Scroll & Top Download Button",
        textEn: "Moved the link & playlist card out of the fixed header into the main scrollable container (#downloads-scroll-body), removed nested touch-scroll trapping, and placed the primary “⬇ Download Playlist” button right above the tracklist."
      }
    ]
  },
  {
    version: "1.9.29",
    code: 219,
    date: "13 декабря 2026",
    tag: "Стабильный релиз",
    tagType: "stable",
    title: "Яндекс Музыка по ссылке (Гибридный режим) и скачивание плейлистов со всех площадок",
    titleEn: "Hybrid Yandex Music Links & Multi-Platform Playlist / Album Downloader",
    summary:
      "Добавлена гибридная загрузка треков, альбомов и плейлистов Яндекс Музыки («Умный мост» без аккаунта + опциональный прямой OAuth 320 kbps), а также интерактивное скачивание плейлистов и альбомов по ссылке с автоматической сборкой в плейлист Sonora.",
    summaryEn:
      "Added hybrid Yandex Music track, album, and playlist downloading (zero-login Smart Bridge + optional direct OAuth 320 kbps) plus interactive multi-platform playlist & album downloading with automatic Sonora playlist assembly.",
    changes: [
      {
        type: "added",
        label: "Гибридная Яндекс Музыка по ссылке (Умный мост + OAuth 320 kbps)",
        text: "Ссылки music.yandex.ru (треки, альбомы, UUID- и пользовательские плейлисты) работают сразу без входа: Sonora забирает оригинальные теги и обложку Яндекс Музыки и скачивает полную версию трека. При желании можно подключить личный OAuth-токен (с Яндекс Плюс) для прямой загрузки 320 kbps с CDN Яндекса и автоматическим обходом зарубежного VPN на Android.",
        labelEn: "Hybrid Yandex Music Downloader (Smart Bridge + Direct OAuth 320 kbps)",
        textEn: "Paste any music.yandex.ru track, album, or playlist link with zero login: Sonora resolves official Yandex metadata & high-res artwork and downloads full-length audio via open providers, or uses your optional personal OAuth token (with Yandex Plus) for direct 320 kbps CDN downloads and non-VPN physical network routing on Android."
      },
      {
        type: "added",
        label: "Скачивание целых плейлистов и альбомов со сборкой в Медиатеке",
        text: "Поддержан разбор плейлистов и альбомов по ссылке с Яндекс Музыки, YouTube Music, SoundCloud, Bandcamp, Archive.org и Hitmotop: интерактивный выбор треков, предпрослушивание из списка, защита от дубликатов и контролируемая пакетная очередь (2 потока) с автоматическим созданием готового плейлиста в Sonora.",
        labelEn: "Multi-Platform Playlist & Album Batch Downloader",
        textEn: "Parse full playlists and albums from Yandex Music, YouTube Music, SoundCloud, Bandcamp, Archive.org, and Hitmotop with per-track selection, inline previewing, duplicate skipping, a controlled 2-worker download queue, and automatic local Sonora playlist creation."
      },
      {
        type: "improved",
        label: "Автораспознавание ссылок прямо в строке поиска",
        text: "Если вставить ссылку на трек или плейлист (или текст «Поделиться» с адресом) прямо в главное поле поиска вкладки «Скачать», Sonora мгновенно переключается в режим разбора ссылки и открывает карточку трека или плейлиста.",
        labelEn: "Smart URL Auto-Detection in Main Search Bar",
        textEn: "Pasting any track/playlist URL or share-sheet text directly into the main Downloads search bar automatically switches to Link mode and opens the interactive track or playlist card."
      }
    ]
  },
  {
    version: "1.9.28",
    code: 218,
    date: "12 декабря 2026",
    tag: "Стабильный релиз",
    tagType: "stable",
    title: "Глубокая оптимизация ОЗУ и идеально плавное LRC-караоке",
    titleEn: "Deep RAM Optimization & Ultra-Smooth Synced LRC Karaoke",
    summary:
      "Кардинально снижено потребление оперативной и графической памяти (в 4–5 раз на больших медиатеках и иллюстрированных темах) и полностью устранены лаги при воспроизведении песен с посекундным синхронным LRC-текстом.",
    summaryEn:
      "Dramatically reduced RAM and GPU texture consumption (4–5× lower on large libraries and illustrated themes) and completely eliminated UI lag when playing tracks with timestamped LRC lyrics.",
    changes: [
      {
        type: "fix",
        label: "Мгновенное LRC-караоке без лагов и подёргиваний",
        text: "Убраны тяжёлые покадровые GPU-размытия (filter: blur, will-change и маски слоёв) с каждой строки текста, внедрён бинарный поиск активной строки O(log N) и точечное обновление классов O(1), а также отключён глобальный обход DOM локализатора на каждом тике таймера.",
        labelEn: "Zero-Lag Timestamped LRC Karaoke Engine",
        textEn: "Removed per-line GPU filter blurs, layer masks, and forced compositor promotions, replaced full-list DOM walks with O(log N) binary search + O(1) delta class updates, and eliminated per-tick i18n MutationObserver full-tree scans."
      },
      {
        type: "improved",
        label: "Снижение расхода ОЗУ с ~1 ГБ до компактного минимума",
        text: "Внедрены лёгкие 160px миниатюры обложек с ленивой подгрузкой (loading=lazy) и HTTP-кэшированием для списков и коллажей, ограничение полноразмерных обложек до 640px, CSS content-visibility для длинных списков и автоматическая выгрузка GPU-буферов WebView в фоне.",
        labelEn: "Massive RAM & GPU Memory Reduction",
        textEn: "Introduced cached 160px cover thumbnails with lazy decoding for track lists and 2×2 collages, 640px max-dimension cap on full covers, CSS content-visibility virtualization, and automatic WebView GPU tile release when backgrounded."
      },
      {
        type: "improved",
        label: "Быстрый нативный тикер и лёгкие иллюстрированные темы",
        text: "Фоновый опрос позиции трека переведён на компактный JSON-протокол getFastPlaybackTick без сериализации всей очереди 4 раза в секунду, а карточки иллюстрированных тем освобождены от сотен дублирующихся слоёв backdrop-filter.",
        labelEn: "Lightweight Native Playback Ticker & Scenic Cards",
        textEn: "Switched 250ms position polling to a compact getFastPlaybackTick bridge without re-serializing the entire queue, and replaced hundreds of per-row backdrop-filter GPU surfaces on scenic themes with crisp translucent fills."
      }
    ]
  },
  {
    version: "1.9.27",
    code: 217,
    date: "12 декабря 2026",
    tag: "Мультиязычность",
    tagType: "major",
    title: "Мультиязычный интерфейс Sonora: Русский и English в Настройках",
    titleEn: "Multi-Language Interface: Russian & English in Settings",
    summary:
      "В Sonora добавлена поддержка нескольких языков интерфейса (Русский и English) с мгновенным переключением без перезагрузки во вкладке «Настройки», синхронизацией виджета Android и системной шторки уведомлений, а также расширяемой архитектурой для будущих языков.",
    summaryEn:
      "Added full bilingual interface support (Русский & English) with instant zero-reload switching in Settings, synchronized Android home-screen widget and media notification localization, and a modular i18n architecture ready for additional languages.",
    changes: [
      {
        type: "new",
        label: "Выбор языка в Настройках (Русский / English)",
        labelEn: "Language Switcher in Settings (Русский / English)",
        text: "В раздел «Настройки» добавлена карточка «Язык интерфейса» и быстрый переключатель RU | EN в шапке Настроек: переключение переводит все вкладки, модальные окна, темы, эквалайзер, студию текста и всплывающие подсказки мгновенно без перезапуска и без изменения названий песен или текстов треков.",
        textEn: "Added an 'App Language' card in Settings plus a quick RU | EN pill in the Settings header: switching translates all tabs, modals, themes, equalizer, lyrics studio, and toasts instantaneously without reloading or altering your track titles and song lyrics."
      },
      {
        type: "improved",
        label: "Локализация виджета Android и шторки уведомлений",
        labelEn: "Localized Android Widget & Media Notification",
        text: "Выбранный язык автоматически передаётся нативному движку Android: кнопки медиасессии, уведомления фонового воспроизведения и виджет рабочего стола Sonora (3×1, 4×1, 4×2) сразу отображаются на выбранном языке.",
        textEn: "Your chosen language syncs directly with the native Android engine so MediaSession actions, background playback notifications, and the Sonora home-screen widget (3×1, 4×1, 4×2) immediately match your selected language."
      },
      {
        type: "design",
        label: "Расширяемая система локализации (SonoraI18n)",
        labelEn: "Extensible Localization Engine (SonoraI18n)",
        text: "Создан отдельный модуль локализации с сохранением исходных узлов интерфейса и поддержкой динамических счётчиков, позволяющий легко подключать новые языки в следующих обновлениях без утяжеления APK.",
        textEn: "Built a lightweight standalone i18n module with lossless DOM state preservation and dynamic plural/counter patterns so additional languages can be plugged in cleanly without bloating APK size."
      }
    ]
  },
  {
    version: "1.9.26",
    code: 216,
    date: "12 декабря 2026",
    tag: "Стабильный релиз",
    tagType: "stable",
    title:
      "Инерционное вращение Винила/CD с перемоткой в обе стороны, призма CD, база LrcAPI и плавное Караоке",
    titleEn:
      "Inertial Vinyl/CD Spin with Bidirectional Seeking, CD Prism Sheen, LrcAPI & Smooth Karaoke",
    summary:
      "Доработана физика Винила и CD (остановка при удержании пальцем, плавный выкат по инерции с расчётом времени перемотки в обе стороны), улучшено оптическое переливание CD-диска, подключена новая база текстов LrcAPI, переработана авто-синхронизация текста по слогам, добавлено мягкое появление строк и стационарный режим «Тайм-тап» без скачков интерфейса.",
    summaryEn:
      "Refined Vinyl & CD turntable physics (hold-to-brake, smooth inertial coasting with continuous bidirectional seek calculation), upgraded optical CD prism diffraction, added the LrcAPI lyrics catalog, rebuilt syllable-weighted lyric auto-sync, and stabilized the Manual Time-Tapper layout.",
    changes: [
      {
        type: "improved",
        label: "Инерция, удержание и перемотка Винила / CD в обе стороны",
        labelEn: "Inertial Coasting, Hold-to-Stop & Bidirectional Seeking",
        text: "При удержании пальца на пластинке или CD-диске вращение и ход трека мгновенно замирают под рукой и возобновляются после отпускания. Раскрутка пальцем по часовой (вперёд) и против часовой стрелки (назад) продолжает плавно крутить диск по инерции и продолжает отсчитывать время перемотки на всём протяжении выката.",
        textEn: "Holding a finger on the vinyl record or CD immediately pauses platter & track advancement until released. Flicking clockwise (forward) or counter-clockwise (backward) coasts smoothly by inertia while continuously accumulating seek time."
      },
      {
        type: "improved",
        label: "Реалистичный оптический перелив CD-диска",
        labelEn: "Realistic Optical CD Prism Diffraction",
        text: "Стиль обложки «CD-диск» получил многослойную стационарную дифракционную призму (порядки m = ±1 / ±2, зеркальный блик студийного света, поликарбонатные микродорожки и внутреннее голографическое кольцо), которая естественно играет бликами при вращении.",
        textEn: "Upgraded the CD cover style with a multi-layer stationary diffraction prism (m = ±1 / ±2 spectral wedges, studio specular sheen, polycarbonate micro-grooves, and inner holographic matrix ring)."
      },
      {
        type: "new",
        label: "Новая база текстов LrcAPI + точная авто-синхронизация по слогам",
        labelEn: "LrcAPI Lyrics Catalog + Syllable-Aware Auto-Sync",
        text: "В онлайн-поиск и автозагрузку текстов добавлен мульти-каталог LrcAPI (вместе с LRCLIB, YouTube Music, NetEase LRC и Lyrics.ovh). Авто-синхронизация обычного текста полностью переписана: вместо линейного растяжения строки рассчитываются по количеству слогов, знакам препинания, паузам между куплетами и вступлению вокала (с кнопкой «🎤 Вход вокала» в 1 касание).",
        textEn: "Added LrcAPI alongside LRCLIB, YouTube Music, NetEase LRC & Lyrics.ovh, and replaced linear plain-text timing with syllable, punctuation, stanza-gap, and vocal-intro aware auto-synchronization."
      },
      {
        type: "improved",
        label: "Плавное появление Караоке и неподвижный «Тайм-тап»",
        labelEn: "Smooth Karaoke Transitions & Fixed-Height Time-Tapper",
        text: "Переключение обложки и Караоке, а также смена активных строк текста теперь происходят с мягким свечением и плавной анимацией без рывков шрифта. В инструменте ручной разметки «Тайм-тап» окно строк и кнопка отметки зафиксированы по высоте — интерфейс больше не прыгает при каждом нажатии.",
        textEn: "Added smooth crossfades for Karaoke lines and stage transitions without layout shifts, and locked the Time-Tapper viewport & stamp button height so stamping lines never jumps."
      },
      {
        type: "new",
        label: "Информационная плашка в Настройках",
        labelEn: "Active Development Notice in Settings",
        text: "В разделе «Настройки» добавлено уведомление о том, что Sonora активно развивается и местами возможны небольшие баги.",
        textEn: "Added a compact notice in Settings noting that Sonora is in active development and fresh fixes ship regularly under Versions."
      }
    ]
  },
  {
    version: "1.9.25",
    code: 215,
    date: "12 декабря 2026",
    tag: "Стабильный релиз",
    tagType: "stable",
    title:
      "Точная перемотка без сброса в начало и интерактивное вращение Винила и CD",
    titleEn:
      "Accurate Seeking Without Reset to 0:00 & Interactive Vinyl / CD Spin",
    summary:
      "Исправлен сброс позиции в 0:00 при перемотке треков вперёд, а виниловые пластинки и CD-диски теперь можно крутить пальцем с опцией перемотки времени.",
    summaryEn:
      "Fixed forward seeking resetting playback to 0:00 on fragmented streams, and made Vinyl records and CDs interactive with touch rotation and turntable time-seeking.",
    changes: [
      {
        type: "fixed",
        label: "Перемотка без сброса в 0:00",
        labelEn: "Accurate Seeking Without Reset to 0:00",
        text: "Устранён баг, из-за которого перемотка вперёд (как с открытым караоке-текстом, так и с закрытым) возвращала трек в самое начало: скачиваемые потоки M4A (SoundCloud HLS, YouTube Music DASH) и звук из видео теперь сохраняются с полной таблицей ключевых кадров, а уже скачанные фрагментированные треки автоматически индексируются налету с точной перемоткой SEEK_CLOSEST.",
        textEn: "Fixed forward seeking jumping back to 0:00: downloaded M4A streams (SoundCloud HLS, YouTube Music DASH) and video extractions now remux with full sync-sample keyframe tables, while older fragmented files auto-index on the fly with SEEK_CLOSEST."
      },
      {
        type: "new",
        label: "Вращение Винила и CD пальцем",
        labelEn: "Interactive Touch Rotation for Vinyl & CD",
        text: "На экране «Плеер» виниловую пластинку и CD-диск теперь можно плавно крутить и раскручивать пальцем по кругу с реалистичной инерцией и лёгким тактильным откликом без конфликта с долгим удержанием для смены обложки.",
        textEn: "You can now smoothly spin and flick the vinyl record and CD platter on the Player screen with realistic inertia and subtle haptics without conflicting with long-press cover art editing."
      },
      {
        type: "new",
        label: "Перемотка вращением диска",
        labelEn: "Turntable Spin Time-Seeking",
        text: "В разделах «Настройки → Оформление» и «Настройки → Звук и плеер» добавлен переключатель «Перемотка вращением диска» с выбором шага за один оборот (5, 10, 15 или 30 сек) и живым индикатором смещения времени прямо поверх диска.",
        textEn: "Added a 'Spin Disc to Seek' toggle in Settings with configurable seconds per revolution (5, 10, 15, or 30s) and a live floating time-offset HUD right over the platter."
      }
    ]
  },
  {
    version: "1.9.24",
    code: 214,
    date: "12 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "previous",
    title:
      "Синхронные тексты песен (Караоке на месте обложки, авто-загрузка и подгонка по длине)",
    titleEn:
      "Synchronized Song Lyrics (Karaoke Stage, Auto-Fetch & Duration Sync)",
    summary:
      "Добавлено автоматическое скачивание текстов вместе с треками, караоке-сцена на экране «Плеер», встроенный поиск текстов для офлайн-медиатеки и синхронизация с длительностью файла.",
    summaryEn:
      "Added automatic lyrics fetching during downloads, an interactive Karaoke stage on the Player screen, built-in lyrics search for offline tracks, and duration-matched synchronization.",
    changes: [
      {
        type: "new",
        label: "Авто-загрузка текстов",
        labelEn: "Automatic Lyrics Download & Tag Embedding",
        text: "При скачивании треков текст автоматически забирается с самого сервиса (YouTube Music, Bandcamp) или из баз синхронных субтитров (LRCLIB, NetEase LRC, Lyrics.ovh) и вшивается прямо в теги аудиофайла (USLT / ©lyr / Vorbis LYRICS) без раздувания памяти приложения.",
        textEn: "Downloaded tracks automatically fetch synced or plain lyrics and embed them straight into audio tags (USLT / ©lyr / Vorbis LYRICS) with zero app storage bloat."
      },
      {
        type: "new",
        label: "Караоке на сцене",
        labelEn: "On-Stage Karaoke View",
        text: "Новая кнопка текста в ряду быстрых действий Плеера (рядом с ♥ / ⓘ / ＋) плавно переключает обложку на бегущие строки караоке с подсветкой текущей фразы, перемоткой по нажатию на любую строку и подстройкой сдвига ±0.5 сек.",
        textEn: "A dedicated Lyrics button in the Player quick-action bar smoothly swaps the cover for scrolling Karaoke lines with tap-to-seek and ±0.5s timing offset nudges."
      },
      {
        type: "new",
        label: "Поиск и синхрон офлайн-треков",
        labelEn: "Lyrics Studio for Offline Library",
        text: "Для любых своих офлайн-треков добавлен встроенный онлайн-поиск текстов с фильтром по длительности, умное авто-распределение обычного текста по длине трека, импорт .lrc/.txt, живой режим ручной разметки «Тайм-тап» под музыку и массовый поиск в «Настройки → Файлы».",
        textEn: "Built-in Lyrics Studio with duration-matched online search, auto-distribution for plain lyrics, .lrc/.txt import, live Time-Tapper stamping, and batch library lookup."
      }
    ]
  },
  {
    version: "1.9.23",
    code: 213,
    date: "12 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "previous",
    title:
      "Возвращены классические волны спектра с повышенной яркостью",
    summary:
      "Полностью возвращена прежняя форма, размеры и плавная анимация классического «Спектра волн», но со 100% непрозрачностью, сочностью цвета и мягким акцентным свечением.",
    changes: [
      {
        type: "improved",
        label: "Прежние волны + яркость",
        text: "Сохранены оригинальная геометрия (4×20 px, scaleY), классический двухцветный градиент без выбеливания верхушек и прежняя пластика движения при повышенной яркости (opacity: 1, saturate + brightness + мягкое свечение)."
      }
    ]
  },
  {
    version: "1.9.22",
    code: 212,
    date: "12 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "previous",
    title:
      "Возвращена сочная яркость, свечение и контрастность визуализатора «Спектр волн»",
    summary:
      "Исправлено потускнение полос спектра на фоне обоев и тёмных тем: добавлено собственное неоновое свечение, чёткая контрастная подложка, полная непрозрачность, поддержка 3-цветных градиентов и живая динамика пиков.",
    changes: [
      {
        type: "improved",
        label: "Яркий «Спектр волн»",
        text: "Убрана полупрозрачность полос, добавлено собственное неоновое свечение (drop-shadow + box-shadow) со светлым бликом на вершинах и мягкой контрастной тенью, чтобы спектр ярко читался поверх любых фоновых иллюстраций."
      },
      {
        type: "design",
        label: "3-цветный градиент и форма",
        text: "Переход со сплющивающего scaleY на реальную пиксельную высоту сохраняет идеально круглые края капсул и свечение на любой амплитуде, а в трёхцветных темах полосы переливаются всеми тремя цветами."
      }
    ]
  },
  {
    version: "1.9.21",
    code: 211,
    date: "12 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "previous",
    title:
      "Исправлена вёрстка раздела «Версии» и заблокирован увод экрана вбок",
    summary:
      "Устранён горизонтальный сдвиг страницы в сторону и поправлено отображение карточек изменений, где длинные плашки сжимали описание в узкий столбик.",
    changes: [
      {
        type: "fixed",
        label: "Текст карточек версий",
        text: "Плашки категорий в истории релизов переведены на аккуратное обтекание текстом на всю ширину карточки без сжатия абзацев по правому краю; добавлены цвета для всех типов меток."
      },
      {
        type: "fixed",
        label: "Блокировка свайпа вбок",
        text: "Жёстко отключён горизонтальный скролл контейнеров (.scroll-body и карточек настроек) на узких экранах телефонов — страница больше не уезжает влево-вправо."
      }
    ]
  },
  {
    version: "1.9.20",
    code: 210,
    date: "12 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "previous",
    title:
      "Встроенное обновление APK прямо внутри приложения (OTA • GitHub Releases)",
    summary:
      "Теперь новые сборки Sonora не нужно скачивать из чата вручную: приложение само проверяет выход новых версий в репозитории 1000OfDead/Sonora, скачивает подписанный APK с проверкой SHA-256, запускает системное обновление поверх и автоматически удаляет установочный файл после апдейта.",
    changes: [
      {
        type: "new",
        label: "Обновление в 1 тап",
        text: "В разделе «Настройки → Версии» появилась карточка обновления приложения с автопроверкой при запуске, описанием новой версии, индикатором скорости/прогресса скачивания и мгновенным вызовом установщика Android."
      },
      {
        type: "improved",
        label: "Без лимитов и VPN",
        text: "Проверка версий идёт через прямой CDN-манифест update.json в GitHub Releases (1000OfDead/Sonora) с резервным каналом raw/API — работает в РФ без VPN и не упирается в лимиты мобильных сетей."
      },
      {
        type: "fixed",
        label: "Проверка SHA-256",
        text: "Перед установкой проверяются контрольная сумма SHA-256 и подпись пакета, а при следующем запуске обновлённой версии временный .apk автоматически удаляется из кэша."
      }
    ]
  },
  {
    version: "1.9.19",
    code: 209,
    date: "12 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "previous",
    title:
      "Автоматическое восстановление обложек скачанных треков и прямой парсер контейнеров fMP4/ID3/FLAC",
    summary:
      "Восстановлены все обложки скачанных треков после миграции хранилища: добавлен прямой бинарный парсер вшитых обложек (fMP4 covr, ID3v2 APIC, FLAC PICTURE) в обход ограничения MediaMetadataRetriever на фрагментированных M4A, автопоиск обложек для .ogg/.opus и бережное хранение без роста размера приложения.",
    changes: [
      {
        type: "fixed",
        label: "Обложки M4A / MP3",
        text: "MediaScanner теперь сначала читает персональную вшитую обложку файла (включая прямое чтение атомов moov → udta → meta → ilst → covr во фрагментированных fMP4 из SoundCloud и YouTube Music), не перекрывая её общим системным albumId."
      },
      {
        type: "new",
        label: "Автопоиск для OGG",
        text: "Для контейнеров без вшитой обложки (.ogg / .opus) Sonora автоматически подтягивает компактную обложку (480×480 JPEG, ~30 КБ) по метаданным трека при наличии интернета, а также добавлена кнопка «Восстановить обложки треков» в разделе «Настройки → Файлы»."
      },
      {
        type: "improved",
        label: "Бережная очистка",
        text: "Очистка кэша обложек теперь удаляет только осиротевшие файлы удалённых треков и проверяет реальную читаемость вшитой обложки перед отказом от резервного файла."
      }
    ]
  },
  {
    version: "1.9.18",
    code: 208,
    date: "12 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "previous",
    title:
      "Исправлено увеличение веса приложения при вырезании звука из видео и скачивании",
    summary:
      "Устранена ошибка Scoped Storage (Android 11–14 / API 34), из-за которой извлечённые из видео аудиофайлы и их обложки сохранялись во внутреннюю папку данных Sonora вместо общей системной папки Music.",
    changes: [
      {
        type: "fixed",
        label: "Нулевой рост размера Sonora",
        text: "Исправлена запись в MediaStore на Android 11–14 (targetSdk 34): вырезанные из видео треки теперь гарантированно сохраняются напрямую в общую папку Music/Из видео, не увеличивая «Данные пользователя» самого приложения."
      },
      {
        type: "improved",
        label: "Автоочистка прошлых копий",
        text: "При запуске Sonora автоматически переносит ранее накопленные аудиофайлы из приватной папки Android/data/com.sonora.player в общую папку Music без потери плейлистов и избранного, а также удаляет временные файлы кэша и дублирующиеся файлы обложек."
      }
    ]
  },
  {
    version: "1.9.17",
    code: 207,
    date: "12 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "previous",
    title:
      "3 раздела тем + трёхцветные темы «Aurora Fjord», плеер в шторке Android, CD-диск, режим «Скрыть интерфейс» и векторные иконки",
    summary:
      "Масштабное обновление визуальной системы, нативного плеера в шторке уведомлений Android/MIUI, выделения папок, визуализатора свечения и векторной иконографики без эмодзи.",
    changes: [
      {
        type: "added",
        label: "Темы (3 папки + 3 цвета)",
        text: "В окне «Темы» появились 3 раздела («2 цвета», «3 цвета» и «Позже...»). Темы с фоном всегда идут первыми в хронологическом порядке создания. Добавлена новая трёхцветная иллюстрированная тема «Aurora Fjord» и 5 трёхцветных тем без фона."
      },
      {
        type: "added",
        label: "Плеер в шторке",
        text: "Расширенный системный плеер в шторке уведомлений Android/MIUI (MediaStyle + MediaSession) с живой перемоткой и кнопками Избранного, Перемешивания/Повтора, Назад, Паузы и Далее."
      },
      {
        type: "added",
        label: "Скрыть интерфейс",
        text: "В меню «три точки» экрана плеера добавлена кнопка «Скрыть интерфейс» с векторной иконкой глаза — оставляет только чистый фон и кнопку трёх точек для возврата интерфейса."
      },
      {
        type: "added",
        label: "CD-диск и Папки",
        text: "Стиль обложки «Круг» заменён на реалистичный переливающийся «CD-диск», добавлено множественное выделение папок в «Медиатека → Папки», а вращение винила и CD не сбрасывается при смене вкладок."
      },
      {
        type: "fixed",
        label: "Иконки, Свечение и Громкость",
        text: "Все эмодзи и текстовые символы сердечек/звёздочек/паузы в предпросмотре виджета, меню трека и плейлистах заменены на векторные SVG-иконки; починена пульсация визуализатора «Свечение» и точное совпадение ползунка громкости с числами."
      }
    ]
  },
  {
    version: "1.9.16",
    code: 206,
    date: "11 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "previous",
    title: "Возврат оригинального портретного фона «Sunny Beach» (v1.9.14)",
    summary:
      "В тему «Sunny Beach» возвращена оригинальная портретная живописная иллюстрация побережья из версии 1.9.14 с улучшенной чистой морской вуалью без фиолетового оттенка.",
    changes: [
      {
        type: "improved",
        label: "Sunny Beach",
        text: "Восстановлен оригинальный фактурный портретный пейзаж (768×1376) из v1.9.14 с сохранением чистой лазурно-морской полупрозрачной подложки интерфейса и виджета."
      }
    ]
  },
  {
    version: "1.9.15",
    code: 205,
    date: "11 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "previous",
    title: "Обновлённый глубокий живописный фон темы «Sunny Beach»",
    summary:
      "Переписана фоновая иллюстрация темы «Sunny Beach»: добавлена воздушная и линейная глубина уходящего к горизонту моря, барханы песка сделаны мягче, ниже и нежнее, а камешки полностью убраны.",
    changes: [
      {
        type: "improved",
        label: "Sunny Beach",
        text: "Новый выбранный вариант ручной иллюстрации побережья: широкая глубокая перспектива бирюзово-сапфировых волн с солнечной дорожкой, прозрачный прибой у берега и нежные низкие песчаные волны на переднем плане без камешков, а также чистая морская вуаль без фиолетового оттенка."
      }
    ]
  },
  {
    version: "1.9.14",
    code: 204,
    date: "11 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "minor",
    title: "Живописная тема «Sunny Beach», выбор видео через Галерею и обновления студии «🎬 Из видео»",
    summary:
      "Добавлена десятая тема оформления «Sunny Beach» с нарисованным вручную морским побережьем и синхронизацией с виджетом рабочего стола, выбор видео переведён с системного проводника на наглядную Галерею, перестроен порядок блоков в «🎬 Из видео», а смайлик молнии в «О нас» заменён на единую векторную графику.",
    changes: [
      {
        type: "added",
        label: "Sunny Beach",
        text: "Новая художественная тема «Sunny Beach» (Солнечный пляж • Море и песок): не-векторная живописная иллюстрация песчаных барханов, солнечной дорожки на бирюзовых волнах и чистого неба с полупрозрачным морским стеклом карточек и поддержкой обоев на виджете рабочего стола."
      },
      {
        type: "improved",
        label: "Галерея и «Из видео»",
        text: "Выбор видеофайла теперь открывает наглядную системную Галерею с превью роликов вместо проводника папок, а блок ввода названия, автора и альбома перенесён сразу под яркое окно выбора обложки прямо перед кнопкой извлечения."
      },
      {
        type: "fixed",
        label: "Окно «О нас»",
        text: "Цветной эмодзи молнии в карточке «Платформа Arena.ai» заменён на строгую белую векторную SVG-иконку на градиентной плашке в едином стиле со всеми остальными значками."
      }
    ]
  },
  {
    version: "1.9.13",
    code: 203,
    date: "11 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "minor",
    title: "Извлечение чистого звука из видео (🎬 Из видео) и полировка интерфейса",
    summary:
      "В раздел «Скачать» добавлен переключатель «🌐 Онлайн-поиск / 🎬 Из видео» с локальной студией вырезания звука из любых видеофайлов без сохранения самого видео, выбором обложки из кадров ролика или любого момента на таймлайне, а также исправлены детали шапки и плашки «О нас».",
    changes: [
      {
        type: "added",
        label: "🎬 Из видео",
        text: "Добавлено офлайн-извлечение чистой аудиодорожки из видео (MP4, MOV, MKV, WebM и др.) без перекодирования для AAC/MP3 и с аппаратной конвертацией для Opus/Vorbis: само видео не копируется, а в готовый трек вшиваются название, автор, альбом и выбранная квадратная обложка."
      },
      {
        type: "added",
        label: "Кадры обложки",
        text: "Автоматическая подборка 6 кадров из разных моментов видео, ползунок выбора любого кадра с точностью до доли секунды, кадрирование выбранного фрагмента в квадрат и возможность загрузить свою картинку из галереи."
      },
      {
        type: "fixed",
        label: "Интерфейс",
        text: "Убрана лишняя плашка «5 баз • YT Music + РФ» из заголовка раздела «Скачать», а иконка звезды в карточке «О нас» переведена на симметричный векторный SVG строго по центру."
      }
    ]
  },
  {
    version: "1.9.12",
    code: 202,
    date: "10 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "minor",
    title: "Кнопка «▶ YT Music» на панели источников в разделе «Скачать»",
    summary:
      "Исправлено отсутствие кнопки выбора YouTube Music в верхней полоске источников раздела «Скачать»: чип «▶ YT Music» добавлен сразу вторым рядом с «🌐 Все» со счётчиком найденных треков, обновлёнными подсказками по 5 базам и мгновенным переключением фильтра.",
    changes: [
      {
        type: "fixed",
        label: "Панель источников",
        text: "В панель источников раздела «Скачать» добавлена отдельная кнопка «▶ YT Music» сразу после «🌐 Все» (видна на первом экране без горизонтальной прокрутки) с живым счётчиком найденных треков и прямым поиском только по каталогу YouTube Music."
      },
      {
        type: "improved",
        label: "Интерфейс 5 баз",
        text: "Обновлены заголовки, динамические подсказки поисковой строки, плашка «5 баз • YT Music + РФ» и блок проверки ссылок music.youtube.com / youtu.be."
      }
    ]
  },
  {
    version: "1.9.11",
    code: 201,
    date: "10 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "minor",
    title: "Поиск, предпрослушивание и скачивание из YouTube Music (M4A AAC + обложка)",
    summary:
      "В раздел «Скачать» интегрирован пятый источник — YouTube Music: работает и в едином поиске «🌐 Все» (без замедления остальных баз без VPN), и через фильтр «▶ YT Music», и по прямым ссылкам music.youtube.com / youtube.com / youtu.be.",
    changes: [
      {
        type: "added",
        label: "YouTube Music",
        text: "Подключён прямой поиск официальных релизов и песен YouTube Music (InnerTube Songs) с квадратными обложками 544×544, автором, альбомом и длительностью, а также разбор ссылок music.youtube.com, youtube.com и youtu.be."
      },
      {
        type: "added",
        label: "Скачивание M4A",
        text: "Реализовано быстрое многоблочное скачивание без серверного шейпинга скорости (M4A AAC ~131 kbps), мгновенное предпрослушивание с перемоткой, проверка бинарной сигнатуры ftyp и вшивание тегов + квадратной обложки (covr) прямо внутрь файла .m4a."
      }
    ]
  },
  {
    version: "1.9.10",
    code: 200,
    date: "10 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "minor",
    title: "Сохранение точного времени трека при закрытии и повторном открытии приложения",
    summary:
      "Добавлено надёжное сохранение и восстановление точной секунды воспроизведения при любом закрытии Sonora — как при быстром перезапуске, так и спустя долгое время.",
    changes: [
      {
        type: "added",
        label: "Память позиции",
        text: "Точная позиция трека (positionMs) теперь сохраняется каждую секунду в энергонезависимую память Android (SharedPreferences + localStorage) и синхронно фиксируется при паузе, сворачивании (onPause/onStop), смахивании из недавних приложений (onTaskRemoved) и полном выходе по кнопке «✕ Выключить»."
      },
      {
        type: "fixed",
        label: "Восстановление",
        text: "При открытии Sonora через короткое или долгое время приложение и MediaPlayer сразу восстанавливают не только трек и очередь, но и точную секунду, на которой остановилось воспроизведение — и в плеере, и в мини-плеере, и на виджете."
      }
    ]
  },
  {
    version: "1.9.9",
    code: 199,
    date: "9 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "minor",
    title: "Полная синхронизация плеера с виджетом и плавный отсчёт времени без скачков",
    summary:
      "Устранён рассинхрон воспроизведения между виджетом рабочего стола и приложением Sonora, а обновление полоски и времени на виджете переведено на плавный ежесекундный частичный рендер без скачков по 5 секунд.",
    changes: [
      {
        type: "fixed",
        label: "Синхронизация",
        text: "Воспроизведение, переключение треков, пауза, перемешивание, повтор и избранное теперь работают через единый живой экземпляр MusicService: при открытии Sonora приложение подхватывает уже играющий с виджета трек и позицию без сброса на 0:00, а при возврате с рабочего стола мгновенно синхронизирует очередь и состояние кнопок."
      },
      {
        type: "fixed",
        label: "Плавное время",
        text: "Убран 5-секундный интервал обновления виджета, из-за которого время и полоска двигались рывками: теперь полоска прогресса и таймер обновляются плавно каждую секунду через лёгкий частичный апдейт (partiallyUpdateAppWidget) с приоритетным флагом доставки на Xiaomi HyperOS / MIUI."
      }
    ]
  },
  {
    version: "1.9.8",
    code: 198,
    date: "9 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "minor",
    title: "Обложка на уровне названия/полоски и крупные кнопки во всю ширину виджета 3×1 / 4×1",
    summary:
      "В виджете 3×1 и 4×1 картинка трека поднята строго на один уровень с названием, исполнителем и полоской прогресса, а освободившееся место снизу отдано под увеличенные кнопки управления во всю ширину карточки.",
    changes: [
      {
        type: "improved",
        label: "Макет 3×1 / 4×1",
        text: "Картинка трека выровнена по верхнему ряду строго напротив названия трека, исполнителя и полоски прогресса, а нижний ряд кнопок (♥, 🔀, ⏮, ⏯, ⏭) теперь начинается от самого левого края под обложкой и идёт во всю ширину виджета."
      },
      {
        type: "improved",
        label: "Размер кнопок",
        text: "За счёт освободившейся ширины кнопки в 3×1 и 4×1 увеличены на ~55% (до удобных 29–31dp и 35–37dp для круга Play/Pause) без малейшего ущерба для названия и полоски трека."
      }
    ]
  },
  {
    version: "1.9.7",
    code: 197,
    date: "9 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "minor",
    title: "Компактные кнопки виджета в пользу названия трека и полоски прогресса",
    summary:
      "Уменьшен и зафиксирован размер кнопок управления на виджете (19–22dp в 3×1 и 20–24dp в 4×1 вместо растягивания по высоте), чтобы основное пространство и акцент доставались названию трека, автору и полоске прогресса.",
    changes: [
      {
        type: "improved",
        label: "Пропорции 3×1 / 4×1",
        text: "Кнопки ♥, 🔀, ⏮, ⏯, ⏭ уменьшены до аккуратного мини-формата (19–22dp) без вертикального раздувания на высоких сетках лаунчера — благодаря этому крупное название трека (13–13.5sp), строка исполнителя и заметная полоска прогресса (3.5–4dp) занимают главное место и читаются свободно."
      },
      {
        type: "improved",
        label: "Виджет 4×2",
        text: "В расширенном формате 4×2 также сделаны более изящные пропорции кнопок (28–38dp и мини-сердце 22dp), чтобы дать ещё больше воздуха названию и полоске трека."
      }
    ]
  },
  {
    version: "1.9.6",
    code: 196,
    date: "9 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "minor",
    title: "Двухъярусная компоновка виджета 3×1 и 4×1 без перекрытия названия и полоски",
    summary:
      "Переработана вёрстка компактного виджета 3×1 (а также 4×1): имя трека и полоска прогресса вынесены на собственный верхний ярус во всю ширину, а кнопки ♥, 🔀, ⏮, ⏯, ⏭ — в отдельный нижний ряд строго под полоской.",
    changes: [
      {
        type: "fixed",
        label: "Виджет 3×1 / 4×1",
        text: "Устранено перекрытие и сжатие имени трека и полоски прогресса кнопками управления: теперь справа от обложки верхний ярус целиком отдан под название трека и полоску прогресса, а все 5 кнопок (♥ Избранное, 🔀 Перемешивание, ⏮, ⏯, ⏭) равномерно распределены отдельным рядом снизу."
      },
      {
        type: "improved",
        label: "Адаптивность",
        text: "Пропорциональные веса (layout_weight) автоматически масштабируют кнопки под высоту ячейки любого лаунчера Android (Samsung OneUI, Xiaomi HyperOS, Pixel и др.) без обрезки и наложений."
      }
    ]
  },
  {
    version: "1.9.5",
    code: 195,
    date: "9 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "minor",
    title: "Избранное ♥ и Перемешивание 🔀 в компактном виджете 3×1 (а также в 4×1 и 4×2)",
    summary:
      "В компактный формат виджета 3×1 (и во все остальные размеры виджета) добавлены кнопки добавления трека в «Любимые ♥» и «Перемешивание 🔀» с мгновенной двусторонней синхронизацией даже при закрытом приложении.",
    changes: [
      {
        type: "added",
        label: "Виджет 3×1",
        text: "В макет 3×1 добавлены кнопки Сердца (♥ добавление/удаление из «Любимых треков») и Перемешивания очереди (🔀): в верхней строке справа от названия трека расположены ♥ и 🔀, а в нижней — исполнитель и кнопки ⏮ ⏯ ⏭."
      },
      {
        type: "improved",
        label: "Синхронизация ♥ и 🔀",
        text: "Кнопки Избранного (♥) и Перемешивания (🔀) теперь доступны во всех размерах виджета (3×1, 4×1 и 4×2), мгновенно подсвечиваются цветом темы и синхронизируются с плейлистом «Любимые треки ♥» даже если нажать на сердце при полностью закрытом приложении."
      }
    ]
  },
  {
    version: "1.9.4",
    code: 194,
    date: "9 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "minor",
    title: "Универсальный виджет проигрывателя (3×1 • 4×1 • 4×2) и точные даты релизов",
    summary:
      "Добавлен адаптивный растягиваемый виджет плеера для рабочего стола Android с синхронизацией темы и прозрачности, расширенными кнопками управления и исправленной хронологией дат версий.",
    changes: [
      {
        type: "added",
        label: "Виджет Android",
        text: "Универсальный растягиваемый виджет на рабочий стол (от компактного 3×1 до полоски 4×1 и расширенной карточки 4×2): в компактном виде доступны обложка и кнопки ⏮ ⏯ ⏭, а при растягивании до 4×2 добавляются полоса прогресса, тайминг, перемотка ±15с (◀◀ / ▶▶), Перемешивание (🔀) и Повтор (🔁), работающие даже при закрытом приложении."
      },
      {
        type: "added",
        label: "Тема и прозрачность",
        text: "Фон, рамка и акценты виджета автоматически синхронизируются с выбранной темой Sonora (включая фон деревьев Scarlet Forest, OLED и светлые темы), а в «Настройки → Темы» добавлены живое превью виджета, ползунок прозрачности (20–100%) и кнопка закрепления на рабочем столе в одно касание."
      },
      {
        type: "fixed",
        label: "Даты версий",
        text: "Исправлены даты сборок в журнале изменений в соответствии с реальными датами выхода версий (5 декабря — v1.0.0, 6 декабря — v1.1.0…v1.8.7, 7 декабря — v1.8.8, 8 декабря — v1.9.0…v1.9.3, 9 декабря — v1.9.4)."
      }
    ]
  },
  {
    version: "1.9.3",
    code: 193,
    date: "8 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "minor",
    title: "Возврат потокового поиска v1.9.1 и сохранение обложек у скачанных треков",
    summary:
      "Возвращён быстрый независимый режим поиска и потокового предпрослушивания из v1.9.1 (без параллельной предзагрузки сегментов) и добавлено полноценное сохранение и вшивание картинок обложек в скачиваемые треки.",
    changes: [
      {
        type: "added",
        label: "Обложки треков",
        text: "При скачивании трека его картинка автоматически скачивается (с поддержкой JPEG, PNG и WebP, включая подтягивание обложек со страниц треков Bandcamp), сохраняется офлайн во внутренней памяти Sonora (с защитой от перезаписи при пересканировании папок) и вшивается прямо внутрь аудиофайла (.mp3 ID3v2.3 APIC и .flac METADATA_BLOCK_PICTURE)."
      },
      {
        type: "improved",
        label: "Поиск v1.9.1",
        text: "Возвращён потоковый режим поиска и предпрослушивания v1.9.1: пул потоков поиска полностью изолирован от предпрослушивания, а пресеты поиска оставлены с единым «🎮 Deltarune OST»."
      }
    ]
  },
  {
    version: "1.9.2",
    code: 192,
    date: "8 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "minor",
    title: "Исправление предпрослушивания SoundCloud (fMP4 / elst) и чистка быстрых запросов",
    summary:
      "Устранена причина, по которой SoundCloud не воспроизводился в предпрослушивании на Android даже с VPN, и обновлён список быстрых поисковых пресетов.",
    changes: [
      {
        type: "fixed",
        label: "SoundCloud 🎧",
        text: "Исправлен заголовок Edit List (edts → elst segment_duration = 0 в fragmented MP4 iso5 от SoundCloud) и добавлена быстрая параллельная сборка HLS-сегментов в реальный FileDescriptor для нативного MediaPlayer Android — предпрослушивание и перемотка треков SoundCloud теперь работают стабильно."
      },
      {
        type: "improved",
        label: "Пресеты поиска",
        text: "Из быстрых чипсов и подсказок поисковой строки убран запрос «Scarlet Forest» — оставлен единый пресет «🎮 Deltarune OST»."
      },
      {
        type: "added",
        label: "Папки → Плейлисты",
        text: "Сохранены все способы добавления и смешивания целых папок в плейлистах (кнопка «＋» на карточках папок, «＋ В плейлист» внутри папки и мультивыбор «📁 + Папки» внутри любого плейлиста)."
      }
    ]
  },
  {
    version: "1.9.1",
    code: 191,
    date: "8 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "minor",
    title: "Нативное предпрослушивание на Android и добавление содержимого папок в плейлисты",
    summary:
      "Исправлено предварительное прослушивание онлайн-треков на Android через собственный нативный потоковый движок MediaDataSource (в обход ограничения WebView <audio>) и добавлено смешивание содержимого любых папок в плейлистах.",
    changes: [
      {
        type: "fixed",
        label: "Предпрослушивание",
        text: "Предпрослушивание (🎧) на Android переведено с виртуального WebView-тега <audio> на нативный потоковый плеер Android (MediaPlayer + Chunked HTTP Range MediaDataSource внутри процесса Sonora): мгновенный старт после 64 КБ буфера, перемотка ползунком и полная работа как без VPN (Hitmotop, Bandcamp, Archive.org), так и через поприложенческий VPN (SoundCloud)."
      },
      {
        type: "added",
        label: "Папки → Плейлисты",
        text: "Добавление целых папок в плейлисты тремя удобными способами: кнопка «＋» прямо на карточке папки в «Медиатека → Папки», кнопка «＋ В плейлист» внутри открытой папки и мультивыбор «📁 + Папки» внутри любого плейлиста (или при создании нового) для быстрого смешивания двух и более папок в одном плейлисте."
      }
    ]
  },
  {
    version: "1.9.0",
    code: 190,
    date: "8 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "minor",
    title: "Мультипоиск музыки без VPN в РФ (Hitmotop + Bandcamp + Archive.org) и исправление VPN для SoundCloud",
    summary:
      "Вкладка скачивания переведена на единый параллельный поиск сразу по 4 источникам с фильтром по площадкам, предпрослушиванием с перемоткой (HTTP 206 Range), поддержкой MP3/FLAC и полной совместимостью с Android TUN/FakeIP VPN.",
    changes: [
      {
        type: "added",
        label: "Без VPN в РФ",
        text: "Подключены три источника, работающие в России напрямую без VPN и без ограничений Cloudflare: Hitmotop (русские и мировые хиты в MP3 320 kbps), Bandcamp (официальные OST игр, Toby Fox / Deltarune / Scarlet Forest, инди и электроника) и Internet Archive (полные альбомы в MP3 и Lossless FLAC)."
      },
      {
        type: "fixed",
        label: "SoundCloud + VPN",
        text: "Устранена блокировка FakeIP-адресов (10.x / 172.16.x / 198.18.x) в сетевом фильтре Android, из-за которой SoundCloud не искал и не скачивал треки даже при включённом VPN (NekoBox, v2rayNG, Amnezia, Outline и др.). Без VPN недоступный SoundCloud пропускается за 4 секунды и не тормозит остальные базы."
      },
      {
        type: "improved",
        label: "Единый поиск и ссылки",
        text: "Единая поисковая строка с быстрыми фильтрами по площадкам (Все / Hitmotop / Bandcamp / Archive.org / SoundCloud), живыми подсказками без VPN, предпрослушиванием (🎧) и проверкой любых HTTPS-ссылок на треки, альбомы или прямые аудиофайлы."
      }
    ]
  },
  {
    version: "1.8.8",
    code: 188,
    date: "7 декабря 2026",
    tag: "Предыдущая сборка",
    tagType: "prev",
    title: "Точное центрирование кнопок плеера и отступы кнопок в «Настройки → Файлы»",
    summary:
      "Нижний ряд кнопок управления в плеере идеально отцентрирован по оси экрана и выровнен с верхними элементами, а в разделе «Настройки → Файлы» устранено слипание кнопок действий при переносе строк.",
    changes: [
      {
        type: "fixed",
        label: "Плеер",
        text: "Устранён правый сдвиг нижнего транспортного ряда (.np-transport-row) на экранах 360px при включённых кнопках ±15с: кнопка Play/Pause строго по центру (50%), а края Громкости и Эквалайзера выровнены ровно под кнопками Избранного и Перемешивания."
      },
      {
        type: "fixed",
        label: "Настройки → Файлы",
        text: "Добавлены аккуратные вертикальные и горизонтальные отступы (.row-actions-wrap) между кнопками «Проверить и убрать дубликаты» и «Восстановить скрытые», а также исправлен бегунок переключателя скрытия демо-треков."
      }
    ]
  },
  {
    version: "1.8.7",
    code: 187,
    date: "7 декабря 2026",
    tag: "Предыдущая сборка",
    tagType: "prev",
    title: "Исправление позиционирования мини-плеера, нижней границы очереди и вкладок Медиатеки",
    summary:
      "Устранён сдвиг плавающего мини-плеера вправо/вверх и горизонтальная обрезка списка треков/очереди над нижней панелью, а также синхронизирована подсветка вкладок «Все треки / Папки / Исполнители».",
    changes: [
      {
        type: "fixed",
        label: "Макет",
        text: "Возвращено абсолютное позиционирование плавающего мини-плеера (#mini-player): устранён боковой сдвиг на 10px вправо и восстановлена полная высота области прокрутки треков и очереди до самой нижней навигации без пустого зазора."
      },
      {
        type: "fixed",
        label: "Медиатека",
        text: "Синхронизирована активная подсветка переключателя «Все треки / Папки / Исполнители» и расширено место под название очереди в верхней плашке."
      }
    ]
  },
  {
    version: "1.8.6",
    code: 186,
    date: "7 декабря 2026",
    tag: "Предыдущая сборка",
    tagType: "prev",
    title: "Плашка и раздел «О нас» в Настройках — Lord of damn × Агент Arena.ai × arena.ai",
    summary:
      "В шапку вкладки «Настройки» добавлена плашка «О нас» с подробным рассказом об авторе проекта Lord of damn, ИИ-агенте Arena.ai и платформе совместной разработки arena.ai.",
    changes: [
      {
        type: "added",
        label: "О нас",
        text: "Добавлена интерактивная плашка «О нас» в Настройках с карточками о создателе идеи и визуального стиля Lord of damn, ИИ-соавторе (Агент Arena.ai) и среде Agent Mode на платформе arena.ai."
      }
    ]
  },
  {
    version: "1.8.5",
    code: 185,
    date: "6 декабря 2026",
    tag: "Предыдущая сборка",
    tagType: "prev",
    title: "Новая тема Scarlet Forest (Deltarune) с живописной фоновой иллюстрацией",
    summary:
      "В «Настройки → Оформление» добавлена тема Scarlet Forest по мотивам Багрового леса из Deltarune с перерисованной вручную растровой (не векторной) иллюстрацией алых/пурпурных деревьев, звёздного дерева и фиолетового луга на фоне.",
    changes: [
      {
        type: "added",
        label: "Тема",
        text: "Добавлена тема «Scarlet Forest» (Багровый лес • Deltarune): перерисованная живописная растровая иллюстрация деревьев на фоне, полупрозрачные карточки в цветах Dark World, ало-малиновый (#FF2456) и королевский фиолетовый (#A838FF) акценты."
      },
      {
        type: "added",
        label: "Акцент",
        text: "В палитру акцентных цветов добавлен фирменный оттенок «Алый лес» (#FF2456)."
      }
    ]
  },
  {
    version: "1.8.4",
    code: 184,
    date: "6 декабря 2026",
    tag: "Предыдущая сборка",
    tagType: "prev",
    title: "Автопауза на нулевой громкости и автовозобновление от 1 единицы",
    summary:
      "Когда системная громкость убавляется до 0, воспроизведение ставится на паузу, а как только громкость снова поднимается хотя бы до 1 единицы — плавно продолжается с того же места.",
    changes: [
      {
        type: "added",
        label: "Автовозврат",
        text: "Если трек (или предпрослушивание SoundCloud) был поставлен на паузу из-за убавления системной громкости до 0, то при повышении громкости хотя бы до 1 единицы воспроизведение автоматически продолжается с мягким фейдом (с защитой при отключении наушников)."
      },
      {
        type: "improved",
        label: "Точность",
        text: "Ручная пауза пользователем не сбивается при изменении громкости, а встроенный в плеер ползунок громкости (-100 .. +100) работает независимо без остановки трека."
      }
    ]
  },
  {
    version: "1.8.3",
    code: 183,
    date: "6 декабря 2026",
    tag: "Предыдущая сборка",
    tagType: "prev",
    title: "Автопауза при убавлении системной громкости до нуля",
    summary:
      "Добавлена автоматическая постановка на паузу при убавлении громкости медиапотока устройства до нуля (кнопками громкости телефона, системным ползунком или гарнитурой). Встроенный в плеер ползунок громкости (-100 .. +100) воспроизведение не останавливает.",
    changes: [
      {
        type: "added",
        label: "Звук",
        text: "При убавлении системной громкости Android (STREAM_MUSIC) с ненулевого уровня до нуля (в том числе в фоновом режиме и при выключенном экране) плеер автоматически ставит воспроизведение и предпрослушивание на паузу."
      },
      {
        type: "improved",
        label: "Громкость",
        text: "Встроенный ползунок громкости внутри самого плеера не затрагивается этим правилом и позволяет плавно убавлять звук без остановки трека."
      }
    ]
  },
  {
    version: "1.8.2",
    code: 182,
    date: "6 декабря 2026",
    tag: "Предыдущая сборка",
    tagType: "prev",
    title: "Идеальная центровка отверстия виниловой пластинки + обновлённый блок управления Плеера",
    summary:
      "Исправлено смещение центрального отверстия («яблока») виниловой пластинки на обложках с картинкой, а также сохранены все улучшения кнопок и нижней компоновки Плеера.",
    changes: [
      {
        type: "fix",
        label: "Винил",
        text: "Устранён горизонтальный сдвиг центрального отверстия виниловой пластинки из-за скрытой фоновой иконки ноты внутри flex-контейнера обложки. Шпиндель вынесен в отдельный геометрически отцентрированный слой ровно по оси вращения (50% / 50%) — пластинка крутится плавно и без биения на любых картинках."
      },
      {
        type: "design",
        label: "Управление",
        text: "Крупная круглая кнопка Play/Pause по центру, лаконичные иконки без кружков для переключения треков / громкости / эквалайзера, перемотка ±15с двойным треугольником и круглые кнопки повтора и перемешивания с кубиком в нижней части экрана."
      }
    ]
  },
  {
    version: "1.8.1",
    code: 181,
    date: "6 декабря 2026",
    tag: "Предыдущая сборка",
    tagType: "prev",
    title: "Минималистичные кнопки перемотки в Плеере, круглые режимы с кубиком и опускание интерфейса вниз",
    summary:
      "Обновлён дизайн элементов управления во вкладке «Плеер»: убраны кружки вокруг кнопок переключения треков, громкости и эквалайзера, перемотка ±15с выполнена двойным треугольником, кнопки закольцовывания и перемешивания сделаны компактными в кружке, а сам блок управления опущен вниз без сдвига обложки.",
    changes: [
      {
        type: "design",
        label: "Управление",
        text: "Сохранена крупная круглая кнопка Play/Pause по центру, при этом у кнопок следующего/предыдущего трека, громкости и эквалайзера убрана круглая подложка («шарик»), а быстрая перемотка ±15 секунд выполнена чистыми двойными треугольниками («◀◀» / «▶▶»)."
      },
      {
        type: "design",
        label: "Режимы",
        text: "Кнопки закольцовывания и перемешивания сделаны простыми круглыми иконками без текстовых плашек. При включении перемешивания вторая кнопка с кубиком встаёт ровно на место кнопки закольцовывания, а сама кнопка закольцовывания плавно сдвигается дальше влево."
      },
      {
        type: "improved",
        label: "Компоновка",
        text: "Интерфейс управления плеера (название, быстрые действия, ползунок времени и кнопки перемотки) опущен в нижнюю свободную часть экрана, при этом обложка трека остаётся на своём месте сверху."
      }
    ]
  },
  {
    version: "1.8.0",
    code: 180,
    date: "6 декабря 2026",
    tag: "Предыдущая сборка",
    tagType: "prev",
    title: "Эксклюзивная загрузка через SoundCloud, предпрослушивание 🎧 и умный поиск треков",
    summary:
      "Все сторонние каталоги убраны — скачивание треков переведено эксклюзивно на SoundCloud с точным ранжированием саундтреков (например, Scarlet Forest), живыми автоподсказками и мгновенным предпрослушиванием прямо перед загрузкой.",
    changes: [
      {
        type: "added",
        label: "SoundCloud",
        text: "Скачивание музыки переведено исключительно на официальные защищённые потоки SoundCloud (AAC/M4A 160 kbps и MP3) с автообновлением ключа сессии, проверкой TLS-домена SoundCloud и скачиванием обложек 500×500. Все остальные онлайн-платформы отключены."
      },
      {
        type: "added",
        label: "Предпросмотр",
        text: "Предварительное прослушивание треков (кнопка 🎧 и нажатие по обложке): слушайте композицию и перематывайте ползунок прямо во вкладке «Скачать» до сохранения в медиатеку. Основной плеер автоматически ставится на паузу на время предпросмотра."
      },
      {
        type: "improved",
        label: "Поиск",
        text: "Улучшенный поиск SoundCloud: живые автоподсказки при вводе, фильтрация 30-секундных Go+ превью и DRM-заглушек, умное ранжирование по точности совпадения и числу прослушиваний (треки вроде Toby Fox — Scarlet Forest находятся сразу на первом месте), а также поддержка вставки прямых ссылок soundcloud.com / on.soundcloud.com."
      }
    ]
  },
  {
    version: "1.7.0",
    code: 170,
    date: "6 декабря 2026",
    tag: "Предыдущая сборка",
    tagType: "prev",
    title: "Возврат фирменного интерфейса v1.4.0 с удобной компоновкой Плеера + переход тишины 1.5 сек между треками",
    summary:
      "Полностью возвращены фирменный стиль, иконки, градиентные кнопки и русские подписи версии 1.4.0 с аккуратной компоновкой вкладки Плеера за основу, а также добавлен мягкий переход тишины 1.5 секунды между треками.",
    changes: [
      {
        type: "design",
        label: "Дизайн",
        text: "Возвращён интерфейс Sonora v1.4.0: нижняя панель снова использует фирменные контурные иконки и подписи («Медиатека», «Плеер», «Скачать» по центру, «Плейлисты», «Настройки»), восстановлены вкладки «Все треки / Папки / Исполнители» внутри Медиатеки, фирменная шапка SONORA OFFLINE, градиентная полоса перемотки и акцентная круглая кнопка Play."
      },
      {
        type: "design",
        label: "Плеер",
        text: "Вкладка «Плеер» скомпонована по удобной схеме без замены родных иконок и названий кнопок: крупная обложка, название/исполнитель/плашка «Далее: …», строка быстрых действий слева и родных кнопок «Перемешать» / «Повтор всех» справа над перемоткой, однострочный ползунок времени и нижний ряд управления с быстрым вызовом громкости (-100..+100) и эквалайзера."
      },
      {
        type: "added",
        label: "Звук",
        text: "Плавный переход тишины 1.5 секунды между треками: после естественного окончания композиции плеер выдерживает спокойную паузу 1.5 с (с мягким микро-нарастанием старта без щелчка), чтобы песни не обрывались и не вступали резко. Длительность паузы можно также настроить в «Настройки → Звук» (Выкл / 0.5 с / 1.0 с / 1.5 с / 2.0 с / 3.0 с). При ручном переключении кнопками задержки нет."
      }
    ]
  },
  {
    version: "1.6.0",
    code: 160,
    date: "6 декабря 2026",
    tag: "Предыдущая сборка",
    tagType: "prev",
    title: "Безопасное скачивание треков из интернета в центральном разделе нижней панели",
    summary:
      "Добавлен отдельный центральный раздел скачивания музыки (ровно посередине нижней панели) с поиском по открытым музыкальным платформам, многоуровневой проверкой безопасности соединения и файлов, а также наглядной полоской прогресса скачивания.",
    changes: [
      {
        type: "added",
        label: "Новое",
        text: "Скачивание треков с крупных открытых платформ (Audius, HearThis.at, Internet Archive, ccMixter) и по прямой HTTPS-ссылке прямо внутри Sonora при подключении к интернету. Скачанные композиции с обложками сохраняются в память устройства (Music/Sonora Downloads) для полноценного офлайн-прослушивания."
      },
      {
        type: "added",
        label: "Защита",
        text: "Многоступенчатая проверка безопасности платформ и файлов: принудительный протокол HTTPS/TLS, блокировка локальных/частных адресов и опасных расширений (.apk, .exe, .js, .zip, .html), а также проверка бинарной сигнатуры первых байтов потока (ID3/MP3, FLAC, OGG, WAV, M4A) — не-аудиофайлы мгновенно блокируются."
      },
      {
        type: "added",
        label: "Прогресс",
        text: "Живая полоска прогресса скачивания в реальном времени: отображает этап проверки безопасности, проценты (0%–100%), скачанный и общий объём в МБ, текущую скорость (МБ/с), кнопку отмены «✕» и мгновенный запуск трека «▶» сразу после сохранения."
      },
      {
        type: "design",
        label: "Навигация",
        text: "Новый раздел «Скачать треки» размещён в отдельной центральной кнопке ровно посередине нижней навигационной панели (4-я иконка из 7: 3 слева — Скачивание по центру — 3 справа) с индикатором активных загрузок."
      }
    ]
  },
  {
    version: "1.5.0",
    code: 150,
    date: "6 декабря 2026",
    tag: "Предыдущая сборка",
    tagType: "prev",
    title: "Новый макет экрана Плеера и нижней панели + кадрирование обложек с галочкой ✓",
    summary:
      "Обновлён дизайн экрана Плеера и нижней навигации по эргономичному образцу, а система замены обложек переведена на файловое хранилище Android с интерактивным квадратным предпросмотром и кнопкой-галочкой ✓ для мгновенного подтверждения.",
    changes: [
      {
        type: "improved",
        label: "Исправлено",
        text: "Надёжная смена обложек с кнопкой-галочкой «✓»: после выбора любого фото из Галереи или Файлов сразу открывается окно квадратного кадрирования и предпросмотра с зелёной галочкой «✓» в правом верхнем углу. Подтверждённые обложки сохраняются в память приложения (без переполнения кэша даже на сотнях треков) и сразу обновляются в плеере, списках и шторке уведомлений."
      },
      {
        type: "design",
        label: "Дизайн",
        text: "Обновлённое расположение всех кнопок на экране Плеера: крупная квадратная обложка, центрированные название/исполнитель/очередь, строка быстрых иконок над перемоткой (♡ Избранное, ⓘ Обложка и теги, ≡+ В плейлист, [•••] Меню, 🔁/1→ Повтор, 🔀 Перемешивание), однострочная полоса прогресса с таймерами по бокам и нижний ряд (🔈 Громкость −100..+100, |◀, ▶, ▶|, ılı Эквалайзер)."
      },
      {
        type: "design",
        label: "Дизайн",
        text: "Компактная 6-иконочная нижняя панель с верхним индикатором активной вкладки (Треки/Очередь, круглый Плеер ▶, Папки 📁, Исполнители 👤, Плейлисты и Настройки) и поддержка 2×2 коллажей обложек у плейлистов."
      }
    ]
  },
  {
    version: "1.4.0",
    code: 140,
    date: "6 декабря 2026",
    tag: "Предыдущий релиз",
    tagType: "minor",
    title: "Менеджер очередей, отдельные вкладки разделов, новая сортировка и импорт в Настройках",
    summary:
      "Полностью переосмыслена навигация Медиатеки: добавлена верхняя плашка с историей и переключением запущенных очередей, выделены вкладки «Папки» и «Исполнители», обновлена двухсторонняя сортировка, а импорт файлов перенесён в Настройки.",
    changes: [
      {
        type: "new",
        label: "Новое",
        text: "Плашка очереди над строкой поиска и окно «Запущенные очереди»: по нажатию открывается список всех ранее запущенных очередей с возможностью мгновенно переключаться между ними (с сохранением трека, позиции и перемешивания), просматривать их треки и удалять ненужные очереди."
      },
      {
        type: "design",
        label: "Дизайн",
        text: "Чистое разделение вкладок Медиатеки: выделены отдельные вкладки «Все треки», «📁 Папки» и «👤 Исполнители»; дублирующие чипсы «Избранное» и «Часто прослушиваемые» убраны из полоски Медиатеки (доступны в Плейлистах); внутри раздела очереди убрана лишняя плашка перемешивания и сортировки."
      },
      {
        type: "improved",
        label: "Улучшено",
        text: "Новая двухсторонняя сортировка в одно касание: «А–Я / Я–А», «Дата создания (↑ снизу вверх / ↓ сверху вниз)» и «Длительность (↑ / ↓)»."
      },
      {
        type: "design",
        label: "Дизайн",
        text: "Кнопки «Сканировать», «Файлы» и «Папка» перенесены с главного экрана в отдельную вкладку «Настройки → Файлы»."
      }
    ]
  },
  {
    version: "1.3.1",
    code: 131,
    date: "6 декабря 2026",
    tag: "Релиз",
    tagType: "beta",
    title: "Гарантированная сборка нового случайного порядка очереди и мгновенная синхронизация",
    summary:
      "Исправлена синхронизация перемешанной очереди с фоновым Android-сервисом и кэшем WebView: теперь каждое перемешивание гарантированно собирает новый случайный порядок треков и сразу воспроизводит его.",
    changes: [
      {
        type: "fixed",
        label: "Исправлено",
        text: "Полностью исправлено перемешивание на Android (в том числе на больших папках в 400+ треков и с пользовательскими обложками): новая случайная очередь мгновенно передаётся в нативный MusicService по ID треков (reorderQueueByIds) и не кэширует старые скрипты при обновлении APK."
      },
      {
        type: "improved",
        label: "Улучшено",
        text: "Каждое включение «Перемешать» (а также кнопка «🎲 Заново» рядом с зажатой кнопкой и запуск любого трека при зажатом перемешивании) криптографически собирает гарантированно новый случайный порядок треков, исключая повторение предыдущей комбинации."
      },
      {
        type: "new",
        label: "Новое",
        text: "На экране Плеера добавлена интерактивная строка «Далее: ...», наглядно показывающая следующий случайный или обычный трек в очереди (по нажатию открывает очередь)."
      }
    ]
  },
  {
    version: "1.3.0",
    code: 130,
    date: "6 декабря 2026",
    tag: "Релиз",
    tagType: "beta",
    title: "Зажимаемое перемешивание с возвратом очереди и статистика в «Часто прослушиваемых»",
    summary:
      "Кнопка перемешивания теперь работает как фиксируемый переключатель с сохранением исходного порядка очереди, а в разделе «Часто прослушиваемые» появилось точное время и количество прослушиваний каждого трека.",
    changes: [
      {
        type: "improved",
        label: "Улучшено",
        text: "Зажимаемая кнопка «Перемешать»: первое нажатие фиксирует кнопку в зажатом состоянии и собирает новую случайную очередь (текущий трек — №1), а повторное нажатие отжимает кнопку и возвращает очередь в точный исходный порядок до перемешивания без прерывания музыки."
      },
      {
        type: "new",
        label: "Новое",
        text: "Подробная статистика в «Часто прослушиваемых»: у каждого трека отображается длительность, точное время, сколько его слушали (ч / мин / сек, в том числе в фоне с выключенным экраном), и сколько раз его включали."
      },
      {
        type: "new",
        label: "Новое",
        text: "Быстрый доступ к «Часто прослушиваемым» добавлен также в чипсы Медиатеки с переключением сортировки по времени прослушивания или по числу запусков."
      }
    ]
  },
  {
    version: "1.2.0",
    code: 120,
    date: "6 декабря 2026",
    tag: "Релиз",
    tagType: "beta",
    title: "Умный ползунок громкости (-100 / 0..100 / +100), анти-дубликаты и перемешивание",
    summary:
      "Добавлено тонкое управление громкостью для тихого ночного прослушивания и усиления, устранено дублирование папок при сканировании, улучшено сохранение обложки и сборка новой очереди при перемешивании.",
    changes: [
      {
        type: "audio",
        label: "Звук",
        text: "Добавлен расширенный ползунок громкости под кнопками повтора и перемешивания: стандартная шкала 0–100, минусовой ночной диапазон от -0 до -100 (плавное затихание ниже минимального деления громкости телефона) и плюсовое усиление до +100 (LoudnessEnhancer)."
      },
      {
        type: "fixed",
        label: "Исправлено",
        text: "Полностью устранено удвоение треков (например, 400 → 800) при одновременном использовании «Сканировать» (MediaStore) и добавления «Папки» (SAF), а также добавлена автоматическая очистка уже появившихся дубликатов при запуске."
      },
      {
        type: "fixed",
        label: "Исправлено",
        text: "В окне редактирования и выбора обложки закреплена заметная кнопка «✓ Сохранить» в шапке и нижней панели окна, а также быстрое сохранение сразу после выбора картинки."
      },
      {
        type: "improved",
        label: "Улучшено",
        text: "Новое поведение кнопки «Перемешать»: при каждом нажатии собирается новая случайная очередь, где текущий играющий трек гарантированно становится первым (№1), а все остальные выстраиваются после него."
      }
    ]
  },
  {
    version: "1.1.0",
    code: 110,
    date: "6 декабря 2026",
    tag: "Релиз",
    tagType: "beta",
    title: "Обложки треков, мультивыбор, очередь папок и центрированное меню",
    summary:
      "Большое обновление удобства медиатеки, работы с папками и очередью, группового редактирования/удаления треков и шторки уведомлений Android.",
    changes: [
      {
        type: "new",
        label: "Новое",
        text: "Полноценное отображение встроенных и пользовательских обложек треков (ID3/FLAC/MediaStore) в плеере, списках, модальном окне и шторке Android, а также возможность задать свою обложку."
      },
      {
        type: "new",
        label: "Новое",
        text: "Режим выделения одного или нескольких треков (кнопка «Выбрать» или долгое нажатие): групповое редактирование тегов/обложки, перемещение, добавление в плейлисты и удаление."
      },
      {
        type: "new",
        label: "Новое",
        text: "Функция удаления треков — как только из медиатеки плеера, так и полное удаление аудиофайлов с памяти устройства Android."
      },
      {
        type: "new",
        label: "Новое",
        text: "Умная очередь папки в Медиатеке: при нажатии на трек внутри папки открывается очередь всех треков этой папки с поиском, сортировкой по дате создания (в обычном ↑ и обратном ↓ порядке) и удалением из очереди без удаления из самой папки."
      },
      {
        type: "new",
        label: "Новое",
        text: "Перемещение одного или нескольких треков в другие папки через системный проводник Android (SAF)."
      },
      {
        type: "improved",
        label: "Улучшено",
        text: "Кнопка «✕» (крестик) в шторке уведомлений Android теперь мгновенно останавливает музыку, убирает уведомление и полностью закрывает приложение."
      },
      {
        type: "design",
        label: "Дизайн",
        text: "Обновлена навигация и чистота интерфейса: вкладка «Медиатека» перенесена влево на первое место, «Плеер» — на второе; звуковые настройки перенесены с экрана плеера в раздел «Настройки»."
      },
      {
        type: "design",
        label: "Дизайн",
        text: "Убраны сердечки со строк треков в Медиатеке; меню трека («⋮») теперь открывается аккуратным окном по центру экрана с кнопкой «Избранное ♥» в верхнем углу."
      }
    ]
  },
  {
    version: "1.0.0",
    code: 100,
    date: "5 декабря 2026",
    tag: "Релиз",
    tagType: "beta",
    title: "Первый полноценный релиз Sonora APK",
    summary:
      "Стабильная сборка офлайн-плеера для Android (API 26–34) с фоновым воспроизведением, глубокой кастомизацией тем, настраиваемой перемоткой ±15 сек и журналом изменений.",
    changes: [
      {
        type: "new",
        label: "Новое",
        text: "Фоновая служба Android (Foreground Media Service) — музыка продолжает играть при выключенном экране и сворачивании приложения."
      },
      {
        type: "new",
        label: "Новое",
        text: "Управление на экране блокировки и в шторке уведомлений Android (MediaSession + обложка трека + ползунок прогресса)."
      },
      {
        type: "new",
        label: "Новое",
        text: "Переключаемые кнопки быстрой перемотки на ±15 секунд (с возможностью выбора шага 5 / 10 / 15 / 30 сек в настройках)."
      },
      {
        type: "design",
        label: "Дизайн",
        text: "Система кастомизации: 8 фирменных тем (включая чистый AMOLED и светлые темы), выбор любого акцентного цвета, стиль обложки «Винил» с вращением и настройка скруглений."
      },
      {
        type: "audio",
        label: "Звук",
        text: "5-полосный эквалайзер с пресетами (Глубокий бас, Рок, Поп, Вокал, Джаз, Электроника) и усилением низких частот (Bass Boost)."
      },
      {
        type: "new",
        label: "Новое",
        text: "Таймер сна (от 5 до 60 минут или «До конца текущего трека»), регулятор скорости (0.5x–2.0x), повтор отрезка A–B и заметки/текст песни для каждого трека."
      }
    ]
  },
  {
    version: "0.9.0-beta",
    code: 90,
    date: "28 ноября 2026",
    tag: "Бета",
    tagType: "beta",
    title: "Кастомизация, плейлисты и обработка звука",
    summary:
      "Добавлены пользовательские плейлисты, избранное, визуализатор спектра и расширенные настройки интерфейса.",
    changes: [
      {
        type: "new",
        label: "Новое",
        text: "Создание собственных офлайн-плейлистов, добавление треков в «Избранное ♥» и управление очередью воспроизведения."
      },
      {
        type: "design",
        label: "Дизайн",
        text: "Добавлены живой аудио-визуализатор на экране плеера, режим компактного списка треков и плавный мини-плеер."
      },
      {
        type: "improved",
        label: "Улучшено",
        text: "Умное поведение кнопки «Предыдущий трек»: возврат в начало трека, если прошло более 3.5 секунд, или переход к предыдущему."
      },
      {
        type: "fixed",
        label: "Исправлено",
        text: "Автоматическая пауза при отключении проводных или Bluetooth-наушников."
      }
    ]
  },
  {
    version: "0.5.0-alpha",
    code: 50,
    date: "15 ноября 2026",
    tag: "Альфа",
    tagType: "alpha",
    title: "Базовое ядро офлайн-плеера",
    summary:
      "Первая прототип-версия сканера локальной музыки и базового транспортного управления.",
    changes: [
      {
        type: "new",
        label: "Новое",
        text: "Локальное сканирование аудиофайлов устройства через Android MediaStore (MP3, FLAC, WAV, M4A, OGG, AAC, OPUS)."
      },
      {
        type: "new",
        label: "Новое",
        text: "Импорт отдельных аудиофайлов и целых папок через системный проводник Android (SAF) с сохранением офлайн-доступа."
      }
    ]
  }
];

window.SONORA_REAL_BUILD_COUNT = window.SONORA_CHANGELOG.length;
window.SONORA_STARTER_TRACKS = [];
