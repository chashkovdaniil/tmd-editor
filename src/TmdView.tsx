import { FileView, Notice, TFile, WorkspaceLeaf } from "obsidian";
import * as React from "react";
import * as ReactDOM from "react-dom";
import { SqliteDashboard, SqliteDashboardError } from "./components/SqliteDashboard";
import { isSqliteDashboardCandidate, isSqliteDashboardMarker, readSqliteDashboard, readSqliteExercises, readWorkoutDetails, saveWorkoutSets, sqliteDashboardPath } from "./sqliteCatalog";
import { watchSqliteDashboard } from "./sqliteDashboardWatch";
import { TmdEditor } from "./components/TmdEditor";
import { loadExerciseCatalog } from "./exerciseCatalog";
import type TmdPlugin from "./main";
import type { TmdFile } from "./TmdParser";
import type { WorkoutStore } from "./workoutStore";

export const TMD_VIEW_TYPE = "tmd-view";

export class TmdView extends FileView {
  private generation = 0;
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

  private showStatus(message: string) {
    ReactDOM.render(
      <div style={{ padding: 32, color: "var(--text-muted)", textAlign: "center" }}>
        {message}
      </div>,
      this.containerEl.children[1]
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
        ReactDOM.render(
          <SqliteDashboardError error={String(error)} retry={refresh} />,
          this.containerEl.children[1]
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

    ReactDOM.render(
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
      />,
      this.containerEl.children[1]
    );
  }

  private async openDashboard(file: TFile, generation: number) {
    const vault = this.app.vault;
    let snapshot: Awaited<ReturnType<typeof readSqliteDashboard>> | undefined;

    const loadCatalog = () => readSqliteExercises(vault, file);
    const loadWorkout = (id: number) => readWorkoutDetails(vault, file, id);

    const paint = (syncError?: string) => {
      if (generation !== this.generation) return;
      ReactDOM.render(
        snapshot ? (
          <SqliteDashboard key={generation} {...snapshot} syncError={syncError} loadWorkout={loadWorkout}
            loadCatalog={loadCatalog}
            onSaveSets={(baseline, changes, exercises) => saveWorkoutSets(vault, file, baseline, changes, exercises)}
            schedule={this.plugin.settings.trainingSchedule}
            onSaveSchedule={plan => this.plugin.saveTrainingSchedule(plan)} />
        ) : <SqliteDashboardError error={syncError ?? ""} />,
        this.containerEl.children[1]
      );
    };

    const watch = watchSqliteDashboard(vault, () => file.parent ? sqliteDashboardPath(file) : null, async () => {
      try {
        snapshot = await readSqliteDashboard(vault, file);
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
  }

  async onClose() {
    this.generation++;
    this.clearDashboard();
    ReactDOM.unmountComponentAtNode(this.containerEl.children[1]);
  }
}
