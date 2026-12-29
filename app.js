import { createMesh } from './mesh.js';

// Sticky Header Scroll State
const header = document.querySelector('.site-header');
if (header) {
  const onScroll = () => {
    header.classList.toggle('scrolled', window.scrollY > 20);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

// On the homepage the logo returns to the top instead of reloading the 3D robot
if (location.pathname === '/') {
  document.querySelectorAll('a.brand').forEach(brand => {
    brand.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      history.replaceState(null, '', '/');
      window.scrollTo({ top: 0 });
    });
  });
}

// Navigation Menu
const menu = document.querySelector('.menu-toggle');
const nav = document.querySelector('#main-nav');
menu?.addEventListener('click', () => {
  const open = menu.getAttribute('aria-expanded') !== 'true';
  menu.setAttribute('aria-expanded', String(open));
  nav?.classList.toggle('open', open);
});
nav?.querySelectorAll('a').forEach(a => {
  a.addEventListener('click', () => {
    if (menu?.getAttribute('aria-expanded') === 'true') {
      menu.setAttribute('aria-expanded', 'false');
      nav.classList.remove('open');
    }
  });
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && menu?.getAttribute('aria-expanded') === 'true') {
    menu.click();
    menu.focus();
  }
});

// Close the mobile menu when tapping outside it
document.addEventListener('click', e => {
  if (menu?.getAttribute('aria-expanded') === 'true' && !e.target.closest('.site-header')) menu.click();
});

const motionStore = {
  get() { try { return sessionStorage.getItem('motion'); } catch { return null; } },
  set(value) { try { sessionStorage.setItem('motion', value); } catch {} }
};
let motionPaused = motionStore.get() ? motionStore.get() === 'paused' : Boolean(navigator.connection?.saveData);

// Scroll reveals: CSS does the animating, this only says when.
// Content already on screen is never hidden, and nothing is hidden without JavaScript.
const systemMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const effectsButton = document.querySelector('#effects-level');
let fullEffects = false;
try { fullEffects = sessionStorage.getItem('full-effects') === 'yes'; } catch {}
let reduceMotion;
const syncEffects = () => {
  reduceMotion = systemMotion.matches && !fullEffects;
  document.documentElement.classList.toggle('full-effects', fullEffects);
  if (effectsButton) {
    effectsButton.hidden = !systemMotion.matches;
    effectsButton.textContent = reduceMotion ? 'Full effects' : 'Less motion';
  }
  if (reduceMotion) {
    document.querySelectorAll('.reveal').forEach(el => el.classList.remove('reveal', 'revealed'));
  }
};
effectsButton?.addEventListener('click', () => {
  fullEffects = !fullEffects;
  try { sessionStorage.setItem('full-effects', fullEffects ? 'yes' : 'no'); } catch {}
  syncEffects();
  if (motionPaused && fullEffects) {
    document.dispatchEvent(new CustomEvent('motionchange', { detail: { paused: false } }));
  }
});
systemMotion.addEventListener('change', syncEffects);
syncEffects();
const revealTargets = document.querySelectorAll(
  '.section-heading, .manifesto h2, .manifesto-bottom, .robot-card, .stat-card, .edu-card, .edu-banner, .standard-card, .process-grid article, .team-card, .use-tabs, #use-panel, .action-type'
);
if (!reduceMotion && !motionPaused && 'IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver(entries => {
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      revealObserver.unobserve(target);
      if (motionPaused || reduceMotion || !target.classList.contains("reveal")) return;
      target.classList.add('revealed');
      // Drop the reveal classes afterwards so hover effects use their own timing.
      const delay = parseFloat(target.style.getPropertyValue('--reveal-delay')) || 0;
      setTimeout(() => {
        target.classList.remove('reveal', 'revealed');
        target.style.removeProperty('--reveal-delay');
      }, 900 + delay);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });

  // Use the observer's first layout snapshot, without a synchronous layout read.
  const initial = new IntersectionObserver(entries => {
    for (const { target, boundingClientRect } of entries) {
      initial.unobserve(target);
      if (reduceMotion || motionPaused || boundingClientRect.top <= window.innerHeight) continue;
      const siblings = [...target.parentElement.children].filter(el => el.tagName === target.tagName);
      const delay = Math.min(3, siblings.indexOf(target)) * 70;
      if (delay) target.style.setProperty('--reveal-delay', delay + 'ms');
      target.classList.add('reveal');
      revealObserver.observe(target);
    }
  });
  revealTargets.forEach(el => initial.observe(el));
}

