# Memory Bank: tmd-editor

## Project Brief

Obsidian-плагин для просмотра и редактирования файлов тренировок с расширением
`.tmd`. Пользователь работает с упражнениями и подходами в React-интерфейсе вместо
сырого Markdown. Плагин создаёт и открывает `.tmd`-файлы из контекстного меню
vault, автосохраняет изменения и поддерживает переименование файла из редактора.

Текущая версия: `0.1.25` (`manifest.json`, `package.json`).

---

## System Architecture

Компоненты и поток данных:

- **`TmdPlugin`** (`src/main.ts`) — точка входа Obsidian: загрузка настроек,
  регистрация `TmdView` для расширения `.tmd`, контекстное меню файлового
  дерева, вкладка настроек `TmdSettingTab`.
- **`TmdView`** (`src/TmdView.tsx`) — `FileView`: читает `TFile` через vault,
  вызывает `parseTmd`, монтирует `TmdEditor` через `ReactDOM.render`, при
  изменениях сериализует через `serializeTmd` и пишет в vault (`vault.modify`).
- **`TmdEditor`** (`src/components/TmdEditor.tsx`) — React UI: локальное состояние
  тренировки, модальные диалоги, таблицы подходов; сохранение делегирует
  колбэку `refTmd`.
- **`TimerWidget`** (`src/components/TimerWidget.tsx`) — плавающий таймер отдыха
  на 3 минуты; включается из редактора по настройке плагина.
- **`TmdParser`** (`src/TmdParser.ts`) — типы `TmdFile`/`TmdExercise`, функции
  `parseTmd` и `serializeTmd`; единый контракт формата `.tmd`.

Сборка: esbuild бандлит `src/main.ts` в `dist/main.js`; `obsidian` — external.
CI (`npm run ci:build`) выполняет `npm ci` + `npm run build`. Push в `main`
автоматически поднимает patch-версию и создаёт release с артефактами.

---

## Project Structure

```
tmd-editor/
├── src/
│   ├── main.ts                 # TmdPlugin, TmdSettings, TmdSettingTab
│   ├── TmdView.tsx             # FileView, mount TmdEditor, autosave
│   ├── TmdParser.ts            # parseTmd, serializeTmd, типы
│   └── components/
│       ├── TmdEditor.tsx       # основной React-редактор
│       └── TimerWidget.tsx     # таймер 3:00 (pause/resume/stop)
├── types/
│   └── obsidian.d.ts           # локальные типы Obsidian API
├── scripts/
│   ├── bump-version.mjs        # bump manifest/package/lock
│   └── ci-build.sh             # npm ci && npm run build
├── dist/                       # main.js, manifest.json (postbuild)
├── .github/workflows/ci.yml    # build на PR, release на push main
├── manifest.json               # id: tmd-editor, minAppVersion: 0.15.0
├── package.json                # esbuild, react 18
├── AGENTS.md                   # краткий гайд для агентов/разработчиков
├── Instruction.md, Startup.md  # заметки по запуску
└── memorybank.md               # этот файл
```

Ключевые интерфейсы:

```typescript
// src/TmdParser.ts
interface TmdExercise {
  name: string;
  note?: string;
  table: string[][];
}

interface TmdFile {
  title?: string;
  exercises: TmdExercise[];
}

// src/main.ts
interface TmdSettings {
  showAutoSaveNotification: boolean;
  showQuotes: boolean;
  showTimer: boolean;
  showGreeting: boolean;
}
```

Формат `.tmd`:

- заголовок тренировки: `[[текст]]` (опционально);
- упражнение: `### название`;
- примечание: строки `> ...` сразу после заголовка упражнения;
- таблица подходов: markdown-таблица; первая строка — заголовки колонок
  (обычно `Вес`, `Повторы`), строка `| --- |` при парсинге пропускается.

---

## Patterns and Examples

### parseTmd / serializeTmd

Контекст: любое изменение формата `.tmd` — правки в обе функции в
`src/TmdParser.ts`.

```typescript
const tmd = parseTmd(await vault.read(file));
const content = serializeTmd(tmd);
await vault.modify(file, content);
```

Round-trip должен сохранять структуру упражнений, примечаний и таблиц. Парсер
пропускает пустые строки и separator-строки таблицы (только `-` в ячейках).

### dirty + автосохранение

Контекст: любое пользовательское изменение в `TmdEditor`.

