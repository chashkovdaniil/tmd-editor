import { App, Notice, Plugin, PluginSettingTab, Setting, TFile, TFolder } from "obsidian";
import { prepareSqliteCatalog } from "./sqliteCatalog";
import { validTrainingSchedule, type TrainingSchedule } from "./trainingSchedule";
import { WorkoutStore } from "./workoutStore";
import { TmdView, TMD_VIEW_TYPE } from "./TmdView";

interface TmdSettings {
  showAutoSaveNotification: boolean;
  showQuotes: boolean;
  showTimer: boolean;
  showGreeting: boolean;
  trainingSchedule: TrainingSchedule | null;
}

const DEFAULT_SETTINGS: TmdSettings = {
  showAutoSaveNotification: true,
  showQuotes: true,
  showTimer: true,
  showGreeting: true,
  trainingSchedule: null,
};

export default class TmdPlugin extends Plugin {
  settings: TmdSettings = DEFAULT_SETTINGS;
  private unloaded = false;

  async onload() {
    await this.loadSettings();
    this.addSettingTab(new TmdSettingTab(this.app, this));

    const store = new WorkoutStore(this.app.vault);
    this.registerView(TMD_VIEW_TYPE, leaf => new TmdView(leaf, this, store));
    this.registerExtensions(["tmd"], TMD_VIEW_TYPE);

    let sqliteCatalogRunning = false;
    const runSqliteCatalog = async (manual: boolean) => {
      if (this.unloaded || sqliteCatalogRunning) return;
      sqliteCatalogRunning = true;
      try {
        const result = await prepareSqliteCatalog(this.app.vault);
        const { status, path } = result;
        if (status === "created") {
          new Notice(`${path}: создан пустой каталог SQLite.`);
        } else if (manual) {
          new Notice(`Файл ${path} уже есть. Он не изменён.`);
        }
        if ("dashboardPath" in result) {
          new Notice(`${result.dashboardPath}: обзор структуры SQLite.`);
        }
      } catch (error) {
        new Notice("Не удалось подготовить каталог SQLite: " + String(error));
      } finally {
        sqliteCatalogRunning = false;
      }
    };
    this.addCommand({
      id: "prepare-sqlite-catalog",
      name: "Подготовить каталог SQLite",
      callback: () => runSqliteCatalog(true),
    });
    this.app.workspace.onLayoutReady(() => runSqliteCatalog(false));

    this.registerEvent(this.app.workspace.on("file-menu", (menu, file) => {
      const folder = file instanceof TFolder ? file : file.parent;
      if (folder) {
        menu.addItem(item => item.setTitle("Create tmd file")
          .setIcon("plus-square")
          .onClick(() => this.openNewWorkout(() => store.create(folder))));
      }
      if (file instanceof TFile && ["md", "tmd"].includes(file.extension.toLowerCase())) {
        menu.addItem(item => item.setTitle(file.extension === "md" ? "Duplicate as tmd" : "Дублировать тренировку")
          .setIcon("copy")
          .onClick(() => this.openNewWorkout(() => store.duplicate(file))));
      }
    }));
  }

  private async openNewWorkout(create: () => Promise<TFile>) {
    try {
      const newFile = await create();
      await this.app.workspace.getLeaf(true).openFile(newFile, { active: true });
    } catch (error) {
      new Notice("Ошибка создания или открытия тренировки. " + String(error));
    }
  }

  onunload() {
    this.unloaded = true;
    console.log("[TMD] Плагин выгружен, удаляю кастомные view");
    this.app.workspace.detachLeavesOfType(TMD_VIEW_TYPE);
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    if (!validTrainingSchedule(this.settings.trainingSchedule)) this.settings.trainingSchedule = null;
  }

  async saveTrainingSchedule(plan: TrainingSchedule) {
    if (!validTrainingSchedule(plan)) throw new Error("Параметры расписания недействительны.");
    const previous = this.settings.trainingSchedule;
    this.settings.trainingSchedule = plan;
    try {
      await this.saveSettings();
    } catch (error) {
      this.settings.trainingSchedule = previous;
      throw error;
    }
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
}

class TmdSettingTab extends PluginSettingTab {
  plugin: TmdPlugin;

  constructor(app: App, plugin: TmdPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h2", { text: "TMD Editor Settings" });

    new Setting(containerEl)
      .setName("Показывать уведомление об автосохранении")
      .setDesc("Включить/выключить уведомление 'Файл автосохранён' при сохранении изменений")
      .addToggle(toggle => toggle
        .setValue(this.plugin.settings.showAutoSaveNotification)
        .onChange(async (value) => {
          this.plugin.settings.showAutoSaveNotification = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName("Показ цитат")
      .setDesc("Показывать случайную цитату из файла «Цитаты.md»")
      .addToggle(toggle => toggle
        .setValue(this.plugin.settings.showQuotes)
        .onChange(async (value) => {
          this.plugin.settings.showQuotes = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName("Показ таймера")
      .setDesc("Показывать кнопку таймера на 3 минуты в правом нижнем углу редактора")
      .addToggle(toggle => toggle
        .setValue(this.plugin.settings.showTimer)
        .onChange(async (value) => {
          this.plugin.settings.showTimer = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName("Показ приветствия")
      .setDesc("Показывать приветствие в начале редактора в зависимости от времени суток")
      .addToggle(toggle => toggle
        .setValue(this.plugin.settings.showGreeting)
        .onChange(async (value) => {
          this.plugin.settings.showGreeting = value;
          await this.plugin.saveSettings();
        }));
  }
}
