/**
 * Sofia Evral – Ricamo all'uncinetto
 * Main Editorial Portfolio Script (ES Module)
 */

const DEMO_STORAGE_KEY = 'sofia_evral_demo_works_v1';

const state = {
  works: [],
  contact: {
    email: 'ciao@sofiaevral.it',
    whatsapp: '393400000000',
    instagram: 'https://instagram.com/sofiaevral.uncinetto',
  },
  activeCategory: 'Tutti',
  lenis: null,
  prefersReducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
};

/* ---------- DOM References ---------- */
const dom = {
  preloader: document.getElementById('preloader'),
  preloaderWordmark: document.getElementById('preloaderWordmark'),
  header: document.getElementById('siteHeader'),
  navToggle: document.getElementById('navToggle'),
  navMobile: document.getElementById('navMobile'),
  worksGrid: document.getElementById('worksGrid'),
  filters: document.getElementById('galleryFilters'),
  demoNotice: document.getElementById('demoNotice'),
  cursor: document.getElementById('customCursor'),
  drawerBackdrop: document.getElementById('drawerBackdrop'),
  drawer: document.getElementById('workDrawer'),
  drawerClose: document.getElementById('drawerClose'),
  drawerCategory: document.getElementById('drawerCategory'),
  drawerImg: document.getElementById('drawerImg'),
  drawerTitle: document.getElementById('drawerTitle'),
  drawerDesc: document.getElementById('drawerDesc'),
  drawerMaterials: document.getElementById('drawerMaterials'),
  drawerHours: document.getElementById('drawerHours'),
  drawerWhatsappBtn: document.getElementById('drawerWhatsappBtn'),
  drawerEmailBtn: document.getElementById('drawerEmailBtn'),
  drawerZoomTrigger: document.getElementById('drawerZoomTrigger'),
  zoomModal: document.getElementById('zoomModal'),
  zoomModalImg: document.getElementById('zoomModalImg'),
  year: document.getElementById('currentYear'),
};

/* ---------- Bootstrap ---------- */
document.addEventListener('DOMContentLoaded', async () => {
  if (dom.year) dom.year.textContent = String(new Date().getFullYear());

  setupNavigation();
  setupDrawer();
  setupCustomCursor();
  await loadWorksData();
  renderWorks(state.activeCategory);
  setupFilters();

  // Initialize Smooth Scroll & GSAP Animations after defer scripts load
  initMotionEngine();
});

