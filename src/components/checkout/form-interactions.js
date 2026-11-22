const controlSelector =
  'input, textarea, select, button, a, label:not([for]), [role="button"]';
function blurField() {
  const active = document.activeElement;
  if (active?.matches("input, textarea, select")) active.blur();
}

function advanceField(event) {
  if (
    event.key !== "Enter" ||
    event.nativeEvent.isComposing ||
    event.keyCode === 229 ||
    !event.target.matches(
      'input:not([type="checkbox"]):not([type="radio"]):not([readonly])',
    )
  )
    return;
  event.preventDefault();
  const fields = [
    ...event.currentTarget.querySelectorAll(
      'input:not([type="checkbox"]):not([type="radio"]):not([readonly]), select, textarea, [data-pickup-day]',
    ),
  ].filter(
    (field) =>
      !field.matches(':disabled, [type="hidden"]') &&
      field.tabIndex >= 0 &&
      field.getClientRects().length,
  );
  fields[fields.indexOf(event.target) + 1]?.focus();
}

function onMouseDown(event) {
  if (event.button !== 0 || event.target.closest(controlSelector)) return;
  // Text must keep its native drag-to-select behavior. Only prevent
  // proximity focus when the pointer actually lands in empty space.
  const walker = document.createTreeWalker(event.target, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let text;
  while ((text = walker.nextNode())) {
    range.selectNodeContents(text);
    if (
      [...range.getClientRects()].some(
        (rect) =>
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom,
      )
    )
      return;
  }
  event.preventDefault();
  window.getSelection()?.removeAllRanges();
  blurField();
}

function onClick(event) {
  if (event.target.closest("label[for]")) event.preventDefault();
  // Keep native text selection, while dismissing nearby-field focus
  // when the click lands outside a control.
  if (!event.target.closest(controlSelector)) {
    blurField();
  }
}

export const checkoutFormInteractions = {
  onKeyDown: advanceField,
  onMouseDown,
  onClick,
};