const mesh = createMesh(document.querySelector('#mesh'));
const updateMotion = () => {
  const running = !motionPaused && !document.hidden;
  document.body.classList.toggle('motion-running', running);
  mesh.setMotion(running, reduceMotion);
};
document.addEventListener('visibilitychange', updateMotion);
systemMotion.addEventListener('change', updateMotion);
effectsButton?.addEventListener('click', updateMotion);
updateMotion();

// An entrance should run once, even if a visitor changes tabs or pauses the page.
if (!reduceMotion && !motionPaused) document.body.classList.add('entering');

const motionSwitch = document.querySelector('.motion-switch');
const labelMotionSwitch = () => {
  if (motionSwitch) motionSwitch.textContent = motionPaused ? 'Play motion' : 'Pause motion';
};
document.addEventListener('motionchange', e => {
  motionPaused = e.detail.paused;
  if (motionPaused) {
    document.body.classList.remove('entering');
    document.querySelectorAll('.reveal').forEach(el => el.classList.remove('reveal', 'revealed'));
  }
  motionStore.set(motionPaused ? 'paused' : 'playing');
  labelMotionSwitch();
  updateMotion();
});
if (motionSwitch) {
  motionSwitch.hidden = false;
  motionSwitch.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('motionchange', { detail: { paused: !motionPaused } }));
  });
  labelMotionSwitch();
}

// Robot card tilt (mouse only)
if (!reduceMotion && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
  document.querySelectorAll('.robot-card').forEach(card => {
    let rect = null;
    let frame = null;
    card.addEventListener('pointerenter', () => { rect = card.getBoundingClientRect(); });
    card.addEventListener('pointermove', e => {
      if (reduceMotion || motionPaused || !rect || frame) return;
      const { clientX, clientY } = e;
      frame = requestAnimationFrame(() => {
        frame = null;
        if (!rect) return;
        card.style.setProperty('--tilt-y', `${((clientX - rect.left) / rect.width - 0.5) * 5}deg`);
        card.style.setProperty('--tilt-x', `${((clientY - rect.top) / rect.height - 0.5) * -5}deg`);
      });
    });
    card.addEventListener('pointerleave', () => {
      rect = null;
      card.style.removeProperty('--tilt-x');
      card.style.removeProperty('--tilt-y');
    });
  });
}

// Use Case Tabs
const uses = {
  events: [
    'A guest that starts conversations.',
    'Explore a robot experience for your exhibition, celebration or brand event. Tell us about the audience and the moment you want to create.'
  ],
  schools: [
    'Turn curiosity into a closer look.',
    'Make room for questions, discovery and a planned introduction to humanoid robotics. We discuss the activities, supervision and setup with your school.'
  ],
  business: [
    'Make your next showcase different.',
    'Explore a distinctive presence for your launch, exhibition or business gathering. The interaction and programming are shaped around an agreed scope.'
  ]
};
const tabs = [...document.querySelectorAll('[data-use]')];
function activate(tab) {
  tabs.forEach(t => {
    t.setAttribute('aria-selected', String(t === tab));
    t.tabIndex = t === tab ? 0 : -1;
  });
  const p = document.querySelector('#use-panel');
  if (p && uses[tab.dataset.use]) {
    p.setAttribute('aria-labelledby', tab.id);
    p.style.opacity = '0';
    setTimeout(() => {
      p.querySelector('h3').textContent = uses[tab.dataset.use][0];
      p.querySelector('p').textContent = uses[tab.dataset.use][1];
      p.style.opacity = '1';
    }, 120);
  }
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => activate(tab));
  tab.addEventListener('keydown', e => {
    let i = index;
    if (e.key === 'ArrowRight') i = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') i = (i + tabs.length - 1) % tabs.length;
    else if (e.key === 'Home') i = 0;
    else if (e.key === 'End') i = tabs.length - 1;
    else return;
    e.preventDefault();
    activate(tabs[i]);
    tabs[i].focus();
  });
});

