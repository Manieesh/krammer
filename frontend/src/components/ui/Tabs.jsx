import { useRef, useEffect } from "react";

export function Tabs({
  tabs,
  activeTab,
  onChange,
  variant = "line",
  className = "",
  ...props
}) {
  const tabsRef = useRef(null);
  const indicatorRef = useRef(null);

  useEffect(() => {
    if (variant !== "line" || !tabsRef.current || !indicatorRef.current) return;
    const activeButton = tabsRef.current.querySelector('[data-active="true"]');
    if (activeButton) {
      const { offsetLeft, offsetWidth } = activeButton;
      indicatorRef.current.style.transform = `translateX(${offsetLeft}px)`;
      indicatorRef.current.style.width = `${offsetWidth}px`;
    }
  }, [activeTab, variant]);

  return (
    <div className={`tabs tabs-${variant} ${className}`.trim()} {...props}>
      <div className="tabs-list" ref={tabsRef} role="tablist">
        {variant === "line" && <div className="tabs-indicator" ref={indicatorRef} />}
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`tabpanel-${tab.id}`}
            id={`tab-${tab.id}`}
            className={`tab ${activeTab === tab.id ? "active" : ""} ${tab.disabled ? "disabled" : ""}`}
            onClick={() => !tab.disabled && onChange?.(tab.id)}
            disabled={tab.disabled}
            data-active={activeTab === tab.id}
          >
            {tab.icon && <span className="tab-icon" aria-hidden="true">{tab.icon}</span>}
            <span className="tab-label">{tab.label}</span>
            {tab.badge && <span className="tab-badge">{tab.badge}</span>}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`tabpanel-${tab.id}`}
          aria-labelledby={`tab-${tab.id}`}
          hidden={activeTab !== tab.id}
          className="tab-panel"
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}

export function TabList({ children, className = "", ...props }) {
  return <div className={`tab-list ${className}`.trim()} role="tablist" {...props}>{children}</div>;
}

export function Tab({ children, className = "", ...props }) {
  return <button type="button" role="tab" className={`tab ${className}`.trim()} {...props}>{children}</button>;
}

export function TabPanel({ children, className = "", ...props }) {
  return <div className={`tab-panel ${className}`.trim()} role="tabpanel" {...props}>{children}</div>;
}