if (typeof window !== "undefined" && typeof document !== "undefined" && !window.__surveyonTooltipBound) {
  window.__surveyonTooltipBound = true;

  document.addEventListener("mouseover", (e) => {
    const icon = e.target?.closest?.(".info-icon");
    if (!icon) return;

    const tooltipText = icon.getAttribute("data-tooltip");
    if (!tooltipText) return;

    // 기존 툴팁 제거
    document.querySelector(".floating-tooltip")?.remove();

    // title|body 구조 분리 (첫 번째 '|' 기준)
    const sepIdx = tooltipText.indexOf("|");
    const title = sepIdx >= 0 ? tooltipText.slice(0, sepIdx) : tooltipText;
    const body = sepIdx >= 0 ? tooltipText.slice(sepIdx + 1) : "";

    // 새 툴팁 생성 (DOM XSS 방지를 위해 innerHTML 대신 textContent 사용)
    const tooltip = document.createElement("div");
    tooltip.className = "floating-tooltip";

    const titleEl = document.createElement("div");
    titleEl.className = "tooltip-title";
    titleEl.textContent = title || "";
    tooltip.appendChild(titleEl);

    if (body && body.trim()) {
      const bodyEl = document.createElement("div");
      bodyEl.className = "tooltip-body";
      bodyEl.style.whiteSpace = "pre-line";
      bodyEl.textContent = body;
      tooltip.appendChild(bodyEl);
    }

    document.body.appendChild(tooltip);

    // 위치 계산
    const rect = icon.getBoundingClientRect();
    const scrollY = window.scrollY || document.documentElement.scrollTop;
    const scrollX = window.scrollX || document.documentElement.scrollLeft;

    // 기본 위치: 아이콘 위쪽
    let top = rect.top + scrollY - tooltip.offsetHeight - 10;
    let left = rect.left + scrollX + rect.width / 2;

    // 화면 짤림 방지 (좌우)
    const rightOverflow = left + tooltip.offsetWidth / 2 > window.innerWidth - 10;
    const leftOverflow = left - tooltip.offsetWidth / 2 < 10;
    if (rightOverflow) left = window.innerWidth - tooltip.offsetWidth / 2 - 15;
    if (leftOverflow) left = tooltip.offsetWidth / 2 + 15;

    // 위로 뜰 공간이 부족하면 아래로 표시
    if (rect.top < tooltip.offsetHeight + 20) {
      top = rect.bottom + scrollY + 12;
      tooltip.classList.add("tooltip-bottom");
    }

    tooltip.style.top = `${top}px`;
    tooltip.style.left = `${left}px`;
  });

  document.addEventListener("mouseout", (e) => {
    if (e.target?.closest?.(".info-icon")) {
      document.querySelector(".floating-tooltip")?.remove();
    }
  });

  document.addEventListener("mousedown", () => {
    document.querySelector(".floating-tooltip")?.remove();
  });
}
