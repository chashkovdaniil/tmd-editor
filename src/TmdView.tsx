import { FileView, Notice, TFile, WorkspaceLeaf } from "obsidian";
import * as React from "react";
import * as ReactDOM from "react-dom";
import { SqliteDashboard, SqliteDashboardError } from "./components/SqliteDashboard";
import { saveSqliteSchedule, readPreviousSets, deleteWorkout, readExerciseHistory, saveCatalogItem, isSqliteDashboardCandidate, isSqliteDashboardMarker, readSqliteDashboard, readSqliteExercises, readWorkoutDetails, saveWorkoutSets, sqliteDashboardPath } from "./sqliteCatalog";
import { watchSqliteDashboard } from "./sqliteDashboardWatch";
import { TmdModalApp } from "./components/TmdModal";
import { TmdEditor } from "./components/TmdEditor";
import { MobileToolbarSpace } from "./components/MobileToolbarSpace";
import { usesMobileToolbar } from "./mobileToolbar";
import { loadExerciseCatalog } from "./exerciseCatalog";
import type TmdPlugin from "./main";
import type { TmdFile } from "./TmdParser";
import type { WorkoutStore } from "./workoutStore";

export const TMD_VIEW_TYPE = "tmd-view";

export class TmdView extends FileView {
  private generation = 0;
  private workoutFlush: { current?: () => Promise<void> } = {};
  private stopDashboard?: () => void;

  constructor(leaf: WorkspaceLeaf, private plugin: TmdPlugin, private store: WorkoutStore) {
    super(leaf);
  }

  getViewType() {
    return TMD_VIEW_TYPE;
  }

  getDisplayText() {
    return "TMD Workout Editor";
  }

  private renderScreen(screen: React.ReactElement) {
    ReactDOM.render(
      <TmdModalApp.Provider value={this.app}>
        {usesMobileToolbar() ? <>{screen}<MobileToolbarSpace /></> : screen}
      </TmdModalApp.Provider>, this.containerEl.children[1]);
  }

  private showStatus(message: string) {
    this.renderScreen(
      <div style={{ padding: 32, color: "var(--text-muted)", textAlign: "center" }}>
        {message}
      </div>
    );
  }

  async onLoadFile(file: TFile) {
    this.clearDashboard();
    const generation = ++this.generation;
    const session = {};
    this.showStatus("Загрузка...");
    if (isSqliteDashboardCandidate(file)) {
      const refresh = () => {
        if (generation === this.generation) void this.onLoadFile(file);
      };
      try {
        const marker = await this.app.vault.read(file);
        if (generation !== this.generation) return;
        if (isSqliteDashboardMarker(marker)) {
          await this.openDashboard(file, generation);
          return;
        }
      } catch (error) {
        if (generation !== this.generation) return;
        this.renderScreen(
          <SqliteDashboardError error={String(error)} retry={refresh} />
        );
        return;
      }
    }

    let tmd: TmdFile;
    try {
      tmd = await this.store.load(file, session);
    } catch (error) {
      if (generation !== this.generation) return;
      const message = "Не удалось открыть тренировку. " + String(error);
      this.showStatus(message);
      new Notice(message);
      return;
    }
    if (generation !== this.generation) return;

    // Bind writes to this session's file, even if the leaf navigates during a save.
    const save = async (changed: TmdFile) => {
      try {
        await this.store.save(file, changed, session);
        if (generation === this.generation && this.plugin.settings.showAutoSaveNotification) {
          new Notice("Файл автосохранён");
        }
      } catch (error) {
        new Notice("Не удалось сохранить " + file.name + ". " + String(error));
      }
    };

    this.renderScreen(
      <TmdEditor
        key={generation}
        tmd={tmd}
        refTmd={save}
        file={file}
        app={this.app}
        renameFile={async newPath => {
          try {
            await this.store.rename(file, newPath);
          } catch (error) {
            new Notice("Не удалось переименовать тренировку. " + String(error));
            throw error;
          }
        }}
        loadExercises={() => loadExerciseCatalog(this.app.vault.adapter, file.path)}
        showQuotes={this.plugin.settings.showQuotes}
        showTimer={this.plugin.settings.showTimer}
        showGreeting={this.plugin.settings.showGreeting}
      />
    );
  }

  private async openDashboard(file: TFile, generation: number) {
    const vault = this.app.vault;
    let snapshot: Awaited<ReturnType<typeof readSqliteDashboard>> | undefined;

    const loadCatalog = () => readSqliteExercises(vault, file);
    const loadPreviousSets = (date: string, intensity: "light" | "heavy", id: number) =>
      readPreviousSets(vault, file, date, intensity, id);
    const loadHistory = (id: number) => readExerciseHistory(vault, file, id);
    const loadWorkout = (id: number) => readWorkoutDetails(vault, file, id);

    const paint = (syncError?: string) => {
      if (generation !== this.generation) return;
      this.renderScreen(
        snapshot ? (
          <SqliteDashboard workoutFlush={this.workoutFlush} key={generation} {...snapshot} syncError={syncError} loadWorkout={loadWorkout}
            loadCatalog={loadCatalog} loadPreviousSets={loadPreviousSets} loadHistory={loadHistory}
            onSaveCatalogItem={(baseline, next) => saveCatalogItem(vault, file, baseline, next)}
            onDeleteWorkout={baseline => deleteWorkout(vault, file, baseline)}
            onSaveSets={(baseline, changes, exercises, metadata) => saveWorkoutSets(vault, file, baseline, changes, exercises, metadata)}
            onSaveSchedule={async (plan, baseline) => {
              await saveSqliteSchedule(vault, file, plan, baseline);
              if (snapshot && generation === this.generation) {
                snapshot = { ...snapshot, schedule: plan };
                paint();
              }
            }} />
        ) : <SqliteDashboardError error={syncError ?? ""} />
      );
    };

    const watch = watchSqliteDashboard(vault, () => file.parent ? sqliteDashboardPath(file) : null, async () => {
      try {
        let current = await readSqliteDashboard(vault, file);
        const legacy = this.plugin.settings.trainingSchedule;
        if (generation !== this.generation) return false;
        if (!snapshot && current.version === 2 && current.workouts && !current.schedule &&
            !current.scheduleError && legacy) {
          // Another device may have populated the singleton since our first read.
          let migrationError: unknown;
          try {
            await saveSqliteSchedule(vault, file, legacy, null);
          } catch (error) {
            migrationError = error;
          }
          current = await readSqliteDashboard(vault, file);
          if (!current.schedule && migrationError) {
            new Notice("Не удалось перенести расписание. " + String(migrationError));
          }
        }
        snapshot = current;
        paint();
        return true;
      } catch (error) {
        paint(String(error));
        return false;
      }
    });
    this.stopDashboard = watch.stop;
    await watch.initial;
  }

  private clearDashboard() {
    this.stopDashboard?.();
    this.stopDashboard = undefined;
  }

  async onOpen() {
    this.showStatus("Загрузка...");
  }

  async onUnloadFile() {
    this.generation++;
    this.clearDashboard();
    await this.workoutFlush.current?.();
  }

  async onClose() {
    try {
      await this.onUnloadFile();
    } finally {
      ReactDOM.unmountComponentAtNode(this.containerEl.children[1]);
    }
  }
}