// Enquiry Form Builder
const form = document.querySelector('#enquiry-form');
if (form) {
  const params = new URLSearchParams(location.search);
  const robot = params.get('robot');
  if (['r1', 'g1', 'photobot'].includes(robot)) form.elements.robot.value = robot;
  const topic = params.get('topic');
  if (['rental', 'education', 'customization', 'general'].includes(topic)) form.elements.topic.value = topic;
  const today = new Date();
  form.elements.date.min = new Date(today - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const phoneInput = form.elements.phone;
  phoneInput?.addEventListener('input', () => phoneInput.setCustomValidity(''));
  const result = document.querySelector('#brief-result'),
    text = document.querySelector('#brief-text'),
    status = document.querySelector('#copy-status');
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (phoneInput) {
      const digits = phoneInput.value.replace(/\D/g, '');
      if (phoneInput.value.trim() && digits.length < 7) {
        phoneInput.setCustomValidity('Please enter a valid contact number with at least 7 digits.');
      } else {
        phoneInput.setCustomValidity('');
      }
    }
    if (!form.reportValidity()) return;
    const d = new FormData(form);
    const models = { r1: 'Unitree R1 Air', g1: 'Unitree G1 EDU U9', photobot: 'Humanoid Photo Booth Robot', unsure: 'Please help me choose' };
    const topics = { rental: 'Rental and pricing', education: 'Academic and Research Deployment', customization: 'Customization', general: 'General query' };
    const name = String(d.get('name') || '').trim();
    const phone = String(d.get('phone') || '').trim();
    const email = String(d.get('email') || '').trim();
    const organization = String(d.get('organization') || '').trim();
    text.value = [
      'Hello M.A.C.H Robotic,',
      '',
      'Contact Details:',
      `Name: ${name || 'Not provided'}`,
      `Contact Number: ${phone || 'Not provided'}`,
      ...(email ? [`Email: ${email}`] : []),
      ...(organization ? [`Organization / Institution: ${organization}`] : []),
      '',
      'Requirement Details:',
      `I would like to discuss: ${topics[d.get('topic')]}`,
      `Robot: ${models[d.get('robot')]}`,
      `Occasion: ${d.get('occasion')}`,
      `Preferred date: ${d.get('date') || 'Not decided'}`,
      `City: ${String(d.get('city') || '').trim() || 'To be discussed'}`,
      '',
      'Notes:',
      String(d.get('message') || '').trim() || 'Please help me explore the options.',
      '',
      'Please reach out to discuss availability, possibilities and pricing.'
    ].join('\n');
    const config = JSON.parse(document.querySelector('#business-config').textContent);
    if (config.email) {
      const a = document.querySelector('#email-brief');
      a.hidden = false;
      a.href = `mailto:${config.email}?subject=${encodeURIComponent('Robot rental enquiry')}&body=${encodeURIComponent(text.value)}`;
    }
    if (config.whatsapp) {
      const a = document.querySelector('#whatsapp-brief');
      a.hidden = false;
      a.href = `https://wa.me/${config.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(text.value)}`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    form.hidden = true;
    result.hidden = false;
    status.textContent = 'Your brief is ready to copy. It has not been sent.';
    document.querySelector('#brief-heading').focus();
  });
  document.querySelector('#edit-brief').addEventListener('click', () => {
    result.hidden = true;
    form.hidden = false;
    (form.elements.name || form.querySelector('input')).focus();
  });
  document.querySelector('#copy-brief').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text.value);
      status.textContent = 'Copied. Share your brief with the team when you’re ready.';
    } catch {
      text.focus();
      text.select();
      status.textContent = 'Select and copy the brief above using your device’s copy command.';
    }
  });
}

// If the browser drops an image request part-way, ask again (twice at most, after a pause)
const attempts = new WeakMap();
const retryImage = img => {
  const count = attempts.get(img) || 0;
  if (count >= 2) return;
  attempts.set(img, count + 1);
  setTimeout(() => {
    if (!img.naturalWidth) img.src = img.src;
  }, 400 * (count + 1));
};
document.addEventListener('error', e => {
  if (e.target instanceof HTMLImageElement) retryImage(e.target);
}, true);
// Images that failed before this script ran
document.querySelectorAll('img').forEach(img => {
  if (img.complete && !img.naturalWidth && img.loading !== 'lazy') retryImage(img);
});

// Video Controls
document.querySelectorAll('video').forEach(v =>
  v.addEventListener('play', () =>
    document.querySelectorAll('video').forEach(other => {
      if (other !== v) other.pause();
    })
  )
);