/* ---------- Data Loading (works.json + Demo LocalStorage) ---------- */
async function loadWorksData() {
  try {
    const res = await fetch(`data/works.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.works)) state.works = json.works;
      if (json.contact) state.contact = { ...state.contact, ...json.contact };
    }
  } catch (err) {
    console.warn('Impossibile leggere data/works.json:', err);
  }

  // Check if local Demo Mode data exists in localStorage
  try {
    const demoRaw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (demoRaw) {
      const demoWorks = JSON.parse(demoRaw);
      if (Array.isArray(demoWorks)) {
        state.works = demoWorks;
        if (dom.demoNotice) dom.demoNotice.hidden = false;
      }
    }
  } catch {
    // ignore storage errors
  }

  // Update footer contact links dynamically
  const emailEl = document.getElementById('footerEmail');
  const igEl = document.getElementById('footerInstagram');
  const waEl = document.getElementById('footerWhatsapp');
  if (emailEl && state.contact.email) {
    emailEl.href = `mailto:${state.contact.email}`;
    emailEl.textContent = state.contact.email;
  }
  if (igEl && state.contact.instagram) {
    igEl.href = state.contact.instagram;
  }
  if (waEl && state.contact.whatsapp) {
    waEl.href = `https://wa.me/${state.contact.whatsapp}?text=${encodeURIComponent(
      "Ciao Sofia, vorrei ricevere informazioni sulle tue creazioni all'uncinetto."
    )}`;
  }
}

/* ---------- Gallery Rendering ---------- */
function renderWorks(category = 'Tutti') {
  if (!dom.worksGrid) return;

  const filtered =
    category === 'Tutti'
      ? state.works
      : state.works.filter((w) => w.category === category);

  if (filtered.length === 0) {
    dom.worksGrid.innerHTML = `<p class="gallery__empty">Nessuna opera presente in questa categoria al momento.</p>`;
    return;
  }

  dom.worksGrid.innerHTML = '';

  filtered.forEach((work, index) => {
    const styleType = work.style || (index % 2 === 0 ? 'polaroid' : 'torn');
    const card = document.createElement('article');
    card.className = `work-card work-card--${styleType}`;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `Apri dettagli di ${work.title}`);
    card.dataset.workId = work.id;

    card.innerHTML = `
      ${styleType === 'polaroid' ? '<span class="work-card__tape" aria-hidden="true"></span>' : ''}
      <div class="work-card__media" data-reveal-image>
        <img class="work-card__img" src="${escapeAttr(work.image)}" alt="${escapeAttr(work.title)}" loading="lazy">
      </div>
      <div class="work-card__body">
        <div class="work-card__meta">
          <span>${escapeHtml(work.category)}</span>
          <span>${escapeHtml(work.hours || '')}</span>
        </div>
        <h3 class="work-card__title">${escapeHtml(work.title)}</h3>
        <p class="work-card__excerpt">${escapeHtml(work.description || '')}</p>
      </div>
    `;

    card.addEventListener('click', () => openDrawer(work));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openDrawer(work);
      }
    });

    dom.worksGrid.appendChild(card);
  });

  // Re-attach scroll image reveals & cursor hover targets
  if (window.gsap && window.ScrollTrigger && !state.prefersReducedMotion) {
    setupImageReveals();
    window.ScrollTrigger.refresh();
  }
}

function setupFilters() {
  if (!dom.filters) return;
  const buttons = dom.filters.querySelectorAll('.filter-pill');

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.dataset.category || 'Tutti';
      if (cat === state.activeCategory) return;

      state.activeCategory = cat;
      buttons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });

      renderWorks(cat);
    });
  });
}

/* ---------- Editorial Drawer / Lightbox ---------- */
function setupDrawer() {
  const closeAll = () => {
    closeZoom();
    closeDrawer();
  };

  dom.drawerClose?.addEventListener('click', closeDrawer);
  dom.drawerBackdrop?.addEventListener('click', closeDrawer);

  dom.drawerZoomTrigger?.addEventListener('click', openZoom);
  dom.drawerZoomTrigger?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openZoom();
    }
  });

  dom.zoomModal?.addEventListener('click', closeZoom);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (dom.zoomModal?.classList.contains('is-open')) {
        closeZoom();
      } else if (dom.drawer?.classList.contains('is-open')) {
        closeDrawer();
      }
    }
  });
}

function openDrawer(work) {
  if (!dom.drawer) return;

  dom.drawerCategory.textContent = work.category || 'Opera';
  dom.drawerTitle.textContent = work.title || '';
  dom.drawerDesc.textContent = work.description || '';
  dom.drawerMaterials.textContent = work.materials || 'Filati naturali selezionati';
  dom.drawerHours.textContent = work.hours || 'Lavorazione artigianale';
  dom.drawerImg.src = work.image;
  dom.drawerImg.alt = work.title || 'Opera all\'uncinetto';
  dom.zoomModalImg.src = work.image;
  dom.zoomModalImg.alt = work.title || '';

  const message = `Ciao Sofia, vorrei ricevere informazioni sull'opera "${work.title}" (${work.category}) vista sul tuo portfolio.`;
  const waPhone = (state.contact.whatsapp || '393400000000').replace(/[^\d]/g, '');
  dom.drawerWhatsappBtn.href = `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;

  const emailSubject = `Richiesta informazioni: ${work.title}`;
  dom.drawerEmailBtn.href = `mailto:${state.contact.email}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(message)}`;

  dom.drawerBackdrop.classList.add('is-open');
  dom.drawer.classList.add('is-open');
  dom.drawer.setAttribute('aria-hidden', 'false');
  dom.drawerBackdrop.setAttribute('aria-hidden', 'false');

  if (state.lenis) state.lenis.stop();
  document.body.style.overflow = 'hidden';
  dom.drawerClose?.focus();
}

function closeDrawer() {
  if (!dom.drawer) return;
  dom.drawerBackdrop.classList.remove('is-open');
  dom.drawer.classList.remove('is-open');
  dom.drawer.setAttribute('aria-hidden', 'true');
  dom.drawerBackdrop.setAttribute('aria-hidden', 'true');

  if (state.lenis) state.lenis.start();
  document.body.style.overflow = '';
}

function openZoom() {
  if (!dom.zoomModal) return;
  dom.zoomModal.classList.add('is-open');
  dom.zoomModal.setAttribute('aria-hidden', 'false');
}

function closeZoom() {
  if (!dom.zoomModal) return;
  dom.zoomModal.classList.remove('is-open');
  dom.zoomModal.setAttribute('aria-hidden', 'true');
}

/* ---------- Header & Mobile Menu ---------- */
function setupNavigation() {
  const onScroll = () => {
    if (!dom.header) return;
    dom.header.classList.toggle('is-scrolled', window.scrollY > 36);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (dom.navToggle && dom.navMobile) {
    const setMenu = (open) => {
      dom.navToggle.setAttribute('aria-expanded', String(open));
      dom.navMobile.classList.toggle('is-open', open);
      dom.navMobile.setAttribute('aria-hidden', String(!open));
      if (state.lenis) open ? state.lenis.stop() : state.lenis.start();
    };

    dom.navToggle.addEventListener('click', () => {
      const isOpen = dom.navToggle.getAttribute('aria-expanded') === 'true';
      setMenu(!isOpen);
    });

    dom.navMobile.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setMenu(false));
    });
  }

  // Smooth anchor scrolling with Lenis
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const href = anchor.getAttribute('href');
      if (!href || href === '#') return;
      const target = document.querySelector(href);
      if (!target) return;

      e.preventDefault();
      if (state.lenis) {
        state.lenis.scrollTo(target, { offset: -72, duration: 1.25 });
      } else {
        target.scrollIntoView({ behavior: 'smooth' });
      }
    });
  });
}

/* ---------- Custom Magnetic Cursor (Desktop Only) ---------- */
function setupCustomCursor() {
  const isFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!isFinePointer || !dom.cursor || state.prefersReducedMotion) return;

  let mouseX = window.innerWidth / 2;
  let mouseY = window.innerHeight / 2;
  let curX = mouseX;
  let curY = mouseY;
  let visible = false;

  window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    if (!visible) {
      visible = true;
      dom.cursor.classList.add('is-visible');
    }

    const target = e.target;
    const isCard = target?.closest('.work-card');
    const isInteractive = !isCard && target?.closest('a, button, [role="button"]');

    dom.cursor.classList.toggle('is-explore', Boolean(isCard));
    dom.cursor.classList.toggle('is-link', Boolean(isInteractive));
  });

  document.addEventListener('mouseleave', () => {
    visible = false;
    dom.cursor.classList.remove('is-visible');
  });

  const tick = () => {
    curX += (mouseX - curX) * 0.16;
    curY += (mouseY - curY) * 0.16;
    dom.cursor.style.transform = `translate3d(${curX}px, ${curY}px, 0) translate(-50%, -50%)`;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ---------- Motion Engine: Preloader + Lenis + GSAP ScrollTrigger ---------- */
function initMotionEngine() {
  const hasGsap = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';

  if (state.prefersReducedMotion || !hasGsap) {
    if (dom.preloader) dom.preloader.style.display = 'none';
    return;
  }

  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  gsap.registerPlugin(ScrollTrigger);

  // 1. Lenis Smooth Scroll
  if (typeof window.Lenis !== 'undefined') {
    const lenis = new window.Lenis({
      duration: 1.25,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    state.lenis = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => {
      lenis.raf(time * 1000);
    });
    gsap.ticker.lagSmoothing(0);
  }

  // 2. Preloader SVG Stroke-Draw + Hero Reveal
  runPreloaderAndHero(gsap);

  // 3. Scroll-Driven Botanical Thread SVG
  setupBotanicalThread(gsap);

  // 4. Soft Editorial Parallax
  setupParallax(gsap);

  // 5. Tactile Image Reveals
  setupImageReveals();
}

function runPreloaderAndHero(gsap) {
  const paths = dom.preloader ? dom.preloader.querySelectorAll('.draw-stroke') : [];
  paths.forEach((p) => {
    const len = typeof p.getTotalLength === 'function' ? p.getTotalLength() : 280;
    gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
  });

  const heroItems = document.querySelectorAll('[data-hero-reveal]');
  gsap.set(heroItems, { opacity: 0, y: 26 });

  const tl = gsap.timeline({
    defaults: { ease: 'power3.out' },
    onComplete: () => {
      if (dom.preloader) dom.preloader.style.display = 'none';
    },
  });

  tl.to(paths, {
    strokeDashoffset: 0,
    duration: 1.15,
    stagger: 0.09,
    ease: 'power2.inOut',
  })
    .to(
      dom.preloaderWordmark,
      {
        opacity: 1,
        y: 0,
        duration: 0.55,
      },
      '-=0.45'
    )
    .to(
      dom.preloader,
      {
        yPercent: -100,
        duration: 0.95,
        ease: 'power4.inOut',
      },
      '+=0.25'
    )
    .to(
      '#heroImg',
      {
        scale: 1,
        duration: 1.6,
        ease: 'power3.out',
      },
      '-=0.7'
    )
    .to(
      heroItems,
      {
        opacity: 1,
        y: 0,
        duration: 0.95,
        stagger: 0.12,
      },
      '-=1.25'
    );
}

function setupBotanicalThread(gsap) {
  const threadPath = document.getElementById('scrollThreadPath');
  if (!threadPath) return;

  const length = threadPath.getTotalLength();
  gsap.set(threadPath, {
    strokeDasharray: length,
    strokeDashoffset: length,
  });

  gsap.to(threadPath, {
    strokeDashoffset: 0,
    ease: 'none',
    scrollTrigger: {
      trigger: document.body,
      start: 'top top',
      end: 'bottom bottom',
      scrub: 0.75,
    },
  });

  const leaves = document.querySelectorAll('.thread-leaf');
  leaves.forEach((leaf, i) => {
    gsap.fromTo(
      leaf,
      { opacity: 0, scale: 0.5, transformOrigin: 'center center' },
      {
        opacity: 1,
        scale: 1,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: document.body,
          start: `${18 + i * 20}% top`,
          end: `${28 + i * 20}% top`,
          scrub: true,
        },
      }
    );
  });
}

function setupParallax(gsap) {
  // Gentle hero backdrop parallax
  const heroImg = document.getElementById('heroImg');
  if (heroImg) {
    gsap.to(heroImg, {
      yPercent: 12,
      ease: 'none',
      scrollTrigger: {
        trigger: '.hero',
        start: 'top top',
        end: 'bottom top',
        scrub: true,
      },
    });
  }

  // Editorial floating paper notes & botanical sketches
  document.querySelectorAll('[data-parallax]').forEach((el) => {
    const speed = parseFloat(el.dataset.parallax || '0.12');
    gsap.fromTo(
      el,
      { y: -36 * speed * 4 },
      {
        y: 36 * speed * 4,
        ease: 'none',
        scrollTrigger: {
          trigger: el,
          start: 'top bottom',
          end: 'bottom top',
          scrub: true,
        },
      }
    );
  });
}

function setupImageReveals() {
  const gsap = window.gsap;
  if (!gsap) return;

  document.querySelectorAll('[data-reveal-image]').forEach((wrap) => {
    if (wrap.dataset.revealedBound === '1') return;
    wrap.dataset.revealedBound = '1';

    const img = wrap.querySelector('img');
    if (!img) return;

    // Avoid overriding SVG clip-path on torn cards; animate opacity/y + image scale instead
    const isTorn = Boolean(wrap.closest('.work-card--torn'));

    if (isTorn) {
      gsap.fromTo(
        wrap,
        { opacity: 0, y: 28 },
        {
          opacity: 1,
          y: 0,
          duration: 1.05,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: wrap,
            start: 'top 86%',
            once: true,
          },
        }
      );
    } else {
      gsap.fromTo(
        wrap,
        { clipPath: 'inset(14% 0% 0% 0%)', opacity: 0.4 },
        {
          clipPath: 'inset(0% 0% 0% 0%)',
          opacity: 1,
          duration: 1.1,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: wrap,
            start: 'top 86%',
            once: true,
          },
        }
      );
    }

    gsap.fromTo(
      img,
      { scale: 1.08 },
      {
        scale: 1,
        duration: 1.25,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: wrap,
          start: 'top 86%',
          once: true,
        },
      }
    );
  });
}

/* ---------- Utilities ---------- */
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(str) {
  return escapeHtml(str);
}
