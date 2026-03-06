// WebRuler Popup Script

document.addEventListener('DOMContentLoaded', () => {
  const modeCards = document.querySelectorAll('.mode-card');
  const instructionsList = document.getElementById('instructionsList');
  const instructionsSection = document.getElementById('instructionsSection');
  const enableToggle = document.getElementById('enableToggle');

  // Instructions for each mode
  const instructions = {
    distance: [
      {
        text: 'An element to select it',
        icons: ['<svg viewBox="0 0 16 16" fill="none"><path d="M3 2L7 14L9 9L14 7L3 2Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>']
      },
      {
        text: 'Another element to measure distance',
        icons: ['ALT', '<svg viewBox="0 0 16 16" fill="none"><path d="M3 2L7 14L9 9L14 7L3 2Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>']
      },
      {
        text: 'Navigate to parent/child',
        icons: ['<svg viewBox="0 0 16 16" fill="none"><path d="M8 3L8 13M8 3L5 6M8 3L11 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>', '<svg viewBox="0 0 16 16" fill="none"><path d="M8 13L8 3M8 13L5 10M8 13L11 10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>']
      },
      {
        text: 'Clear selection',
        icons: ['ESC']
      }
    ],
    measure: [
      {
        text: 'Measure L-shaped distance',
        icons: ['<svg viewBox="0 0 16 16" fill="none"><rect x="2" y="2" width="12" height="12" rx="2" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2 2"/></svg>']
      },
      {
        text: 'Click',
        icons: ['<svg viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="5" stroke="currentColor" stroke-width="1.5"/><circle cx="8" cy="8" r="2" fill="currentColor"/></svg>']
      },
      {
        text: 'Delete',
        icons: ['<svg viewBox="0 0 16 16" fill="none"><path d="M4 4L12 12M12 4L4 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>']
      }
    ]
  };

  // Render icon (text or SVG)
  function renderIcon(icon) {
    if (icon.startsWith('<svg')) {
      return `<span class="key-icon">${icon}</span>`;
    }
    return `<span class="key-icon">${icon}</span>`;
  }

  // Update instructions based on mode
  function updateInstructions(mode) {
    const items = instructions[mode];
    if (!items) return;

    instructionsList.innerHTML = items.map(item =>
      `<li>
        <span class="instruction-text">${item.text}</span>
        <span class="instruction-icons">${item.icons.map(renderIcon).join('')}</span>
      </li>`
    ).join('');
  }

  // Update cards enabled/disabled state (no animation on initial load)
  function updateCardsState(enabled, activeMode = 'distance') {
    modeCards.forEach(card => {
      if (enabled) {
        card.classList.remove('disabled');
        if (card.dataset.mode === activeMode) {
          card.classList.add('active');
        } else {
          card.classList.remove('active');
        }
      } else {
        card.classList.add('disabled');
        card.classList.remove('active');
      }
    });
  }

  // Update instructions visibility
  function updateInstructionsVisibility(enabled) {
    if (enabled) {
      instructionsSection.classList.remove('hidden');
    } else {
      instructionsSection.classList.add('hidden');
    }
  }

  // Trigger SVG animation by re-adding animate class
  function triggerSvgAnimation(card) {
    const obj = card.querySelector('.mode-preview-svg');
    if (obj && obj.contentDocument) {
      const animGroup = obj.contentDocument.querySelector('.animation-group');
      if (animGroup) {
        // Remove class and use setTimeout to ensure browser registers the change
        animGroup.classList.remove('animate');
        setTimeout(() => {
          animGroup.classList.add('animate');
        }, 10);
      }
    }
  }

  // Update UI based on mode
  function updateModeUI(mode) {
    modeCards.forEach(card => {
      if (card.dataset.mode === mode) {
        card.classList.add('active');
        triggerSvgAnimation(card);
      } else {
        card.classList.remove('active');
      }
    });
    updateInstructions(mode);
  }

  // Update toggle state
  function updateToggleUI(enabled, mode = 'distance') {
    enableToggle.checked = enabled;
    updateCardsState(enabled, mode);
    updateInstructionsVisibility(enabled);
    if (enabled) {
      updateInstructions(mode);
    }
  }

  // Get current state
  chrome.runtime.sendMessage({ type: 'GET_STATE' }, (response) => {
    if (response) {
      const mode = response.mode || 'distance';
      updateToggleUI(response.enabled, mode);
    }
  });

  // Handle toggle switch
  enableToggle.addEventListener('change', () => {
    const enabled = enableToggle.checked;

    if (enabled) {
      chrome.runtime.sendMessage({ type: 'GET_STATE' }, (response) => {
        const mode = response.mode || 'distance';
        updateToggleUI(enabled, mode);
        chrome.runtime.sendMessage({
          type: 'SET_STATE',
          enabled: true,
          mode: mode
        });
      });
    } else {
      updateToggleUI(enabled);
      chrome.runtime.sendMessage({
        type: 'SET_STATE',
        enabled: false
      });
    }
  });

  // Handle mode card click
  modeCards.forEach(card => {
    card.addEventListener('click', () => {
      const mode = card.dataset.mode;
      updateModeUI(mode);

      chrome.runtime.sendMessage({
        type: 'SET_STATE',
        enabled: true,
        mode: mode
      });
    });
  });
});
