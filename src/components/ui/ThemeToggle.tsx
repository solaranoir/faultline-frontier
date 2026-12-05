import { THEME_LABELS, THEMES } from "../../theme/theme";
import { useTheme } from "../../theme/ThemeProvider";
import { IconButton } from "./Button";

const ICONS = { "high-noon": "sun", midnight: "moon" } as const;

/**
 * Two pressed-state buttons in a labelled group: "High Noon" and
 * "Midnight Watch". Choosing one saves it (docs/adr/0004-themes.md).
 */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <div role="group" aria-label="Theme" className="flex gap-1">
      {THEMES.map((option) => (
        <IconButton
          key={option}
          icon={ICONS[option]}
          label={THEME_LABELS[option]}
          variant="tertiary"
          pressed={theme === option}
          onClick={() => setTheme(option)}
        />
      ))}
    </div>
  );
}