```typescript
// TmdEditor: после мутации состояния
setDirty(true);

// эффект — сохранение только при dirty
React.useEffect(() => {
  if (dirty && refTmd) refTmd(tmd);
}, [tmd, dirty, refTmd]);

// TmdView: refTmd пишет в vault
const refTmd = async (newTmd: TmdFile) => {
  this.tmdFile = newTmd;
  await this.app.vault.modify(this.file, serializeTmd(this.tmdFile));
  if (this.plugin.settings.showAutoSaveNotification) {
    new Notice("Файл автосохранён");
  }
};
```

При открытии файла `initialTmd` сбрасывает `tmd` и `dirty=false` — автосохранение
не срабатывает.

### Сброс состояния при смене файла

Контекст: `TmdEditor` получает новый `tmd` prop при `onLoadFile` в `TmdView`.

```typescript
React.useEffect(() => {
  setTmd(initialTmd);
  setDirty(false);
}, [initialTmd]);
```

### Иконки Obsidian в React

Контекст: кнопки в `TmdEditor`, `TimerWidget`; не использовать emoji вместо иконок
действий.

```typescript
import { IconName, setIcon } from "obsidian";

const ObsidianIcon: React.FC<{ icon: IconName }> = ({ icon }) => {
  const iconRef = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    if (iconRef.current) {
      iconRef.current.textContent = "";
      setIcon(iconRef.current, icon);
    }
  }, [icon]);
  return <span ref={iconRef} aria-hidden="true" />;
};

// Примеры: "pencil", "trash-2", "copy", "eraser", "refresh-cw", "timer"
```

### Прокидывание настроек в UI

Контекст: флаги из `TmdPlugin.settings` → `TmdView` → props `TmdEditor`.

| Настройка | Где применяется |
|-----------|-----------------|
| `showAutoSaveNotification` | `Notice` после `vault.modify` в `TmdView` |
| `showQuotes` | блок цитаты в `TmdEditor` |
| `showTimer` | рендер `<TimerWidget />` |
| `showGreeting` | приветствие по времени суток |

Настройки: `loadData`/`saveData` в `TmdPlugin`; переключатели в `TmdSettingTab`.

### Цитаты

Контекст: опциональный блок в начале редактора (`showQuotes`).

- путь к файлу захардкожен: `Работа над собой 🥃/Цитаты.md`;
- формат строк: `1. текст цитаты`, `2. ...`;
- `parseQuotes` + `pickRandom`; кнопка refresh перечитывает файл.

### Контекстное меню (main.ts)

Контекст: событие `file-menu` на файловом дереве.

- **Create tmd file** — шаблон с одним упражнением, имя `dd.MM.YY` (+ суффикс
  при коллизии), открытие в новом leaf.
- **Duplicate as tmd** — для `.md`: копия содержимого с расширением `.tmd`,
  имя `basename(d)`.

### Действия над подходами (TmdEditor)

Контекст: строки таблицы кроме заголовка (`rIdx !== 0`).

- **copy** — скопировать значения из предыдущей строки;
- **eraser** — очистить все ячейки строки;
- **delete** (icon) — очистить только вторую колонку («Повторы»);
- **trash-2** — удалить строку подхода.

### TimerWidget

Контекст: `position: fixed`, `bottom: 80`, `right: 24`; длительность 180 с.

Состояния: `idle` → `running` ↔ `paused` → `idle`. Прогресс — SVG stroke-dashoffset
по периметру «pill». По окончании таймер сбрасывается без звука/Notice.

### Монтирование React в FileView

Контекст: `TmdView.renderEditor()` — legacy API React 17:

```typescript
ReactDOM.render(<TmdEditor ... />, this.containerEl.children[1]);
// onClose:
ReactDOM.unmountComponentAtNode(this.containerEl.children[1]);
```

Loader «Загрузка...» показывается до завершения `onLoadFile`.

---

## Известные ограничения

- Заголовок тренировки `[[...]]` только отображается; редактирования в UI нет.
- Путь к файлу цитат не настраивается.
- Unit-тестов парсера нет; `npm run build` не запускает `tsc --noEmit`.
- `TmdView.plugin` типизирован как `any`; в `main.ts` есть `@ts-ignore` для `Notice`.
- `ReactDOM.render` deprecated в React 18.

---

## Идеи для развития

- drag-and-drop упражнений/подходов;
- undo/history;
- unit-тесты `parseTmd`/`serializeTmd` (round-trip);
- настраиваемый путь к цитатам;
- редактирование заголовка тренировки в UI;
- миграция на `createRoot`.
