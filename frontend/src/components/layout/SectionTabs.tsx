import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { usePermissions } from "../../contexts/PermissionsContext";
import { matchesPath, visibleGroups } from "./workspaceNavigation";

export default function SectionTabs() {
  const location = useLocation();
  const { user } = useAuth();
  const { tr } = useLanguage();
  const { can } = usePermissions();

  const groups = visibleGroups((resource) =>
    user?.role === "super_admin" ? true : can(resource),
  );

  const currentGroup = groups.find((group) =>
    group.matches.some((prefix) =>
      matchesPath(location.pathname, prefix),
    ),
  );

  if (!currentGroup || currentGroup.tabs.length < 2) {
    return null;
  }

  return (
    <nav
      aria-label={tr("Section navigation")}
      className="workspace-tabs mb-6 flex items-center gap-2 border-b border-[var(--wameed-border)] pb-3"
    >
      {currentGroup.tabs.map(({ path, label, icon: Icon }) => {
        const active =
          path === "/reports"
            ? location.pathname === path
            : matchesPath(location.pathname, path);

        return (
          <Link
            key={path}
            to={path}
            aria-current={active ? "page" : undefined}
            className={`workspace-tab inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-colors ${
              active
                ? "workspace-tab-active"
                : "muted hover:bg-[var(--brand-soft)]"
            }`}
          >
            <Icon size={17} aria-hidden="true" />
            {tr(label)}
          </Link>
        );
      })}
    </nav>
  );
}
