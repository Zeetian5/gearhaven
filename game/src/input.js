// Keyboard and mouse for the toyworks: WASD/arrows steer the mouse toy,
// Shift dashes on spring power, Space rings the chime pulse, and clicking a
// corridor sends the mouse walking there by the shortest open route.

export function createInput(canvas, hooks) {
  const held = new Set();
  const input = { x: 0, y: 0, dash: false };

  function refresh() {
    input.x = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
    input.y = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
    input.dash = held.has('dash');
  }

  const keyMap = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ShiftLeft: 'dash', ShiftRight: 'dash',
  };

  window.addEventListener('keydown', (event) => {
    hooks.onFirstGesture();
    if (keyMap[event.code]) {
      held.add(keyMap[event.code]);
      refresh();
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case 'Space': hooks.onPulse(); event.preventDefault(); break;
      case 'Enter': hooks.onConfirm(); break;
      case 'KeyP': case 'Escape': hooks.onPause(); break;
      case 'KeyH': hooks.onHelp(); break;
      case 'KeyR': hooks.onRestart(); break;
      case 'KeyM': hooks.onMute(); break;
      case 'KeyT': hooks.onRush(); break;
      case 'KeyY': hooks.onDaily(); break;
      case 'KeyV': hooks.onScope(); break;
      default: break;
    }
  });

  window.addEventListener('keyup', (event) => {
    if (keyMap[event.code]) {
      held.delete(keyMap[event.code]);
      refresh();
    }
  });

  window.addEventListener('blur', () => { held.clear(); refresh(); });

  canvas.addEventListener('pointerdown', (event) => {
    hooks.onFirstGesture();
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    hooks.onPointer(x, y);
  });

  return input;
}
