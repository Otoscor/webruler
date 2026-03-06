// WebRuler Content Script
// Figma-style Alt + Hover distance measurement

(function() {
  'use strict';

  // State
  let isEnabled = false;
  let currentMode = 'figma'; // 'figma' | 'ruler'
  let selectedElement = null;
  let hoveredElement = null;
  let isAltPressed = false;
  let overlay = null;

  // Point Ruler state (drag-based)
  let isDragging = false;
  let dragStartPoint = null;  // { x: number, y: number }
  let measurementIdCounter = 0;
  let pinnedMeasurements = [];  // [{ id, anchor: {x, y}, end: {x, y} }, ...]
  let selectedMeasurementId = null;  // Selected measurement ID

  // Invalid elements to ignore
  const INVALID_TAGS = new Set([
    'HTML', 'BODY', 'SCRIPT', 'STYLE', 'NOSCRIPT', 'BR', 'WBR',
    'META', 'LINK', 'HEAD', 'TITLE', 'BASE'
  ]);

  // Check if element is valid for selection
  function isValidElement(element) {
    if (!element || !element.tagName) return false;
    if (INVALID_TAGS.has(element.tagName)) return false;
    if (element.classList && element.classList.contains('webruler-overlay')) return false;
    if (element.closest && element.closest('.webruler-overlay')) return false;

    // Check visibility
    const style = window.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') return false;

    // Check if element has dimensions
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;

    return true;
  }

  // Create overlay container
  function createOverlay() {
    if (overlay) {
      updateOverlayPointerEvents();
      return overlay;
    }

    overlay = document.createElement('div');
    overlay.className = 'webruler-overlay';
    updateOverlayPointerEvents();
    document.body.appendChild(overlay);
    return overlay;
  }

  // Update overlay pointer-events based on current mode
  function updateOverlayPointerEvents() {
    if (!overlay) return;

    // Ruler mode: allow clicks on measurements
    // Figma mode: pass clicks through to page elements
    if (currentMode === 'ruler') {
      overlay.classList.add('webruler-overlay-ruler-mode');
    } else {
      overlay.classList.remove('webruler-overlay-ruler-mode');
    }
  }

  // Clear overlay
  function clearOverlay() {
    if (overlay) {
      overlay.innerHTML = '';
    }
  }

  // Clear all highlights
  function clearHighlights() {
    document.querySelectorAll('.webruler-hover').forEach(el => {
      el.classList.remove('webruler-hover');
    });
  }

  // Clear selection
  function clearSelection() {
    if (selectedElement) {
      selectedElement.classList.remove('webruler-selected');
      selectedElement = null;
    }
    clearOverlay();
  }

  // Clear everything when mode changes
  function clearAll() {
    clearPointRuler();
    clearSelection();
    clearHighlights();
    hoveredElement = null;
    isDragging = false;
    dragStartPoint = null;
  }

  // Handle mouse down (for Ruler mode drag start)
  function handleMouseDown(e) {
    if (!isEnabled || currentMode !== 'ruler') return;

    // Left click only
    if (e.button !== 0) return;

    isDragging = true;
    // Store page coordinates (viewport + scroll)
    dragStartPoint = {
      x: e.clientX + window.scrollX,
      y: e.clientY + window.scrollY
    };

    createOverlay();
    clearOverlay();
    renderAnchorMarker(dragStartPoint.x, dragStartPoint.y);
  }

  // Handle mouse up (for Ruler mode drag end)
  function handleMouseUp(e) {
    if (currentMode === 'ruler' && isDragging && dragStartPoint) {
      // Store page coordinates
      const endX = e.clientX + window.scrollX;
      const endY = e.clientY + window.scrollY;

      const deltaX = Math.abs(endX - dragStartPoint.x);
      const deltaY = Math.abs(endY - dragStartPoint.y);

      // Pin measurement if drag distance > 5px
      if (deltaX > 5 || deltaY > 5) {
        pinnedMeasurements.push({
          id: ++measurementIdCounter,
          anchor: { ...dragStartPoint },
          end: { x: endX, y: endY }
        });
      }

      // Render pinned measurements (or clear if none)
      renderPinnedMeasurements();

      isDragging = false;
      dragStartPoint = null;
    }
  }

  // Handle scroll (for Ruler mode)
  function handleScroll() {
    if (!isEnabled || currentMode !== 'ruler') return;

    // Re-render pinned measurements at new scroll position
    if (pinnedMeasurements.length > 0 && !isDragging) {
      renderPinnedMeasurements();
    }
  }

  // Handle hover
  function handleMouseMove(e) {
    if (!isEnabled) return;

    // Debounce using requestAnimationFrame
    requestAnimationFrame(() => {
      // Ruler mode: render L-shaped measurement only while dragging
      if (currentMode === 'ruler' && isDragging && dragStartPoint) {
        createOverlay();
        clearOverlay();
        // Render pinned measurements first
        pinnedMeasurements.forEach(m => {
          const isSelected = (m.id === selectedMeasurementId);
          renderSingleMeasurement(m.anchor, m.end, isSelected);
        });
        // Render current drag (convert page coords to viewport coords)
        const currentEnd = {
          x: e.clientX + window.scrollX,
          y: e.clientY + window.scrollY
        };
        renderCurrentDrag(dragStartPoint, currentEnd.x, currentEnd.y);
        return;
      }

      // Figma mode logic
      if (currentMode !== 'figma') return;

      const target = document.elementFromPoint(e.clientX, e.clientY);

      if (!target || !isValidElement(target)) {
        clearHighlights();
        hoveredElement = null;
        if (!isAltPressed) clearOverlay();
        return;
      }

      // Skip if same element
      if (target === hoveredElement) return;

      // Clear previous hover
      clearHighlights();
      hoveredElement = target;

      // Add hover highlight (only if not selected)
      if (target !== selectedElement) {
        target.classList.add('webruler-hover');
      }

      // If Alt is pressed and we have a selected element, measure distance
      if (isAltPressed && selectedElement && target !== selectedElement) {
        measureAndRender(selectedElement, target);
      }
    });
  }

  // Handle click to select
  function handleClick(e) {
    if (!isEnabled) return;

    // Ruler mode: measurement selection
    if (currentMode === 'ruler') {
      // Don't handle click during drag
      if (isDragging) return;

      // Convert viewport coords to page coords for hit testing
      const pageX = e.clientX + window.scrollX;
      const pageY = e.clientY + window.scrollY;

      const clickedId = hitTestMeasurement(pageX, pageY);
      if (clickedId !== null) {
        selectedMeasurementId = clickedId;
      } else {
        selectedMeasurementId = null;  // Deselect when clicking empty area
      }
      renderPinnedMeasurements();
      return;
    }

    // Figma mode: click selects element
    if (currentMode !== 'figma') return;

    const target = e.target;
    if (!isValidElement(target)) return;

    e.preventDefault();
    e.stopPropagation();

    // Clear previous selection
    if (selectedElement) {
      selectedElement.classList.remove('webruler-selected');
    }

    // Select new element
    selectedElement = target;
    target.classList.remove('webruler-hover');
    target.classList.add('webruler-selected');

    // Show dimensions
    showDimensions(target);
  }

  // Hit test to find which measurement was clicked
  function hitTestMeasurement(x, y) {
    const threshold = 10;  // Click tolerance in pixels

    // Check in reverse order (last drawn is on top)
    for (let i = pinnedMeasurements.length - 1; i >= 0; i--) {
      const m = pinnedMeasurements[i];
      if (isPointNearMeasurement(x, y, m, threshold)) {
        return m.id;
      }
    }
    return null;
  }

  // Check if point is near a measurement
  function isPointNearMeasurement(x, y, m, threshold) {
    const { anchor, end } = m;

    // Near anchor point
    if (distance(x, y, anchor.x, anchor.y) < threshold) return true;

    // Near end point
    if (distance(x, y, end.x, end.y) < threshold) return true;

    // Near vertical line (at anchor.x)
    const minY = Math.min(anchor.y, end.y);
    const maxY = Math.max(anchor.y, end.y);
    if (Math.abs(x - anchor.x) < threshold && y >= minY - threshold && y <= maxY + threshold) return true;

    // Near horizontal line (at end.y)
    const minX = Math.min(anchor.x, end.x);
    const maxX = Math.max(anchor.x, end.x);
    if (Math.abs(y - end.y) < threshold && x >= minX - threshold && x <= maxX + threshold) return true;

    // Near corner point
    if (distance(x, y, anchor.x, end.y) < threshold) return true;

    // Near vertical label (positioned at anchorX - 20, centered vertically)
    const deltaY = Math.abs(end.y - anchor.y);
    if (deltaY > 0) {
      const vLabelX = anchor.x - 20;
      const vLabelY = (minY + maxY) / 2;
      // Label is approximately 40px wide, 20px tall
      if (Math.abs(x - vLabelX) < 25 && Math.abs(y - vLabelY) < 12) return true;
    }

    // Near horizontal label (positioned at center X, below the line)
    const deltaX = Math.abs(end.x - anchor.x);
    if (deltaX > 0) {
      const hLabelX = (minX + maxX) / 2;
      const hLabelY = end.y + 16;
      // Label is approximately 40px wide, 20px tall
      if (Math.abs(x - hLabelX) < 25 && Math.abs(y - hLabelY) < 12) return true;
    }

    return false;
  }

  // Calculate distance between two points
  function distance(x1, y1, x2, y2) {
    return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
  }

  // Show element dimensions
  function showDimensions(element) {
    createOverlay();
    clearOverlay();

    const rect = element.getBoundingClientRect();
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);

    // Width label (top)
    const widthLabel = document.createElement('div');
    widthLabel.className = 'webruler-dimension';
    widthLabel.textContent = `${width}px`;
    widthLabel.style.left = `${rect.left + rect.width / 2}px`;
    widthLabel.style.top = `${rect.top - 16}px`;
    widthLabel.style.transform = 'translateX(-50%)';
    overlay.appendChild(widthLabel);

    // Height label (right)
    const heightLabel = document.createElement('div');
    heightLabel.className = 'webruler-dimension';
    heightLabel.textContent = `${height}px`;
    heightLabel.style.left = `${rect.right + 8}px`;
    heightLabel.style.top = `${rect.top + rect.height / 2}px`;
    heightLabel.style.transform = 'translateY(-50%)';
    overlay.appendChild(heightLabel);
  }

  // Measure distance between two elements
  function measureDistance(rect1, rect2) {
    const measurements = [];

    // Calculate gaps
    const gapTop = rect1.top - rect2.bottom;      // rect1 is below rect2
    const gapBottom = rect2.top - rect1.bottom;   // rect1 is above rect2
    const gapLeft = rect1.left - rect2.right;     // rect1 is right of rect2
    const gapRight = rect2.left - rect1.right;    // rect1 is left of rect2

    // Vertical distance (if no horizontal overlap)
    if (gapBottom > 0) {
      // rect2 is below rect1
      measurements.push({
        type: 'vertical',
        distance: Math.round(gapBottom),
        x: Math.max(rect1.left, rect2.left) + Math.min(rect1.right - rect1.left, rect2.right - rect2.left, Math.min(rect1.right, rect2.right) - Math.max(rect1.left, rect2.left)) / 2,
        y1: rect1.bottom,
        y2: rect2.top
      });
    } else if (gapTop > 0) {
      // rect2 is above rect1
      measurements.push({
        type: 'vertical',
        distance: Math.round(gapTop),
        x: Math.max(rect1.left, rect2.left) + Math.min(rect1.right - rect1.left, rect2.right - rect2.left, Math.min(rect1.right, rect2.right) - Math.max(rect1.left, rect2.left)) / 2,
        y1: rect2.bottom,
        y2: rect1.top
      });
    }

    // Horizontal distance
    if (gapRight > 0) {
      // rect2 is right of rect1
      measurements.push({
        type: 'horizontal',
        distance: Math.round(gapRight),
        x1: rect1.right,
        x2: rect2.left,
        y: Math.max(rect1.top, rect2.top) + Math.min(rect1.bottom - rect1.top, rect2.bottom - rect2.top, Math.min(rect1.bottom, rect2.bottom) - Math.max(rect1.top, rect2.top)) / 2
      });
    } else if (gapLeft > 0) {
      // rect2 is left of rect1
      measurements.push({
        type: 'horizontal',
        distance: Math.round(gapLeft),
        x1: rect2.right,
        x2: rect1.left,
        y: Math.max(rect1.top, rect2.top) + Math.min(rect1.bottom - rect1.top, rect2.bottom - rect2.top, Math.min(rect1.bottom, rect2.bottom) - Math.max(rect1.top, rect2.top)) / 2
      });
    }

    // If elements overlap or are adjacent, show edge-to-edge distances
    if (measurements.length === 0) {
      // Horizontal edge distances
      const leftToLeft = Math.abs(rect2.left - rect1.left);
      const rightToRight = Math.abs(rect2.right - rect1.right);
      const leftToRight = Math.abs(rect2.left - rect1.right);
      const rightToLeft = Math.abs(rect2.right - rect1.left);

      // Find smallest horizontal distance
      const hDistances = [
        { dist: leftToLeft, x1: Math.min(rect1.left, rect2.left), x2: Math.max(rect1.left, rect2.left) },
        { dist: rightToRight, x1: Math.min(rect1.right, rect2.right), x2: Math.max(rect1.right, rect2.right) },
        { dist: leftToRight, x1: Math.min(rect1.right, rect2.left), x2: Math.max(rect1.right, rect2.left) },
        { dist: rightToLeft, x1: Math.min(rect1.left, rect2.right), x2: Math.max(rect1.left, rect2.right) }
      ];

      const minH = hDistances.reduce((a, b) => a.dist < b.dist ? a : b);
      if (minH.dist > 0) {
        measurements.push({
          type: 'horizontal',
          distance: Math.round(minH.dist),
          x1: minH.x1,
          x2: minH.x2,
          y: (Math.max(rect1.top, rect2.top) + Math.min(rect1.bottom, rect2.bottom)) / 2
        });
      }

      // Vertical edge distances
      const topToTop = Math.abs(rect2.top - rect1.top);
      const bottomToBottom = Math.abs(rect2.bottom - rect1.bottom);
      const topToBottom = Math.abs(rect2.top - rect1.bottom);
      const bottomToTop = Math.abs(rect2.bottom - rect1.top);

      const vDistances = [
        { dist: topToTop, y1: Math.min(rect1.top, rect2.top), y2: Math.max(rect1.top, rect2.top) },
        { dist: bottomToBottom, y1: Math.min(rect1.bottom, rect2.bottom), y2: Math.max(rect1.bottom, rect2.bottom) },
        { dist: topToBottom, y1: Math.min(rect1.bottom, rect2.top), y2: Math.max(rect1.bottom, rect2.top) },
        { dist: bottomToTop, y1: Math.min(rect1.top, rect2.bottom), y2: Math.max(rect1.top, rect2.bottom) }
      ];

      const minV = vDistances.reduce((a, b) => a.dist < b.dist ? a : b);
      if (minV.dist > 0) {
        measurements.push({
          type: 'vertical',
          distance: Math.round(minV.dist),
          x: (Math.max(rect1.left, rect2.left) + Math.min(rect1.right, rect2.right)) / 2,
          y1: minV.y1,
          y2: minV.y2
        });
      }
    }

    return measurements;
  }

  // Render measurements
  function measureAndRender(element1, element2) {
    createOverlay();
    clearOverlay();

    const rect1 = element1.getBoundingClientRect();
    const rect2 = element2.getBoundingClientRect();
    const measurements = measureDistance(rect1, rect2);

    // Draw highlight boxes
    const highlight1 = document.createElement('div');
    highlight1.className = 'webruler-highlight';
    highlight1.style.left = `${rect1.left}px`;
    highlight1.style.top = `${rect1.top}px`;
    highlight1.style.width = `${rect1.width}px`;
    highlight1.style.height = `${rect1.height}px`;
    overlay.appendChild(highlight1);

    const highlight2 = document.createElement('div');
    highlight2.className = 'webruler-highlight';
    highlight2.style.left = `${rect2.left}px`;
    highlight2.style.top = `${rect2.top}px`;
    highlight2.style.width = `${rect2.width}px`;
    highlight2.style.height = `${rect2.height}px`;
    overlay.appendChild(highlight2);

    // Draw measurement lines
    measurements.forEach(m => {
      if (m.type === 'horizontal') {
        // Horizontal line
        const line = document.createElement('div');
        line.className = 'webruler-line webruler-line-horizontal';
        line.style.left = `${m.x1}px`;
        line.style.top = `${m.y}px`;
        line.style.width = `${m.x2 - m.x1}px`;
        overlay.appendChild(line);

        // End caps
        const cap1 = document.createElement('div');
        cap1.className = 'webruler-cap webruler-cap-horizontal';
        cap1.style.left = `${m.x1}px`;
        cap1.style.top = `${m.y - 4}px`;
        overlay.appendChild(cap1);

        const cap2 = document.createElement('div');
        cap2.className = 'webruler-cap webruler-cap-horizontal';
        cap2.style.left = `${m.x2}px`;
        cap2.style.top = `${m.y - 4}px`;
        overlay.appendChild(cap2);

        // Label
        const label = document.createElement('div');
        label.className = 'webruler-label';
        label.textContent = `${m.distance}px`;
        label.style.left = `${(m.x1 + m.x2) / 2}px`;
        label.style.top = `${m.y - 12}px`;
        overlay.appendChild(label);

      } else if (m.type === 'vertical') {
        // Vertical line
        const line = document.createElement('div');
        line.className = 'webruler-line webruler-line-vertical';
        line.style.left = `${m.x}px`;
        line.style.top = `${m.y1}px`;
        line.style.height = `${m.y2 - m.y1}px`;
        overlay.appendChild(line);

        // End caps
        const cap1 = document.createElement('div');
        cap1.className = 'webruler-cap webruler-cap-vertical';
        cap1.style.left = `${m.x - 4}px`;
        cap1.style.top = `${m.y1}px`;
        overlay.appendChild(cap1);

        const cap2 = document.createElement('div');
        cap2.className = 'webruler-cap webruler-cap-vertical';
        cap2.style.left = `${m.x - 4}px`;
        cap2.style.top = `${m.y2}px`;
        overlay.appendChild(cap2);

        // Label
        const label = document.createElement('div');
        label.className = 'webruler-label';
        label.textContent = `${m.distance}px`;
        label.style.left = `${m.x + 16}px`;
        label.style.top = `${(m.y1 + m.y2) / 2}px`;
        overlay.appendChild(label);
      }
    });
  }

  // Handle keydown
  function handleKeyDown(e) {
    if (!isEnabled) return;

    // Alt key pressed (Figma mode only)
    if (e.key === 'Alt' && currentMode === 'figma') {
      e.preventDefault();
      isAltPressed = true;

      // If we have both selected and hovered elements, measure
      if (selectedElement && hoveredElement && selectedElement !== hoveredElement) {
        measureAndRender(selectedElement, hoveredElement);
      }
    }

    // ESC to clear selection and Point Ruler
    if (e.key === 'Escape') {
      clearAll();
    }

    // Delete/Backspace to delete selected measurement (Ruler mode)
    if ((e.key === 'Delete' || e.key === 'Backspace') && currentMode === 'ruler') {
      // Prevent default only if we're not in an input field
      if (document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
        e.preventDefault();

        if (selectedMeasurementId !== null) {
          // Delete only the selected measurement
          pinnedMeasurements = pinnedMeasurements.filter(
            m => m.id !== selectedMeasurementId
          );
          selectedMeasurementId = null;
          renderPinnedMeasurements();
        }
        // Do nothing if no measurement is selected
      }
    }

    // Arrow key navigation (Figma mode only)
    if (currentMode === 'figma' && selectedElement && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();

      if (e.key === 'ArrowUp') {
        navigateToParent();
      } else if (e.key === 'ArrowDown') {
        navigateToChild();
      }
    }
  }

  // Handle keyup
  function handleKeyUp(e) {
    if (e.key === 'Alt') {
      isAltPressed = false;

      // Clear measurement overlay but keep selection
      if (selectedElement) {
        showDimensions(selectedElement);
      } else {
        clearOverlay();
      }
    }
  }

  // Render anchor marker (crosshair)
  function renderAnchorMarker(x, y, isSelected = false) {
    const anchor = document.createElement('div');
    anchor.className = isSelected ? 'webruler-anchor webruler-anchor-selected' : 'webruler-anchor';
    // Convert page coords to viewport coords
    anchor.style.left = `${x - window.scrollX}px`;
    anchor.style.top = `${y - window.scrollY}px`;
    overlay.appendChild(anchor);
  }

  // Render Point Ruler (L-shaped measurement)
  function renderPointRuler(anchor, mouseX, mouseY) {
    createOverlay();
    clearOverlay();

    if (!anchor) return;

    const anchorX = anchor.x;
    const anchorY = anchor.y;

    // Calculate distances
    const deltaX = Math.abs(mouseX - anchorX);
    const deltaY = Math.abs(mouseY - anchorY);

    // Render anchor marker
    renderAnchorMarker(anchorX, anchorY);

    // Determine line directions
    const minX = Math.min(anchorX, mouseX);
    const maxX = Math.max(anchorX, mouseX);
    const minY = Math.min(anchorY, mouseY);
    const maxY = Math.max(anchorY, mouseY);

    // Vertical line: from anchor Y to mouse Y (at anchor X)
    if (deltaY > 0) {
      const vLine = document.createElement('div');
      vLine.className = 'webruler-line webruler-line-vertical';
      vLine.style.left = `${anchorX}px`;
      vLine.style.top = `${minY}px`;
      vLine.style.height = `${deltaY}px`;
      overlay.appendChild(vLine);

      // Vertical label
      const vLabel = document.createElement('div');
      vLabel.className = 'webruler-label';
      vLabel.textContent = `${Math.round(deltaY)}px`;
      vLabel.style.left = `${anchorX - 20}px`;
      vLabel.style.top = `${(minY + maxY) / 2}px`;
      vLabel.style.transform = 'translate(-50%, -50%)';
      overlay.appendChild(vLabel);
    }

    // Horizontal line: from anchor X to mouse X (at mouse Y)
    if (deltaX > 0) {
      const hLine = document.createElement('div');
      hLine.className = 'webruler-line webruler-line-horizontal';
      hLine.style.left = `${minX}px`;
      hLine.style.top = `${mouseY}px`;
      hLine.style.width = `${deltaX}px`;
      overlay.appendChild(hLine);

      // Horizontal label
      const hLabel = document.createElement('div');
      hLabel.className = 'webruler-label';
      hLabel.textContent = `${Math.round(deltaX)}px`;
      hLabel.style.left = `${(minX + maxX) / 2}px`;
      hLabel.style.top = `${mouseY + 16}px`;
      hLabel.style.transform = 'translate(-50%, -50%)';
      overlay.appendChild(hLabel);
    }

    // Corner indicator (where vertical meets horizontal)
    if (deltaX > 0 && deltaY > 0) {
      const corner = document.createElement('div');
      corner.className = 'webruler-corner';
      corner.style.left = `${anchorX}px`;
      corner.style.top = `${mouseY}px`;
      overlay.appendChild(corner);
    }

    // Mouse cursor indicator
    const cursor = document.createElement('div');
    cursor.className = 'webruler-cursor';
    cursor.style.left = `${mouseX}px`;
    cursor.style.top = `${mouseY}px`;
    overlay.appendChild(cursor);
  }

  // Render all pinned measurements
  function renderPinnedMeasurements() {
    createOverlay();
    clearOverlay();

    pinnedMeasurements.forEach(m => {
      const isSelected = (m.id === selectedMeasurementId);
      renderSingleMeasurement(m.anchor, m.end, isSelected);
    });
  }

  // Render a single measurement (pinned or current drag)
  // anchor and end are in page coordinates
  function renderSingleMeasurement(anchor, end, isSelected = false) {
    const anchorX = anchor.x;
    const anchorY = anchor.y;
    const mouseX = end.x;
    const mouseY = end.y;

    const deltaX = Math.abs(mouseX - anchorX);
    const deltaY = Math.abs(mouseY - anchorY);
    const minX = Math.min(anchorX, mouseX);
    const maxX = Math.max(anchorX, mouseX);
    const minY = Math.min(anchorY, mouseY);
    const maxY = Math.max(anchorY, mouseY);

    // Convert to viewport coordinates
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;

    // Anchor marker
    renderAnchorMarker(anchorX, anchorY, isSelected);

    // Vertical line
    if (deltaY > 0) {
      const vLine = document.createElement('div');
      vLine.className = isSelected ? 'webruler-line webruler-line-vertical webruler-line-selected' : 'webruler-line webruler-line-vertical';
      vLine.style.left = `${anchorX - scrollX}px`;
      vLine.style.top = `${minY - scrollY}px`;
      vLine.style.height = `${deltaY}px`;
      overlay.appendChild(vLine);

      const vLabel = document.createElement('div');
      vLabel.className = isSelected ? 'webruler-label webruler-label-selected' : 'webruler-label';
      vLabel.textContent = `${Math.round(deltaY)}px`;
      vLabel.style.left = `${anchorX - 20 - scrollX}px`;
      vLabel.style.top = `${(minY + maxY) / 2 - scrollY}px`;
      vLabel.style.transform = 'translate(-50%, -50%)';
      overlay.appendChild(vLabel);
    }

    // Horizontal line
    if (deltaX > 0) {
      const hLine = document.createElement('div');
      hLine.className = isSelected ? 'webruler-line webruler-line-horizontal webruler-line-selected' : 'webruler-line webruler-line-horizontal';
      hLine.style.left = `${minX - scrollX}px`;
      hLine.style.top = `${mouseY - scrollY}px`;
      hLine.style.width = `${deltaX}px`;
      overlay.appendChild(hLine);

      const hLabel = document.createElement('div');
      hLabel.className = isSelected ? 'webruler-label webruler-label-selected' : 'webruler-label';
      hLabel.textContent = `${Math.round(deltaX)}px`;
      hLabel.style.left = `${(minX + maxX) / 2 - scrollX}px`;
      hLabel.style.top = `${mouseY + 16 - scrollY}px`;
      hLabel.style.transform = 'translate(-50%, -50%)';
      overlay.appendChild(hLabel);
    }

    // Corner indicator
    if (deltaX > 0 && deltaY > 0) {
      const corner = document.createElement('div');
      corner.className = isSelected ? 'webruler-corner webruler-corner-selected' : 'webruler-corner';
      corner.style.left = `${anchorX - scrollX}px`;
      corner.style.top = `${mouseY - scrollY}px`;
      overlay.appendChild(corner);
    }

    // End point marker
    const endMarker = document.createElement('div');
    endMarker.className = isSelected ? 'webruler-anchor webruler-anchor-selected' : 'webruler-anchor';
    endMarker.style.left = `${mouseX - scrollX}px`;
    endMarker.style.top = `${mouseY - scrollY}px`;
    overlay.appendChild(endMarker);
  }

  // Render current drag with cursor
  // anchor, mouseX, mouseY are in page coordinates
  function renderCurrentDrag(anchor, mouseX, mouseY) {
    const anchorX = anchor.x;
    const anchorY = anchor.y;

    const deltaX = Math.abs(mouseX - anchorX);
    const deltaY = Math.abs(mouseY - anchorY);
    const minX = Math.min(anchorX, mouseX);
    const maxX = Math.max(anchorX, mouseX);
    const minY = Math.min(anchorY, mouseY);
    const maxY = Math.max(anchorY, mouseY);

    // Convert to viewport coordinates
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;

    // Anchor marker
    renderAnchorMarker(anchorX, anchorY);

    // Vertical line
    if (deltaY > 0) {
      const vLine = document.createElement('div');
      vLine.className = 'webruler-line webruler-line-vertical';
      vLine.style.left = `${anchorX - scrollX}px`;
      vLine.style.top = `${minY - scrollY}px`;
      vLine.style.height = `${deltaY}px`;
      overlay.appendChild(vLine);

      const vLabel = document.createElement('div');
      vLabel.className = 'webruler-label';
      vLabel.textContent = `${Math.round(deltaY)}px`;
      vLabel.style.left = `${anchorX - 20 - scrollX}px`;
      vLabel.style.top = `${(minY + maxY) / 2 - scrollY}px`;
      vLabel.style.transform = 'translate(-50%, -50%)';
      overlay.appendChild(vLabel);
    }

    // Horizontal line
    if (deltaX > 0) {
      const hLine = document.createElement('div');
      hLine.className = 'webruler-line webruler-line-horizontal';
      hLine.style.left = `${minX - scrollX}px`;
      hLine.style.top = `${mouseY - scrollY}px`;
      hLine.style.width = `${deltaX}px`;
      overlay.appendChild(hLine);

      const hLabel = document.createElement('div');
      hLabel.className = 'webruler-label';
      hLabel.textContent = `${Math.round(deltaX)}px`;
      hLabel.style.left = `${(minX + maxX) / 2 - scrollX}px`;
      hLabel.style.top = `${mouseY + 16 - scrollY}px`;
      hLabel.style.transform = 'translate(-50%, -50%)';
      overlay.appendChild(hLabel);
    }

    // Corner indicator
    if (deltaX > 0 && deltaY > 0) {
      const corner = document.createElement('div');
      corner.className = 'webruler-corner';
      corner.style.left = `${anchorX - scrollX}px`;
      corner.style.top = `${mouseY - scrollY}px`;
      overlay.appendChild(corner);
    }

    // Mouse cursor indicator (only for current drag)
    const cursor = document.createElement('div');
    cursor.className = 'webruler-cursor';
    cursor.style.left = `${mouseX - scrollX}px`;
    cursor.style.top = `${mouseY - scrollY}px`;
    overlay.appendChild(cursor);
  }

  // Clear Point Ruler
  function clearPointRuler() {
    isDragging = false;
    dragStartPoint = null;
    pinnedMeasurements = [];
    selectedMeasurementId = null;
    measurementIdCounter = 0;
    clearOverlay();
  }

  // Navigate to parent element
  function navigateToParent() {
    if (!selectedElement) return;

    let parent = selectedElement.parentElement;
    while (parent && !isValidElement(parent)) {
      parent = parent.parentElement;
    }

    if (parent && parent !== document.body && parent !== document.documentElement) {
      selectedElement.classList.remove('webruler-selected');
      selectedElement = parent;
      selectedElement.classList.add('webruler-selected');
      showDimensions(selectedElement);
    }
  }

  // Navigate to first valid child
  function navigateToChild() {
    if (!selectedElement) return;

    const children = Array.from(selectedElement.children);
    const validChild = children.find(child => isValidElement(child));

    if (validChild) {
      selectedElement.classList.remove('webruler-selected');
      selectedElement = validChild;
      selectedElement.classList.add('webruler-selected');
      showDimensions(selectedElement);
    }
  }

  // Enable extension
  function enable() {
    if (isEnabled) return;
    isEnabled = true;
    createOverlay();

    document.addEventListener('mousedown', handleMouseDown, true);
    document.addEventListener('mouseup', handleMouseUp, true);
    document.addEventListener('mousemove', handleMouseMove, true);
    document.addEventListener('click', handleClick, true);
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('keyup', handleKeyUp, true);
    window.addEventListener('scroll', handleScroll, true);

    console.log('WebRuler enabled - Mode:', currentMode);
  }

  // Disable extension
  function disable() {
    if (!isEnabled) return;
    isEnabled = false;

    clearAll();

    if (overlay) {
      overlay.remove();
      overlay = null;
    }

    document.removeEventListener('mousedown', handleMouseDown, true);
    document.removeEventListener('mouseup', handleMouseUp, true);
    document.removeEventListener('mousemove', handleMouseMove, true);
    document.removeEventListener('click', handleClick, true);
    document.removeEventListener('keydown', handleKeyDown, true);
    document.removeEventListener('keyup', handleKeyUp, true);
    window.removeEventListener('scroll', handleScroll, true);

    console.log('WebRuler disabled');
  }

  // Set mode
  function setMode(newMode) {
    if (newMode === currentMode) return;

    // Clear everything when switching modes
    clearAll();
    currentMode = newMode;
    updateOverlayPointerEvents();
    console.log('WebRuler mode changed to:', currentMode);
  }

  // Listen for messages from background
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'STATE_CHANGED') {
      if (message.mode) {
        setMode(message.mode);
      }
      if (message.enabled) {
        enable();
      } else {
        disable();
      }
    }
    sendResponse({ success: true });
  });

  // Get initial state
  chrome.runtime.sendMessage({ type: 'GET_STATE' }, (response) => {
    if (response) {
      currentMode = response.mode || 'figma';
      if (response.enabled) {
        enable();
      }
    }
  });

})();
