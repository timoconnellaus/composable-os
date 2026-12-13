// The choices an exercise's fields declare (stage 41): the pack's manifest declares them, and the
// bank's screens say a value's words from them. Theme, equipment and joints are lists an admin
// may add to (`editableOptions`); a value added there has no words here, and is shown as it is.
export const EXERCISE_OPTIONS = {
  theme: [
    { value: "mobility", label: "Mobility" },
    { value: "strength", label: "Strength" },
    { value: "handstands", label: "Handstands" },
    { value: "skill", label: "Skill" },
    { value: "conditioning", label: "Conditioning" },
  ],
  level: [
    { value: "beginner", label: "Beginner" },
    { value: "intermediate", label: "Intermediate" },
    { value: "advanced", label: "Advanced" },
  ],
  equipment: [
    { value: "none", label: "None" },
    { value: "rings", label: "Rings" },
    { value: "bar", label: "Bar" },
    { value: "parallettes", label: "Parallettes" },
    { value: "kettlebell", label: "Kettlebell" },
    { value: "dumbbell", label: "Dumbbell" },
    { value: "barbell", label: "Barbell" },
    { value: "band", label: "Band" },
    { value: "box", label: "Box" },
  ],
  joints: [
    { value: "shoulders", label: "Shoulders" },
    { value: "wrists", label: "Wrists" },
    { value: "spine", label: "Spine" },
    { value: "hips", label: "Hips" },
    { value: "legs", label: "Legs" },
    { value: "core", label: "Core" },
    { value: "upper", label: "Upper body" },
  ],
  measure: [
    { value: "weight_reps", label: "Weight and reps" },
    { value: "reps", label: "Reps" },
    { value: "time", label: "Time" },
    { value: "hold", label: "Hold" },
    { value: "distance", label: "Distance" },
  ],
} as const satisfies Record<string, readonly { value: string; label: string }[]>;
