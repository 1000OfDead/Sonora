/**
 * Sonora Offline Music Player — Multi-Language Localization Engine (i18n)
 * Currently supported languages: Русский ('ru') and English ('en').
 * Designed for zero-reload instant language switching while preserving user track/lyric data untouched.
 */
(function () {
  "use strict";

  const SUPPORTED_LANGUAGES = [
    { code: "ru", badge: "RU", label: "Русский", sub: "Основной язык" },
    { code: "en", badge: "EN", label: "English", sub: "Interface language" }
  ];

  // Protected selectors whose inner text represents user music metadata or song lyrics
  // (system fallback placeholders like "Нет активного трека" or "Неизвестный исполнитель" ARE still translated via exact match).
  const LYRIC_TEXT_PROTECT_SELECTOR =
    "#np-lyrics-scroll .np-lyr-line, #textarea-lyrics, .lyr-cand-preview, .lyr-cand-name";

  const EXACT_EN = {
    // App & Navigation
    "Sonora — Офлайн Плеер": "Sonora — Offline Player",
    "SONORA OFFLINE": "SONORA OFFLINE",
    "ОФЛАЙН": "OFFLINE",
    "Медиатека": "Library",
    "Плеер": "Player",
    "Скачать": "Download",
    "Плейлисты": "Playlists",
    "Настройки": "Settings",
    "Темы": "Themes",
    "Файлы": "Files",
    "Звук": "Audio",
    "Версии": "Versions",

    // Language Card
    "Язык интерфейса": "App Language",
    "Выберите язык меню, настроек и подсказок плеера": "Choose the language for menus, settings, and hints",
    "Выберите язык меню, настроек, уведомлений и виджета Sonora": "Choose the language for menus, settings, notifications, and the Sonora widget",
    "Сборка ": "Build ",
    ": выбор языка интерфейса (": ": app language switcher (",
    ") в Настройках, инерционное вращение Винила/CD с перемоткой в обе стороны, призма CD, база LrcAPI и плавное Караоке!": ") in Settings, inertial Vinyl/CD spin with bidirectional seeking, CD prism sheen, LrcAPI lyrics & smooth Karaoke!",
    "Язык интерфейса: Русский": "Язык интерфейса: Русский",
    "Язык изменён на English": "App language set to English",

    // Library & Filters & Sorting
    "Все": "All",
    "Все треки": "All Tracks",
    "Если прошло > 3.5 сек — перемотка в начало трека": "If > 3.5s elapsed — rewind to start of track",
    "Предыдущий релиз": "Previous release",
    "Релиз": "Release",
    "Бета": "Beta",
    "Альфа": "Alpha",
    "• Виджет плеера на рабочий стол Android": "• Home-screen player widget for Android",
    "• Плавный кроссфейд (перетекание) между треками": "• Smooth crossfade between tracks",
    "• Синхронизированные LRC-субтитры текста песни": "• Synchronized LRC song lyrics",
    "Папки": "Folders",
    "Исполнители": "Artists",
    "Избранное": "Favorites",
    "Очередь": "Queue",
    "Часто прослушиваемые": "Most Played",
    "Выбрать": "Select",
    "Выбрать все": "Select All",
    "Готово": "Done",
    "Отмена": "Cancel",
    "Закрыть": "Close",
    "Сохранить": "Save",
    "Сохранить (✓)": "Save (✓)",
    "Удалить": "Delete",
    "Удалить выбранные": "Delete selected",
    "Скрыть": "Hide",
    "ОК": "OK",
    "В папку": "To Folder",
    "Обложка/Теги": "Cover/Tags",
    "Плейлист": "Playlist",
    "Поиск треков, папок, исполнителей...": "Search tracks, folders, artists...",
    "А–Я ↑": "A–Z ↑",
    "Я–А ↓": "Z–A ↓",
    "А–Я": "A–Z",
    "Дата создания": "Date Added",
    "Дата создания ↑": "Date Added ↑",
    "Дата создания ↓": "Date Added ↓",
    "Дата ↑": "Date ↑",
    "Дата ↓": "Date ↓",
    "Длительность": "Duration",
    "Длительность ↑": "Duration ↑",
    "Длительность ↓": "Duration ↓",
    "Длит. ↑": "Time ↑",
    "Длит. ↓": "Time ↓",
    "Сортировка: Дата создания ↑": "Sort: Date Added ↑",
    "Сортировка: Дата создания ↓": "Sort: Date Added ↓",
    "Сортировка: Длительность ↑": "Sort: Duration ↑",
    "Сортировка: Длительность ↓": "Sort: Duration ↓",
    "Сортировка: Алфавит А–Я ↑": "Sort: Alphabetical A–Z ↑",
    "Сортировка: Алфавит Я–А ↓": "Sort: Alphabetical Z–A ↓",
    "Недавно": "Recent",
    "Треки": "Tracks",
    "Треки не найдены": "No tracks found",
    "Аудиофайлы не найдены": "No audio files found",
    "Папки не найдены": "No folders found",
    "Исполнители не найдены": "No artists found",
    "В этой папке нет треков": "No tracks in this folder",
    "В медиатеке пока нет папок": "No folders in library yet",
    "Добавить музыку и папки можно в разделе «Настройки → Файлы»": "Import music and folders in Settings → Files",
    "Сканирование и добавление папок находятся в «Настройки → Файлы»": "Device scanning and folder import are in Settings → Files",
    "Разрешите доступ к аудио или выберите файлы вручную": "Grant audio permission or pick files manually",
    "Выберите любой трек для запуска очереди": "Tap any track to start a queue",
    "Очередь: Все треки": "Queue: All Tracks",
    "Очередь: 1 трек": "Queue: 1 track",
    "Очередь пуста": "Queue is empty",
    "Текущая очередь": "Current Queue",
    "Нет активной очереди": "No active queue",
    "Нет запущенных очередей": "No active queues",
    "Нажмите для выбора очереди": "Tap to switch queue",
    "Открыть список запущенных очередей": "Open active queues list",
    "Показать треки текущей очереди": "Show tracks in current queue",
    "Выделить треки или папки": "Select tracks or folders",
    "Выделить несколько треков": "Select multiple tracks",
    "Переместить в другую папку": "Move to another folder",
    "Переместить в другую папку...": "Move to another folder...",
    "Общее редактирование и обложка": "Batch edit tags & cover",
    "В плейлист или очередь": "Add to playlist or queue",
    "Включить следующим в очереди": "Play next in queue",
    "☰ В конец текущей очереди": "☰ Add to end of queue",
    "Убрать из очереди (оставить в папке)": "Remove from queue (keep file)",
    "Убрано из очереди (файл остался в папке)": "Removed from queue (file kept)",
    "Отметьте хотя бы один трек": "Select at least one track",
    "Отметьте хотя бы одну папку": "Select at least one folder",
    "Новая папка": "New Folder",
    "Название новой папки...": "New folder name...",
    "Выберите папку медиатеки или укажите новую:": "Pick a library folder or create a new one:",
    "На Android открывается системный проводник папок. В превью выберите или создайте папку:": "On Android, the system folder picker opens. In preview, pick or create a folder:",
    "Локальные файлы": "Local Files",
    "Музыка": "Music",
    "Офлайн": "Offline",
    "Офлайн медиатека": "Offline Library",
    "Скачанные треки": "Downloaded Tracks",
    "Из видео": "From Video",
    "Аудио из видео": "Video Audio",
    "Открытый файл": "Opened File",
    "Неизвестный исполнитель": "Unknown Artist",
    "Неизвестный": "Unknown",
    "Неизвестный трек": "Unknown Track",
    "Трек": "Track",

    // Player & Controls & Tooltips
    "Нет активного трека": "No active track",
    "Выберите музыку во вкладке «Медиатека»": "Choose music in the Library tab",
    "Далее: —": "Up next: —",
    "Нажмите, чтобы открыть текущую очередь": "Tap to open current queue",
    "Долгое нажатие — быстрая смена обложки": "Long press — quick cover change",
    "Опции трека": "Track options",
    "В избранное": "Add to Favorites",
    "Добавить в избранное": "Add to Favorites",
    "Убрать из избранного": "Remove from Favorites",
    "Добавлено в Избранное": "Added to Favorites",
    "Убрано из Избранного": "Removed from Favorites",
    "Редактировать трек и обложку": "Edit tags & cover",
    "Теги и обложка": "Tags & Cover",
    "Обложка и теги": "Cover & Tags",
    "Настройки трека": "Track Settings",
    "Название, теги и обложка...": "Title, tags & cover...",
    "Сменить обложку...": "Change cover...",
    "Добавить в плейлист": "Add to Playlist",
    "Добавить в плейлист...": "Add to playlist...",
    "В плейлист": "To Playlist",
    "＋ В плейлист": "＋ To Playlist",
    "Текст песни": "Lyrics",
    "Показать текст песни (караоке)": "Show synced lyrics (karaoke)",
    "Показать синхронный текст (караоке)": "Show synced lyrics (karaoke)",
    "Вернуть обложку трека": "Back to cover art",
    "Найти или добавить текст песни": "Find or add song lyrics",
    "Текст песни и синхронизация...": "Lyrics & sync studio...",
    "Синхронный текст песни": "Synced song lyrics",
    "Режим повтора": "Repeat mode",
    "Повтор": "Repeat",
    "Повтор всех": "Repeat All",
    "Повтор одного": "Repeat One",
    "Повтор трека": "Repeat Track",
    "Повтор 1": "Repeat 1",
    "Без повтора": "Repeat Off",
    "Перемешать": "Shuffle",
    "Перемешать очередь": "Shuffle queue",
    "Перемешать заново": "Reshuffle",
    "Собрать новый случайный порядок очереди": "Generate a fresh random queue order",
    "Перемешать очередь (повторное нажатие вернёт исходный порядок)": "Shuffle queue (tap again to restore original order)",
    "Перемешано — нажмите, чтобы вернуть исходный порядок": "Shuffled — tap to restore original order",
    " • Перемешано": " • Shuffled",
    "↩ Возвращена исходная очередь до перемешивания": "↩ Restored original queue order",
    "🎲 Собран новый случайный порядок": "🎲 Reshuffled queue order",
    "В очереди недостаточно треков для перемешивания": "Not enough tracks in queue to shuffle",
    "Нажмите, чтобы переключить оставшееся время": "Tap to toggle remaining time",
    "Предыдущий": "Previous",
    "Предыдущий трек": "Previous track",
    "Следующий": "Next",
    "Следующий трек": "Next track",
    "Старт / Пауза": "Play / Pause",
    "Пауза/Старт": "Play/Pause",
    "Воспроизвести": "Play",
    "Пауза": "Pause",
    "Продолжить": "Resume",
    "Остановить": "Stop",
    "Остановить воспроизведение": "Stop playback",
    "Остановлено": "Stopped",
    "Воспроизведение остановлено": "Playback stopped",
    "Нажмите Play для воспроизведения": "Tap Play to start listening",
    "Назад на 15 секунд": "Back 15 seconds",
    "Вперёд на 15 секунд": "Forward 15 seconds",
    "Громкость": "Volume",
    "Громкость (-100 .. +100)": "Volume (-100 .. +100)",
    "Громкость от -100 до +100": "Volume from -100 to +100",
    "Тише": "Quieter",
    "Громче": "Louder",
    "-100 (Без звука)": "-100 (Muted)",
    "-0 / 0 (Мин.)": "-0 / 0 (Min)",
    "🔇 Громкость 0 — пауза": "🔇 Volume 0 — paused",
    "🔇 Громкость 0 — предпрослушивание на паузе": "🔇 Volume 0 — preview paused",
    "🔊 Воспроизведение продолжено": "🔊 Playback resumed",
    "🔊 Предпрослушивание продолжено": "🔊 Preview resumed",
    "Эквалайзер": "Equalizer",
    "Эквалайзер и скорость": "Equalizer & Speed",
    "Показать интерфейс": "Show controls",
    "Скрыть интерфейс": "Hide controls",
    "Интерфейс показан": "Controls visible",
    "Повтор отрезка A–B": "A–B Loop",
    "Точка A": "Point A",
    "Точка B": "Point B",
    "Не задан": "Not set",
    "Конец трека": "Track end",
    "Точка B должна быть позже точки A": "Point B must be after Point A",
    "Сбросить": "Reset",
    "✕ Выключить приложение": "✕ Quit Sonora",
    "Мультиязычность": "Multi-Language",
    "⬇ Скачать Sonora-v1.9.28.apk": "⬇ Download Sonora-v1.9.28.apk",
    "⬇ Скачать Sonora-v1.9.29.apk": "⬇ Download Sonora-v1.9.29.apk",
    "⬇ Скачать Sonora-v1.9.30.apk": "⬇ Download Sonora-v1.9.30.apk",
    "⬇ Скачать Sonora-v1.9.31.apk": "⬇ Download Sonora-v1.9.31.apk",
    "⬇ Скачать Sonora-v1.9.32.apk": "⬇ Download Sonora-v1.9.32.apk",
    "Локально ✂": "Local ✂",
    "Локально ✂️": "Local ✂️",
    "Офлайн": "Offline",
    "Все 5 баз": "All 5 Sources",
    "Аудио из видео": "Audio from video",
    "Из видео": "From Video",
    "🟢 Spotify": "🟢 Spotify",
    "✓ Spotify": "✓ Spotify",
    "https://open.spotify.com/... или music.yandex.ru / YT Music": "https://open.spotify.com/... or music.yandex.ru / YT Music",
    "https://open.spotify.com/track/... или плейлист / альбом Spotify": "https://open.spotify.com/track/... or Spotify playlist / album",
    "Импорт": "Import",
    "Сортировка:": "Sort:",
    "Выбор сортировки": "Sort Order",
    "Выбрать сортировку": "Choose sort order",
    "Перейти в Настройки → Файлы к сканированию и импорту": "Go to Settings → Files (Scan & Import)",
    "По алфавиту (А → Я)": "Alphabetical (A → Z)",
    "Названия треков, папок и исполнителей от А до Я": "Track, folder, and artist names from A to Z",
    "По алфавиту (Я → А)": "Alphabetical (Z → A)",
    "Названия в обратном алфавитном порядке": "Names in reverse alphabetical order",
    "Дата создания ↓ (сначала новые)": "Date Added ↓ (Newest first)",
    "Недавно скачанные и добавленные треки сверху": "Recently downloaded and imported tracks on top",
    "Дата создания ↑ (сначала старые)": "Date Added ↑ (Oldest first)",
    "Давно добавленные треки сверху": "Earlier imported tracks on top",
    "Длительность ↓ (сначала длинные)": "Duration ↓ (Longest first)",
    "От самых продолжительных треков к коротким": "From longest tracks to shortest",
    "Длительность ↑ (сначала короткие)": "Duration ↑ (Shortest first)",
    "От коротких треков к самым длинным": "From shortest tracks to longest",
    "А–Я ↑": "A–Z ↑",
    "Я–А ↓": "Z–A ↓",
    "Дата создания ↓": "Date Added ↓",
    "Дата создания ↑": "Date Added ↑",
    "Длительность ↓": "Duration ↓",
    "Длительность ↑": "Duration ↑",
    "Доступ к музыке отключён": "Music Access Disabled",
    "Система Android заблокировала повторный запрос доступа к аудиофайлам. Откройте настройки разрешений Sonora и включите пункт": "Android blocked repeated audio permission prompts. Open Sonora's permission settings and enable",
    "«Музыка и аудио»": "'Music and audio'",
    "(или «Память»), после возврата сканирование запустится автоматически.": "(or 'Storage'); scanning will start automatically when you return.",
    "⚙️ Открыть настройки разрешений": "⚙️ Open Permission Settings",
    "📁 Выбрать папку с треками вручную": "📁 Choose Music Folder Manually",
    "Аудиофайлы не найдены — попробуйте «Выбрать папку с треками»": "No audio files found — try 'Choose Music Folder'",
    "▲ Свернуть список": "▲ Collapse list",
    "🛡 Открыть": "🛡 Open",
    "⚙ Токен ЯМ": "⚙ YM Token",
    "Яндекс Музыка: Умный мост (без входа)": "Yandex Music: Smart Bridge (no login)",
    "Яндекс Музыка (Гибридный режим)": "Yandex Music (Hybrid Mode)",
    "🟡 Умный мост (без входа)": "🟡 Smart Bridge (no login)",
    "⚙ Настроить токен Яндекс Музыки": "⚙ Configure Yandex Music Token",
    "⚙ Настроить OAuth-токен Яндекс Музыки": "⚙ Configure Yandex Music OAuth Token",
    "🔍 Разбираем ссылку (трек, альбом или плейлист)...": "🔍 Inspecting link (track, album, or playlist)...",
    "⛔ Не удалось открыть ссылку": "⛔ Could not open link",
    "✕ Недоступно": "✕ Unavailable",
    "Собрать скачанные треки в плейлист Sonora": "Assemble downloaded tracks into a Sonora playlist",
    "Название плейлиста в Медиатеке": "Playlist name in Library",
    "Выбрать все": "Select all",
    "Снять выбор": "Clear",
    "✓ Скачан": "✓ Saved",
    "Плейлист": "Playlist",
    "плейлист": "playlist",
    "альбом": "album",
    "Умный мост": "Smart Bridge",
    "▶ Открыть плейлист": "▶ Open Playlist",
    "Скрыть": "Dismiss",
    "Остановить пакет": "Stop batch",
    "Пакетная загрузка остановлена": "Batch download stopped",
    "Выберите хотя бы один трек": "Select at least one track",
    "✓ Все выбранные треки уже скачаны": "✓ All selected tracks are already saved",
    "https://music.yandex.ru/... или плейлист YT Music / SoundCloud": "https://music.yandex.ru/... or YT Music / SoundCloud playlist",

    // Karaoke & Lyrics Studio & Stationary Tap-Sync
    "● LRC": "● LRC",
    "● LRC синхрон": "● LRC Sync",
    "⏱ LRC синхрон": "⏱ LRC Sync",
    "✦ Авто-ритм": "✦ Auto-Beat",
    "≡ Текст": "≡ Plain",
    "📄 Текст (авто-синхрон)": "📄 Text (auto-sync)",
    "Нет текста": "No Lyrics",
    "−0.5с": "−0.5s",
    "+0.5с": "+0.5s",
    "0.0с": "0.0s",
    "Синхр. ⋯": "Sync ⋯",
    "Сдвинуть текст раньше (-0.5 сек)": "Shift lyrics earlier (-0.5s)",
    "Сдвинуть текст позже (+0.5 сек)": "Shift lyrics later (+0.5s)",
    "Нажмите, чтобы сбросить сдвиг в 0.0с": "Tap to reset offset to 0.0s",
    "Сдвиг текста сброшен (0.0с)": "Lyrics offset reset (0.0s)",
    "Найти текст онлайн, подогнать по длине или настучать тайминги": "Search lyrics online, fit to length, or tap-sync",
    "Текст песни ещё не добавлен": "No lyrics added yet",
    "Найдите готовый синхронный LRC онлайн (5 баз) или вставьте свой текст — Sonora разложит его по слогам и тактам песни.": "Search ready-made synced LRC across 5 databases or paste plain lyrics — Sonora will phrase them by syllables and bars.",
    "🌐 Найти текст онлайн": "🌐 Search Lyrics Online",
    "✎ Вставить / синхрон.": "✎ Paste / Sync",
    "Текст песни и караоке": "Song Lyrics & Karaoke",
    "✦ Поиск": "✦ Search",
    "◉ Синхрон.": "◉ Sync",
    "✎ Текст / LRC": "✎ Text / LRC",
    "Исполнитель — Название трека...": "Artist — Track Title...",
    "Найти": "Search",
    "⏳ Ищем синхронные LRC и тексты песен...": "⏳ Searching synced LRC & song lyrics...",
    "Ничего не найдено — попробуйте упростить запрос (только название или исполнитель).": "Nothing found — try simplifying the query (title or artist only).",
    "Ошибка соединения при поиске текста": "Connection error while searching lyrics",
    "Нет подключения к интернету для поиска текстов": "No internet connection for lyrics search",
    "Превышено время ожидания поиска текста": "Lyrics search timed out",
    "Не удалось выполнить поиск текста": "Could not search lyrics",
    " ✓ длина": " ✓ exact",
    "✓ Применить": "✓ Apply",
    "Сначала добавьте текст песни": "Add song lyrics first",
    "🌐 Перейти к поиску": "🌐 Go to Search",
    "✎ Вставить текст": "✎ Paste Lyrics",
    "Режим показа в Караоке": "Karaoke Display Mode",
    "Выберите, как прокручивать строки во время воспроизведения:": "Choose how lines advance during playback:",
    "● Точный LRC": "● Exact LRC",
    "≡ Статичный текст": "≡ Static Text",
    "Адаптирует [мм:сс] таймкоды под длительность вашего файла либо сдвигает весь текст.": "Fits [mm:ss] timestamps to your audio duration or shifts overall timing.",
    "Раскладывает строки по слогам, знакам препинания и паузам между куплетами. Нажмите «◉ Вход вокала» в момент начала пения для идеального попадания!": "Distributes lines by syllables, punctuation, and verse pauses. Tap “◉ Vocal Entry” right when singing starts for spot-on sync!",
    "✦ Создать [мм:сс] по слогам": "✦ Generate [mm:ss] by Syllables",
    "◉ Вход вокала (сейчас)": "◉ Vocal Entry (now)",
    "Отметить текущую секунду плеера как момент вступления вокала": "Mark current playback position as the moment vocals start",
    "Сдвиг тайминга:": "Timing offset:",
    "◉ Ручная разметка «Тайм-тап» под музыку": "◉ Manual Tap-Sync to Music",
    "Неподвижное окно без скачков интерфейса: строки плавно сменяются прямо перед глазами, пока вы нажимаете кнопку в ритм.": "Stationary zero-jump teleprompter: lines update smoothly in place while you tap the button to the beat.",
    "▶ Начать разметку под музыку": "▶ Start Live Tap-Sync",
    "◉ Живая разметка «Тайм-тап»": "◉ Live Tap-Sync Studio",
    "Слушайте песню и нажимайте кнопку в начале строки": "Listen and tap the button as each line begins",
    "Последняя строка песни": "Final line of the song",
    "✓ Все строки размечены!": "✓ All lines stamped!",
    "Нажмите зелёную кнопку ниже для сохранения": "Tap the green button below to save",
    "● Отметить начало строки": "● Stamp Line Start",
    "✓ Сохранить размеченный LRC": "✓ Save Synced LRC",
    "▶❚❚ Пауза": "▶❚❚ Pause",
    "« −3с": "« −3s",
    "↩ Назад": "↩ Undo",
    "✓ Готово": "✓ Finish",
    "✓ Живая синхронизация сохранена!": "✓ Live tap-sync saved!",
    "В тексте нет строк для разметки": "No lyric lines available to sync",
    "📂 Импорт .lrc / .txt": "📂 Import .lrc / .txt",
    "🧹 Убрать [мм:сс]": "🧹 Strip [mm:ss]",
    "🗑 Удалить": "🗑 Clear",
    "✓ Сохранить текст песни": "✓ Save Song Lyrics",
    "Вставьте обычный текст песни или строки с таймкодами [00:12.50]... Обычный текст автоматически синхронизируется с длиной трека!": "Paste plain lyrics or [00:12.50] synced LRC lines... Plain text automatically syncs to your track!",
    "Текст очищен": "Lyrics cleared",
    "Текст песни удалён": "Song lyrics removed",
    "✓ LRC-текст сохранён": "✓ LRC lyrics saved",
    "Тайм-тап": "Tap-Sync",
    "Авто-ритм": "Auto-Beat",
    "Теги файла": "File Tags",
    "Онлайн": "Online",
    "📝 Найти тексты для треков": "📝 Find Lyrics for Tracks",
    "У всех ваших треков уже есть тексты!": "All your tracks already have lyrics!",
    "Подходящие тексты в базах не найдены": "No matching lyrics found in databases",

    // Downloads & Video-to-Audio
    "Скачать музыку": "Download Music",
    "Мультипоиск по 5 источникам • Предпрослушивание + Защита": "5-source search • Instant Preview + Stream Guard",
    "🌐 Онлайн-поиск": "🌐 Online Search",
    "🎬 Из видео": "🎬 From Video",
    "🌐 Все": "🌐 All",
    "🔗 По ссылке": "🔗 Direct URL",
    "🔥 Популярное": "🔥 Trending",
    "Поиск по 5 базам (YT Music, Deltarune OST, Toby Fox, хиты)...": "Search 5 sources (YT Music, Deltarune OST, Toby Fox, hits)...",
    "https://music.youtube.com/watch?v=... или Bandcamp": "https://music.youtube.com/watch?v=... or Bandcamp",
    "🛡 Проверить": "🛡 Verify",
    "🛡 Проверка...": "🛡 Verifying...",
    "🛡 Проверка безопасности платформы и сигнатуры...": "🛡 Checking platform safety & audio signature...",
    "🔍 Проверка HTTPS/TLS-сертификата и бинарной сигнатуры аудио...": "🔍 Checking HTTPS/TLS certificate & binary audio header...",
    "Защищённый аудиопоток подтверждён": "Verified safe audio stream",
    "⛔ Ссылка отклонена фильтром безопасности": "⛔ URL rejected by security filter",
    "Не удалось подтвердить безопасный аудиопоток по этой ссылке": "Could not verify a safe audio stream at this URL",
    "Сбой проверки ссылки": "URL verification failed",
    "✕ Не HTTPS": "✕ Not HTTPS",
    "✕ Поток недоступен": "✕ Stream unavailable",
    "Вставьте HTTPS-ссылку (YT Music, Bandcamp, Archive.org, Hitmotop, SoundCloud или .mp3/.flac/.m4a)": "Paste an HTTPS link (YT Music, Bandcamp, Archive.org, Hitmotop, SoundCloud, or .mp3/.flac/.m4a)",
    "Опрашиваем 5 источников: YouTube Music, Hitmotop, Bandcamp, Archive.org и SoundCloud": "Querying 5 sources: YouTube Music, Hitmotop, Bandcamp, Archive.org & SoundCloud",
    "Опрашиваем каталог YouTube Music (песни, саундтреки и обложки 544×544)...": "Searching YouTube Music catalog (songs, OSTs & 544×544 covers)...",
    "Поиск в YouTube Music (песни, саундтреки, исполнители)...": "Searching YouTube Music (songs, OSTs, artists)...",
    "Поиск в Hitmotop (хиты, рок, электроника)...": "Searching Hitmotop (hits, rock, electronic)...",
    "Поиск в Bandcamp (OST игр, инди, альбомы)...": "Searching Bandcamp (game OSTs, indie, albums)...",
    "Поиск в Archive.org (альбомы, Lossless FLAC)...": "Searching Archive.org (albums, Lossless FLAC)...",
    "Поиск в SoundCloud (ремиксы, саундтреки, треки)...": "Searching SoundCloud (remixes, soundtracks, tracks)...",
    "🌐 Показать результаты из всех баз": "🌐 Show results from all sources",
    "🌐 Искать сразу во всех базах": "🌐 Search across all sources",
    "Прямой доступ": "Direct",
    "Правовая сноска и ответственность • GNU GPL v3.0": "Legal Notice & User Responsibility • GNU GPL v3.0",
    "Режим для дальтоников": "Colorblind Mode",
    "Адаптация оттенков интерфейса, индикаторов и виджета под особенности цветовосприятия": "Adapts UI accents, status indicators, and the Android widget for color vision deficiency",
    "Адаптирует палитру тем, кнопки, статусы и виджет Android для комфортного различения оттенков": "Adapts theme palettes, buttons, statuses, and the Android widget for comfortable color distinction",
    "Без цветокоррекции": "Standard palette",
    "Стандартная палитра": "Default palette",
    "Протанопия": "Protanopia",
    "Красно-зелёный (красный спектр)": "Red-green (L-cone / red shift)",
    "Красный спектр (L-колбочки)": "Red spectrum (L-cones)",
    "Дейтеранопия": "Deuteranopia",
    "Красно-зелёный (зелёный спектр)": "Red-green (M-cone / green shift)",
    "Зелёный спектр (M-колбочки)": "Green spectrum (M-cones)",
    "Тританопия": "Tritanopia",
    "Сине-жёлтый спектр": "Blue-yellow (S-cone shift)",
    "Сине-жёлтый (S-колбочки)": "Blue-yellow (S-cones)",
    "Высокий контраст": "High Contrast",
    "Чёткие контуры и яркие акценты": "Crisp borders & vivid contrast",
    "Чёткие границы и текст": "Crisp borders & text",
    "Тест различимости:": "Contrast check:",
    "● Акцент": "● Accent",
    "✓ Готово": "✓ Ready",
    "✕ Ошибка": "✕ Error",
    "Корректировать обложки и фоны": "Recolor covers & wallpapers",
    "Применять фильтр цветокоррекции также к картинкам обложек, обоям и фону виджета": "Also apply the color-vision filter to album covers, wallpapers, and widget photo",
    "Применять светофильтр к обложкам треков, фоновым обоям и фото на виджете": "Apply color filter to track covers, wallpapers, and widget background photos",
    "✓ Режим цветокоррекции выключен": "✓ Colorblind mode turned off",
    "✓ Включён режим: Протанопия": "✓ Mode enabled: Protanopia",
    "✓ Включён режим: Дейтеранопия": "✓ Mode enabled: Deuteranopia",
    "✓ Включён режим: Тританопия": "✓ Mode enabled: Tritanopia",
    "✓ Включён режим: Высокий контраст": "✓ Mode enabled: High Contrast",
    "✓ Фильтр обложек и фонов включён": "✓ Cover & wallpaper filter enabled",
    "Фильтр обложек и фонов выключен": "Cover & wallpaper filter disabled",
    "✓ Готово / Успех": "✓ Ready / Success",
    "! Внимание / Ошибка": "! Alert / Warning",
    "★ Основной акцент": "★ Primary Accent",
    "Все 5 баз": "All 5 sources",
    "🎧 Прослушать": "🎧 Preview",
    "Предварительное прослушивание": "Audio Preview",
    "Нажмите для предпрослушивания": "Tap to preview",
    "Закрыть предпросмотр": "Close preview",
    "Поток предпрослушивания недоступен": "Preview stream unavailable",
    "⬇ Скачать": "⬇ Download",
    "Скачать этот трек": "Download this track",
    "Этот трек уже скачивается": "This track is already downloading",
    "Подготовка скачивания…": "Preparing download…",
    "Проверка...": "Verifying...",
    "✓ 100% • Проверено": "✓ 100% • Verified",
    "Отменить скачивание": "Cancel download",
    "Загрузка отменена": "Download cancelled",
    "Загрузка отменена пользователем": "Download cancelled by user",
    "Очистить завершённые": "Clear completed",
    "Ошибка защищённого скачивания": "Safe download failed",
    "Ошибка поиска": "Search error",
    "Не удалось выполнить поиск": "Search failed",
    "Не удалось подключиться к поисковым серверам": "Could not connect to search servers",
    "Нет подключения к интернету для скачивания": "No internet connection for downloading",
    "Нет подключения к интернету для предпрослушивания": "No internet connection for preview",
    "Нет подключения к интернету для проверки ссылки": "No internet connection to verify link",
    "Нет подключения к интернету. Подключитесь к Wi-Fi или мобильной сети для поиска и предпрослушивания — ранее скачанные треки уже доступны офлайн в «Медиатеке».": "No internet connection. Connect to Wi-Fi or mobile data to search and preview — your downloaded tracks are ready offline in Library.",
    "🎬 Выбрать видео в галерее": "🎬 Pick Video from Gallery",
    "Выбрать видео из галереи": "Pick video from gallery",
    "🎬 Другое видео": "🎬 Another Video",
    "Работает полностью офлайн • Без потери качества": "100% offline • Zero quality loss",
    "Читаем аудиодорожку и кадры видео...": "Reading audio stream & video frames...",
    "Подготавливаем варианты обложки из кадров видео": "Generating cover options from video frames",
    "Данные будущего аудиофайла": "Output Audio Metadata",
    "Кадры из видео (нажмите для выбора):": "Video frames (tap to choose cover):",
    "Свой момент из видео:": "Custom video timestamp:",
    "📸 Взять кадр": "📸 Grab Frame",
    "Кадр...": "Grabbing...",
    "🖼 Своя картинка": "🖼 Custom Image",
    "Без фото": "No Cover",
    "Стандартная иконка без фото": "Default icon without photo",
    "Кадр из видео": "Video frame",
    "Свой фрагмент кадра": "Cropped video frame",
    "Своя картинка": "Custom image",
    "Своя обложка (обрезана)": "Custom cover (cropped)",
    "✂ Кадрировать": "✂ Crop",
    "✂ Извлечь только звук в Медиатеку": "✂ Extract Audio to Library",
    "Подготовка извлечения звука...": "Preparing audio extraction...",
    "Декодирование аудиодорожки из видео...": "Decoding audio track from video...",
    "Формирование чистого аудиофайла без видео...": "Muxing pure audio file without video...",
    "Извлекаем чистый звук...": "Extracting pure audio...",
    "Извлекаем звук...": "Extracting audio...",
    "Звук извлечён без видео и добавлен в «Медиатеку»": "Audio extracted without video and added to Library",
    "Чистый звук с обложкой сохранён в «Медиатеку» (папка «Из видео»), исходное видео не дублировалось.": "Pure audio with cover saved to Library (“From Video” folder) without duplicating the source video.",
    "▶ Слушать трек": "▶ Play Track",
    "▶ Слушать": "▶ Listen",
    "▶ Играть": "▶ Play",
    "▶ В плеере": "▶ Playing",
    "Сначала выберите видеофайл": "Pick a video file first",
    "Не удалось прочитать видеофайл": "Could not read video file",
    "Не удалось прочитать выбранное видео": "Could not read selected video",
    "Не удалось открыть видеофайл": "Could not open video file",
    "В выбранном видео нет поддерживаемой звуковой дорожки": "Selected video has no supported audio track",
    "Не удалось извлечь звук из видео": "Failed to extract audio from video",
    "Не удалось извлечь кадр на этой секунде": "Could not grab frame at this timestamp",

    // Playlists & Queues
    "+ Новый плейлист": "+ New Playlist",
    "Новый плейлист": "New Playlist",
    "＋ Создать новый плейлист...": "＋ Create new playlist...",
    "Название плейлиста...": "Playlist name...",
    "Введите название плейлиста": "Enter a playlist name",
    "+ Создать": "+ Create",
    "✓ Создать": "✓ Create",
    "Создайте свой первый офлайн-плейлист": "Create your first offline playlist",
    "Плейлист пока пуст": "Playlist is empty",
    "Сменить обложку плейлиста": "Change playlist cover",
    "Удалить плейлист": "Delete playlist",
    "Плейлист удалён": "Playlist deleted",
    "Убрать из плейлиста": "Remove from playlist",
    "📁 + Папки": "📁 + Folders",
    "📁 Добавить треки из папок": "📁 Add Tracks from Folders",
    "Добавить содержимое папок в этот плейлист": "Add folder contents to this playlist",
    "Добавить все треки папки в плейлист": "Add all folder tracks to playlist",
    "Добавить содержимое папки в плейлист": "Add folder contents to playlist",
    "Добавить треки исполнителя в плейлист": "Add artist tracks to playlist",
    "Отметьте одну или несколько папок, чтобы смешать их треки в этом плейлисте:": "Check one or more folders to combine their tracks in this playlist:",
    "✓ Выберите папки для добавления": "✓ Select folders to add",
    "Умные подборки": "Smart Collections",
    "Любимые треки": "Favorite Tracks",
    "Статистика прослушиваний": "Listening Stats",
    "По количеству раз": "By Play Count",
    "По времени прослушивания": "By Listen Time",
    "Сколько раз слушали трек": "Total times played",
    "Сколько времени слушали трек": "Total listening duration",
    "Пока нет прослушанных треков": "No listening history yet",
    "Включите любую песню — здесь появятся треки с точным временем и количеством прослушиваний": "Play any song — your play counts and exact listening time will appear here",
    "＋ Копия текущей": "＋ Clone Current",
    "Сохранить отдельную копию текущей очереди": "Save a separate snapshot of current queue",
    "Очистить неактивные": "Clear Inactive",
    "Неактивные очереди удалены из списка": "Inactive queues cleared",
    "Очередь удалена из списка": "Queue removed from list",
    "Удалить очередь из списка": "Remove queue from list",
    "Запустить очередь": "Start queue",
    "Открыть треки этой очереди": "View tracks in this queue",
    "Активна": "Active",
    "Нажмите на очередь для быстрого переключения (с сохранением позиции) или удалите лишние": "Tap any queue to switch instantly (playback position is saved) or remove unused ones",
    "Включите трек в «Все треки», папке, у исполнителя или в плейлисте — очередь появится здесь": "Start playing from All Tracks, a folder, artist, or playlist — the queue will appear here",
    "Нажмите на плашку очереди сверху для выбора ранее запущенной очереди или включите любой трек": "Tap the queue bar above to switch queues or play any track",

    // Settings — Bug Banner & About Banner
    "О нас • Lord of damn × Arena.ai": "About Us • Lord of damn × Arena.ai",
    "Создатели Sonora и платформа arena.ai": "Creators of Sonora & the arena.ai platform",
    "О нас — создатели Sonora и платформа Arena.ai": "About Us — creators of Sonora & Arena.ai",
    "Открыть ›": "Open ›",
    "Активная разработка • Возможны баги": "Active Development • Possible Bugs",
    "Sonora регулярно получает новые функции, поэтому местами возможны небольшие шероховатости или редкие баги. Свежие исправления выходят во вкладке «Версии».": "Sonora actively receives new features, so occasional rough edges or rare bugs may appear. Fresh fixes ship regularly in the Versions tab.",

    // Settings — Appearance & Themes & Widget
    "Палитра интерфейса, виджета рабочего стола и системных панелей Android": "Color palette for app UI, Android home-screen widget & system bars",
    "Позже...": "Soon...",
    "Своя тема": "Custom Theme",
    "Перламутр • Опал, сапфир и персик": "Mother-of-Pearl • Opal, Sapphire & Peach",
    "Млечный путь • Аметист, роза и сапфир": "Milky Way • Amethyst, Rose & Sapphire",
    "Зелёная комната • Deltarune": "Green Room • Deltarune",
    "Перламутровые звёзды": "Pearl Stars",
    "Звёзды • Космос • Сосны": "Stars • Galaxy • Pines",
    "Изумруд • Зал • Пиксель": "Emerald • Lounge • Pixel",
    "Алый • Сапфир • Закат": "Scarlet • Sapphire • Sunset",
    "Бирюза • Пляж • Золото": "Turquoise • Beach • Gold",
    "Сияние • Фьорд • Звёзды": "Aurora • Fjord • Stars",
    "Закат • Винил • Ретро": "Sunset • Vinyl • Retro",
    "Лепестки • Туман • Весна": "Petals • Mist • Spring",
    "Неон • Лайм • Ультра": "Neon • Lime • Ultra",
    "Индиго и циан": "Indigo & Cyan",
    "Истинный чёрный": "True Black",
    "Северный изумруд": "Nordic Emerald",
    "Винил и золото": "Vinyl & Gold",
    "Пурпур и закат": "Magenta & Sunset",
    "Глубокий океан": "Deep Ocean",
    "Морозный сапфир": "Frosted Sapphire",
    "Алый бархат": "Crimson Velvet",
    "Светлая студия": "Light Studio",
    "Светлая лазурь": "Light Azure",
    "Третья папка зарезервирована под будущие особые коллекции оформления Sonora.": "This third tab is reserved for upcoming special Sonora visual collections.",
    "Фон": "Art",
    "Свой акцентный цвет": "Custom Accent Color",
    "Выберите оттенок или укажите произвольный HEX-цвет": "Pick a swatch or choose any custom HEX color",
    "По теме": "Theme Default",
    "Индиго": "Indigo",
    "Сакура": "Sakura",
    "Изумруд": "Emerald",
    "Янтарь": "Amber",
    "Циан": "Cyan",
    "Пурпур": "Purple",
    "Коралл": "Coral",
    "Алый лес": "Scarlet",
    "Кобальт": "Cobalt",
    "Лайм": "Lime",
    "Выбрать любой цвет": "Pick custom color",
    "Настройки экрана плеера": "Player Screen Appearance",
    "Вид обложки трека в плеере": "Cover Art Style in Player",
    "Обложка": "Cover",
    "Винил": "Vinyl",
    "CD-диск": "CD Disc",
    "Виниловую пластинку и CD-диск можно вращать пальцем прямо на экране плеера": "Spin the Vinyl record or CD disc with your finger right on the player screen",
    "Перемотка вращением диска": "Turntable Spin-to-Seek",
    "💿 Перемотка вращением Винила и CD": "💿 Vinyl & CD Spin-to-Seek",
    "Крутите винил или CD по часовой стрелке — вперёд, против — назад": "Spin clockwise to seek forward, counter-clockwise to rewind (with inertia)",
    "Крутите диск на экране плеера для плавной перемотки вперёд и назад": "Spin the platter on the player screen for smooth forward & backward seeking",
    "Перемотка вращением диска выключена (свободное вращение)": "Spin-to-Seek disabled (free decorative spin)",
    "Перемотка за 1 полный оборот (360°)": "Seek per 1 full revolution (360°)",
    "Время за 1 оборот диска (360°)": "Seek time per 1 disc revolution (360°)",
    "Аудио-визуализатор": "Audio Visualizer",
    "Спектр волн": "Wave Bars",
    "Свечение": "Ambient Glow",
    "Выкл": "Off",
    "Скругление интерфейса": "Corner Radius Style",
    "Строгое": "Sharp",
    "Стандарт": "Modern",
    "Мягкое": "Soft",
    "Компактный список треков": "Compact Track List",
    "Больше треков на одном экране Медиатеки": "Fit more tracks on screen in Library",
    "Перелистывание разделов свайпом": "Swipe Between Sections",
    "Горизонтальный жест влево и вправо переключает разделы внизу экрана": "Swipe left or right anywhere on screen to switch bottom navigation tabs",
    "✓ Перелистывание разделов свайпом включено": "✓ Swipe navigation between sections enabled",
    "Перелистывание разделов свайпом выключено": "Swipe navigation between sections disabled",
    "Показывать оставшееся время (-00:42)": "Show Remaining Time (-00:42)",
    "Вместо общей длительности справа от ползунка": "Display remaining time on the right side of the seek bar",
    "Виджет плеера на рабочий стол Android": "Android Home-Screen Widget",
    "Виджет проигрывателя (3×1 • 4×1 • 4×2)": "Resizable Player Widget (3×1 • 4×1 • 4×2)",
    "3×1 Компакт": "3×1 Compact",
    "4×1 Полоска": "4×1 Strip",
    "4×2 Расширенный": "4×2 Expanded",
    "Прозрачность фона виджета": "Widget Background Opacity",
    "Добавить виджет на рабочий стол": "Add Widget to Home Screen",
    "Зажмите пустое место на рабочем столе → Виджеты → Sonora": "Or long-press an empty spot on your home screen → Widgets → Sonora",
    "На телефоне Android: откроется системное добавление виджета Sonora (3×1 – 4×2)": "On Android phones, opens the system prompt to pin Sonora's widget (3×1 – 4×2)",
    "📌 Подтвердите добавление виджета Sonora в системном окне": "📌 Confirm adding the Sonora widget in the system dialog",
    "Сбросить оформление": "Reset Appearance",
    "Настройки сброшены по умолчанию": "Settings reset to defaults",

    // Theme Presets Subtitles (themes.js)
    "Багровый лес • Deltarune": "Crimson Forest • Deltarune",
    "Солнечный пляж • Море и песок": "Sunny Beach • Sea & Sand",
    "Глубокий индиго и неон": "Deep Indigo & Neon",
    "Чистый чёрный для OLED": "Pure Black for OLED",
    "Сумеречный сливово-розовый": "Twilight Plum & Rose",
    "Хвойный лес и шалфей": "Pine Forest & Sage",
    "Тёплое ламповое золото": "Warm Vacuum-Tube Gold",
    "Морская глубина и циан": "Deep Ocean & Cyan",
    "Светлая воздушная тема": "Crisp Daylight Theme",
    "Мягкая кремовая бумага": "Warm Cream Paper",
    "Закатный неон • Малина, фиолет и мандарин": "Sunset Neon • Crimson, Violet & Tangerine",
    "Сияние фьорда • Изумруд, фиолет и золото": "Fjord Aurora • Emerald, Violet & Gold",
    "Кибер-призма • Циан, кобальт и лайм": "Cyber Prism • Cyan, Cobalt & Lime",
    "Туманность • Рубин, индиго и янтарь": "Nebula • Ruby, Indigo & Amber",
    "Тропический риф • Бирюза, коралл и солнце": "Tropical Reef • Teal, Coral & Sun",
    "Светлая пастель • Лаванда, роза и небо": "Pastel Dawn • Lavender, Rose & Sky",

    // Settings — Files & Library Management
    "Импорт музыки и папок": "Music & Folder Import",
    "Сканировать память устройства": "Scan Device Storage",
    "Найти все аудиофайлы (MP3, FLAC, WAV, M4A, OGG) на телефоне": "Find all audio files (MP3, FLAC, WAV, M4A, OGG) on your phone",
    "Сканирование памяти устройства...": "Scanning device storage...",
    "Выбрать папку с треками": "Choose Music Folder",
    "Открыть системный выбор папки и импортировать все треки из неё": "Open system folder picker and import all tracks inside",
    "Добавить отдельные файлы": "Add Individual Audio Files",
    "Выбрать один или несколько аудиофайлов вручную": "Pick one or multiple audio files manually",
    "Управление медиатекой": "Library Maintenance",
    "🧹 Проверить и убрать дубликаты": "🧹 Check & Remove Duplicates",
    "Очистить дубликаты": "Remove Duplicates",
    "Дубликатов в медиатеке не обнаружено": "No duplicate tracks found in library",
    "🖼️ Восстановить обложки треков": "🖼️ Restore Missing Track Covers",
    "Восстановление обложек доступно в Android-приложении Sonora": "Cover restoration runs natively in the Sonora Android app",
    "Нет скачанных или локальных треков для проверки обложек": "No local or downloaded tracks need cover checks",
    "Все доступные обложки уже на месте": "All available covers are already in place",
    "Вшитые обложки проверены. Для .ogg треков включите интернет": "Embedded covers checked. Enable internet to fetch .ogg covers",
    "Скрыть встроенные демо-треки": "Hide Built-in Demo Tracks",
    "Оставить в медиатеке только ваши собственные файлы": "Show only your own imported & downloaded music",
    "Показывать только ваши собственные аудиофайлы": "Show only your own audio files",
    "Скрытые треки восстановлены": "Hidden tracks restored",

    // Settings — Audio, Equalizer, Sleep Timer
    "Все настройки звука": "Audio & Playback Settings",
    "🎚 5-полосный эквалайзер и Бас": "🎚 5-Band Equalizer & Bass",
    "5-полосный эквалайзер": "5-Band Equalizer",
    "Настройка частот и усиления низких частот": "Frequency bands, presets & low-end boost",
    "Плоский (0 dB)": "Flat (0 dB)",
    "Глубокий бас": "Deep Bass",
    "Чистый вокал": "Clear Vocal",
    "Рок": "Rock",
    "Поп": "Pop",
    "Электроника": "Electronic",
    "Джаз / Lo-Fi": "Jazz / Lo-Fi",
    "Вручную": "Custom",
    "Усиление баса (Bass Boost)": "Bass Boost",
    "Усиление баса (Bass Boost):": "Bass Boost:",
    "⚡ Скорость воспроизведения": "⚡ Playback Speed",
    "Скорость воспроизведения:": "Playback speed:",
    "🌙 Таймер сна": "🌙 Sleep Timer",
    "Выключен": "Off",
    "Стоп в конце трека": "Stop at end of track",
    "🌙 Стоп после трека": "🌙 End of track",
    "Остановка после текущего трека": "Will stop after current track",
    "Таймер сна выключен": "Sleep timer off",
    "🌙 Таймер сна остановил воспроизведение": "🌙 Sleep timer paused playback",
    "Шаг быстрой перемотки": "Quick Skip Step",
    "🕊 Переход тишины между треками": "🕊 Silence Gap Between Tracks",
    "Небольшая пауза тишины после завершения трека, чтобы следующая композиция не начиналась резко": "Gentle breathing pause between tracks so the next song doesn't start abruptly",
    "Переход тишины между треками выключен": "Silence gap between tracks disabled",
    "Плавный кроссфейд (перетекание) между треками": "Smooth Crossfade Between Tracks",
    "Умная кнопка «Предыдущий трек»": "Smart “Previous Track” Button",
    "После 3.5 сек — перемотка в начало трека": "After 3.5s, rewinds to 0:00 instead of jumping back",
    "3.5 сек — перемотка в начало трека": "3.5s — rewinds to start of track",

    // Modals — Edit Tags & Cover & Delete
    "Название трека": "Track Title",
    "Введите название трека": "Enter track title",
    "Исполнитель": "Artist",
    "Исполнитель / Автор": "Artist / Creator",
    "Введите имя автора": "Enter artist name",
    "Общий исполнитель (пусто — не менять)": "Shared artist (leave blank to keep)",
    "Альбом": "Album",
    "Общий альбом (пусто — не менять)": "Shared album (leave blank to keep)",
    "Не изменять": "Keep unchanged",
    "Обложка трека": "Track Cover",
    "Новая обложка": "New Cover",
    "Без обложки": "No cover",
    "Нажмите для выбора обложки": "Tap to choose cover image",
    "Нажмите для выбора из галереи": "Tap to pick from Gallery",
    "🖼 Выбрать обложку": "🖼 Choose Cover",
    "Выбрать обложку": "Choose Cover",
    "Из галереи": "From Gallery",
    "Найти в сети": "Search Web",
    "Скачать": "Download",
    "Сбросить": "Reset",
    "✂ Кадр": "✂ Crop",
    "Кадрировать обложку": "Crop cover image",
    "🌐 Из сети": "🌐 Search Web",
    "Исполнитель — трек или ссылка...": "Artist — track or image URL...",
    "🖼 Другое фото": "🖼 Another Image",
    "Галерея": "Gallery",
    "Сбросить обложку": "Reset Cover",
    "Скачать обложку": "Download Cover",
    "✓ Обложка сохранена в Галерею (Pictures/Sonora)": "✓ Cover saved to Gallery (Pictures/Sonora)",
    "✓ Обложка скачана": "✓ Cover downloaded",
    "У этого трека нет обложки для скачивания": "This track has no cover to download",
    "Сброшено — нажмите ✓ для сохранения": "Reset — tap ✓ to save",
    "Обложка сброшена — нажмите «Сохранить изменения»": "Cover reset — tap Save Changes below",
    "Обложки не найдены": "No covers found",
    "Введите название трека или исполнителя": "Enter track or artist name",
    "Перетащите картинку пальцем и нажмите зелёную галочку ✓": "Drag image to position and tap the green check ✓",
    "Заполнить квадрат": "Fill Square",
    "Вписать целиком": "Fit Entire Image",
    "Масштаб": "Zoom",
    "Подтвердить обложку": "Confirm Cover",
    "Подтвердить обложку (✓)": "Confirm cover (✓)",
    "✓ Подтвердить и сохранить обложку": "✓ Confirm & Save Cover",
    "✓ Сохранить изменения": "✓ Save Changes",
    "✓ Обложка и данные сохранены!": "✓ Cover and tags saved!",
    "✓ Обложка успешно изменена!": "✓ Cover updated!",
    "✓ Обложка применена!": "✓ Cover applied!",
    "✓ Обложка плейлиста сохранена!": "✓ Playlist cover saved!",
    "✓ Обложка для будущего трека выбрана!": "✓ Cover selected for extracted track!",
    "Не удалось сохранить обложку": "Could not save cover image",
    "Добавлено в очередь следующим": "Queued to play next",
    "Удалить трек...": "Delete track...",
    "Удалить трек?": "Delete track?",
    "🗑 Убрать из медиатеки плеера": "🗑 Hide from Sonora Library",
    "Удалить файлы с памяти устройства": "Delete files from device storage",
    "Трек удалён из медиатеки": "Track removed from library",
    "Файлы удалены с устройства": "Files deleted from device",
    "Удаление с устройства отменено": "Device file deletion cancelled",

    // Settings — Versions & OTA Update & Ideas
    "Обновление приложения": "App Updates (OTA)",
    "Канал релизов подключён. Новые сборки загружаются и ставятся прямо внутри Sonora.": "Connected to GitHub Releases. New builds download and install right inside Sonora.",
    "Проверяем наличие новой сборки на GitHub Releases…": "Checking GitHub Releases for a newer build…",
    "Найдена более свежая сборка! Нажмите «Скачать и обновить» для автоматической установки поверх.": "Newer version available! Tap “Download & Update” to install seamlessly.",
    "✓ Пакет обновления скачан и проверен по SHA-256. Готов к установке!": "✓ Update APK downloaded and SHA-256 verified. Ready to install!",
    "✓ Обновление скачано — подтвердите установку в окне Android": "✓ Update downloaded — confirm installation in Android prompt",
    "Включите переключатель «Разрешить из этого источника» — окно установки откроется само.": "Enable “Allow from this source” — the installer will open automatically.",
    "🔄 Проверить обновления": "↻ Check for Updates",
    "↻ Проверить обновления": "↻ Check for Updates",
    "Проверка обновлений…": "Checking for updates…",
    "Перепроверить": "Check Again",
    "Скачивание APK…": "Downloading APK…",
    "Скачивание обновления отменено": "Update download cancelled",
    "📦 Установить обновление": "📦 Install Update",
    "Проверять обновления при запуске": "Check for updates on launch",
    "Автоматически уведомлять о выходе новой версии Sonora": "Notify automatically when a new Sonora release ships",
    "Сервер обновлений недоступен": "Update server unreachable",
    "Ошибка обновления": "Update error",
    "Ссылка на пакет обновления не найдена": "Update package URL not found",
    "Актуальный релиз": "Current Release",
    "Стабильный релиз": "Stable Release",
    "Базовый релиз": "Initial Release",
    "Новое": "Added",
    "Улучшено": "Improved",
    "Исправлено": "Fixed",
    "Дизайн": "Design",
    "Импорт": "Import",
    "Интерактивное Web-превью APK": "Interactive Web Preview",
    "Банк идей для следующих версий (v1.3.0+)": "Ideas Notepad for Future Releases",
    "Записывайте свои идеи прямо здесь": "Jot down your feature ideas right here",
    "Например: обрезка рингтона...": "E.g. ringtone trimmer...",
    "Идея сохранена!": "Idea saved!",

    // About Us Modal
    "О нас": "About Us",
    "Авторский музыкальный плеер для Android, рождённый в живом диалоге и совместной разработке человека и ИИ-агента.": "An indie Android music player crafted through live dialogue and human × AI co-engineering.",
    "Создатель концепции и главный вдохновитель": "Concept Creator & Product Visionary",
    "Автор идеи • Продуктовый и визуальный директор": "Creator • Product & Visual Director",
    "Художественное направление и референсы для живописных тем": "Art direction & visual references for illustrated themes",
    "Агент Arena.ai": "Arena.ai Agent",
    "ИИ-соавтор и инженер • Arena.ai Agent Mode": "AI Co-Author & Engineer • Arena.ai Agent Mode",
    "Платформа Arena.ai": "Arena.ai Platform",
    "Среда агентной разработки • arena.ai": "Agentic Engineering Environment • arena.ai",
    "Сделано с любовью к хорошей музыке • 2026": "Crafted with love for great music • 2026",
    "Lord of damn × Агент Arena.ai • arena.ai": "Lord of damn × Arena.ai Agent • arena.ai",
    "Ночной драйв": "Night Drive",
    "Прослушать": "Preview",
    "Скачать этот трек": "Download this track",
    "Без VPN в РФ": "No VPN in RU",
    "Нужен VPN в РФ": "VPN in RU",
    "Обложка приложения": "App Cover",
    "Выберите оформление обложки приложения Sonora (новые варианты готовятся к добавлению)": "Choose the Sonora app cover style (new designs coming soon)",
    "Выберите оформление иконки приложения Sonora на рабочем столе и внутри плеера": "Choose the Sonora app icon design on your home screen and inside the player",
    "Классика": "Classic",
    "Классическая": "Classic",
    "Алая роза": "Scarlet Rose",
    "Изумруд": "Emerald",
    "Золото": "Gold",
    "✓ Активна": "✓ Active",
    "Выбрать": "Select",
    "По умолчанию": "Default",
    "Фильтр папок для прослушивания": "Listening Folder Filter",
    "Выберите, какие папки участвуют в медиатеке и очередях воспроизведения": "Control which folders appear in your library and playback queues",
    "Все папки": "All Folders",
    "Без списков": "No Filter",
    "Чёрный список": "Blacklist",
    "Белый список": "Whitelist",
    "Фильтр отключён — доступны и воспроизводятся треки из всех папок. Настройки чёрного и белого списков сохранены.": "Filter off — tracks from all folders are shown and playable. Your blacklist and whitelist selections are saved.",
    "Чёрный список вычёркивает треки из отмеченных папок (например, голосовые, рингтоны или системные звуки).": "Blacklist crosses out and hides tracks from checked folders (e.g. voice notes, ringtones, or notifications).",
    "Белый список показывает и воспроизводит треки только из отмеченных ниже папок.": "Whitelist shows and plays tracks exclusively from the folders checked below.",
    "Отметьте хотя бы одну папку ниже — сейчас ни одна папка не выбрана, поэтому список треков пуст.": "Check at least one folder below — while none are selected, no tracks are shown.",
    "Выбрать все": "Select all",
    "Снять все": "Clear all",
    "Очистить": "Clear",
    "Поиск папки...": "Search folder...",
    "Скрыта": "Excluded",
    "Разрешена": "Allowed",
    "Активна": "Active",
    "Вне списка": "Hidden",
    "Папки ещё не добавлены — просканируйте память устройства выше.": "No folders yet — scan device storage above first.",
    "Треки скрыты фильтром папок": "Tracks hidden by folder filter",
    "⚙ Настроить списки папок": "⚙ Configure folder lists",
    "↺ Все папки (выкл. фильтр)": "↺ All folders (turn off filter)",
    "🎧 Наушники и Bluetooth-аудио": "🎧 Headphones & Bluetooth Audio",
    "Активный вывод звука": "Active Audio Output",
    "Проводные (3.5 мм / USB-C)": "Wired (3.5mm / USB-C)",
    "Беспроводные (Bluetooth)": "Wireless (Bluetooth)",
    "Не подключены": "Not connected",
    "Выключен": "Turned off",
    "Динамик телефона": "Phone Speaker",
    "Встроенный динамик": "Built-in Speaker",
    "Системный аудиовыход": "System Audio Output",
    "Браузер / ОС": "Browser / OS",
    "Проводная гарнитура (3.5 мм)": "Wired Headset (3.5mm)",
    "Проводные наушники (3.5 мм)": "Wired Headphones (3.5mm)",
    "Наушники USB-C / ЦАП": "USB-C Headphones / DAC",
    "Цифровой USB-C": "USB-C Digital Audio",
    "Проводной 3.5 мм": "Wired 3.5mm / AUX",
    "Bluetooth-наушники": "Bluetooth Headphones",
    "Наушники Bluetooth LE": "Bluetooth LE Audio",
    "🔈 Устройство вывода": "🔈 Audio Output",
    "ᛒ Bluetooth-пары": "ᛒ Bluetooth Pairing",
    "Разрешить показ точного имени Bluetooth-наушников": "Allow reading exact Bluetooth headphone name",
    "Автопауза при отключении наушников": "Auto-pause when headphones disconnect",
    "Ставить на паузу при выдёргивании штекера или разрыве Bluetooth, чтобы звук не шёл в динамик": "Pause immediately if unplugged or Bluetooth drops so music never plays on speaker",
    "Автозапуск при подключении наушников": "Auto-resume when headphones connect",
    "Плавно продолжать трек при подключении проводных или беспроводных наушников": "Smoothly resume playback when wired or wireless headphones connect",
    "Кнопки и сенсоры гарнитуры": "Headset buttons & TWS touch controls",
    "Управление с проводного пульта и сенсоров Bluetooth-наушников даже на заблокированном экране": "Control playback from inline remotes and TWS earbuds even with screen locked",
    "Жесты 2× и 3× нажатия на гарнитуре": "2× and 3× multi-click gestures",
    "1× Пауза/Пуск • 2× Следующий трек • 3× Предыдущий трек": "1× Play/Pause • 2× Next track • 3× Previous track",
    "Устройство вывода звука": "Audio output device",
    "⏸ Пауза: наушники отключены": "⏸ Paused: headphones disconnected",
    "🔌 Наушники отключены": "🔌 Headphones disconnected",
    "Скоро": "Soon",
    "Новые обложки скоро": "New covers soon",
    "← Назад": "← Back",
    "✓ Обложка выбрана — нажмите «Сохранить изменения»": "✓ Cover selected — tap 'Save Changes'",
    "⏳ Вшиваем в файл...": "⏳ Embedding into file...",
    "⏳ Вшиваем обложку в аудиофайл...": "⏳ Embedding cover into audio file...",
    "✓ Обложка вшита в аудиофайл!": "✓ Cover embedded directly into audio file!",
    "✓ Обложка и теги вшиты в аудиофайл!": "✓ Cover & tags embedded directly into audio file!",
    "Разрешите изменение аудиофайла для вшивания обложки": "Allow modifying the audio file to embed the cover",
    "Разрешите изменение аудиофайла, чтобы вшить обложку внутрь трека": "Allow modifying the audio file to embed the cover inside the track",
    "Не удалось вшить обложку в этот формат файла": "Could not embed cover into this file format",
    "Не удалось перезаписать контейнер этого файла": "Could not rewrite this file container"
  };

  const MONTHS_RU_TO_EN = {
    "января": "January",
    "февраля": "February",
    "марта": "March",
    "апреля": "April",
    "мая": "May",
    "июня": "June",
    "июля": "July",
    "августа": "August",
    "сентября": "September",
    "октября": "October",
    "ноября": "November",
    "декабря": "December"
  };

  // Dynamic Regex Patterns for counters, timers, badges, toasts & interpolated labels
  const PATTERNS_EN = [
    [
      /^🎧 Подключено:\s*(.+)$/,
      (_, name) => `🎧 Connected: ${name}`
    ],
    [
      /^🎧 Автозапуск в наушниках:\s*(.+)$/,
      (_, name) => `🎧 Resumed in headphones: ${name}`
    ],
    [
      /^✓\s*У вас установлена самая свежая версия Sonora v([0-9.]+)\s*\((?:build|сборка) #(\d+)\)\.$/,
      (_, v, b) => `✓ You have the latest version of Sonora v${v} (build #${b}).`
    ],
    [
      /^Версия\s+([0-9.]+)\s*\((?:build|сборка) #(\d+)\)\s*•\s*(.+)$/,
      (_, v, b, p) => `Version ${v} (build #${b}) • ${p}`
    ],
    [
      /^Доступна Sonora v([0-9.]+)(.*)$/,
      (_, v, rest) => `Sonora v${v} available${rest}`
    ],
    [
      /^(\d+)\s+декабря\s+(\d{4})$/,
      (_, d, y) => `December ${d}, ${y}`
    ],
    [
      /^🌐 Все\s*·\s*(\d+)$/,
      (_, n) => `🌐 All · ${n}`
    ],
    [
      /^Таймер сна:\s*(\d+)\s*мин$/,
      (_, n) => `Sleep timer: ${n} min`
    ],
    [
      /^Удалено дубликатов:\s*(\d+)$/,
      (_, n) => `Removed ${n} duplicate(s)`
    ],
    [
      /^Поиск текстов для\s+(\d+)\s+трек(?:а|ов)\.\.\.$/,
      (_, n) => `Searching lyrics for ${n} track(s)...`
    ],
    [
      /^Проверка и восстановление обложек\s*\((\d+)\s*тр\.\)…$/,
      (_, n) => `Checking & restoring covers (${n} tr.)…`
    ],
    [
      /^🖼️\s*(?:Восстановлено обложек|Обложки треков восстановлены):\s*(\d+)$/,
      (_, n) => `🖼️ Restored ${n} track cover(s)`
    ],
    // Turntable Spin HUD: "↻ +5.7с • 00:32" / "↺ −12.0с • 00:45"
    [
      /^([↻↺]\s*[+−-]?\d+(?:\.\d+)?)с(\s*•\s*.+)$/,
      (_, a, b) => `${a}s${b}`
    ],
    // Signed sec offset badge: "+1.5с", "-0.5с", "+1.5 сек"
    [
      /^([+−-]?\d+(?:\.\d+)?)\s*с(?:ек)?$/,
      (_, n) => `${n}s`
    ],
    // Track counts: "4 трека", "1 трек", "25 треков", "12 тр."
    [
      /^(\d+)\s+трек(?:а|ов)?$/i,
      (_, n) => `${n} ${Number(n) === 1 ? "track" : "tracks"}`
    ],
    [
      /^(\d+)\s+тр\.$/i,
      (_, n) => `${n} tr.`
    ],
    // Folder counts
    [
      /^(\d+)\s+пап(?:ка|ки|ок)$/i,
      (_, n) => `${n} ${Number(n) === 1 ? "folder" : "folders"}`
    ],
    [
      /^▼ Показать все треки\s*\((\d+)\)$/,
      (_, n) => `▼ Show all tracks (${n})`
    ],
    // Selected count: "Выбрано: 3"
    [
      /^Выбрано:\s*(\d+)$/,
      (_, n) => `Selected: ${n}`
    ],
    [
      /^Яндекс Музыка:\s*Прямой OAuth(.*)$/,
      (_, rest) => `Yandex Music: Direct OAuth${rest.replace("Плюс 320", "Plus 320")}`
    ],
    [
      /^🟢 Прямой OAuth(.*)$/,
      (_, rest) => `🟢 Direct OAuth${rest}`
    ],
    [
      /^(Плейлист|Альбом)\s*•\s*(\d+)$/,
      (_, kind, n) => `${kind === "Альбом" ? "Album" : "Playlist"} • ${n}`
    ],
    [
      /^⬇ Скачать (плейлист|выбранные)\s*\((\d+)\)$/,
      (_, mode, n) => `⬇ Download ${mode === "плейлист" ? "Playlist" : "Selected"} (${n})`
    ],
    [
      /^📦 Плейлист «(.+)»$/,
      (_, name) => `📦 Playlist “${name}”`
    ],
    [
      /^Скачано:\s*(\d+)\s*\/\s*(\d+)\s*•\s*В очереди:\s*(\d+)$/,
      (_, a, b, q) => `Saved: ${a} / ${b} • Queued: ${q}`
    ],
    [
      /^✓ В список загружено треков:\s*(\d+)$/,
      (_, n) => `✓ Loaded ${n} tracks total`
    ],
    [
      /^✓ Догружены треки\s*(\d+[–-]\d+)$/,
      (_, r) => `✓ Loaded tracks ${r}`
    ],
    [
      /^⏳ Загружаем треки\s*(\d+[–-]\d+)\.\.\.$/,
      (_, r) => `⏳ Loading tracks ${r}...`
    ],
    [
      /^⬇ Все\s+(\d+)$/,
      (_, n) => `⬇ Load all (${n})`
    ],
    [
      /^\+100\s*тр\.$/,
      () => `+100 tracks`
    ],
    [
      /^▼ Показать все в диапазоне\s*(\d+[–-]\d+)\s*\((\d+)\)$/,
      (_, r, n) => `▼ Show all ${n} in range ${r}`
    ],
    [
      /^✓ Готово:\s*(\d+)\s*из\s*(\d+)\s*треков$/,
      (_, a, b) => `✓ Done: ${a} of ${b} tracks`
    ],
    [
      /^Остановлено\s*•\s*Скачано\s*(\d+)\s*из\s*(\d+)$/,
      (_, a, b) => `Stopped • Saved ${a} of ${b}`
    ],
    // Up next pill: "Далее: Solaris Pulse" or "#1/4 • Далее: Solaris Pulse"
    [
      /^#(\d+)\/(\d+)\s*•\s*Далее:\s*(.+)$/,
      (_, a, b, title) => `#${a}/${b} • Next: ${title}`
    ],
    [
      /^Далее:\s*(.+)$/,
      (_, rest) => `Next: ${rest}`
    ],
    // Queue bar titles & subtitles
    [
      /^(🔀\s*)?Очередь:\s*(.+)$/,
      (_, shuf, name) => `${shuf || ""}Queue: ${translateCore(name)}`
    ],
    [
      /^#(\d+)\s+из\s+(\d+)(.*)$/,
      (_, a, b, tail) => `#${a} of ${b}${tail}`
    ],
    [
      /^Нажмите для выбора из\s+(\d+)\s+очеред(?:ей|и)$/,
      (_, n) => `Tap to choose from ${n} queues`
    ],
    [
      /^Треки\s*\((\d+)\)$/,
      (_, n) => `Tracks (${n})`
    ],
    [
      /^Очередь\s*\((\d+)\)$/,
      (_, n) => `Queue (${n})`
    ],
    [
      /^▶\s*Все\s*\((\d+)\)$/,
      (_, n) => `▶ All (${n})`
    ],
    [
      /^Запущенные очереди\s*\((\d+)\)$/,
      (_, n) => `Active Queues (${n})`
    ],
    [
      /^Мои плейлисты\s*\((\d+)\)$/,
      (_, n) => `My Playlists (${n})`
    ],
    [
      /^Загрузки и прогресс\s*\((\d+)\)$/,
      (_, n) => `Downloads & Progress (${n})`
    ],
    // Tap-Sync line counter: "Строка 3 / 7" or "Строка 3 из 7"
    [
      /^Строка\s+(\d+)\s*(?:\/|из)\s*(\d+)$/,
      (_, a, b) => `Line ${a} / ${b}`
    ],
    // Themes & Colors tabs
    [
      /^Темы оформления\s*\((\d+)\s*пресет(?:а|ов)?\)$/,
      (_, n) => `Visual Themes (${n} presets)`
    ],
    [
      /^2 цвета\s*\((\d+)\)$/,
      (_, n) => `2 Colors (${n})`
    ],
    [
      /^3 цвета\s*\((\d+)\)$/,
      (_, n) => `3 Colors (${n})`
    ],
    // Time units: "15 сек", "30 мин", "0.5 с", "60 Гц", "14 кГц"
    [
      /^(\d+(?:\.\d+)?)\s*сек(?:унд[аы]?)?$/,
      (_, n) => `${n} sec`
    ],
    [
      /^(\d+(?:\.\d+)?)\s*с$/,
      (_, n) => `${n} s`
    ],
    [
      /^(\d+)\s*мин(?:ут[аы]?)?$/,
      (_, n) => `${n} min`
    ],
    [
      /^(\d+(?:\.\d+)?)\s*Гц$/,
      (_, n) => `${n} Hz`
    ],
    [
      /^(\d+(?:\.\d+)?)\s*кГц$/,
      (_, n) => `${n} kHz`
    ],
    [
      /^(~?)(\d+(?:\.\d+)?)\s*КБ$/i,
      (_, t, n) => `${t}${n} KB`
    ],
    [
      /^(~?)(\d+(?:\.\d+)?)\s*МБ$/i,
      (_, t, n) => `${t}${n} MB`
    ],
    [
      /^(~?)(\d+(?:\.\d+)?)\s*ГБ$/i,
      (_, t, n) => `${t}${n} GB`
    ],
    [
      /^(▶\s*)?([\d.,]+[KMB]?)\s*просл\.$/i,
      (_, icon, v) => `${icon || ""}${v} ${v === "1" ? "play" : "plays"}`
    ],
    [
      /^Подборка\s*\(([^•)]+)\s*•\s*(\d+)\)$/i,
      (_, src, n) => `Featured (${translateCore(src.trim())} • ${n})`
    ],
    [
      /^(.+?):\s*«(.+)»\s*\((\d+)\)$/,
      (_, src, q, n) => `${translateCore(src.trim())}: “${q}” (${n})`
    ],
    [
      /^Кадр из видео\s*\((.+)\)$/i,
      (_, t) => `Video frame (${t})`
    ],
    [
      /^([A-Za-z0-9][^А-Яа-яЁё]*?)\s+и\s+([A-Za-z0-9][^А-Яа-яЁё]*)$/,
      (_, a, b) => `${a} & ${b}`
    ],
    // Skip buttons & tooltips
    [
      /^Назад\s+(\d+)с$/,
      (_, n) => `Back ${n}s`
    ],
    [
      /^Вперёд\s+(\d+)с$/,
      (_, n) => `Forward ${n}s`
    ],
    [
      /^Назад на\s+(\d+)\s+секунд[аы]?$/,
      (_, n) => `Back ${n} seconds`
    ],
    [
      /^Вперёд на\s+(\d+)\s+секунд[аы]?$/,
      (_, n) => `Forward ${n} seconds`
    ],
    [
      /^⏪\s*-(\d+)\s*сек$/,
      (_, n) => `⏪ -${n} sec`
    ],
    [
      /^⏩\s*\+(\d+)\s*сек$/,
      (_, n) => `⏩ +${n} sec`
    ],
    [
      /^Кнопки перемотки на\s+(\d+)\s+секунд[аы]?$/,
      (_, n) => `${n}-Second Skip Buttons`
    ],
    [
      /^Отображать кнопки «-(\d+)с» и «\+(\d+)с» на экране плеера$/,
      (_, a, b) => `Show “-${a}s” and “+${b}s” buttons on the player screen`
    ],
    // Disc spin toasts
    [
      /^Перемотка вращением диска включена\s*\((\d+)\s*сек за оборот\)$/,
      (_, n) => `Disc Spin-to-Seek enabled (${n}s per revolution)`
    ],
    [
      /^Вращение диска:\s*(\d+)\s*сек за 1 полный оборот$/,
      (_, n) => `Disc spin step: ${n}s per full revolution`
    ],
    // Lyrics & Sync dynamic strings
    [
      /^Перейти к\s+(.+)$/,
      (_, t) => `Jump to ${t}`
    ],
    [
      /^Умная авто-синхронизация\s*\((.+)\)$/,
      (_, t) => `Smart Auto-Sync (${t})`
    ],
    [
      /^✦ Авто по слогам\s*\(([^•)]+)(?:\s*•\s*вход\s*(.+))?\)$/,
      (_, dur, v) => `✦ Auto by Syllables (${dur}${v ? ` • vocal ${v}` : ""})`
    ],
    [
      /^✦ Подогнать LRC под\s+(.+)$/,
      (_, t) => `✦ Fit LRC to ${t}`
    ],
    [
      /^🪄 Применить \+ подогнать под\s+(.+)$/,
      (_, t) => `🪄 Apply & Fit to ${t}`
    ],
    [
      /^✓ Таймкоды разложены по слогам\s*\((.+)\)$/,
      (_, t) => `✓ Timestamps phrased by syllables (${t})`
    ],
    [
      /^✓ Применён синхронный LRC\s*\((.+)\)$/,
      (_, s) => `✓ Applied synced LRC (${translateCore(s)})`
    ],
    [
      /^✓ Текст загружен и синхронизирован по длине\s*\((.+)\)$/,
      (_, t) => `✓ Lyrics loaded and synced (${t})`
    ],
    [
      /^🎤 Вход вокала зафиксирован на\s+(.+)!$/,
      (_, t) => `🎤 Vocal entry locked at ${t}!`
    ],
    // Video frames & downloads
    [
      /^Кадр\s+(.+)$/,
      (_, t) => `Frame ${t}`
    ],
    [
      /^⬇ Скачать\s*\((.+)\)$/,
      (_, fmt) => `⬇ Download (${fmt})`
    ],
    [
      /^⬇ Скачать Sonora-(.+)\.apk$/,
      (_, v) => `⬇ Download Sonora-${v}.apk`
    ],
    [
      /^⬇ Скачать и обновить\s*\((.+)\)$/,
      (_, v) => `⬇ Download & Update (${v})`
    ],
    [
      /^Поиск треков\s*\((.+)\)\.\.\.$/,
      (_, p) => `Searching tracks (${translateCore(p)})...`
    ],
    [
      /^🔍 Найти больше треков только в\s+(.+)$/,
      (_, p) => `🔍 Search more tracks in ${translateCore(p)}`
    ],
    [
      /^✓ Установлена актуальная версия\s+(.+)$/,
      (_, v) => `✓ Up to date (${v})`
    ],
    [
      /^⬆ Доступна Sonora\s+([^!]+)!\s*Откройте «Настройки → Версии»$/,
      (_, v) => `⬆ Sonora ${v} is available! Open Settings → Versions`
    ],
    [
      /^Версия\s+([^\s]+)\s+\(build #(\d+)\)\s*•\s*(.+)$/,
      (_, v, b, p) => `Version ${v} (build #${b}) • ${translateCore(p)}`
    ],
    // Russian release dates: "6 декабря 2026"
    [
      /^(\d{1,2})\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)\s+(\d{4})$/i,
      (_, d, m, y) => `${MONTHS_RU_TO_EN[m.toLowerCase()] || m} ${d}, ${y}`
    ],
    // Listening stats & hidden tracks & duplicates
    [
      /^Слушали:\s*(.+)$/,
      (_, rest) =>
        `Listened: ${rest
          .replace(/(\d+)\s*ч/g, "$1h")
          .replace(/(\d+)\s*мин/g, "$1m")
          .replace(/(\d+)\s*сек/g, "$1s")
          .replace(/(\d+)\s*раз(?:а)?/g, "$1 plays")}`
    ],
    [
      /^(\d+)\s*раз(?:а)?$/,
      (_, n) => `${n} ${Number(n) === 1 ? "play" : "plays"}`
    ],
    [
      /^(?:Вернуть|Восстановить) скрытые\s*\((\d+)\)$/,
      (_, n) => `Restore Hidden (${n})`
    ],
    [
      /^Автоочистка: убрано дубликатов —\s*(\d+)$/,
      (_, n) => `Cleaned up ${n} duplicate(s)`
    ],
    [
      /^Освобождено\s+([^\s]+)\s+МБ памяти приложения$/,
      (_, mb) => `Freed ${mb} MB of app cache`
    ],
    [
      /^←\s*(Папки|Исполнители)$/,
      (_, k) => `← ${k === "Папки" ? "Folders" : "Artists"}`
    ],
    [
      /^📁 Переместить\s*\((\d+)\s*тр\.\)$/,
      (_, n) => `📁 Move (${n} tr.)`
    ],
    [
      /^Перемещено в папку «(.+)»$/,
      (_, f) => `Moved to folder “${f}”`
    ],
    [
      /^Перемещено в «(.+)»:\s*(\d+)\s*тр\.$/,
      (_, f, n) => `Moved ${n} track(s) to “${f}”`
    ],
    [
      /^Добавлено в очередь:\s*(\d+)\s*тр\.$/,
      (_, n) => `Added ${n} track(s) to queue`
    ],
    [
      /^Запущена очередь «(.+)»$/,
      (_, q) => `Started queue “${translateCore(q)}”`
    ],
    [
      /^Сохранена копия очереди «(.+)»$/,
      (_, q) => `Saved queue copy “${q}”`
    ],
    [
      /^(\d+)\s*\(Тихий минус\)$/,
      (_, v) => `${v} (Softenuation)`
    ]
  ];

  // Substring replacements for mixed inline HTML text fragments (e.g. inside rich descriptions)
  const FRAGMENTS_EN = [
    ["В медиатеке сейчас", "Library currently holds"],
    ["папках. Добавление треков и сканирование без дубликатов.", "folders. Duplicate-free folder import and scanning."],
    ["Поиск по 5 базам текстов (", "Search across 5 lyrics databases ("],
    [") • длина вашего трека:", ") • your track length:"],
    ["Вставьте ссылку на трек, ", "Paste a track, "],
    ["Вставьте", "Paste an"],
    ["-ссылку на трек", " track link from"],
    ["или прямую ссылку на аудиофайл (", "or a direct audio URL ("],
    ["Прямая проверка заголовка аудио (", "Direct binary audio header verification ("],
    ["). Доступность отдельных внешних каталогов зависит от вашего интернет-соединения.", "). Availability of external catalogs depends on your network connection."],
    ["Sonora не хранит и не размещает аудиофайлы на своих серверах — поиск работает локально как клиентский браузер по запросу пользователя.", "Sonora does not host or store any audio files on external servers — network search runs strictly locally at the user's request."],
    ["Инструмент предназначен для личного некоммерческого использования свободных и разрешённых материалов. Пользователь самостоятельно отвечает за соблюдение авторских прав и правил сторонних площадок.", "Intended strictly for personal non-commercial use with authorized or open-license media. The end user is solely responsible for complying with copyright laws and third-party Terms of Service."],
    ["Распространяется «КАК ЕСТЬ» (AS IS) без гарантий по лицензии", "Distributed \"AS IS\" without warranty under"],
    ["Универсальный растягиваемый виджет для рабочего стола Android: автоматически меняет вид от компактного", "Resizable Android home-screen widget: adapts automatically from compact"],
    ["и расширенного", "and expanded"],
    ["и синхронизируется с выбранной темой Sonora.", "while matching your active Sonora theme."],
    ["Откроется наглядная галерея видеороликов (", "Opens your video gallery ("],
    ["). Из видео будет вырезан", "). Sonora extracts"],
    ["только чистый звук", "pure lossless audio only"],
    ["— сам ролик в плеере не сохраняется.", "— the video file itself is never duplicated."],
    ["Укажите название, автора и альбом, выберите понравившийся кадр из видео (или любой свой момент на таймлайне / свою картинку) — обложка и теги сразу вшиваются в трек.", "Set title, artist, and album, and pick any video frame (or custom image) — cover art and tags are embedded straight into the audio file."],
    [" — Старт / Пауза", " — Play / Pause"],
    [" — Перемотка ±15 сек", " — Seek ±15 sec"],
    [" — Мультивыбор", " — Multi-select"],
    ["Долгое нажатие", "Long press"],
    ["Вставьте ссылку на трек, ", "Paste a track, "],
    ["Яндекс Музыки", "Yandex Music"],
    ["или прямую HTTPS-ссылку (", "or direct HTTPS audio link ("],
    ["Сборка ", "Build "],
    [": скачивание треков, альбомов и плейлистов из ", ": download tracks, albums & playlists from "],
    [" без входа!", " with zero login!"],
    ["Умный мост + обложки Spotify", "Smart Bridge + Spotify covers"],
    ["Умный мост + обложки ЯМ", "Smart Bridge + YM covers"],
    ["• Умный мост", "• Smart Bridge"],
    ["• Прямой OAuth 320", "• Direct OAuth 320"],
    [": гибридная загрузка с ", ": hybrid "],
    [" (без входа или OAuth 320 kbps) и скачивание целых ", " downloads (zero-login or OAuth 320 kbps) and full "],
    ["плейлистов / альбомов", "playlist / album"],
    [" по ссылке!", " link downloading!"],
    ["Выбрано: ", "Selected: "]
  ];

  function translateCore(str) {
    if (!str) return str;
    if (str === " до ") return " to ";
    if (str === " и ") return " & ";
    if (str === " в ") return " in ";
    if (str === " или ") return " or ";
    if (str === " с ") return " from ";
    if (str === " из ") return " from ";
    if (/^\s*из\s+\d+\s*$/.test(str)) return str.replace(/из/, "of");
    const trimmed = str.trim();
    if (!trimmed) return str;

    if (Object.prototype.hasOwnProperty.call(EXACT_EN, trimmed)) {
      const lead = str.slice(0, str.indexOf(trimmed));
      const tail = str.slice(str.indexOf(trimmed) + trimmed.length);
      return lead + EXACT_EN[trimmed] + tail;
    }

    for (let i = 0; i < PATTERNS_EN.length; i++) {
      const [re, fn] = PATTERNS_EN[i];
      const m = trimmed.match(re);
      if (m) {
        const lead = str.slice(0, str.indexOf(trimmed));
        const tail = str.slice(str.indexOf(trimmed) + trimmed.length);
        return lead + fn(...m) + tail;
      }
    }

    // Handle "Folder • Album" compound subtitle on Now Playing (e.g. "Night Horizons • Медиатека")
    if (trimmed.includes(" • ")) {
      const parts = trimmed.split(" • ");
      let changed = false;
      const mapped = parts.map((p) => {
        const tp = translateCore(p);
        if (tp !== p) changed = true;
        return tp;
      });
      if (changed) {
        const lead = str.slice(0, str.indexOf(trimmed));
        const tail = str.slice(str.indexOf(trimmed) + trimmed.length);
        return lead + mapped.join(" • ") + tail;
      }
    }

    let out = str;
    for (let i = 0; i < FRAGMENTS_EN.length; i++) {
      const [ruFrag, enFrag] = FRAGMENTS_EN[i];
      if (out.includes(ruFrag)) {
        out = out.split(ruFrag).join(enFrag);
      }
    }
    return out;
  }

  let currentLang = "ru";
  try {
    const rawPrefs = localStorage.getItem("sonora_v1_prefs");
    if (rawPrefs) {
      const parsed = JSON.parse(rawPrefs);
      if (parsed && (parsed.language === "en" || parsed.language === "ru")) {
        currentLang = parsed.language;
      }
    }
  } catch (_) {}

  let isApplyingDom = false;
  let scheduledRaf = false;

  function isProtectedLyricNode(el) {
    if (!el || !el.closest) return false;
    return Boolean(el.closest(LYRIC_TEXT_PROTECT_SELECTOR));
  }

  function processTextNode(node) {
    const parent = node.parentElement;
    if (!parent) return;
    const tag = parent.tagName;
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "TEXTAREA") return;
    if (isProtectedLyricNode(parent)) return;

    const val = node.nodeValue || "";
    if (currentLang === "en") {
      if (node.__sonoraRu === undefined || val !== node.__sonoraEn) {
        node.__sonoraRu = val;
      }
      // Special safeguard for #lyr-tap-cur-inner: only translate system completion message, never song lines
      if (parent.id === "lyr-tap-cur-inner" && val.trim() !== "✓ Все строки размечены!") {
        return;
      }
      const translated = translateCore(node.__sonoraRu);
      node.__sonoraEn = translated;
      if (translated !== val) {
        node.nodeValue = translated;
      }
    } else {
      if (node.__sonoraRu !== undefined && val === node.__sonoraEn) {
        node.nodeValue = node.__sonoraRu;
      }
    }
  }

  function processElementAttrs(el) {
    if (!el || el.nodeType !== 1) return;
    const attrs = ["placeholder", "title", "aria-label"];
    if (!el.__sonoraAttrRu) el.__sonoraAttrRu = {};
    if (!el.__sonoraAttrEn) el.__sonoraAttrEn = {};

    for (let i = 0; i < attrs.length; i++) {
      const attr = attrs[i];
      if (!el.hasAttribute(attr)) continue;
      const curVal = el.getAttribute(attr) || "";
      if (currentLang === "en") {
        if (
          el.__sonoraAttrRu[attr] === undefined ||
          curVal !== el.__sonoraAttrEn[attr]
        ) {
          el.__sonoraAttrRu[attr] = curVal;
        }
        const trVal = translateCore(el.__sonoraAttrRu[attr]);
        el.__sonoraAttrEn[attr] = trVal;
        if (trVal !== curVal) {
          el.setAttribute(attr, trVal);
        }
      } else {
        if (
          el.__sonoraAttrRu[attr] !== undefined &&
          curVal === el.__sonoraAttrEn[attr]
        ) {
          el.setAttribute(attr, el.__sonoraAttrRu[attr]);
        }
      }
    }
  }

  function applyDom(root) {
    const target = root || document.body;
    if (!target || isApplyingDom) return;
    isApplyingDom = true;
    try {
      document.documentElement.lang = currentLang;
      if (currentLang === "en") {
        document.title = "Sonora — Offline Player";
      } else {
        document.title = "Sonora — Офлайн Плеер";
      }

      if (target.nodeType === 1) {
        processElementAttrs(target);
      }
      const walker = document.createTreeWalker(
        target,
        NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
        null
      );
      let n = walker.nextNode();
      while (n) {
        if (n.nodeType === 3) {
          processTextNode(n);
        } else if (n.nodeType === 1) {
          processElementAttrs(n);
        }
        n = walker.nextNode();
      }
    } finally {
      isApplyingDom = false;
    }
  }

  const FAST_SKIP_IDS = new Set([
    "time-current",
    "time-total",
    "hs-widget-live-time",
    "lyr-tap-live-clock",
    "sonora-toast",
    "np-lyrics-scroll",
    "seek-fill",
    "seek-thumb",
    "mini-progress-fill"
  ]);

  let domObserver = null;
  const pendingNodes = new Set();

  function flushPendingNodes() {
    scheduledRaf = false;
    if (currentLang !== "en" || pendingNodes.size === 0) {
      pendingNodes.clear();
      return;
    }
    const batch = Array.from(pendingNodes);
    pendingNodes.clear();
    isApplyingDom = true;
    try {
      for (let i = 0; i < batch.length; i++) {
        const node = batch[i];
        if (!node || !node.isConnected) continue;
        if (node.nodeType === 3) {
          processTextNode(node);
        } else if (node.nodeType === 1) {
          processElementAttrs(node);
          const walker = document.createTreeWalker(
            node,
            NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
            null
          );
          let n = walker.nextNode();
          while (n) {
            if (n.nodeType === 3) processTextNode(n);
            else if (n.nodeType === 1) processElementAttrs(n);
            n = walker.nextNode();
          }
        }
      }
    } finally {
      isApplyingDom = false;
    }
  }

  function ensureObserverState() {
    if (!document.body) return;
    if (currentLang !== "en") {
      if (domObserver) {
        domObserver.disconnect();
      }
      pendingNodes.clear();
      return;
    }
    if (!domObserver) {
      domObserver = new MutationObserver((mutations) => {
        if (isApplyingDom || currentLang !== "en") return;
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          const t = m.target;
          if (!t) continue;
          const el = t.nodeType === 1 ? t : t.parentElement;
          if (!el) continue;
          if (el.id && FAST_SKIP_IDS.has(el.id)) continue;
          if (el.closest && el.closest("#np-lyrics-scroll .np-lyr-line, #textarea-lyrics")) continue;
          if (m.type === "attributes") {
            pendingNodes.add(el);
          } else if (m.addedNodes && m.addedNodes.length > 0) {
            for (let j = 0; j < m.addedNodes.length; j++) {
              pendingNodes.add(m.addedNodes[j]);
            }
          } else if (m.type === "characterData") {
            pendingNodes.add(t);
          }
        }
        if (pendingNodes.size > 0 && !scheduledRaf) {
          scheduledRaf = true;
          Promise.resolve().then(flushPendingNodes);
        }
      });
    }
    domObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["placeholder", "title", "aria-label"]
    });
  }

  function syncNativeBridge(lang) {
    try {
      if (window.SonoraAndroid && typeof window.SonoraAndroid.setAppLanguage === "function") {
        window.SonoraAndroid.setAppLanguage(lang);
      }
    } catch (_) {}
  }

  function setLanguage(lang) {
    const norm = lang === "en" ? "en" : "ru";
    const changed = norm !== currentLang;
    currentLang = norm;
    syncNativeBridge(norm);
    ensureObserverState();
    if (norm === "en" || changed) {
      applyDom(document.body);
    } else {
      document.documentElement.lang = "ru";
    }
    if (changed) {
      try {
        window.dispatchEvent(new CustomEvent("sonora:langchange", { detail: { lang: norm } }));
      } catch {}
    }
    return norm;
  }

  function getLanguage() {
    return currentLang;
  }

  function tr(text) {
    if (currentLang !== "en" || typeof text !== "string") return text;
    return translateCore(text);
  }

  function initObserver() {
    syncNativeBridge(currentLang);
    ensureObserverState();
    if (currentLang === "en") {
      applyDom(document.body);
    } else {
      document.documentElement.lang = "ru";
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initObserver, { once: true });
  } else {
    initObserver();
  }

  window.SonoraI18n = {
    SUPPORTED_LANGUAGES,
    getLanguage,
    setLanguage,
    t: tr,
    tr,
    applyDom
  };
})();
