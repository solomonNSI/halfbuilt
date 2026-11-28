"use client";

export type MeSectionId = "meetups" | "me-twins" | "me-projects";

type Tab = { id: MeSectionId; label: string; count: number };

type MeSectionNavProps = {
  tabs: Tab[];
  active: MeSectionId;
  onSelect: (id: MeSectionId) => void;
};

export function MeSectionNav({ tabs, active, onSelect }: MeSectionNavProps) {
  return (
    <div className="me-section-nav" role="tablist" aria-label="Sections">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active === tab.id}
          className={`me-section-tab${active === tab.id ? " me-section-tab-active" : ""}`}
          onClick={() => {
            onSelect(tab.id);
            document.getElementById(tab.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        >
          <span className="me-section-count">{tab.count}</span>
          <span className="me-section-label">{tab.label}</span>
        </button>
      ))}
    </div>
  );
}