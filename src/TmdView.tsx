import { FileView, Notice, TFile, WorkspaceLeaf } from "obsidian";
import * as React from "react";
import * as ReactDOM from "react-dom";
import { TmdEditor } from "./components/TmdEditor";
import { loadExerciseCatalog } from "./exerciseCatalog";
import type TmdPlugin from "./main";
import type { TmdFile } from "./TmdParser";
import type { WorkoutStore } from "./workoutStore";

export const TMD_VIEW_TYPE = "tmd-view";

export class TmdView extends FileView {
  private generation = 0;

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
    const generation = ++this.generation;
    const session = {};
    this.showStatus("Загрузка...");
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

  async onOpen() {
    this.showStatus("Загрузка...");
  }

  async onClose() {
    this.generation++;
    ReactDOM.unmountComponentAtNode(this.containerEl.children[1]);
  }
}
