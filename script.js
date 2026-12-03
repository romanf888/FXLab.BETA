(function () {
  // ==================== ROUTEUR SPA ====================
  const routes = ['home', 'presets', 'news', 'subscriptions', 'wiki', 'about', 'contact', 'auth', 'profile', 'studio', 'settings', 'admin'];

  function navigateTo(pageId, detailPresetId, targetUid) {
    if (!routes.includes(pageId)) pageId = 'home';

    if (targetUid) {
      window.location.hash = `#${pageId}?uid=${targetUid}`;
    }

    // Basculer l'affichage des sections
    routes.forEach(r => {
      const pageEl = document.getElementById('page-' + r);
      if (pageEl) {
        pageEl.classList.toggle('active', r === pageId);
      }
    });

    // Mettre à jour l'état actif dans la navigation
    document.querySelectorAll('.links a, .mobile a').forEach(link => {
      const href = link.getAttribute('href') || '';
      link.classList.toggle('active-link', href === '#' + pageId || (pageId === 'home' && href === '#home'));
    });

    // Fermer les menus
    setMenuState(false);
    const profMenu = document.getElementById('profileMenu');
    if (profMenu) profMenu.classList.remove('show');
    const crtMenu = document.getElementById('createMenu');
    if (crtMenu) crtMenu.classList.remove('show');

    // Faire défiler vers le haut
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Si on demande les presets et qu'on a un id de preset à ouvrir
    if (pageId === 'presets' && detailPresetId) {
      setTimeout(() => {
        openModal(detailPresetId);
      }, 200);
    }

    // Si on ouvre les abonnements
    if (pageId === 'subscriptions' && window.renderSubscriptionsPage) {
      window.renderSubscriptionsPage();
    }

    // Si on ouvre le wiki
    if (pageId === 'wiki' && window.loadWikiDiscussions) {
      window.loadWikiDiscussions();
    }

    // Si on ouvre le panel admin
    if (pageId === 'admin' && window.renderAdminPanel) {
      window.renderAdminPanel();
    }

    // Si on ouvre les paramètres du compte
    if (pageId === 'settings' && window.loadAccountSettings) {
      window.loadAccountSettings();
    }

    // Si on ouvre le studio
    if (pageId === 'studio' && window.renderStudioDashboard) {
      window.renderStudioDashboard();
    }

    // Si on ouvre le profil, recharger les données
    if (pageId === 'profile') {
      setTimeout(() => {
        if (window.refreshProfileView) window.refreshProfileView();
      }, 50);
    }
  }
  window.navigateTo = navigateTo;

  // Écoute des changements de hash dans l'URL (#presets, #about, etc.)
  function handleHashChange() {
    const hash = window.location.hash.replace('#', '') || 'home';
    const cleanHash = hash.split('?')[0];
    navigateTo(cleanHash);
  }
  window.addEventListener('hashchange', handleHashChange);

  // Navigation mobile burger
  const mobileNav = document.getElementById('mobileNav');
  const burger = document.querySelector('.burger');

  function setMenuState(isOpen) {
    if (!mobileNav || !burger) return;
    mobileNav.classList.toggle('show', isOpen);
    burger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }

  window.toggleMenu = function toggleMenu() {
    if (!mobileNav) return;
    setMenuState(!mobileNav.classList.contains('show'));
  };

  if (mobileNav && burger) {
    burger.setAttribute('aria-controls', 'mobileNav');
    burger.setAttribute('aria-expanded', 'false');

    mobileNav.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setMenuState(false));
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        setMenuState(false);
        closeModal();
      }
    });
  }

  // Toast Notification
  function showToast(message) {
    let toast = document.getElementById('fxlabToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'fxlabToast';
      toast.className = 'toast';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => {
      toast.classList.remove('show');
    }, 2800);
  }
  window.showToast = showToast;

  // Gestion des Likes (localStorage)
  function getLikes() {
    try {
      return JSON.parse(localStorage.getItem('fxlab_likes')) || {};
    } catch {
      return {};
    }
  }

  function toggleLike(presetId, btn) {
    const likes = getLikes();
    likes[presetId] = !likes[presetId];
    localStorage.setItem('fxlab_likes', JSON.stringify(likes));
    
    if (btn) {
      btn.classList.toggle('liked', !!likes[presetId]);
      btn.innerHTML = likes[presetId] ? '❤️' : '🤍';
    }
    if (window.syncUserLikeToFirestore) {
      window.syncUserLikeToFirestore(presetId, !!likes[presetId]);
    }
    if (window.renderStudioDashboard) {
      window.renderStudioDashboard();
    }
    showToast(likes[presetId] ? 'Ajouté à vos favoris !' : 'Retiré de vos favoris');
  }
  window.toggleLike = toggleLike;

  // Partage de lien
  function copyPresetLink(presetId) {
    const url = `${window.location.origin}${window.location.pathname}#presets?preset=${presetId}`;
    navigator.clipboard.writeText(url).then(() => {
      showToast('Lien du preset copié !');
    }).catch(() => {
      showToast('Lien : ' + url);
    });
  }
  window.copyPresetLink = copyPresetLink;

  // Lecteur Audio unique
  let currentAudio = null;
  let currentAudioBtn = null;

  function togglePlayAudio(audioSrc, btn) {
    if (currentAudio && currentAudio.src === audioSrc) {
      if (!currentAudio.paused) {
        currentAudio.pause();
        btn.textContent = '▶';
        return;
      } else {
        currentAudio.play();
        btn.textContent = '❚❚';
        return;
      }
    }

    if (currentAudio) {
      currentAudio.pause();
      if (currentAudioBtn) currentAudioBtn.textContent = '▶';
    }

    currentAudio = new Audio(audioSrc);
    currentAudioBtn = btn;
    btn.textContent = '❚❚';

    currentAudio.play().catch(e => {
      console.warn("Lecture audio bloquée :", e);
      btn.textContent = '▶';
      showToast("Impossible de lire l'extrait audio");
    });

    currentAudio.onended = () => {
      btn.textContent = '▶';
    };
  }
  window.togglePlayAudio = togglePlayAudio;

  // Modal de détails
  let presetsData = [];

  function extractPackFileName(preset) {
    if (!preset) return 'Fichier pack';
    if (preset.fileName) return preset.fileName;
    const url = preset.downloadUrl || '';
    try {
      const u = new URL(url, window.location.origin);
      const qName = u.searchParams.get('name');
      if (qName) return qName;
      const seg = u.pathname.split('/').filter(Boolean).pop();
      if (seg) return decodeURIComponent(seg);
    } catch {}
    return 'Archive Disbox 2.0';
  }

  function openModal(presetId) {
    const preset = presetsData.find(p => p.id === presetId)
      || (window._creatorPacksCache || []).find(p => p.id === presetId)
      || (window._allCommunityPacks || []).find(p => p.id === presetId);
    if (!preset) return;
    if (window.trackPackView) window.trackPackView(presetId);

    let overlay = document.getElementById('detailsModal');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'detailsModal';
      overlay.className = 'modal-overlay';
      overlay.innerHTML = `
        <div class="modal-box" role="dialog" aria-modal="true">
          <div class="modal-header">
            <button class="modal-close-btn" onclick="closeModal()" aria-label="Fermer">✕</button>
            <img id="modalImg" src="" alt="Aperçu">
          </div>
          <div class="modal-body">
            <span id="modalCategory" class="label">Catégorie</span>
            <h3 id="modalTitle">Titre</h3>
            <div class="modal-info-grid">
              <div class="modal-info-item">
                <span>Créateur</span>
                <strong id="modalAuthor">-</strong>
              </div>
              <div class="modal-info-item">
                <span>Nom du fichier</span>
                <strong id="modalFileName" style="word-break:break-all;">-</strong>
              </div>
              <div class="modal-info-item">
                <span>Publié le</span>
                <strong id="modalPublishedAt">-</strong>
              </div>
              <div class="modal-info-item">
                <span>Mis à jour le</span>
                <strong id="modalUpdatedAt">-</strong>
              </div>
              <div class="modal-info-item" style="grid-column: span 2;">
                <span>Logiciels compatibles</span>
                <strong id="modalCompat">-</strong>
              </div>
            </div>
            <p id="modalDesc" class="modal-desc"></p>
            <div class="modal-footer">
              <button id="modalDownload" type="button" class="btn-primary">Télécharger le pack</button>
              <button id="modalShare" type="button" class="btn">Partager</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);

      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeModal();
      });
    }

    const loc = window.getLocalizedPackText ? window.getLocalizedPackText(preset) : { title: preset.title, desc: preset.desc };
    document.getElementById('modalImg').src = preset.thumbnail;
    document.getElementById('modalTitle').textContent = loc.title;
    document.getElementById('modalCategory').textContent = (preset.category || 'PACK').toUpperCase();
    document.getElementById('modalAuthor').textContent = preset.author || 'Créateur FXLab';
    document.getElementById('modalFileName').textContent = extractPackFileName(preset);
    document.getElementById('modalPublishedAt').textContent = preset.createdAt
      ? new Date(preset.createdAt).toLocaleDateString('fr-FR')
      : 'Récemment';
    document.getElementById('modalUpdatedAt').textContent = preset.updatedAt
      ? new Date(preset.updatedAt).toLocaleDateString('fr-FR')
      : 'Aucune mise à jour';
    document.getElementById('modalCompat').textContent = (preset.compatibility || ['Tous logiciels']).join(', ');
    document.getElementById('modalDesc').textContent = preset.longDesc || loc.desc || '';
    const modalDlBtn = document.getElementById('modalDownload');
    if (modalDlBtn) {
      modalDlBtn.onclick = () => requestPackDownload(preset.id, preset.downloadUrl);
    }
    const modalShareBtn = document.getElementById('modalShare');
    if (modalShareBtn) {
      modalShareBtn.onclick = () => copyPresetLink(preset.id);
    }

    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  window.openModal = openModal;

  function closeModal() {
    const overlay = document.getElementById('detailsModal');
    if (overlay) {
      overlay.classList.remove('open');
      document.body.style.overflow = '';
    }
  }
  window.closeModal = closeModal;

  // Rendu des Presets
  const presetGrid = document.getElementById('presetGrid');
  const filterButtons = document.querySelectorAll('.filter-btn[data-category]');
  const searchInput = document.getElementById('presetSearch');
  let currentCategory = 'all';

  function renderPresets(list) {
    if (!presetGrid) return;
    const likes = getLikes();

    if (list.length === 0) {
      presetGrid.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 50px 20px; background: #0c0e12; border-radius: 16px; border: 1px dashed var(--card-border);">
          <p style="font-size: 1.2rem; color: #fff; margin-bottom: 8px;">Aucune ressource trouvée</p>
          <p style="color: var(--muted); margin: 0;">Essayez un autre mot-clé ou réinitialisez les filtres.</p>
        </div>
      `;
      return;
    }

    presetGrid.innerHTML = list.map(p => {
      const isLiked = !!likes[p.id];
      const badgesHtml = (p.compatibility || []).map(c => `<span class="badge-tag">${c}</span>`).join('');
      const badgeClass = p.badgeType === 'label_or' ? 'label_or' : (p.badgeType === 'label_news' ? 'label_news' : 'label');
      
      let previewHtml = '';
      if (p.previewType === 'audio' && p.audioSample) {
        previewHtml = `
          <div class="audio-preview-bar">
            <button class="play-btn" onclick="togglePlayAudio('${p.audioSample}', this)" aria-label="Écouter un extrait">▶</button>
            <span>Écouter un extrait sonore</span>
          </div>
        `;
      }

      const loc = window.getLocalizedPackText ? window.getLocalizedPackText(p) : { title: p.title, desc: p.desc };
      const detailsLabel = window.t ? window.t('btn_details') : 'Détails';
      const dlLabel = window.t ? window.t('btn_download') : 'Télécharger';

      return `
        <article class="card ${p.category} clickable-pack" id="${p.id}" onclick="if(!event.target.closest('button,a') && window.openModal) openModal('${p.id}')">
          <div class="thumb">
            <img src="${p.thumbnail}" alt="${loc.title}" loading="lazy">
            ${p.badge ? `<span class="${badgeClass}">${p.badge}</span>` : ''}
            <div class="card-header-actions">
              <button class="icon-action-btn ${isLiked ? 'liked' : ''}" onclick="event.stopPropagation(); toggleLike('${p.id}', this)" title="Favori" aria-label="Favori">
                ${isLiked ? '❤️' : '🤍'}
              </button>
              <button class="icon-action-btn" onclick="event.stopPropagation(); copyPresetLink('${p.id}')" title="Copier le lien" aria-label="Partager">
                🔗
              </button>
            </div>
          </div>
          <div class="content">
            <h4 class="title" data-pack-title="${p.id}">${loc.title}</h4>
            ${window.renderCreatorRowHtml ? window.renderCreatorRowHtml(p) : `<div class="meta">${p.author ? 'Par ' + p.author : ''}</div>`}
            ${window.formatPackDatesHtml ? window.formatPackDatesHtml(p) : ''}
            <p class="desc" data-pack-desc="${p.id}">${loc.desc}</p>
            ${previewHtml}
            <div class="compat-badges">${badgesHtml}</div>
            <div class="actions">
              <button class="btn" onclick="event.stopPropagation(); openModal('${p.id}')">${detailsLabel}</button>
              <button type="button" class="btn-primary" onclick="event.stopPropagation(); requestPackDownload('${p.id}', '${(p.downloadUrl || '').replace(/'/g, "\\'")}')">${dlLabel}</button>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  function applyFilters() {
    if (!presetGrid || presetsData.length === 0) return;
    const query = (searchInput?.value || '').trim().toLowerCase();
    const sortSelect = document.getElementById('presetSort');
    const sortMode = sortSelect ? sortSelect.value : 'recent';

    const filtered = presetsData.filter(p => {
      const matchesCategory = (currentCategory === 'all') || (p.category === currentCategory);
      const text = `${p.title} ${p.desc} ${p.author || ''} ${(p.compatibility || []).join(' ')}`.toLowerCase();
      const matchesQuery = !query || text.includes(query);
      return matchesCategory && matchesQuery;
    });

    if (sortMode === 'downloads') {
      filtered.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
    } else if (sortMode === 'alpha') {
      filtered.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    } else {
      filtered.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }

    renderPresets(filtered);
  }

  const sortSelectEl = document.getElementById('presetSort');
  if (sortSelectEl) {
    sortSelectEl.addEventListener('change', applyFilters);
  }

  // Compression et conversion d'image locale en DataURL pour miniatures/avatars
  window.handleLocalImageUpload = function (fileInput, targetInputId, maxDim = 800) {
    const file = fileInput?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (ev) {
      const img = new Image();
      img.onload = function () {
        const canvas = document.createElement('canvas');
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/webp', 0.82);
        const target = document.getElementById(targetInputId);
        if (target) {
          target.value = dataUrl;
          showToast('Image chargée et optimisée ! 🖼️');
        }
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  // Intégration des presets communautaires publiés par les utilisateurs
  window.setCommunityPresets = function (communityPacks) {
    // Si on a des packs communautaires, les combiner ou les remplacer
    presetsData = communityPacks || [];
    applyFilters();
  };

  if (presetGrid) {
    fetch('presets.json')
      .then(res => res.json())
      .then(data => {
        presetsData = data || [];
        applyFilters();
        handleHashChange();
      })
      .catch(err => {
        console.error("Erreur de chargement des presets :", err);
      });

    filterButtons.forEach((button) => {
      button.addEventListener('click', () => {
        currentCategory = button.dataset.category || 'all';
        filterButtons.forEach((btn) => btn.classList.toggle('active', btn === button));
        applyFilters();
      });
    });

    if (searchInput) {
      searchInput.addEventListener('input', applyFilters);
    }
  }

  // Onglets Auth
  window.switchAuthTab = function switchAuthTab(mode) {
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    const tabLogin = document.getElementById('tabLogin');
    const tabRegister = document.getElementById('tabRegister');
    const err = document.getElementById('authError');
    if (err) err.style.display = 'none';

    if (mode === 'login') {
      loginForm?.classList.remove('hidden');
      registerForm?.classList.add('hidden');
      tabLogin?.classList.add('active');
      tabRegister?.classList.remove('active');
    } else {
      loginForm?.classList.add('hidden');
      registerForm?.classList.remove('hidden');
      tabLogin?.classList.remove('active');
      tabRegister?.classList.add('active');
    }
  };

  // Toggle formulaires profil
  window.togglePublishForm = function () {
    const box = document.getElementById('publishBox');
    const editBox = document.getElementById('editProfileBox');
    if (editBox) editBox.style.display = 'none';
    if (!box) return;
    window._editingPackId = null;
    const form = document.getElementById('createPackForm');
    if (form) form.reset();
    const heading = box.querySelector('h3');
    const submitBtn = box.querySelector('button[type="submit"]');
    if (heading) heading.textContent = 'Publier un nouveau pack de ressources';
    if (submitBtn) submitBtn.textContent = 'Mettre en ligne mon pack 🚀';
    box.style.display = box.style.display === 'block' ? 'none' : 'block';
    if (box.style.display === 'block') {
      box.scrollIntoView({ behavior: 'smooth' });
    }
  };

  window.toggleEditProfile = function () {
    const editBox = document.getElementById('editProfileBox');
    const publishBox = document.getElementById('publishBox');
    if (publishBox) publishBox.style.display = 'none';
    if (!editBox) return;
    editBox.style.display = editBox.style.display === 'block' ? 'none' : 'block';
    if (editBox.style.display === 'block') {
      editBox.scrollIntoView({ behavior: 'smooth' });
    }
  };

  window.toggleWikiCreateForm = function () {
    const box = document.getElementById('wikiCreateBox');
    if (!box) return;
    box.style.display = box.style.display === 'block' ? 'none' : 'block';
    if (box.style.display === 'block') {
      box.scrollIntoView({ behavior: 'smooth' });
    }
  };

  window.handleProfileFollowToggle = function () {
    const urlParams = new URLSearchParams(window.location.hash.split('?')[1] || window.location.search);
    const targetUid = urlParams.get('uid');
    const nameEl = document.getElementById('userName');
    const targetName = nameEl ? nameEl.textContent : 'Créateur';
    const btn = document.getElementById('profileFollowBtn');
    if (window.toggleFollowUser && targetUid) {
      window.toggleFollowUser(targetUid, targetName, btn);
    }
  };

  // Menu Déroulant Créer (+) façon YouTube
  window.toggleCreateMenu = function (e) {
    if (e) e.stopPropagation();
    const menu = document.getElementById('createMenu');
    if (menu) menu.classList.toggle('show');
  };

  document.addEventListener('click', (e) => {
    const menu = document.getElementById('createMenu');
    if (menu && !e.target.closest('#createDropdownWrapper')) {
      menu.classList.remove('show');
    }
  });

  window.quickPublishPack = function () {
    const menu = document.getElementById('createMenu');
    if (menu) menu.classList.remove('show');
    navigateTo('profile');
    setTimeout(() => {
      const box = document.getElementById('publishBox');
      if (box) {
        box.style.display = 'block';
        box.scrollIntoView({ behavior: 'smooth' });
      }
    }, 200);
  };

  window.quickPublishCreatorPost = function () {
    const menu = document.getElementById('createMenu');
    if (menu) menu.classList.remove('show');
    navigateTo('profile');
    setTimeout(() => {
      const box = document.getElementById('creatorPostBox');
      if (box) {
        box.style.display = 'block';
        box.scrollIntoView({ behavior: 'smooth' });
      }
    }, 200);
  };

  window.quickCreateDiscussion = function () {
    const menu = document.getElementById('createMenu');
    if (menu) menu.classList.remove('show');
    navigateTo('wiki');
    setTimeout(() => {
      const box = document.getElementById('wikiCreateBox');
      if (box) {
        box.style.display = 'block';
        box.scrollIntoView({ behavior: 'smooth' });
      }
    }, 200);
  };

  window.quickPublishArticle = function () {
    const menu = document.getElementById('createMenu');
    if (menu) menu.classList.remove('show');
    navigateTo('admin');
    setTimeout(() => {
      const box = document.getElementById('adminPostArticleBox');
      if (box) {
        box.style.display = 'block';
        box.scrollIntoView({ behavior: 'smooth' });
      }
    }, 200);
  };

  window.openAdminPanelFromMenu = function () {
    const menu = document.getElementById('profileMenu');
    if (menu) menu.classList.remove('show');
    navigateTo('admin');
  };

  // Menu Déroulant Profil (YouTube Style)
  window.toggleProfileMenu = function (e) {
    if (e) e.stopPropagation();
    const menu = document.getElementById('profileMenu');
    const createMenu = document.getElementById('createMenu');
    if (createMenu) createMenu.classList.remove('show');
    if (menu) menu.classList.toggle('show');
  };

  document.addEventListener('click', (e) => {
    const profMenu = document.getElementById('profileMenu');
    if (profMenu && !e.target.closest('#profileDropdownWrapper')) {
      profMenu.classList.remove('show');
    }
  });

  window.openProfileFromMenu = function () {
    const menu = document.getElementById('profileMenu');
    if (menu) menu.classList.remove('show');
    navigateTo('profile');
  };

  window.openStudioFromMenu = function () {
    const menu = document.getElementById('profileMenu');
    if (menu) menu.classList.remove('show');
    navigateTo('studio');
  };

  window.openSettingsFromMenu = function () {
    const menu = document.getElementById('profileMenu');
    if (menu) menu.classList.remove('show');
    navigateTo('settings');
  };

  // Bascule Onglets Graphique FXLab Studio
  window.switchChartTab = function (metric, btn) {
    document.querySelectorAll('.studio-chart-tab').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');

    const bars = document.querySelectorAll('.studio-bar');
    const currentUser = JSON.parse(localStorage.getItem('fxlab_current_user')) || null;
    const allPacks = JSON.parse(localStorage.getItem('fxlab_community_packs')) || [];
    const myPacks = currentUser ? allPacks.filter(p => p.authorId === currentUser.uid) : [];
    const totalDl = myPacks.reduce((acc, p) => acc + (p.downloads || 0), 0);

    // Si aucune donnée réelle, barres à zéro
    bars.forEach((b) => {
      if (totalDl === 0) {
        b.style.height = '4px';
        b.setAttribute('data-val', '0');
        b.style.background = '#1a1e28';
      } else {
        // Répartition réelle
        const ratio = Math.min(100, Math.max(10, totalDl * 15));
        b.style.height = ratio + '%';
        b.setAttribute('data-val', totalDl.toString());
        b.style.background = metric === 'vues' 
          ? 'linear-gradient(180deg, #10b981, #059669)' 
          : 'linear-gradient(180deg, var(--accent), #2563eb)';
      }
    });
  };

  // Tableau de bord FXLab Studio
  window.renderStudioDashboard = function () {
    const totalPacksEl = document.getElementById('studioTotalPacks');
    const totalDownloadsEl = document.getElementById('studioTotalDownloads');
    const totalLikesEl = document.getElementById('studioTotalLikes');
    const totalSubsEl = document.getElementById('studioTotalSubs');
    const tbody = document.getElementById('studioPacksTableBody');

    const topTitle = document.getElementById('topPackTitle');
    const topDate = document.getElementById('topPackDate');
    const topDl = document.getElementById('topPackDownloads');
    const topConv = document.getElementById('topPackConv');

    const currentUser = JSON.parse(localStorage.getItem('fxlab_current_user')) || null;
    const allPacks = JSON.parse(localStorage.getItem('fxlab_community_packs')) || [];
    const myPacks = currentUser ? allPacks.filter(p => p.authorId === currentUser.uid) : [];

    // Calculs statistiques strictement réels
    const packCount = myPacks.length;
    const downloadsCount = myPacks.reduce((acc, p) => acc + (p.downloads || 0), 0);
    
    // Favoris réels sur les créations de cet utilisateur
    const likesObj = JSON.parse(localStorage.getItem('fxlab_likes')) || {};
    let realLikesCount = 0;
    myPacks.forEach(p => {
      if (likesObj[p.id]) realLikesCount++;
    });

    // Abonnés réels
    const following = JSON.parse(localStorage.getItem('fxlab_following')) || [];
    const subsCount = currentUser 
      ? following.filter(f => f.uid === currentUser.uid).length 
      : 0;

    if (totalPacksEl) totalPacksEl.textContent = packCount;
    if (totalDownloadsEl) totalDownloadsEl.textContent = downloadsCount;
    if (totalLikesEl) totalLikesEl.textContent = realLikesCount;
    if (totalSubsEl) totalSubsEl.textContent = subsCount;

    // Mise à jour des barres du graphique en fonction des vrais chiffres
    const bars = document.querySelectorAll('.studio-bar');
    bars.forEach((b) => {
      if (downloadsCount === 0) {
        b.style.height = '4px';
        b.setAttribute('data-val', '0');
        b.style.background = '#1a1e28';
      } else {
        b.style.height = Math.min(100, Math.max(15, downloadsCount * 20)) + '%';
        b.setAttribute('data-val', downloadsCount.toString());
        b.style.background = 'linear-gradient(180deg, var(--accent), #2563eb)';
      }
    });

    if (myPacks.length > 0) {
      const last = myPacks[0];
      if (topTitle) topTitle.textContent = last.title;
      if (topDate) topDate.textContent = 'Ajouté le ' + new Date(last.createdAt || Date.now()).toLocaleDateString('fr-FR');
      if (topDl) topDl.textContent = (last.downloads || 0).toString();
      if (topConv) topConv.textContent = last.downloads > 0 ? '100%' : '0%';
    } else {
      if (topTitle) topTitle.textContent = "Aucun pack publié";
      if (topDate) topDate.textContent = "En attente";
      if (topDl) topDl.textContent = "0";
      if (topConv) topConv.textContent = "0%";
    }

    if (tbody) {
      if (myPacks.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="5" style="text-align:center; padding:30px; color:var(--muted);">
              Vous n'avez pas encore publié de pack. Cliquez sur "+ Mettre en ligne un pack" pour commencer !
            </td>
          </tr>
        `;
      } else {
        tbody.innerHTML = myPacks.map(p => {
          const dateStr = p.createdAt ? new Date(p.createdAt).toLocaleDateString('fr-FR') : 'Récemment';
          const dlNum = p.downloads || 0;
          return `
            <tr>
              <td style="display:flex; align-items:center; gap:12px;">
                <img src="${p.thumbnail}" alt="${p.title}" style="width:48px; height:32px; border-radius:6px; object-fit:cover;">
                <strong>${p.title}</strong>
              </td>
              <td><span class="badge-tag">${p.category}</span></td>
              <td>${dateStr}</td>
              <td style="color:#10b981; font-weight:700;">${dlNum} ⬇️</td>
              <td><span style="color:#10b981;">● En ligne</span></td>
            </tr>
          `;
        }).join('');
      }
    }
  };

  // ==================== VÉRIFICATION CAPTCHA ANTI-ROBOT ====================
  let pendingDownload = null;
  let currentCaptchaCode = '';

  function generateCaptchaCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    currentCaptchaCode = code;
    drawCaptchaCanvas(code);
  }

  function drawCaptchaCanvas(code) {
    const canvas = document.getElementById('captchaCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, w, h);

    // Lignes parasites anti-OCR
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = `rgba(0, 255, 255, ${0.15 + Math.random() * 0.25})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(Math.random() * w, Math.random() * h);
      ctx.lineTo(Math.random() * w, Math.random() * h);
      ctx.stroke();
    }

    // Points de bruit
    for (let i = 0; i < 35; i++) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }

    // Caractères inclinés
    ctx.font = 'bold 28px monospace';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < code.length; i++) {
      ctx.save();
      const x = 26 + i * 38;
      const y = h / 2 + (Math.random() * 10 - 5);
      const angle = (Math.random() - 0.5) * 0.42;
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = i % 2 === 0 ? '#00ffff' : '#f5f5f7';
      ctx.fillText(code[i], -10, 0);
      ctx.restore();
    }
  }

  window.refreshCaptchaCode = function () {
    const err = document.getElementById('captchaError');
    const inp = document.getElementById('captchaInput');
    if (err) err.style.display = 'none';
    if (inp) inp.value = '';
    generateCaptchaCode();
  };

  window.requestPackDownload = function (packId, downloadUrl) {
    if (!downloadUrl) return;
    pendingDownload = { packId, downloadUrl };
    const modal = document.getElementById('captchaDownloadModal');
    const inp = document.getElementById('captchaInput');
    const err = document.getElementById('captchaError');
    if (!modal) {
      if (window.trackPackDownload) window.trackPackDownload(packId);
      window.open(downloadUrl, '_blank', 'noopener');
      return;
    }
    if (err) err.style.display = 'none';
    if (inp) inp.value = '';
    generateCaptchaCode();
    modal.style.display = 'flex';
    setTimeout(() => inp?.focus(), 60);
  };

  window.closeCaptchaModal = function () {
    const modal = document.getElementById('captchaDownloadModal');
    if (modal) modal.style.display = 'none';
    pendingDownload = null;
  };

  window.verifyCaptchaAndDownload = function (e) {
    e.preventDefault();
    const inp = document.getElementById('captchaInput');
    const err = document.getElementById('captchaError');
    const val = (inp?.value || '').trim().toUpperCase();

    if (!val || val !== currentCaptchaCode) {
      if (err) err.style.display = 'block';
      generateCaptchaCode();
      if (inp) {
        inp.value = '';
        inp.focus();
      }
      return;
    }

    const target = pendingDownload;
    closeCaptchaModal();
    if (target) {
      if (window.trackPackDownload) window.trackPackDownload(target.packId);
      window.open(target.downloadUrl, '_blank', 'noopener');
      showToast('Vérification réussie, téléchargement lancé ! 🚀');
    }
  };

  // Réception automatique du lien généré par Disbox 2.0 (nouvel onglet)
  window.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'DISBOX_UPLOAD_DONE' && event.data.url) {
      const urlInput = document.getElementById('packUrl');
      if (urlInput) {
        urlInput.value = event.data.url;
      }
      window._pendingDisboxMsgIds = event.data.msgIds || null;
      showToast('Lien Disbox 2.0 reçu et prêt à être publié ! ☁️');
    }
  });

  // Initialisation au chargement de la page
  window.addEventListener('DOMContentLoaded', handleHashChange);
})();
