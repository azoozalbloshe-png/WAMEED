import { ReactNode, useState } from "react";
import { Check, Globe, Moon, Sun } from "lucide-react";
import { useLanguage } from "../../contexts/LanguageContext";
import { useTheme } from "../../contexts/ThemeContext";
import BrandLogo from "./BrandLogo";

export default function AuthLayout({
  children,
  compact = false,
}: {
  children: ReactNode;
  compact?: boolean;
}) {
  const { language, setLanguage } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const [languageOpen, setLanguageOpen] = useState(false);
  const isArabic = language === "ar";

  return (
    <main className="auth-screen" dir={isArabic ? "rtl" : "ltr"}>
      <section className={`auth-card ${compact ? "auth-card-compact" : ""}`}>
        <div className="mb-6 flex items-center justify-end gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => setLanguageOpen((open) => !open)}
              aria-label={isArabic ? "تغيير اللغة" : "Change language"}
              aria-expanded={languageOpen}
              aria-haspopup="menu"
              title={isArabic ? "اللغة" : "Language"}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--wameed-border)] bg-[var(--wameed-surface)] text-[var(--wameed-text)] transition-colors hover:bg-[var(--brand-soft)]"
            >
              <Globe size={18} aria-hidden="true" />
            </button>

            {languageOpen && (
              <div
                role="menu"
                aria-label={isArabic ? "اختيار اللغة" : "Choose language"}
                className="absolute end-0 top-12 z-50 min-w-36 overflow-hidden rounded-xl border border-[var(--wameed-border)] bg-[var(--wameed-surface)] p-1 shadow-xl"
              >
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={isArabic}
                  onClick={() => {
                    setLanguage("ar");
                    setLanguageOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm text-[var(--wameed-text)] transition-colors hover:bg-[var(--brand-soft)]"
                >
                  العربية
                  {isArabic && <Check size={15} />}
                </button>
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={!isArabic}
                  onClick={() => {
                    setLanguage("en");
                    setLanguageOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm text-[var(--wameed-text)] transition-colors hover:bg-[var(--brand-soft)]"
                >
                  English
                  {!isArabic && <Check size={15} />}
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark"
                ? isArabic ? "تفعيل الوضع الفاتح" : "Switch to light mode"
                : isArabic ? "تفعيل الوضع الداكن" : "Switch to dark mode"
            }
            title={
              theme === "dark"
                ? isArabic ? "الوضع الفاتح" : "Light mode"
                : isArabic ? "الوضع الداكن" : "Dark mode"
            }
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--wameed-border)] bg-[var(--wameed-surface)] text-[var(--wameed-text)] transition-colors hover:bg-[var(--brand-soft)]"
          >
            {theme === "dark" ? (
              <Sun size={18} aria-hidden="true" />
            ) : (
              <Moon size={18} aria-hidden="true" />
            )}
          </button>
        </div>

        {children}
      </section>
    </main>
  );
}

export function AuthHeader({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <header className="auth-header">
      <BrandLogo />
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </header>
  );
}
