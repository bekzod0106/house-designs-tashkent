// Full screen for a stage. Where the browser cannot do it (iPhone), the stage covers the page instead.
let covering = null; // {target, button}

const label = (button, on) => {
  button.textContent = on ? 'Свернуть' : 'На весь экран';
  button.setAttribute('aria-pressed', String(on));
};

function cover(target, button) {
  covering = { target, button };
  target.classList.add('covering');
  document.documentElement.style.overflow = 'hidden';
  label(button, true);
}

export function leaveFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  if (!covering) return;
  covering.target.classList.remove('covering');
  document.documentElement.style.overflow = '';
  label(covering.button, false);
  covering = null;
}

export function fullscreenButton(host, target) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'full';
  label(button, false);
  button.addEventListener('click', () => {
    if (covering || document.fullscreenElement) leaveFullscreen();
    else if (document.fullscreenEnabled && target.requestFullscreen) {
      const fallback = () => { if (!covering && !document.fullscreenElement) cover(target, button); };
      target.requestFullscreen().catch(fallback);
      setTimeout(fallback, 600); // an embedded browser may neither open full screen nor refuse
    } else cover(target, button);
  });
  document.addEventListener('fullscreenchange', () => label(button, document.fullscreenElement === target));
  host.append(button);
}

// Escape first closes the covering stage, only then goes back
addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !covering) return;
  event.stopImmediatePropagation();
  leaveFullscreen();
}, true);
