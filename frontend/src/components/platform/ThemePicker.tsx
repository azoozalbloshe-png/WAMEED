import { Moon, Sun } from "lucide-react";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";

export default function ThemePicker() {
  const { theme, setTheme } = useTheme();
  const { tr } = useLanguage();

  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="mb-3 text-sm font-bold">{tr("Appearance")}</legend>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={theme === "light"}
            onClick={() => setTheme("light")}
            className={`btn ${theme === "light" ? "btn-primary" : ""}`}
          >
            <Sun size={18} />
            {tr("Light")}
          </button>
          <button
            type="button"
            aria-pressed={theme === "dark"}
            onClick={() => setTheme("dark")}
            className={`btn ${theme === "dark" ? "btn-primary" : ""}`}
          >
            <Moon size={18} />
            {tr("Dark")}
          </button>
        </div>
      </fieldset>
    </div>
  );
}
