/** Browser-independent decorative dots. Native borders remain the source of
 * dimensions, colours and states; an SVG background replaces only their paint.
 * No wrappers, layout changes, pointer targets or React children are added. */
const marker = "round-dots-painted";
const sides = ["Top", "Right", "Bottom", "Left"] as const;
type Pseudo = "" | "::before" | "::after";
const pseudos: Pseudo[] = ["", "::before", "::after"];
// Chromium preserves thin-circle antialiasing in repeated SVG tiles; WebKit
// needs individual circles for half-pixel radii. Chrome on iOS uses WebKit.
const thinPatterns = navigator.userAgent.includes("Chrome/");
const escape = (value: string) => value.replaceAll('"', "&quot;");

function dots(width: number, height: number, style: CSSStyleDeclaration) {
  const shapes: string[] = [];
  // Repeat the same circle in a pattern instead of building hundreds of SVG
  // nodes per frame. Centres, radius, pitch and clipped endpoints stay identical.
  const line = (
    x: number,
    y: number,
    count: number,
    radius: number,
    color: string,
    horizontal: boolean,
  ) => {
    if (count < 0) return;
    // SVG pattern tiles are rasterised at a different phase for fractional
    // geometry. Keep individual circles in that case to preserve antialiasing.
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      (!Number.isInteger(radius) && !thinPatterns) ||
      radius > 2
    ) {
      for (let i = 0; i <= count; i++) {
        shapes.push(
          `<circle cx="${x + (horizontal ? i * 4 : 0)}" cy="${y + (horizontal ? 0 : i * 4)}" r="${radius}" fill="${escape(color)}"/>`,
        );
      }
      return;
    }
    const id = `dots-${shapes.length}`;
    const cross = radius * 2 + 4;
    shapes.push(
      `<defs><pattern id="${id}" patternUnits="userSpaceOnUse" x="${x - (horizontal ? 2 : radius + 2)}" y="${y - (horizontal ? radius + 2 : 2)}" width="${horizontal ? 4 : cross}" height="${horizontal ? cross : 4}"><circle cx="${horizontal ? 2 : radius + 2}" cy="${horizontal ? radius + 2 : 2}" r="${radius}" fill="${escape(color)}"/></pattern></defs><rect x="${x - radius}" y="${y - radius}" width="${horizontal ? count * 4 + radius * 2 : radius * 2}" height="${horizontal ? radius * 2 : count * 4 + radius * 2}" fill="url(#${id})"/>`,
    );
  };
  const borders = sides.map((side) => ({
    size: parseFloat(style[`border${side}Width`]) || 0,
    color: style[`border${side}Color`],
    dotted: style[`border${side}Style`] === "dotted",
    visible: !["none", "hidden"].includes(style[`border${side}Style`]),
  }));
  const hasBorder = borders.some((border) => border.dotted && border.size);
  const underline =
    style.textDecorationStyle === "dotted" &&
    style.textDecorationLine.includes("underline");
  if (!hasBorder && !underline) return null;

  if (hasBorder) {
    const rounded =
      parseFloat(style.borderTopLeftRadius) > 0 &&
      borders.every(
        (border) =>
          border.dotted &&
          border.size === borders[0].size &&
          border.color === borders[0].color,
      );
    if (rounded) {
      const thickness = borders[0].size;
      const rx = Math.max(0, (width - thickness) / 2);
      const ry = Math.max(0, (height - thickness) / 2);
      const radius = style.borderTopLeftRadius.includes("%")
        ? Math.min(rx, ry)
        : Math.min(parseFloat(style.borderTopLeftRadius), rx, ry);
      const perimeter =
        2 * (width + height - 2 * thickness - 4 * radius) +
        2 * Math.PI * radius;
      const step = perimeter / Math.max(1, Math.round(perimeter / 4));
      shapes.push(
        `<rect x="${thickness / 2}" y="${thickness / 2}" width="${width - thickness}" height="${height - thickness}" rx="${radius}" fill="none" stroke="${escape(borders[0].color)}" stroke-width="${thickness}" stroke-linecap="round" stroke-dasharray="0 ${step}"/>`,
      );
    } else {
      const pitch = 4;
      const columns = Math.max(0, Math.floor((width - 2) / pitch));
      const rows = Math.max(0, Math.floor((height - 2) / pitch));
      const left = (width - columns * pitch) / 2;
      const top = (height - rows * pitch) / 2;
      borders.forEach((border, side) => {
        if (!border.size || !border.visible) return;
        const horizontal = side === 0 || side === 2;
        if (border.dotted) {
          const count = horizontal ? columns : rows;
          // Vertical sides omit corners already covered by horizontal sides.
          const start = !horizontal && borders[0].dotted ? 1 : 0;
          const end = count - (!horizontal && borders[2].dotted ? 1 : 0);
          line(
            horizontal ? left : side === 3 ? left : width - left,
            horizontal
              ? side === 0
                ? top
                : height - top
              : top + start * pitch,
            end - start,
            border.size / 2,
            border.color,
            horizontal,
          );
        } else {
          // Mixed solid/dotted borders retain their solid sides.
          const points = horizontal
            ? `M0 ${side === 0 ? border.size / 2 : height - border.size / 2}H${width}`
            : `M${side === 3 ? border.size / 2 : width - border.size / 2} 0V${height}`;
          shapes.push(
            `<path d="${points}" fill="none" stroke="${escape(border.color)}" stroke-width="${border.size}"/>`,
          );
        }
      });
    }
  }
  if (underline) {
    const thickness = parseFloat(style.textDecorationThickness) || 1;
    const count = Math.max(0, Math.floor((width - thickness) / 4));
    const start = (width - count * 4) / 2;
    line(
      start,
      height - thickness / 2,
      count,
      thickness / 2,
      style.textDecorationColor,
      true,
    );
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${shapes.join("")}</svg>`;
  return {
    image: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
    hasBorder,
    underline,
  };
}

const paintProperties = [
  ...sides.flatMap((side) => [
    `border${side}Width`,
    `border${side}Color`,
    `border${side}Style`,
  ]),
  "textDecorationStyle",
  "textDecorationLine",
  "textDecorationThickness",
  "textDecorationColor",
  "borderTopLeftRadius",
  "borderRadius",
  "outlineStyle",
  "outlineWidth",
  "outlineOffset",
  "outlineColor",
  "width",
  "height",
  "boxSizing",
  "paddingLeft",
  "paddingRight",
  "paddingTop",
  "paddingBottom",
  "backgroundImage",
  "backgroundOrigin",
  "backgroundClip",
  "backgroundSize",
  "backgroundPosition",
  "backgroundRepeat",
  "borderImage",
];

export function installRoundDots(root: HTMLElement) {
  const candidates = new Set<HTMLElement>();
  const pending = new Set<HTMLElement>();
  const previousPaint = new WeakMap<
    HTMLElement,
    { key: string; painted: boolean }
  >();
  const focusRings = new Map<HTMLElement, HTMLDivElement>();
  let frame = 0;
  let disposed = false;
  let selectorCache: Set<string> | undefined;
  let sheetCount = -1;
  const withoutMarker = (classes: string) =>
    classes
      .split(/\s+/)
      .filter((name) => name !== marker)
      .join(" ");
  const resize = new ResizeObserver((entries) => {
    for (const entry of entries) queue(entry.target as HTMLElement);
  });

  function paint(
    element: HTMLElement,
    styles: CSSStyleDeclaration[],
    rect: DOMRect,
  ) {
    if (!element.isConnected) {
      candidates.delete(element);
      resize.unobserve(element);
      focusRings.get(element)?.remove();
      focusRings.delete(element);
      return;
    }
    const key =
      JSON.stringify(styles) +
      `${rect.width},${rect.height}` +
      (styles[0].outlineStyle === "dotted"
        ? `${rect.x},${rect.y},${rect.width},${rect.height}`
        : "");
    const previous = previousPaint.get(element);
    if (previous?.key === key) {
      if (previous.painted) element.classList.add(marker);
      return;
    }
    let painted = false;
    for (const pseudo of pseudos) {
      const style = styles[pseudos.indexOf(pseudo)];
      const suffix = pseudo === "" ? "self" : pseudo.slice(2);
      const prefix = `--round-${suffix}`;
      if (pseudo === "") {
        const outlined =
          style.outlineStyle === "dotted" && parseFloat(style.outlineWidth) > 0;
        element.style.setProperty(
          "--round-self-outline",
          outlined ? "none" : style.outlineStyle,
        );
        if (outlined) {
          const inset =
            parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
          const outlineStyle = document.createElement("div").style;
          outlineStyle.border = `${style.outlineWidth} dotted ${style.outlineColor}`;
          outlineStyle.borderRadius = style.borderRadius;
          const outline = dots(
            rect.width + inset * 2,
            rect.height + inset * 2,
            outlineStyle,
          );
          if (outline) {
            let ring = focusRings.get(element);
            if (!ring) {
              ring = document.createElement("div");
              ring.setAttribute("aria-hidden", "true");
              ring.dataset.roundDotsOverlay = "";
              document.body.append(ring);
              focusRings.set(element, ring);
            }
            ring.style.cssText = `position:fixed;pointer-events:none;z-index:10000;left:${rect.left - inset}px;top:${rect.top - inset}px;width:${rect.width + inset * 2}px;height:${rect.height + inset * 2}px;background-image:${outline.image};background-repeat:no-repeat;`;
          }
          painted = true;
        } else {
          focusRings.get(element)?.remove();
          focusRings.delete(element);
        }
      }
      const boxWidth = parseFloat(style.width);
      const boxHeight = parseFloat(style.height);
      const extraWidth =
        style.boxSizing === "border-box"
          ? 0
          : parseFloat(style.paddingLeft) +
            parseFloat(style.paddingRight) +
            parseFloat(style.borderLeftWidth) +
            parseFloat(style.borderRightWidth);
      const extraHeight =
        style.boxSizing === "border-box"
          ? 0
          : parseFloat(style.paddingTop) +
            parseFloat(style.paddingBottom) +
            parseFloat(style.borderTopWidth) +
            parseFloat(style.borderBottomWidth);
      const width = Number.isFinite(boxWidth)
        ? boxWidth + extraWidth
        : pseudo === ""
          ? rect.width
          : 0;
      const height = Number.isFinite(boxHeight)
        ? boxHeight + extraHeight
        : pseudo === ""
          ? rect.height
          : 0;
      const result =
        Number.isFinite(width) &&
        Number.isFinite(height) &&
        width > 0 &&
        height > 0
          ? dots(width, height, style)
          : null;
      element.style.setProperty(`${prefix}-contour`, result?.image ?? "none");
      element.style.setProperty(
        `${prefix}-original-image`,
        style.backgroundImage,
      );
      element.style.setProperty(
        `${prefix}-image`,
        result
          ? `var(${prefix}-contour), ${style.backgroundImage}`
          : style.backgroundImage,
      );
      element.style.setProperty(
        `${prefix}-origin`,
        result
          ? `border-box, ${style.backgroundOrigin}`
          : style.backgroundOrigin,
      );
      element.style.setProperty(
        `${prefix}-clip`,
        result ? `border-box, ${style.backgroundClip}` : style.backgroundClip,
      );
      element.style.setProperty(
        `${prefix}-size`,
        result ? `100% 100%, ${style.backgroundSize}` : style.backgroundSize,
      );
      element.style.setProperty(
        `${prefix}-position`,
        result ? `0 0, ${style.backgroundPosition}` : style.backgroundPosition,
      );
      element.style.setProperty(
        `${prefix}-repeat`,
        result
          ? `no-repeat, ${style.backgroundRepeat}`
          : style.backgroundRepeat,
      );
      element.style.setProperty(
        `${prefix}-border`,
        result?.hasBorder
          ? "linear-gradient(transparent, transparent) 1"
          : style.borderImage,
      );
      element.style.setProperty(
        `${prefix}-decoration`,
        result?.underline ? "none" : style.textDecorationLine,
      );
      painted ||= result !== null;
    }
    if (painted) element.classList.add(marker);
    previousPaint.set(element, { key, painted });
  }
  function flush() {
    frame = 0;
    const batch = [...pending];
    pending.clear();
    // Remove overrides together, then finish every style/layout read before
    // applying any SVGs. Interleaving these steps forced a new cascade/layout
    // for each element and pseudo-element during pointer movements.
    for (const element of batch) element.classList.remove(marker);
    const measurements = batch.map((element) => ({
      element,
      rect: element.getBoundingClientRect(),
      styles: pseudos.map((pseudo) => {
        const computed = getComputedStyle(element, pseudo || null);
        return Object.fromEntries(
          paintProperties.map((property) => [
            property,
            computed[property as keyof CSSStyleDeclaration],
          ]),
        ) as unknown as CSSStyleDeclaration;
      }),
    }));
    for (const { element, styles, rect } of measurements)
      paint(element, styles, rect);
  }
  function queue(element: HTMLElement) {
    pending.add(element);
    if (!frame && !disposed) frame = requestAnimationFrame(flush);
  }
  function discover(scope: Element) {
    if (scope.hasAttribute("data-round-dots-overlay")) return;
    // Stylesheet selectors include lazily loaded administration styles and
    // pseudo-elements. Only potential dotted elements are observed/measured.
    if (selectorCache && sheetCount === document.styleSheets.length) {
      matchSelectors(scope, selectorCache);
      return;
    }
    const selectors = new Set<string>();
    function read(rules: CSSRuleList) {
      for (const rule of rules) {
        if (
          rule instanceof CSSStyleRule &&
          /dotted|var\(--dot-border\)/.test(rule.style.cssText)
        ) {
          selectors.add(
            rule.selectorText
              .replace(/::(?:before|after)/g, "")
              .replace(/:(?:hover|focus-visible|focus|active)\b/g, ""),
          );
        } else if ("cssRules" in rule) {
          try {
            read((rule as CSSGroupingRule).cssRules);
          } catch {
            /* Cross-origin imports are not part of the app styles. */
          }
        }
      }
    }
    for (const sheet of document.styleSheets) {
      try {
        read(sheet.cssRules);
      } catch {
        /* Cross-origin fonts. */
      }
    }
    selectorCache = selectors;
    sheetCount = document.styleSheets.length;
    matchSelectors(scope, selectors);
  }
  function matchSelectors(scope: Element, selectors: Set<string>) {
    for (const selector of selectors) {
      try {
        const matches = [...scope.querySelectorAll<HTMLElement>(selector)];
        if (scope.matches(selector)) matches.push(scope as HTMLElement);
        for (const element of matches) {
          if (!(element instanceof HTMLElement)) continue;
          if (!candidates.has(element)) {
            candidates.add(element);
            resize.observe(element);
          }
          queue(element);
        }
      } catch {
        /* Ignore non-element selectors such as :root variables. */
      }
    }
  }
  const mutations = new MutationObserver((records) => {
    const added = new Set<Element>();
    for (const record of records) {
      if (record.type === "childList") {
        for (const node of record.addedNodes)
          if (node instanceof Element) added.add(node);
      } else if (record.target instanceof HTMLElement) {
        if (
          record.attributeName === "class" &&
          withoutMarker(record.oldValue || "") ===
            withoutMarker(record.target.className)
        )
          continue;
        for (const element of candidates)
          if (record.target === element || record.target.contains(element))
            queue(element);
      }
    }
    for (const scope of added) {
      if (![...added].some((other) => other !== scope && other.contains(scope)))
        discover(scope);
    }
    for (const element of candidates)
      if (!element.isConnected) {
        candidates.delete(element);
        resize.unobserve(element);
        focusRings.get(element)?.remove();
        focusRings.delete(element);
      }
  });
  mutations.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeOldValue: true,
    attributeFilter: [
      "class",
      "aria-expanded",
      "aria-selected",
      "aria-current",
      "aria-pressed",
      "disabled",
      "checked",
      "data-selected",
    ],
  });
  function refresh(event: Event) {
    // Radios/checkboxes often paint a sibling span rather than the input itself.
    // Refresh the label on pointer/focus, and the whole group when selection
    // changes so the previously checked option also receives its new ink.
    let target = event.target;
    if (target instanceof Element) {
      const selectionChanged =
        event.type === "change" &&
        target.matches('input[type="radio"], input[type="checkbox"]');
      const label = target.closest("label");
      target = selectionChanged
        ? (target.closest("fieldset") ?? label ?? target)
        : (label ?? target);
    }
    if (!(target instanceof Node)) return;
    if (
      event instanceof TransitionEvent &&
      !/^(border-.*-color|text-decoration-color|outline-color)$/.test(
        event.propertyName,
      )
    )
      return;
    const related =
      event instanceof MouseEvent || event instanceof FocusEvent
        ? event.relatedTarget
        : null;
    for (const element of candidates) {
      const inside = element === target || element.contains(target);
      const wasInside = related instanceof Node && element.contains(related);
      const crossing =
        event.type.startsWith("pointer") || event.type.startsWith("focus");
      if (crossing && inside && wasInside) continue;
      if (
        inside ||
        (target.contains(element) &&
          !(related instanceof Node && target.contains(related)))
      )
        queue(element);
    }
  }
  const events = [
    "pointerover",
    "pointerout",
    "focusin",
    "focusout",
    "change",
    "transitionend",
  ];
  for (const event of events) root.addEventListener(event, refresh, true);
  const loaded = (event?: Event) => {
    if (event && !(event.target instanceof HTMLLinkElement)) return;
    selectorCache = undefined;
    discover(root);
  };
  document.addEventListener("load", loaded, true);
  document.fonts.ready.then(() => {
    if (!disposed) loaded();
  });
  const scroll = () => {
    for (const element of focusRings.keys()) queue(element);
  };
  document.addEventListener("scroll", scroll, true);
  discover(root);
  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    mutations.disconnect();
    resize.disconnect();
    document.removeEventListener("load", loaded, true);
    document.removeEventListener("scroll", scroll, true);
    for (const ring of focusRings.values()) ring.remove();
    for (const event of events) root.removeEventListener(event, refresh, true);
    for (const element of candidates) element.classList.remove(marker);
  };
}
