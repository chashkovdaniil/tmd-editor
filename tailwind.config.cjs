/** @type {import("tailwindcss").Config} */
module.exports = {
  // Obsidian plugins share the host document. Do not reset or style other screens.
  content: {
    relative: true,
    files: [
      "./src/components/SqliteDashboard.tsx",
      "./src/components/WorkoutArchive.tsx",
      "./src/components/WorkoutCatalog.tsx",
      "./src/components/ExerciseHistory.tsx",
      "./src/components/CatalogForm.tsx",
      "./src/components/WorkoutDetails.tsx",
      "./src/components/WorkoutSummaryPreview.tsx",
      "./src/components/WorkoutMetadataDialog.tsx",
      "./src/components/WorkoutExerciseDialog.tsx",
      "./src/components/TrainingScheduleSettings.tsx",
      "./src/components/shadcn/**/*.tsx",
    ],
  },
  prefix: "tmd-",
  important: ".tmd-shadcn",
  corePlugins: { preflight: false },
  theme: {
    extend: {
      colors: {
        background: "var(--tmd-background)",
        foreground: "var(--tmd-foreground)",
        card: "var(--tmd-card)",
        popover: "var(--tmd-card)",
        "popover-foreground": "var(--tmd-foreground)",
        "card-foreground": "var(--tmd-foreground)",
        primary: "var(--tmd-primary)",
        "primary-foreground": "var(--tmd-primary-foreground)",
        secondary: "var(--tmd-secondary)",
        "secondary-foreground": "var(--tmd-foreground)",
        muted: "var(--tmd-secondary)",
        "muted-foreground": "var(--tmd-muted-foreground)",
        accent: "var(--tmd-hover)",
        "accent-foreground": "var(--tmd-foreground)",
        destructive: "var(--tmd-destructive)",
        "destructive-foreground": "var(--tmd-primary-foreground)",
        border: "var(--tmd-border)",
        input: "var(--tmd-border)",
        ring: "var(--tmd-primary)",
      },
      borderRadius: { md: "10px", xl: "16px" },
      boxShadow: {
        sm: "none",
        DEFAULT: "0 10px 30px rgba(0,0,0,.06)",
      },
    },
  },
};
